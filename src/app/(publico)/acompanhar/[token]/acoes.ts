"use server";

import { z } from "zod";
import type { EstadoAcao } from "@/lib/estado-acao";
import { hashIp, hashToken } from "@/lib/cripto";
import { ipCliente } from "@/lib/requisicao";
import { supabaseServico } from "@/lib/supabase/admin";

const schema = z.object({
  tipo: z.enum(["acesso", "correcao", "eliminacao", "informacao", "revogacao_consentimento", "oposicao"], { error: "Escolha o tipo de pedido." }),
  descricao: z.string().trim().max(2000).optional(),
});

export async function solicitarDireitoTitular(token: string, _e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  const db = supabaseServico();
  const { data: ok } = await db.rpc("consumir_limite_taxa", {
    p_chave: `titular:${hashIp(await ipCliente())}`,
    p_limite: 5,
    p_janela_segundos: 3600,
  });
  if (ok === false) return { ok: false, mensagem: "Muitas solicitações em pouco tempo. Tente novamente mais tarde." };

  const parsed = schema.safeParse({ tipo: fd.get("tipo"), descricao: fd.get("descricao") ?? undefined });
  if (!parsed.success) return { ok: false, mensagem: "Escolha o tipo de pedido." };

  const { error } = await db.rpc("registrar_solicitacao_titular", {
    p_token_hash: hashToken(token),
    p_tipo: parsed.data.tipo,
    p_descricao: parsed.data.descricao ?? "",
  });
  if (error) return { ok: false, mensagem: "Link inválido ou expirado." };
  return {
    ok: true,
    mensagem: "Pedido registrado. O RH responderá pelos contatos informados na candidatura no prazo legal.",
  };
}
