"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { EstadoAcao } from "@/lib/estado-acao";
import { env } from "@/lib/env";
import { hashIp, sha256Hex } from "@/lib/cripto";
import { ipCliente } from "@/lib/requisicao";
import { supabaseServico } from "@/lib/supabase/admin";
import { supabaseServidor } from "@/lib/supabase/server";

async function dentroDoLimite(chave: string, limite: number, janela: number) {
  const { data } = await supabaseServico().rpc("consumir_limite_taxa", { p_chave: chave, p_limite: limite, p_janela_segundos: janela });
  return data !== false;
}

export async function entrar(_e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  const dados = z
    .object({ email: z.string().trim().toLowerCase().pipe(z.email()), senha: z.string().min(1).max(200) })
    .safeParse({ email: fd.get("email"), senha: fd.get("senha") });
  if (!dados.success) return { ok: false, mensagem: "Informe e-mail e senha." };

  const ip = hashIp(await ipCliente());
  if (!(await dentroDoLimite(`login:ip:${ip}`, 20, 900)) || !(await dentroDoLimite(`login:email:${sha256Hex(dados.data.email)}`, 8, 900))) {
    return { ok: false, mensagem: "Muitas tentativas de acesso. Aguarde 15 minutos e tente novamente." };
  }

  const supabase = await supabaseServidor();
  const { error } = await supabase.auth.signInWithPassword({ email: dados.data.email, password: dados.data.senha });
  if (error) return { ok: false, mensagem: "E-mail ou senha incorretos." };
  redirect("/rh");
}

export async function sair() {
  const supabase = await supabaseServidor();
  await supabase.auth.signOut();
  redirect("/rh/entrar");
}

export async function recuperarSenha(_e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  const email = z.string().trim().toLowerCase().pipe(z.email()).safeParse(fd.get("email"));
  if (!email.success) return { ok: false, mensagem: "Informe um e-mail válido." };
  if (!(await dentroDoLimite(`recuperar:${hashIp(await ipCliente())}`, 5, 3600))) {
    return { ok: false, mensagem: "Muitas solicitações. Tente novamente mais tarde." };
  }
  const supabase = await supabaseServidor();
  await supabase.auth.resetPasswordForEmail(email.data, {
    redirectTo: `${env().APP_URL}/auth/confirmar?proximo=/rh/redefinir-senha`,
  });
  // Mesma resposta exista ou não a conta (não revela quais e-mails estão cadastrados).
  return { ok: true, mensagem: "Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha." };
}

const senhaForte = z
  .string()
  .min(10, "A senha deve ter ao menos 10 caracteres.")
  .max(200)
  .regex(/[A-Za-z]/, "Use letras e números.")
  .regex(/\d/, "Use letras e números.");

export async function redefinirSenha(_e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  const senha = senhaForte.safeParse(fd.get("senha"));
  if (!senha.success) return { ok: false, mensagem: senha.error.issues[0]!.message };
  if (fd.get("senha") !== fd.get("confirmacao")) return { ok: false, mensagem: "As senhas não conferem." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.auth.updateUser({ password: senha.data });
  if (error) {
    if (error.code === "insufficient_aal") return { ok: false, mensagem: "Confirme o código do aplicativo autenticador antes de trocar a senha." };
    if (error.code === "same_password") return { ok: false, mensagem: "A nova senha deve ser diferente da atual." };
    return { ok: false, mensagem: "Não foi possível alterar a senha. Solicite um novo link." };
  }
  redirect("/rh");
}

// ---------- MFA (TOTP) ----------

export async function iniciarCadastroMfa(): Promise<{ ok: boolean; qr?: string; segredo?: string; fatorId?: string; mensagem?: string }> {
  const supabase = await supabaseServidor();
  const { data: fatores } = await supabase.auth.mfa.listFactors();
  // Remove cadastros não concluídos para não acumular fatores pendentes.
  for (const f of fatores?.all ?? []) {
    if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Renata Supermercados RH ${Date.now()}` });
  if (error || !data) return { ok: false, mensagem: "Não foi possível iniciar a configuração. Recarregue a página." };
  return { ok: true, qr: data.totp.qr_code, segredo: data.totp.secret, fatorId: data.id };
}

export async function verificarMfa(_e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  const codigo = String(fd.get("codigo") ?? "").replace(/\D/g, "");
  const fatorId = String(fd.get("fator_id") ?? "");
  if (codigo.length !== 6 || !fatorId) return { ok: false, mensagem: "Digite os 6 números do aplicativo." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fatorId, code: codigo });
  if (error) return { ok: false, mensagem: "Código inválido ou expirado. Confira o horário do celular e tente de novo." };
  redirect("/rh");
}
