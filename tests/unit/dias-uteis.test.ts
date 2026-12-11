import { describe, expect, it } from "vitest";
import { codigoVaga, diaDaSemana, diasUteisDaVaga, diasUteisEntre, formatarDiaCurto, somarDias } from "@/lib/dias-uteis";

describe("dias úteis", () => {
  it("não conta o dia de início nem fim de semana", () => {
    expect(diasUteisEntre("2026-12-14", "2026-12-15")).toBe(1); // seg → ter
    expect(diasUteisEntre("2026-12-11", "2026-12-14")).toBe(1); // sex → seg
    expect(diasUteisEntre("2026-12-14", "2026-12-28")).toBe(10);
    expect(diasUteisEntre("2026-12-14", "2026-12-14")).toBe(0);
    expect(diasUteisEntre("2026-12-15", "2026-12-14")).toBeNull();
    expect(diasUteisEntre(null, "2026-12-14")).toBeNull();
  });

  it("datas auxiliares", () => {
    expect(somarDias("2026-12-15", 6)).toBe("2026-12-21");
    expect(somarDias("2026-12-30", 3)).toBe("2027-01-02");
    expect(diaDaSemana("2026-12-15")).toBe(2);
    expect(formatarDiaCurto("2026-12-15")).toBe("ter, 15/12");
    expect(codigoVaga(7)).toBe("VG-007");
  });

  it("contagem da vaga usa aprovação, fechamento e status", () => {
    const base = { status: "aberta", data_abertura: "2026-12-01", data_aprovacao: "2026-12-14" };
    expect(diasUteisDaVaga(base, "2026-12-28")).toEqual({ dias: 10, fechada: false });
    expect(diasUteisDaVaga({ ...base, data_aprovacao: null }, "2026-12-02")).toEqual({ dias: 1, fechada: false });
    expect(diasUteisDaVaga({ ...base, status: "encerrada", data_fechamento: "2026-12-16" }, "2026-12-28")).toEqual({ dias: 2, fechada: true });
    expect(diasUteisDaVaga({ ...base, status: "rascunho" }, "2026-12-28")).toBeNull();
  });
});
