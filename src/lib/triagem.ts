/**
 * Ficha de avaliação da seleção (regras do kit de seleção enviado pelo RH).
 * Notas de 1 a 4: 1 insuficiente · 2 abaixo · 3 adequado · 4 acima do esperado.
 * A sugestão é só apoio: quem decide é o RH, registrando o motivo.
 */
export type ChaveNota = "A" | "B" | "C" | "D" | "P";
export const CHAVES_NOTA: ChaveNota[] = ["A", "B", "C", "D", "P"];

type Competencias = { A: string; B: string; C: string; D: string; criticas: ChaveNota[] };

const CAIXA: Competencias = {
  A: "Atenção e precisão",
  B: "Responsabilidade com valores e regras",
  C: "Atendimento sob pressão",
  D: "Compromisso",
  criticas: ["A", "B"],
};
const REPOSICAO: Competencias = {
  A: "Organização e atenção ao produto",
  B: "Disposição e ritmo",
  C: "Atendimento no corredor e no caixa",
  D: "Compromisso",
  criticas: ["D"],
};
const GERAL: Competencias = {
  A: "Competência técnica do cargo",
  B: "Responsabilidade",
  C: "Atendimento",
  D: "Compromisso",
  criticas: [],
};

export function competenciasDoCargo(cargo: string | null | undefined): Competencias {
  const c = (cargo ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  if (/^operador.*caixa/.test(c)) return CAIXA;
  if (/^(repositor|empacotador)/.test(c)) return REPOSICAO;
  return GERAL;
}

export function rotuloNota(k: ChaveNota, comp: Competencias): string {
  return k === "P" ? "Prova prática" : `${k}. ${comp[k]}`;
}

export type Sugestao = "Aprovado" | "Banco de talentos" | "Não aprovado";

/** Só sugere com as 5 notas preenchidas. */
export function sugestaoFicha(notas: Partial<Record<ChaveNota, number>>, comp: Competencias): { media: number; menor: number; sugestao: Sugestao } | null {
  const vals = CHAVES_NOTA.map((k) => Number(notas[k]));
  if (vals.some((v) => !(v >= 1 && v <= 4))) return null;
  const media = vals.reduce((a, b) => a + b, 0) / vals.length;
  const menor = Math.min(...vals);
  const criticasOk = comp.criticas.every((k) => Number(notas[k]) >= 3);
  const sugestao: Sugestao = menor <= 1 || media < 2.5 || !criticasOk ? "Não aprovado" : media >= 3 ? "Aprovado" : "Banco de talentos";
  return { media, menor, sugestao };
}

export function formatarMedia(v: number): string {
  return v.toFixed(1).replace(".", ",");
}
