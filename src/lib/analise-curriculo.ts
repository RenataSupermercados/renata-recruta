import "server-only";
import { supabaseServico } from "@/lib/supabase/admin";
import { anonimizarCurriculo } from "@/lib/curriculo/anonimizar";
import { extrairTextoCurriculo } from "@/lib/curriculo/extrair";
import { provedorIA } from "@/lib/ia";
import { calcularNota, ErroIA, VERSAO_PROMPT, type CriterioVaga } from "@/lib/ia/tipos";

/**
 * Lê o currículo (se ainda não foi lido) e, com a IA configurada, gera a análise de apoio.
 * Usa a chave de serviço: só chamar depois de checar a permissão de quem pediu
 * (ou no fluxo público, logo após registrar a candidatura).
 */
export async function processarCandidatura(candidaturaId: string, opcoes: { usuarioId?: string | null; analisar?: boolean } = {}) {
  const db = supabaseServico();
  const { data: ca, error } = await db
    .from("candidaturas")
    .select(
      "id, vaga_id, dados_formulario, curriculo_id, candidatos(nome), curriculos(id, storage_path, mime, texto_extraido, status_extracao, excluido_em), vagas(titulo, versao_criterios, requisitos_obrigatorios, requisitos_desejaveis, experiencia, escolaridade, conhecimentos, atividades, cargos(nome))",
    )
    .eq("id", candidaturaId)
    .maybeSingle();
  if (error || !ca) return { ok: false as const, mensagem: "Candidatura não encontrada." };

  type Cv = { id: string; storage_path: string; mime: string; texto_extraido: string | null; status_extracao: string; excluido_em: string | null };
  type Vaga = {
    titulo: string;
    versao_criterios: number;
    requisitos_obrigatorios: string | null;
    requisitos_desejaveis: string | null;
    experiencia: string | null;
    escolaridade: string | null;
    conhecimentos: string | null;
    atividades: string | null;
    cargos: { nome: string } | null;
  };
  const cv = ca.curriculos as unknown as Cv | null;
  const vaga = ca.vagas as unknown as Vaga;
  const nome = (ca.candidatos as unknown as { nome: string } | null)?.nome ?? null;
  if (cv?.excluido_em) return { ok: false as const, mensagem: "O currículo foi excluído (prazo de guarda ou pedido do candidato)." };

  // 1) Leitura do arquivo.
  let texto = cv?.texto_extraido ?? null;
  let bytes: Uint8Array | null = null;
  if (cv && !texto) {
    const baixado = await db.storage.from("curriculos").download(cv.storage_path);
    if (baixado.error || !baixado.data) {
      await db.from("curriculos").update({ status_extracao: "erro", erro_extracao: "Arquivo não encontrado no armazenamento." }).eq("id", cv.id);
    } else {
      bytes = new Uint8Array(await baixado.data.arrayBuffer());
      const r = await extrairTextoCurriculo(bytes, cv.mime);
      texto = r.ok ? r.texto : null;
      await db
        .from("curriculos")
        .update({ texto_extraido: texto, status_extracao: r.ok ? "concluido" : "erro", erro_extracao: r.ok ? null : r.motivo, extraido_em: new Date().toISOString() })
        .eq("id", cv.id);
    }
  }

  // 2) Análise da IA (apoio).
  if (opcoes.analisar === false) return { ok: true as const, mensagem: texto ? "Currículo lido." : "Não há texto legível no currículo." };
  const ia = provedorIA();
  if (!ia) return { ok: true as const, mensagem: texto ? "Currículo lido. A análise da IA liga quando a chave da IA for configurada." : "Não há texto legível no currículo." };

  // PDF digitalizado (sem texto): a IA lê o próprio arquivo.
  let pdfBase64: string | null = null;
  if (!texto && cv?.mime === "application/pdf") {
    if (!bytes) {
      const baixado = await db.storage.from("curriculos").download(cv.storage_path);
      if (baixado.data) bytes = new Uint8Array(await baixado.data.arrayBuffer());
    }
    if (bytes) pdfBase64 = Buffer.from(bytes).toString("base64");
  }
  if (!texto && !pdfBase64) return { ok: false as const, mensagem: "Não há currículo legível para a IA analisar." };

  const { data: crit } = await db.from("vaga_criterios").select("nome, tipo, peso, descricao").eq("vaga_id", ca.vaga_id).order("ordem");
  const criterios = (crit ?? []) as CriterioVaga[];

  const { data: reg, error: erroReg } = await db
    .from("analises_ia")
    .insert({ candidatura_id: ca.id, curriculo_id: cv?.id ?? null, versao_criterios: vaga.versao_criterios, versao_prompt: VERSAO_PROMPT, modelo: ia.modelo, solicitada_por: opcoes.usuarioId ?? null })
    .select("id")
    .single();
  if (erroReg || !reg) return { ok: false as const, mensagem: "Falta atualizar o banco de dados (arquivo 6) para gravar a análise." };

  try {
    const formulario = Object.fromEntries(Object.entries((ca.dados_formulario ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v ?? "")]));
    const resp = await ia.analisar({
      vaga: { ...vaga, cargo: vaga.cargos?.nome ?? vaga.titulo },
      criterios,
      formulario,
      curriculoTexto: texto ? anonimizarCurriculo(texto, nome) : null,
      curriculoPdfBase64: pdfBase64,
    });
    const { nota, alertaEliminatorio } = calcularNota(criterios, resp);
    await db
      .from("analises_ia")
      .update({
        status: "concluida",
        nota,
        resumo: resp.resumo.slice(0, 2000),
        criterios: resp.criterios.slice(0, 40).map((c) => ({ criterio: c.criterio.slice(0, 160), situacao: c.situacao, evidencia: c.evidencia.slice(0, 400) })),
        pontos_atencao: resp.pontos_atencao.slice(0, 4).map((p) => p.slice(0, 300)),
        perguntas: resp.perguntas.slice(0, 5).map((p) => p.slice(0, 300)),
        alerta_eliminatorio: alertaEliminatorio,
        concluida_em: new Date().toISOString(),
      })
      .eq("id", reg.id);
    return { ok: true as const, mensagem: "Análise da IA concluída." };
  } catch (e) {
    const msg = e instanceof ErroIA ? e.message : "Falha inesperada na análise.";
    if (!(e instanceof ErroIA)) console.error(JSON.stringify({ nivel: "erro", evento: "analise_ia_falhou", erro: e instanceof Error ? e.message : String(e) }));
    await db.from("analises_ia").update({ status: "erro", erro: msg, concluida_em: new Date().toISOString() }).eq("id", reg.id);
    return { ok: false as const, mensagem: msg };
  }
}

/** Processa várias candidaturas com poucas chamadas em paralelo. */
export async function processarVarias(ids: string[], opcoes: { usuarioId?: string | null; analisar?: boolean } = {}, paralelo = 3) {
  const fila = [...ids];
  let ok = 0;
  await Promise.all(
    Array.from({ length: Math.min(paralelo, fila.length) }, async () => {
      for (let id = fila.shift(); id; id = fila.shift()) {
        const r = await processarCandidatura(id, opcoes).catch(() => ({ ok: false }));
        if (r.ok) ok++;
      }
    }),
  );
  return ok;
}
