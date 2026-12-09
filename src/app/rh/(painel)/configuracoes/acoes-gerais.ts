"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executarAcao, mensagemErroBanco } from "@/lib/acoes";
import type { EstadoAcao } from "@/lib/estado-acao";
import { exigirPermissaoAcao } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";

const etapaSchema = z.object({
  nome: z.string().trim().min(2).max(60),
  nome_publico: z.string().trim().min(2).max(80),
});

export async function salvarEtapa(id: string, _e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  return executarAcao(async () => {
    await exigirPermissaoAcao("cadastros.gerenciar");
    const parsed = etapaSchema.safeParse({ nome: fd.get("nome"), nome_publico: fd.get("nome_publico") });
    if (!parsed.success || !z.uuid().safeParse(id).success) return { ok: false, mensagem: "Informe os dois nomes (2 a 80 caracteres)." };
    const db = await supabaseServidor();
    const { error } = await db.from("etapas_funil").update(parsed.data).eq("id", id);
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    revalidatePath("/rh/configuracoes/etapas");
    return { ok: true, mensagem: "Salvo." };
  });
}

const configSchema = z.object({
  "seguranca.mfa_obrigatorio": z.boolean(),
  "arquivos.tamanho_maximo_mb": z.coerce.number().int().min(1).max(5),
  "lgpd.retencao_meses_candidatura": z.coerce.number().int().min(1).max(120),
  "lgpd.retencao_meses_banco_talentos": z.coerce.number().int().min(1).max(120),
  "lgpd.aviso_versao": z.string().trim().min(1).max(40),
  "lgpd.aviso_validado_juridico": z.boolean(),
  "lgpd.contato_encarregado": z.string().trim().max(200),
  "candidatura.dias_link_acompanhamento": z.coerce.number().int().min(30).max(730),
});

export async function salvarConfiguracoes(_e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  return executarAcao(async () => {
    const sessao = await exigirPermissaoAcao("configuracoes.gerenciar");
    const bruto: Record<string, unknown> = {};
    for (const k of Object.keys(configSchema.shape)) bruto[k] = fd.get(k) ?? "";
    bruto["seguranca.mfa_obrigatorio"] = fd.get("seguranca.mfa_obrigatorio") === "on";
    bruto["lgpd.aviso_validado_juridico"] = fd.get("lgpd.aviso_validado_juridico") === "on";
    const parsed = configSchema.safeParse(bruto);
    if (!parsed.success) return { ok: false, mensagem: `Valor inválido em: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}` };
    const db = await supabaseServidor();
    for (const [chave, valor] of Object.entries(parsed.data)) {
      const { error } = await db.from("configuracoes").update({ valor, atualizado_por: sessao.id, atualizado_em: new Date().toISOString() }).eq("chave", chave);
      if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    }
    await db.rpc("registrar_auditoria", { p_acao: "salvar_configuracoes", p_entidade: "configuracoes", p_entidade_id: null, p_detalhes: { chaves: Object.keys(parsed.data) } });
    revalidatePath("/rh/configuracoes/geral");
    return { ok: true, mensagem: "Configurações salvas." };
  });
}

const respostaSchema = z.object({
  status: z.enum(["aberta", "em_andamento", "concluida", "recusada"]),
  resposta: z.string().trim().max(4000).optional(),
});

export async function responderSolicitacao(id: string, _e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  return executarAcao(async () => {
    const sessao = await exigirPermissaoAcao("titulares.gerenciar");
    const parsed = respostaSchema.safeParse({ status: fd.get("status"), resposta: fd.get("resposta") ?? undefined });
    if (!parsed.success || !z.uuid().safeParse(id).success) return { ok: false, mensagem: "Revise os campos." };
    if ((parsed.data.status === "concluida" || parsed.data.status === "recusada") && !parsed.data.resposta) {
      return { ok: false, mensagem: "Registre a resposta dada ao titular antes de concluir ou recusar." };
    }
    const db = await supabaseServidor();
    const finalizada = parsed.data.status === "concluida" || parsed.data.status === "recusada";
    const { error } = await db
      .from("solicitacoes_titular")
      .update({
        status: parsed.data.status,
        resposta: parsed.data.resposta ?? null,
        respondida_por: finalizada ? sessao.id : null,
        respondida_em: finalizada ? new Date().toISOString() : null,
      })
      .eq("id", id);
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    revalidatePath("/rh/titulares");
    return { ok: true, mensagem: "Solicitação atualizada." };
  });
}
