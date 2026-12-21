import { describe, expect, it } from "vitest";
import { anonimizarCurriculo } from "@/lib/curriculo/anonimizar";
import { montarPedido } from "@/lib/ia/prompt";
import { calcularNota, type RespostaAnalise } from "@/lib/ia/tipos";
import { deBrasilia, gerarIcs, linkGoogleAgenda, linkWhatsApp, preencherMensagem } from "@/lib/entrevistas";

describe("anonimizarCurriculo", () => {
  it("retira e-mail, telefone, CPF, CEP e o nome", () => {
    const t = anonimizarCurriculo(
      "Maria Aparecida da Silva\nmaria.silva@gmail.com · (34) 99876-5432 · CPF 123.456.789-09 · CEP 38190-000\nOperadora de caixa no Supermercado Bom Preço (2021-2024)",
      "Maria Aparecida da Silva",
    );
    expect(t).not.toMatch(/Maria|Aparecida|Silva|gmail|99876|123\.456|38190/);
    expect(t).toContain("[e-mail]");
    expect(t).toContain("[telefone]");
    expect(t).toContain("[CPF]");
    expect(t).toContain("Operadora de caixa no Supermercado Bom Preço (2021-2024)");
  });
  it("não quebra anos e períodos", () => {
    expect(anonimizarCurriculo("2019 a 2023, 40 horas", null)).toBe("2019 a 2023, 40 horas");
  });
});

describe("calcularNota", () => {
  const resp = (sits: RespostaAnalise["criterios"][number]["situacao"][], geral = 70): RespostaAnalise => ({
    resumo: "",
    criterios: sits.map((s, i) => ({ criterio: `C${i}`, situacao: s, evidencia: "" })),
    nota_geral: geral,
    pontos_atencao: [],
    perguntas: [],
  });
  const crit = [
    { nome: "C0", tipo: "obrigatorio", peso: 60, descricao: null },
    { nome: "C1", tipo: "desejavel", peso: 40, descricao: null },
  ];
  it("usa os pesos: atende 100%, parcial 50%", () => {
    expect(calcularNota(crit, resp(["atende", "parcial"])).nota).toBe(80);
    expect(calcularNota(crit, resp(["nao_identificado", "atende"])).nota).toBe(40);
  });
  it("sem pesos, usa a nota geral", () => {
    expect(calcularNota([], resp([], 55)).nota).toBe(55);
  });
  it("só alerta (não elimina) quando critério eliminatório não aparece", () => {
    const r = calcularNota([...crit, { nome: "C2", tipo: "eliminatorio", peso: 0, descricao: null }], resp(["atende", "atende", "nao_identificado"]));
    expect(r).toEqual({ nota: 100, alertaEliminatorio: true });
  });
});

describe("entrevistas", () => {
  it("converte horário de Brasília para UTC", () => {
    expect(deBrasilia("2026-12-15", "08:30")).toBe("2026-12-15T11:30:00.000Z");
    expect(deBrasilia("15/12/2026", "08:30")).toBeNull();
  });
  it("monta o link do Google Agenda", () => {
    const l = linkGoogleAgenda({ titulo: "Entrevista", inicio: "2026-12-15T11:30:00.000Z", fim: "2026-12-15T12:00:00.000Z", local: "Loja 1" });
    expect(l).toContain("dates=20261215T113000Z%2F20261215T120000Z");
    expect(l).toContain("location=Loja+1");
  });
  it("gera .ics válido", () => {
    const ics = gerarIcs({ uid: "abc", titulo: "Entrevista; caixa", inicio: "2026-12-15T11:30:00.000Z", fim: "2026-12-15T12:00:00.000Z" });
    expect(ics).toContain("DTSTART:20261215T113000Z");
    expect(ics).toContain(String.raw`SUMMARY:Entrevista\; caixa`);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("WhatsApp com DDI 55", () => {
    expect(linkWhatsApp("(34) 99876-5432", "oi")).toBe("https://wa.me/5534998765432?text=oi");
    expect(linkWhatsApp("+5534998765432", "oi")).toBe("https://wa.me/5534998765432?text=oi");
    expect(linkWhatsApp("123", "oi")).toBeNull();
  });
  it("preenche a mensagem", () => {
    expect(preencherMensagem("Olá, {nome}: {link}", { nome: "Ana", link: "https://x" })).toBe("Olá, Ana: https://x");
  });
});

describe("montarPedido", () => {
  it("envia à IA só o texto anonimizado do currículo, nunca um arquivo anexo", () => {
    const texto = anonimizarCurriculo("Maria Souza\nmaria@exemplo.com\n(11) 91234-5678\nOperadora de caixa por 3 anos", "Maria Souza");
    const pedido = montarPedido({
      vaga: { titulo: "Operador de caixa", cargo: "Operador de caixa", requisitos_obrigatorios: null, requisitos_desejaveis: null, experiencia: null, escolaridade: null, conhecimentos: null, atividades: null },
      criterios: [],
      formulario: {},
      curriculoTexto: texto,
    });
    expect(pedido).toContain("<curriculo>\n[nome]");
    expect(pedido).toContain("Operadora de caixa por 3 anos");
    expect(pedido).not.toContain("Maria");
    expect(pedido).not.toContain("maria@exemplo.com");
    expect(pedido).not.toMatch(/anexo/i);
  });
});
