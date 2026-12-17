"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { errosZod, executarAcao, mensagemErroBanco } from "@/lib/acoes";
import type { EstadoAcao } from "@/lib/estado-acao";
import { exigirPermissaoAcao } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { gerarSlug } from "@/lib/texto";
import { dadosDoFormulario } from "@/lib/validacao/comum";
import { criteriosSchema, STATUS_VAGA, vagaSchema } from "@/lib/validacao/vaga";

const uuid = z.uuid();

export async function criarVaga(_e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  let novoId: string | null = null;
  const r = await executarAcao(async () => {
    const sessao = await exigirPermissaoAcao("vagas.gerenciar");
    const parsed = vagaSchema.safeParse(dadosDoFormulario(fd));
    if (!parsed.success) return errosZod(parsed.error);
    const db = await supabaseServidor();
    const base = gerarSlug(parsed.data.titulo) || "vaga";
    for (let tentativa = 0; tentativa < 8; tentativa++) {
      const slug = tentativa === 0 ? base : `${base}-${tentativa + 1}`;
      const { data, error } = await db
        .from("vagas")
        .insert({ ...parsed.data, slug, status: "rascunho", criado_por: sessao.id })
        .select("id")
        .single();
      if (!error) {
        novoId = data.id;
        return { ok: true };
      }
      if (!(error.code === "23505" && error.message.includes("slug"))) return { ok: false, mensagem: mensagemErroBanco(error) };
    }
    return { ok: false, mensagem: "Não foi possível gerar um endereço único para a vaga. Ajuste o título." };
  });
  if (novoId) redirect(`/rh/vagas/${novoId}?criada=1`);
  return r;
}

export async function atualizarVaga(id: string, _e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  const r = await executarAcao(async () => {
    await exigirPermissaoAcao("vagas.gerenciar");
    if (!uuid.safeParse(id).success) return { ok: false, mensagem: "Vaga inválida." };
    const parsed = vagaSchema.safeParse(dadosDoFormulario(fd));
    if (!parsed.success) return errosZod(parsed.error);
    const db = await supabaseServidor();
    const { error, count } = await db.from("vagas").update(parsed.data, { count: "exact" }).eq("id", id);
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    if (!count) return { ok: false, mensagem: "Vaga não encontrada ou sem permissão." };
    revalidatePath(`/rh/vagas/${id}`);
    return { ok: true };
  });
  if (r.ok) redirect(`/rh/vagas/${id}?salva=1`);
  return r;
}

export async function salvarCriteriosVaga(id: string, json: string): Promise<EstadoAcao> {
  return executarAcao(async () => {
    await exigirPermissaoAcao("vagas.gerenciar");
    if (!uuid.safeParse(id).success) return { ok: false, mensagem: "Vaga inválida." };
    let bruto: unknown;
    try {
      bruto = JSON.parse(json);
    } catch {
      return { ok: false, mensagem: "Dados inválidos." };
    }
    const parsed = criteriosSchema.safeParse(bruto);
    if (!parsed.success) return { ok: false, mensagem: parsed.error.issues[0]?.message ?? "Revise os critérios." };
    const db = await supabaseServidor();
    const { data: soma, error } = await db.rpc("salvar_criterios_vaga", { p_vaga_id: id, p_criterios: parsed.data });
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    revalidatePath(`/rh/vagas/${id}`);
    return {
      ok: true,
      mensagem: soma === 100 ? "Critérios salvos." : `Critérios salvos. Ajuste os pesos para somarem 100 antes de publicar (atual: ${soma}).`,
    };
  });
}

const statusSchema = z.object({
  status: z.enum(Object.keys(STATUS_VAGA) as [keyof typeof STATUS_VAGA]),
  motivo: z.string().trim().max(500).optional(),
});

export async function alterarStatusVaga(id: string, _e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  return executarAcao(async () => {
    await exigirPermissaoAcao("vagas.gerenciar");
    if (!uuid.safeParse(id).success) return { ok: false, mensagem: "Vaga inválida." };
    const parsed = statusSchema.safeParse({ status: fd.get("status"), motivo: fd.get("motivo") ?? undefined });
    if (!parsed.success) return { ok: false, mensagem: "Escolha o novo status." };
    const db = await supabaseServidor();
    const { error } = await db.rpc("alterar_status_vaga", {
      p_vaga_id: id,
      p_status: parsed.data.status,
      p_motivo: parsed.data.motivo ?? null,
    });
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    revalidatePath(`/rh/vagas/${id}`);
    revalidatePath("/rh/vagas");
    return { ok: true, mensagem: `Status alterado para "${STATUS_VAGA[parsed.data.status]}".` };
  });
}

export async function duplicarVaga(id: string): Promise<EstadoAcao> {
  let novoId: string | null = null;
  const r = await executarAcao(async () => {
    await exigirPermissaoAcao("vagas.gerenciar");
    if (!uuid.safeParse(id).success) return { ok: false, mensagem: "Vaga inválida." };
    const db = await supabaseServidor();
    const { data: vaga } = await db.from("vagas").select("titulo").eq("id", id).maybeSingle();
    if (!vaga) return { ok: false, mensagem: "Vaga não encontrada." };
    const base = gerarSlug(vaga.titulo) || "vaga";
    for (let t = 0; t < 5; t++) {
      const slug = `${base}-${randomBytes(2).toString("hex")}`;
      const { data, error } = await db.rpc("duplicar_vaga", { p_vaga_id: id, p_novo_slug: slug });
      if (!error) {
        novoId = data as string;
        return { ok: true };
      }
      if (error.code !== "23505") return { ok: false, mensagem: mensagemErroBanco(error) };
    }
    return { ok: false, mensagem: "Não foi possível duplicar agora. Tente novamente." };
  });
  if (novoId) redirect(`/rh/vagas/${novoId}?duplicada=1`);
  return r;
}

/** Exclui a vaga de fato. O banco só permite quando ela não tem nenhuma candidatura. */
export async function excluirVaga(id: string): Promise<EstadoAcao> {
  const r = await executarAcao(async () => {
    await exigirPermissaoAcao("vagas.gerenciar");
    if (!uuid.safeParse(id).success) return { ok: false, mensagem: "Vaga inválida." };
    const db = await supabaseServidor();
    const { error } = await db.rpc("excluir_vaga", { p_vaga_id: id });
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    revalidatePath("/rh/vagas");
    revalidatePath("/rh");
    return { ok: true };
  });
  if (r.ok) redirect("/rh/vagas?excluida=1");
  return r;
}
