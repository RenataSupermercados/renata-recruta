"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { EstadoAcao } from "@/lib/estado-acao";
import { mensagemErroBanco } from "@/lib/acoes";
import { hashIp, hashToken } from "@/lib/cripto";
import { ipCliente } from "@/lib/requisicao";
import { supabaseServico } from "@/lib/supabase/admin";

export async function escolherHorario(token: string, _e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  const db = supabaseServico();
  const { data: dentro } = await db.rpc("consumir_limite_taxa", { p_chave: `agendar:${hashIp(await ipCliente())}`, p_limite: 15, p_janela_segundos: 3600 });
  if (dentro === false) return { ok: false, mensagem: "Muitas tentativas em pouco tempo. Tente de novo mais tarde." };
  const horario = z.uuid().safeParse(String(fd.get("horario_id") ?? ""));
  if (!horario.success) return { ok: false, mensagem: "Escolha um horário." };
  const { error } = await db.rpc("escolher_horario_convite", { p_token_hash: hashToken(token), p_horario_id: horario.data });
  if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
  revalidatePath(`/agendar/${token}`);
  return { ok: true, mensagem: "Pronto! Sua entrevista está marcada." };
}
