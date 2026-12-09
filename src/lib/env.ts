import "server-only";
import { z } from "zod";

const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
  SUPABASE_SECRET_KEY: z.string().min(20),
  APP_URL: z.url(),
  SEGREDO_HASH: z.string().min(32, "SEGREDO_HASH deve ter ao menos 32 caracteres"),
});

let cache: z.infer<typeof schema> | null = null;

/** Variáveis de ambiente do servidor, validadas na primeira leitura. */
export function env() {
  if (!cache) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      const campos = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
      throw new Error(`Configuração ausente ou inválida: ${campos}. Veja .env.example.`);
    }
    cache = parsed.data;
  }
  return cache;
}
