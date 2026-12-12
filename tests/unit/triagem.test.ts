import { describe, expect, it } from "vitest";
import { competenciasDoCargo, rotuloNota, sugestaoFicha } from "@/lib/triagem";

describe("ficha de avaliação", () => {
  it("escolhe as competências pelo cargo", () => {
    expect(competenciasDoCargo("Operador(a) de Caixa").criticas).toEqual(["A", "B"]);
    expect(competenciasDoCargo("Repositor").criticas).toEqual(["D"]);
    expect(competenciasDoCargo("Açougueiro").criticas).toEqual([]);
    expect(rotuloNota("P", competenciasDoCargo("x"))).toBe("Prova prática");
  });

  it("sugere conforme a regra do kit", () => {
    const geral = competenciasDoCargo("Padeiro");
    expect(sugestaoFicha({ A: 3, B: 3, C: 4 }, geral)).toBeNull();
    expect(sugestaoFicha({ A: 3, B: 3, C: 3, D: 3, P: 3 }, geral)?.sugestao).toBe("Aprovado");
    expect(sugestaoFicha({ A: 3, B: 2, C: 3, D: 2, P: 3 }, geral)?.sugestao).toBe("Banco de talentos");
    expect(sugestaoFicha({ A: 4, B: 4, C: 4, D: 4, P: 1 }, geral)?.sugestao).toBe("Não aprovado");
    const caixa = competenciasDoCargo("Operador de caixa");
    expect(sugestaoFicha({ A: 2, B: 4, C: 4, D: 4, P: 4 }, caixa)?.sugestao).toBe("Não aprovado");
  });
});
