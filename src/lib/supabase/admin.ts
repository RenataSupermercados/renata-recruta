import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * Cliente com chave de serviço (ignora RLS). Uso restrito a:
 * - fluxo público de candidatura e acompanhamento (funções SQL dedicadas);
 * - criação de contas de usuário e URLs assinadas, sempre após checagem de permissão.
 * Nunca importar em componentes de cliente.
 */
export function supabaseServico() {
  const { NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY } = env();
  return createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
