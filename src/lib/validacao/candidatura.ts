import { z } from "zod";
import { normalizarCelularBR } from "@/lib/texto";
import { checkbox, textoObrigatorio, textoOpcional } from "./comum";

export const ESCOLARIDADES = [
  "Ensino fundamental incompleto",
  "Ensino fundamental completo",
  "Ensino médio incompleto",
  "Ensino médio completo",
  "Curso técnico",
  "Ensino superior incompleto",
  "Ensino superior completo",
  "Pós-graduação",
] as const;

export const DISPONIBILIDADE_INICIO = ["Imediata", "Em até 15 dias", "Em até 30 dias", "A combinar"] as const;

export const ORIGENS = {
  site: "Site",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  facebook: "Facebook",
  indicacao: "Indicação",
  cartaz: "Cartaz na loja",
  outro: "Outro",
} as const;

export const candidaturaSchema = z.object({
  nome: textoObrigatorio(3, 120, "Nome completo").refine((v) => v.includes(" "), "Informe nome e sobrenome."),
  telefone: z
    .string()
    .trim()
    .refine((v) => normalizarCelularBR(v) !== null, "Informe um celular com DDD, por exemplo (11) 91234-5678."),
  email: z.string().trim().toLowerCase().pipe(z.email("Informe um e-mail válido.")).pipe(z.string().max(160)),
  cidade: textoObrigatorio(2, 80, "Cidade"),
  bairro: textoOpcional(80),
  escolaridade: z.enum(ESCOLARIDADES, { error: "Selecione a escolaridade." }),
  cursos: textoOpcional(2000),
  experiencias: textoOpcional(4000),
  disponibilidade_horario: textoOpcional(300),
  disponibilidade_inicio: z.enum(DISPONIBILIDADE_INICIO, { error: "Selecione quando pode começar." }),
  informacoes: textoOpcional(2000),
  aceite_privacidade: z.literal("on", { error: "É preciso declarar ciência do aviso de privacidade." }),
  banco_talentos: checkbox,
  origem: z
    .string()
    .optional()
    .transform((v) => (v && v in ORIGENS ? v : "site")),
  // Campo armadilha contra robôs: deve vir vazio.
  website: z.string().max(0).optional(),
});
export type DadosCandidatura = z.infer<typeof candidaturaSchema>;
