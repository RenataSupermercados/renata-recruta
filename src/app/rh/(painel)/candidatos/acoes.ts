"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { executarAcao, mensagemErroBanco } from "@/lib/acoes";
import type { EstadoAcao } from "@/lib/estado-acao";
import { exigirPermissaoAcao } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { processarCandidatura, processarVarias } from "@/lib/analise-curriculo";
import { iaConfigurada } from "@/lib/ia";
import { gerarToken } from "@/lib/cripto";
import { env } from "@/lib/env";
import { deBrasilia } from "@/lib/entrevistas";

const uuid = z.uuid();
const texto = (max: number) => z.string().trim().max(max, `Use no máximo ${max} caracteres.`);

export async function moverCandidatura(candidaturaId: string, _e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  return executarAcao(async () => {
    await exigirPermissaoAcao("candidatos.editar");
    const etapa = String(fd.get("etapa_id") ?? "");
    const motivo = texto(500).safeParse(String(fd.get("motivo") ?? ""));
    const obs = texto(2000).safeParse(String(fd.get("observacao") ?? ""));
    if (!uuid.safeParse(candidaturaId).success) return { ok: false, mensagem: "Candidatura inválida." };
    if (!uuid.safeParse(etapa).success) return { ok: false, mensagem: "Escolha a nova etapa.", erros: { etapa_id: ["Escolha a nova etapa."] } };
    if (!motivo.success || !obs.success) return { ok: false, mensagem: "Texto muito longo." };
    const db = await supabaseServidor();
    const { error } = await db.rpc("mover_candidatura", {
      p_candidatura_id: candidaturaId,
      p_etapa_id: etapa,
      p_motivo: motivo.data || null,
      p_observacao: obs.data || null,
    });
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    revalidatePath("/rh/candidatos");
    return { ok: true, mensagem: "Etapa atualizada." };
  });
}

export async function registrarObservacao(candidaturaId: string, _e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  return executarAcao(async () => {
    await exigirPermissaoAcao("candidatos.editar");
    const obs = texto(2000).min(1, "Escreva a observação.").safeParse(String(fd.get("observacao") ?? ""));
    if (!uuid.safeParse(candidaturaId).success) return { ok: false, mensagem: "Candidatura inválida." };
    if (!obs.success) return { ok: false, mensagem: obs.error.issues[0]?.message ?? "Revise a observação." };
    const db = await supabaseServidor();
    const { error } = await db.rpc("mover_candidatura", { p_candidatura_id: candidaturaId, p_etapa_id: null, p_motivo: null, p_observacao: obs.data });
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    revalidatePath("/rh/candidatos");
    return { ok: true, mensagem: "Observação registrada." };
  });
}

export async function salvarAvaliacao(candidaturaId: string, _e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  return executarAcao(async () => {
    await exigirPermissaoAcao("candidatos.editar");
    if (!uuid.safeParse(candidaturaId).success) return { ok: false, mensagem: "Candidatura inválida." };
    const notas: Record<string, number> = {};
    for (const k of ["A", "B", "C", "D", "P"]) {
      const v = String(fd.get(`nota_${k}`) ?? "");
      if (!v) continue;
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1 || n > 4) return { ok: false, mensagem: "As notas devem ser de 1 a 4." };
      notas[k] = n;
    }
    const obs = texto(4000).safeParse(String(fd.get("observacao_ficha") ?? ""));
    if (!obs.success) return { ok: false, mensagem: "Observação muito longa." };
    const db = await supabaseServidor();
    const { error } = await db.rpc("salvar_avaliacao_candidatura", { p_candidatura_id: candidaturaId, p_notas: notas, p_observacao: obs.data || null });
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    revalidatePath("/rh/candidatos");
    return { ok: true, mensagem: "Ficha salva." };
  });
}

/** Lê o currículo e roda a análise da IA para uma candidatura (apoio; não decide nada). */
export async function analisarCurriculo(candidaturaId: string): Promise<EstadoAcao> {
  return executarAcao(async () => {
    const sessao = await exigirPermissaoAcao("candidatos.editar");
    if (!uuid.safeParse(candidaturaId).success) return { ok: false, mensagem: "Candidatura inválida." };
    // Confere, com as regras de acesso do usuário, que ele enxerga esta candidatura.
    const db = await supabaseServidor();
    const { data } = await db.from("candidaturas").select("id").eq("id", candidaturaId).maybeSingle();
    if (!data) return { ok: false, mensagem: "Candidatura não encontrada." };
    const r = await processarCandidatura(candidaturaId, { usuarioId: sessao.id });
    revalidatePath("/rh/candidatos");
    return { ok: r.ok, mensagem: r.mensagem };
  });
}

/** Lê e analisa, em segundo plano, os currículos da vaga que ainda não têm análise. */
export async function analisarPendentesVaga(vagaId: string): Promise<EstadoAcao> {
  return executarAcao(async () => {
    const sessao = await exigirPermissaoAcao("candidatos.editar");
    if (!uuid.safeParse(vagaId).success) return { ok: false, mensagem: "Vaga inválida." };
    const db = await supabaseServidor();
    const comIa = iaConfigurada();
    const { data, error } = await db
      .from("candidaturas")
      .select("id, curriculos(status_extracao), analises_ia(status, criado_em)")
      .eq("vaga_id", vagaId)
      .eq("encerrada", false)
      .order("recebida_em", { ascending: false })
      .limit(1000);
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    type L = { id: string; curriculos: { status_extracao: string } | null; analises_ia: { status: string; criado_em: string }[] };
    const recente = Date.now() - 10 * 60 * 1000;
    const pendentes = ((data ?? []) as unknown as L[])
      .filter((c) => {
        if (!c.curriculos) return false;
        // Sem texto legível: fica para leitura manual (não vai à IA). Dá para tentar ler de novo pela ficha.
        if (c.curriculos.status_extracao === "erro") return false;
        if (!comIa) return c.curriculos.status_extracao === "pendente";
        const a = c.analises_ia ?? [];
        return !a.some((x) => x.status === "concluida" || (x.status === "processando" && new Date(x.criado_em).getTime() > recente));
      })
      .map((c) => c.id);
    if (!pendentes.length) return { ok: true, mensagem: comIa ? "Todos os currículos desta vaga já foram analisados." : "Todos os currículos desta vaga já foram lidos." };
    const lote = pendentes.slice(0, 40);
    after(() => processarVarias(lote, { usuarioId: sessao.id }));
    const resto = pendentes.length - lote.length;
    return {
      ok: true,
      mensagem: `${comIa ? "Analisando" : "Lendo"} ${lote.length} currículo(s) em segundo plano. Atualize a página em 1 ou 2 minutos.${resto > 0 ? ` Depois clique de novo para os outros ${resto}.` : ""}`,
    };
  });
}

/** Agenda a entrevista num horário livre da vaga ou numa data/hora escolhida. */
export async function agendarEntrevista(candidaturaId: string, _e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  return executarAcao(async () => {
    await exigirPermissaoAcao("candidatos.editar");
    if (!uuid.safeParse(candidaturaId).success) return { ok: false, mensagem: "Candidatura inválida." };
    const horario = String(fd.get("horario_id") ?? "");
    const obs = texto(2000).safeParse(String(fd.get("observacao") ?? ""));
    if (!obs.success) return { ok: false, mensagem: "Observação muito longa." };
    let params: Record<string, unknown>;
    if (horario && horario !== "outro") {
      if (!uuid.safeParse(horario).success) return { ok: false, mensagem: "Escolha um horário." };
      params = { p_candidatura_id: candidaturaId, p_horario_id: horario, p_observacao: obs.data || null };
    } else {
      const data = String(fd.get("data") ?? "");
      const hIni = String(fd.get("hora") ?? "");
      const dur = Number(fd.get("duracao") ?? 30);
      const inicio = deBrasilia(data, hIni);
      if (!inicio) return { ok: false, mensagem: "Informe a data e a hora.", erros: { data: ["Informe a data e a hora."] } };
      if (!Number.isInteger(dur) || dur < 10 || dur > 240) return { ok: false, mensagem: "Duração entre 10 e 240 minutos." };
      const local = texto(200).safeParse(String(fd.get("local") ?? ""));
      const modalidade = String(fd.get("modalidade") ?? "presencial");
      if (!local.success || !["presencial", "online", "telefone"].includes(modalidade)) return { ok: false, mensagem: "Revise o local e a modalidade." };
      params = {
        p_candidatura_id: candidaturaId,
        p_horario_id: null,
        p_inicio: inicio,
        p_fim: new Date(new Date(inicio).getTime() + dur * 60_000).toISOString(),
        p_local: local.data || null,
        p_modalidade: modalidade,
        p_observacao: obs.data || null,
      };
    }
    const db = await supabaseServidor();
    const { error } = await db.rpc("agendar_entrevista", params);
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    revalidatePath("/rh/candidatos");
    revalidatePath("/rh/entrevistas");
    return { ok: true, mensagem: "Entrevista agendada. Envie a confirmação pelo WhatsApp." };
  });
}

/** Gera o link para o candidato escolher o próprio horário. O link volta em dados.link. */
export async function gerarLinkAgendamento(candidaturaId: string): Promise<EstadoAcao> {
  return executarAcao(async () => {
    await exigirPermissaoAcao("candidatos.editar");
    if (!uuid.safeParse(candidaturaId).success) return { ok: false, mensagem: "Candidatura inválida." };
    const { token, hash } = gerarToken();
    const db = await supabaseServidor();
    const { error } = await db.rpc("criar_convite_agendamento", { p_candidatura_id: candidaturaId, p_token_hash: hash, p_dias: 7 });
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    revalidatePath("/rh/candidatos");
    return { ok: true, mensagem: "Link gerado. Vale por 7 dias; um link novo cancela o anterior.", dados: { link: `${env().APP_URL}/agendar/${token}` } };
  });
}
