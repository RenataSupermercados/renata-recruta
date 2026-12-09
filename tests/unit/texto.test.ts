import { describe, expect, it } from "vitest";
import { formatarCelular, formatarData, gerarSlug, normalizarCelularBR } from "@/lib/texto";

describe("gerarSlug", () => {
  it("remove acentos e espaços", () => {
    expect(gerarSlug("Operador de Caixa")).toBe("operador-de-caixa");
    expect(gerarSlug("  Açougueiro / Padaria (Noturno) ")).toBe("acougueiro-padaria-noturno");
  });
  it("limita o tamanho", () => {
    expect(gerarSlug("a".repeat(200)).length).toBeLessThanOrEqual(80);
  });
});

describe("normalizarCelularBR", () => {
  it.each([
    ["(11) 91234-5678", "+5511912345678"],
    ["11912345678", "+5511912345678"],
    ["+55 11 91234-5678", "+5511912345678"],
    ["011 91234 5678", "+5511912345678"],
  ])("%s → %s", (entrada, esperado) => expect(normalizarCelularBR(entrada)).toBe(esperado));
  it.each(["1123456789", "(11) 2345-6789", "123", "(00) 91234-5678"])("recusa %s", (v) => expect(normalizarCelularBR(v)).toBeNull());
  it("formata para exibição", () => expect(formatarCelular("+5511912345678")).toBe("(11) 91234-5678"));
});

describe("formatarData", () => {
  it("não desloca datas puras por fuso", () => expect(formatarData("2027-01-15")).toBe("15/01/2027"));
});
