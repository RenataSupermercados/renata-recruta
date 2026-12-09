/**
 * Utilitários de teste contra o Supabase LOCAL (supabase start).
 * Cria usuários reais no Auth, faz login (inclusive com MFA TOTP) e devolve clientes com a sessão,
 * para que as consultas passem pelo RLS exatamente como na aplicação.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { authenticator } from "otplib";
import { randomUUID } from "node:crypto";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const SEC = process.env.SUPABASE_SECRET_KEY!;

if (!URL?.includes("127.0.0.1") && !URL?.includes("localhost")) {
  throw new Error("Testes de integração só rodam contra o Supabase local.");
}

export const servico = () => createClient(URL, SEC, { auth: { persistSession: false } });
export const anonimo = () => createClient(URL, PUB, { auth: { persistSession: false } });

export const SENHA = "SenhaTeste12345";
export const sufixo = () => randomUUID().slice(0, 8);

export async function criarUsuario(papel: "admin" | "rh" | "gestor" | "entrevistador", opcoes: { mfa?: boolean; unidades?: string[]; ativo?: boolean } = {}) {
  const db = servico();
  const email = `teste-${papel}-${sufixo()}@teste.local`;
  const { data, error } = await db.auth.admin.createUser({ email, password: SENHA, email_confirm: true });
  if (error) throw error;
  const id = data.user.id;
  const ins = await db.from("usuarios").insert({ id, nome: `Teste ${papel}`, email, papel, ativo: opcoes.ativo ?? true });
  if (ins.error) throw ins.error;
  for (const u of opcoes.unidades ?? []) await db.from("usuario_unidades").insert({ usuario_id: id, unidade_id: u });

  const cliente = createClient(URL, PUB, { auth: { persistSession: false, autoRefreshToken: false } });
  const login = await cliente.auth.signInWithPassword({ email, password: SENHA });
  if (login.error) throw login.error;
  if (opcoes.mfa) {
    const enroll = await cliente.auth.mfa.enroll({ factorType: "totp" });
    if (enroll.error) throw enroll.error;
    const code = authenticator.generate(enroll.data.totp.secret);
    const v = await cliente.auth.mfa.challengeAndVerify({ factorId: enroll.data.id, code });
    if (v.error) throw v.error;
  }
  return { id, email, cliente: cliente as SupabaseClient };
}

export async function criarEstrutura() {
  const db = servico();
  const s = sufixo();
  const { data: ua } = await db.from("unidades").insert({ nome: `Unidade A ${s}`, cidade: "Cidade A", uf: "SP" }).select("id").single();
  const { data: ub } = await db.from("unidades").insert({ nome: `Unidade B ${s}`, cidade: "Cidade B", uf: "SP" }).select("id").single();
  const { data: cargo } = await db.from("cargos").insert({ nome: `Cargo ${s}` }).select("id").single();
  return { unidadeA: ua!.id as string, unidadeB: ub!.id as string, cargo: cargo!.id as string };
}

export async function criarVagaServico(campos: Record<string, unknown>) {
  const db = servico();
  const s = sufixo();
  const { data, error } = await db
    .from("vagas")
    .insert({ slug: `vaga-teste-${s}`, titulo: `Vaga teste ${s}`, descricao: "Descrição", atividades: "Atividades", ...campos })
    .select("id, slug")
    .single();
  if (error) throw error;
  return data as { id: string; slug: string };
}

export const CRITERIOS_100 = [
  { nome: "Experiência na função", tipo: "experiencia", peso: 60 },
  { nome: "Escolaridade", tipo: "obrigatorio", peso: 40 },
  { nome: "CNH categoria D", tipo: "eliminatorio", peso: 0, justificativa_legal: "Exigida por lei para a função de motorista" },
];
