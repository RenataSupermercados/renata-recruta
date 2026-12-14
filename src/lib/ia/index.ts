import "server-only";
import { ProvedorClaude } from "./claude";
import type { ProvedorIA } from "./tipos";

/** Sem chave, a análise por IA fica "não configurada" (nada é simulado). */
export function iaConfigurada(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

export function provedorIA(): ProvedorIA | null {
  const chave = process.env.ANTHROPIC_API_KEY?.trim();
  if (!chave) return null;
  return new ProvedorClaude(chave, process.env.IA_MODELO?.trim());
}
