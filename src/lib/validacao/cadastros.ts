import { z } from "zod";
import { checkbox, textoObrigatorio, textoOpcional, uuidOpcional } from "./comum";

export const unidadeSchema = z.object({
  nome: textoObrigatorio(2, 120, "Nome"),
  codigo: textoOpcional(20),
  endereco: textoOpcional(200),
  bairro: textoOpcional(80),
  cidade: textoObrigatorio(2, 80, "Cidade"),
  uf: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "Informe a UF com 2 letras."),
  cep: textoOpcional(9).refine((v) => !v || /^\d{5}-?\d{3}$/.test(v), "CEP inválido."),
  telefone: textoOpcional(20),
  ativa: checkbox,
});

export const departamentoSchema = z.object({
  nome: textoObrigatorio(2, 120, "Nome"),
  ativo: checkbox,
});

export const cargoSchema = z.object({
  nome: textoObrigatorio(2, 120, "Nome"),
  departamento_id: uuidOpcional,
  descricao: textoOpcional(4000),
  atividades: textoOpcional(4000),
  escolaridade: textoOpcional(200),
  escala: textoOpcional(120),
  requisitos_obrigatorios: textoOpcional(4000),
  requisitos_desejaveis: textoOpcional(4000),
  ativo: checkbox,
});
