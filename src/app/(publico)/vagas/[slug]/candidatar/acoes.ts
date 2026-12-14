"use server";

import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { processarCandidatura } from "@/lib/analise-curriculo";
import { errosZod, mensagemErroBanco } from "@/lib/acoes";
import type { EstadoAcao } from "@/lib/estado-acao";
import { validarCurriculo } from "@/lib/arquivo";
import { gerarToken, hashIp, sha256Hex } from "@/lib/cripto";
import { ipCliente } from "@/lib/requisicao";
import { supabaseServico } from "@/lib/supabase/admin";
import { normalizarCelularBR, normalizarEmail } from "@/lib/texto";
import { dadosDoFormulario } from "@/lib/validacao/comum";
import { candidaturaSchema } from "@/lib/validacao/candidatura";

const MENSAGEM_LIMITE = "Recebemos muitas tentativas a partir desta conexão. Aguarde alguns minutos e tente novamente.";

export async function enviarCandidatura(slug: string, _anterior: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  const db = supabaseServico();
  const ipHash = hashIp(await ipCliente());

  const { data: dentroLimite } = await db.rpc("consumir_limite_taxa", {
    p_chave: `candidatura:ip:${ipHash}`,
    p_limite: 8,
    p_janela_segundos: 600,
  });
  if (dentroLimite === false) return { ok: false, mensagem: MENSAGEM_LIMITE };

  const parsed = candidaturaSchema.safeParse(dadosDoFormulario(fd));
  if (!parsed.success) {
    if (parsed.error.issues.some((i) => i.path[0] === "website")) return { ok: false, mensagem: "Não foi possível enviar." };
    return errosZod(parsed.error);
  }
  const d = parsed.data;

  const { data: limiteEmail } = await db.rpc("consumir_limite_taxa", {
    p_chave: `candidatura:email:${sha256Hex(normalizarEmail(d.email))}`,
    p_limite: 5,
    p_janela_segundos: 3600,
  });
  if (limiteEmail === false) return { ok: false, mensagem: MENSAGEM_LIMITE };

  const arquivo = fd.get("curriculo");
  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { ok: false, mensagem: "Anexe seu currículo.", erros: { curriculo: ["Anexe seu currículo em PDF ou DOCX."] } };
  }
  const { data: cfg } = await db.from("configuracoes").select("valor").eq("chave", "arquivos.tamanho_maximo_mb").maybeSingle();
  const maxMb = Number(cfg?.valor ?? 5) || 5;
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const validacao = validarCurriculo(bytes, arquivo.name, maxMb * 1024 * 1024);
  if (!validacao.ok) return { ok: false, mensagem: validacao.motivo, erros: { curriculo: [validacao.motivo] } };

  const agora = new Date();
  const caminho = `${agora.getUTCFullYear()}/${String(agora.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}.${validacao.extensao}`;
  const upload = await db.storage.from("curriculos").upload(caminho, bytes, {
    contentType: validacao.mime,
    upsert: false,
  });
  if (upload.error) {
    console.error(JSON.stringify({ nivel: "erro", evento: "upload_curriculo_falhou", erro: upload.error.message }));
    return { ok: false, mensagem: "Não conseguimos receber o arquivo agora. Tente novamente em instantes." };
  }

  const { token, hash } = gerarToken();
  const { data: registro, error } = await db.rpc("registrar_candidatura", {
    p: {
      vaga_slug: slug,
      nome: d.nome,
      email: d.email,
      telefone: d.telefone,
      telefone_normalizado: normalizarCelularBR(d.telefone),
      cidade: d.cidade,
      bairro: d.bairro,
      escolaridade: d.escolaridade,
      cursos: d.cursos,
      disponibilidade_horario: d.disponibilidade_horario,
      disponibilidade_inicio: d.disponibilidade_inicio,
      origem: d.origem,
      dados_formulario: {
        nome: d.nome,
        cidade: d.cidade,
        escolaridade: d.escolaridade,
        cursos: d.cursos,
        experiencias: d.experiencias,
        disponibilidade_horario: d.disponibilidade_horario,
        disponibilidade_inicio: d.disponibilidade_inicio,
        informacoes: d.informacoes,
      },
      storage_path: caminho,
      nome_arquivo: arquivo.name.slice(0, 200),
      mime: validacao.mime,
      tamanho: bytes.byteLength,
      sha256: sha256Hex(bytes),
      token_hash: hash,
      ip_hash: ipHash,
      consentimento_banco_talentos: d.banco_talentos,
    },
  });

  if (error) {
    // Não deixa arquivo órfão no armazenamento.
    await db.storage.from("curriculos").remove([caminho]);
    console.error(JSON.stringify({ nivel: "erro", evento: "registrar_candidatura_falhou", codigo: error.code, erro: error.message }));
    return { ok: false, mensagem: mensagemErroBanco(error) };
  }

  // Lê o currículo e, com a IA configurada, prepara a análise de apoio, depois de responder ao candidato.
  const candidaturaId = (registro as { candidatura_id?: string } | null)?.candidatura_id;
  if (candidaturaId) {
    after(() =>
      processarCandidatura(candidaturaId).catch((e) =>
        console.error(JSON.stringify({ nivel: "erro", evento: "processar_candidatura_falhou", erro: e instanceof Error ? e.message : String(e) })),
      ),
    );
  }

  (await cookies()).set("rr_acompanhamento", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/candidatura/recebida",
    maxAge: 60 * 15,
  });
  redirect("/candidatura/recebida");
}
