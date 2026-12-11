/** Datas puras AAAA-MM-DD, sem fuso: contas feitas em UTC para não "pular" dia. */
function paraData(iso: string): Date {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, (m || 1) - 1, d || 1));
}
function paraIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Dias úteis (segunda a sexta) depois de `inicio` até `fim`, inclusive.
 * O dia de início não conta: aprovar na segunda e fechar na terça = 1 dia útil.
 * Feriados não são descontados.
 */
export function diasUteisEntre(inicio: string | null | undefined, fim: string | null | undefined): number | null {
  if (!inicio || !fim || fim < inicio) return null;
  const d = paraData(inicio);
  const f = paraData(fim);
  let n = 0;
  while (d < f) {
    d.setUTCDate(d.getUTCDate() + 1);
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) n++;
  }
  return n;
}

export function somarDias(iso: string, dias: number): string {
  const d = paraData(iso);
  d.setUTCDate(d.getUTCDate() + dias);
  return paraIso(d);
}

/** 0 = domingo … 6 = sábado. */
export function diaDaSemana(iso: string): number {
  return paraData(iso).getUTCDay();
}

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
/** "ter, 15/12". */
export function formatarDiaCurto(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [, m, d] = iso.split("-");
  return `${SEMANA[diaDaSemana(iso)]}, ${d}/${m}`;
}

/** Código da vaga para conversas do dia a dia: VG-007. */
export function codigoVaga(numero: number): string {
  return `VG-${String(numero).padStart(3, "0")}`;
}

export const STATUS_EM_ANDAMENTO = ["aberta", "em_recrutamento", "em_entrevistas"] as const;

/**
 * Contagem de dias úteis da vaga: da aprovação (ou abertura, se não houver) até a proposta aceita.
 * Sem proposta aceita, conta até hoje enquanto a vaga está em andamento.
 */
export function diasUteisDaVaga(
  v: { status: string; data_abertura: string; data_aprovacao?: string | null; data_fechamento?: string | null },
  hoje: string,
): { dias: number; fechada: boolean } | null {
  const inicio = v.data_aprovacao || v.data_abertura;
  if (v.data_fechamento) {
    const dias = diasUteisEntre(inicio, v.data_fechamento);
    return dias === null ? null : { dias, fechada: true };
  }
  if (!(STATUS_EM_ANDAMENTO as readonly string[]).includes(v.status)) return null;
  const dias = diasUteisEntre(inicio, hoje);
  return dias === null ? null : { dias, fechada: false };
}
