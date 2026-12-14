"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executarAcao, mensagemErroBanco } from "@/lib/acoes";
import type { EstadoAcao } from "@/lib/estado-acao";
import { exigirPermissaoAcao } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";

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
