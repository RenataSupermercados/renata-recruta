"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errosZod, executarAcao, mensagemErroBanco } from "@/lib/acoes";
import type { EstadoAcao } from "@/lib/estado-acao";
import { exigirPermissaoAcao } from "@/lib/auth/dal";
import { PAPEIS } from "@/lib/auth/permissoes";
import { env } from "@/lib/env";
import { supabaseServico } from "@/lib/supabase/admin";
import { supabaseServidor } from "@/lib/supabase/server";

const schemaUsuario = z.object({
  nome: z.string().trim().min(2, "Informe o nome.").max(120),
  email: z.string().trim().toLowerCase().pipe(z.email("E-mail inválido.")),
  papel: z.enum(PAPEIS, { error: "Escolha o perfil." }),
  unidades: z.array(z.uuid()).default([]),
});

/** Convida um usuário: cria a conta no Auth (o e-mail de convite define a senha) e o perfil no sistema. */
export async function convidarUsuario(_e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  return executarAcao(async () => {
    await exigirPermissaoAcao("usuarios.gerenciar");
    const parsed = schemaUsuario.safeParse({ nome: fd.get("nome"), email: fd.get("email"), papel: fd.get("papel"), unidades: fd.getAll("unidades") });
    if (!parsed.success) return errosZod(parsed.error);
    const { nome, email, papel, unidades } = parsed.data;

    const admin = supabaseServico();
    const { data: convite, error: erroConvite } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${env().APP_URL}/auth/confirmar?proximo=/rh/redefinir-senha`,
      data: { nome },
    });
    if (erroConvite || !convite.user) {
      if (erroConvite?.code === "email_exists" || erroConvite?.status === 422) return { ok: false, mensagem: "Já existe uma conta com este e-mail." };
      console.error(JSON.stringify({ nivel: "erro", evento: "convite_falhou", erro: erroConvite?.message }));
      return { ok: false, mensagem: "Não foi possível enviar o convite. Verifique a configuração de e-mail do Supabase (SMTP)." };
    }

    // O registro do perfil passa pelo RLS com a sessão de quem convidou (auditado).
    const db = await supabaseServidor();
    const { error } = await db.rpc("criar_perfil_usuario", { p_id: convite.user.id, p_nome: nome, p_email: email, p_papel: papel, p_unidades: unidades });
    if (error) {
      await admin.auth.admin.deleteUser(convite.user.id);
      return { ok: false, mensagem: mensagemErroBanco(error) };
    }
    revalidatePath("/rh/configuracoes/usuarios");
    return { ok: true, mensagem: `Convite enviado para ${email}. O acesso é liberado quando a pessoa criar a senha.` };
  });
}

const schemaEdicao = z.object({
  papel: z.enum(PAPEIS),
  ativo: z.boolean(),
  unidades: z.array(z.uuid()).default([]),
});

export async function atualizarUsuario(id: string, _e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  return executarAcao(async () => {
    const sessao = await exigirPermissaoAcao("usuarios.gerenciar");
    if (!z.uuid().safeParse(id).success) return { ok: false, mensagem: "Usuário inválido." };
    const parsed = schemaEdicao.safeParse({ papel: fd.get("papel"), ativo: fd.get("ativo") === "on", unidades: fd.getAll("unidades") });
    if (!parsed.success) return { ok: false, mensagem: "Revise os campos." };
    if (id === sessao.id && (!parsed.data.ativo || parsed.data.papel !== "admin") && sessao.papel === "admin") {
      return { ok: false, mensagem: "Você não pode remover o próprio acesso de administrador." };
    }
    const db = await supabaseServidor();
    const { error } = await db.rpc("atualizar_perfil_usuario", { p_id: id, p_papel: parsed.data.papel, p_ativo: parsed.data.ativo, p_unidades: parsed.data.unidades });
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    // Bloqueia o login de quem foi desativado e encerra sessões abertas.
    const admin = supabaseServico();
    await admin.auth.admin.updateUserById(id, { ban_duration: parsed.data.ativo ? "none" : "876000h" });
    revalidatePath("/rh/configuracoes/usuarios");
    return { ok: true, mensagem: "Usuário atualizado." };
  });
}
