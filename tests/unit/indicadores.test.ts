import { describe, expect, it } from "vitest";
import { calcularIndicadores, formatarDuracaoHoras, inicioPeriodo, type CandidaturaIndicador, type VagaIndicador } from "@/lib/indicadores";

const vaga = (p: Partial<VagaIndicador>): VagaIndicador => ({
  id: "v1", titulo: "Operador de Caixa", status: "aberta", quantidade: 1, unidade: "Centro",
  data_abertura: "2026-11-01", publicada_em: null, preenchida_em: null, ...p,
});
const cand = (p: Partial<CandidaturaIndicador>): CandidaturaIndicador => ({
  vaga_id: "v1", origem: "site", recebida_em: "2026-12-01T12:00:00Z", primeira_analise_em: null,
  etapa: { nome: "Currículo recebido", tipo: "em_andamento", ordem: 1 }, ...p,
});

describe("calcularIndicadores", () => {
  it("sem dados não inventa números", () => {
    const r = calcularIndicadores([], [], null);
    expect(r.candidaturas).toBe(0);
    expect(r.mediaPorVaga).toBeNull();
    expect(r.mediaDiasParaPreencher).toBeNull();
    expect(r.mediaHorasAteAnalise).toBeNull();
    expect(r.taxaContratacao).toBeNull();
  });

  it("conta vagas abertas, posições e candidaturas por unidade", () => {
    const vagas = [vaga({ quantidade: 3 }), vaga({ id: "v2", status: "em_entrevistas", unidade: "Norte" }), vaga({ id: "v3", status: "rascunho" })];
    const cands = [cand({}), cand({}), cand({ vaga_id: "v2" })];
    const r = calcularIndicadores(vagas, cands, null);
    expect(r.vagasAbertas).toBe(2);
    expect(r.posicoesAbertas).toBe(4);
    expect(r.mediaPorVaga).toBe(1.5);
    expect(r.porUnidade).toEqual([{ rotulo: "Centro", total: 2 }, { rotulo: "Norte", total: 1 }]);
    expect(r.porVaga[0]).toMatchObject({ vagaId: "v1", total: 2 });
  });

  it("calcula tempo para preencher só com vagas preenchidas no período", () => {
    const vagas = [
      vaga({ status: "preenchida", publicada_em: "2026-12-01T00:00:00Z", preenchida_em: "2026-12-11T00:00:00Z" }),
      vaga({ id: "v2", status: "preenchida", publicada_em: "2026-01-01T00:00:00Z", preenchida_em: "2026-02-01T00:00:00Z" }),
    ];
    const r = calcularIndicadores(vagas, [], "2026-11-15T00:00:00Z");
    expect(r.vagasPreenchidas).toBe(1);
    expect(r.mediaDiasParaPreencher).toBe(10);
  });

  it("calcula contratações, funil em ordem e tempo até a análise", () => {
    const cands = [
      cand({ etapa: { nome: "Contratado", tipo: "contratado", ordem: 13 }, primeira_analise_em: "2026-12-01T18:00:00Z" }),
      cand({}),
    ];
    const r = calcularIndicadores([vaga({})], cands, null);
    expect(r.contratacoes).toBe(1);
    expect(r.taxaContratacao).toBe(0.5);
    expect(r.mediaHorasAteAnalise).toBe(6);
    expect(r.porEtapa.map((e) => e.rotulo)).toEqual(["Currículo recebido", "Contratado"]);
  });
});

describe("auxiliares", () => {
  it("período", () => {
    expect(inicioPeriodo("tudo")).toBeNull();
    expect(inicioPeriodo("30", Date.parse("2026-12-31T00:00:00Z"))).toBe("2026-12-01T00:00:00.000Z");
  });
  it("duração", () => {
    expect(formatarDuracaoHoras(null)).toBe("Sem dados");
    expect(formatarDuracaoHoras(6)).toBe("6 h");
    expect(formatarDuracaoHoras(36)).toBe("1,5 dias");
  });
});
