import { describe, expect, it } from "vitest";
import { candidaturaSchema } from "@/lib/validacao/candidatura";
import { criterioSchema, somaPesos, vagaSchema } from "@/lib/validacao/vaga";

const base = {
  nome: "Maria Souza",
  telefone: "(11) 91234-5678",
  email: "Maria@Exemplo.com ",
  cidade: "São Paulo",
  escolaridade: "Ensino médio completo",
  disponibilidade_inicio: "Imediata",
  aceite_privacidade: "on",
};

describe("candidaturaSchema", () => {
  it("aceita dados mínimos e normaliza e-mail", () => {
    const r = candidaturaSchema.parse(base);
    expect(r.email).toBe("maria@exemplo.com");
    expect(r.banco_talentos).toBe(false);
    expect(r.origem).toBe("site");
  });
  it("exige ciência do aviso de privacidade", () => {
    expect(candidaturaSchema.safeParse({ ...base, aceite_privacidade: undefined }).success).toBe(false);
  });
  it("exige nome e sobrenome", () => expect(candidaturaSchema.safeParse({ ...base, nome: "Maria" }).success).toBe(false));
  it("recusa celular inválido", () => expect(candidaturaSchema.safeParse({ ...base, telefone: "1234" }).success).toBe(false));
  it("recusa robô (campo armadilha preenchido)", () => expect(candidaturaSchema.safeParse({ ...base, website: "http://spam" }).success).toBe(false));
  it("ignora origem desconhecida", () => expect(candidaturaSchema.parse({ ...base, origem: "xyz" }).origem).toBe("site"));
});

describe("critérios", () => {
  it("eliminatório exige justificativa e peso zero", () => {
    expect(criterioSchema.safeParse({ nome: "CNH D", tipo: "eliminatorio", peso: 0 }).success).toBe(false);
    expect(criterioSchema.safeParse({ nome: "CNH D", tipo: "eliminatorio", peso: 10, justificativa_legal: "Exigência legal" }).success).toBe(false);
    expect(criterioSchema.safeParse({ nome: "CNH D", tipo: "eliminatorio", peso: 0, justificativa_legal: "Exigência legal (CTB)" }).success).toBe(true);
  });
  it("somaPesos ignora eliminatórios", () => {
    expect(
      somaPesos([
        { tipo: "experiencia", peso: 60 },
        { tipo: "obrigatorio", peso: 40 },
        { tipo: "eliminatorio", peso: 0 },
      ]),
    ).toBe(100);
  });
});

describe("vagaSchema", () => {
  const vaga = {
    titulo: "Operador de Caixa",
    cargo_id: "7d3f1b8e-2c55-4a3e-9a51-0b6f0c9d1e11",
    unidade_id: "7d3f1b8e-2c55-4a3e-9a51-0b6f0c9d1e12",
    quantidade: "2",
    data_abertura: "2027-01-10",
    tipo_contratacao: "clt",
  };
  it("converte salário em formato brasileiro", () => expect(vagaSchema.parse({ ...vaga, salario: "1.850,50" }).salario).toBe(1850.5));
  it("prazo não pode ser anterior à abertura", () => expect(vagaSchema.safeParse({ ...vaga, data_encerramento: "2027-01-01" }).success).toBe(false));
  it("divulgar salário exige valor", () => expect(vagaSchema.safeParse({ ...vaga, salario_divulgar: "on" }).success).toBe(false));
});
