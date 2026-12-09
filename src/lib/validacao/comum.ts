import { z } from "zod";

/** Texto opcional de formulário: string vazia vira null. */
export const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use no máximo ${max} caracteres.`)
    .nullish()
    .transform((v) => (v ? v : null));

export const textoObrigatorio = (min: number, max: number, rotulo = "Campo") =>
  z
    .string({ error: `${rotulo} é obrigatório.` })
    .trim()
    .min(min, min <= 1 ? `${rotulo} é obrigatório.` : `${rotulo} deve ter ao menos ${min} caracteres.`)
    .max(max, `Use no máximo ${max} caracteres.`);

export const uuidOpcional = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.uuid("Seleção inválida.").nullable());

export const checkbox = z
  .string()
  .nullish()
  .transform((v) => v === "on" || v === "true");

export function dadosDoFormulario(fd: FormData): Record<string, string> {
  const obj: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v === "string" && !k.startsWith("$ACTION")) obj[k] = v;
  }
  return obj;
}
