/**
 * Cria o primeiro administrador do Renata Recruta.
 *
 * Uso:
 *   npm run criar-admin -- --email pessoa@empresa.com.br --nome "Nome Completo"
 *     → envia convite por e-mail (a pessoa define a senha pelo link).
 *   npm run criar-admin -- --email ... --nome "..." --senha "SenhaForte123"
 *     → cria com senha definida (use apenas em ambiente local/homologação).
 *
 * Lê NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY e APP_URL do ambiente (.env.local).
 */
import { createClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: { email: { type: "string" }, nome: { type: "string" }, senha: { type: "string" }, papel: { type: "string", default: "admin" } },
});
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const chave = process.env.SUPABASE_SECRET_KEY;
const appUrl = process.env.APP_URL ?? "http://localhost:3000";

async function main() {
  if (!url || !chave) throw new Error("Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY.");
  const email = values.email?.trim().toLowerCase();
  const nome = values.nome?.trim();
  const papel = values.papel ?? "admin";
  if (!email || !nome) throw new Error('Informe --email e --nome "Nome Completo".');
  if (!["admin", "rh", "gestor", "entrevistador"].includes(papel)) throw new Error("--papel inválido.");

  const db = createClient(url, chave, { auth: { persistSession: false } });
  let userId: string;
  if (values.senha) {
    const { data, error } = await db.auth.admin.createUser({ email, password: values.senha, email_confirm: true, user_metadata: { nome } });
    if (error) throw error;
    userId = data.user.id;
  } else {
    const { data, error } = await db.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${appUrl}/auth/confirmar?proximo=/rh/redefinir-senha`,
      data: { nome },
    });
    if (error) throw error;
    userId = data.user.id;
  }
  const { error } = await db.from("usuarios").insert({ id: userId, nome, email, papel });
  if (error) {
    await db.auth.admin.deleteUser(userId);
    throw error;
  }
  console.log(`Usuário ${papel} criado: ${email}${values.senha ? "" : " (convite enviado por e-mail)"}`);
}

main().catch((e) => {
  console.error(`Falha: ${e.message ?? e}`);
  process.exit(1);
});
