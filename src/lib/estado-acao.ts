export type EstadoAcao = {
  ok: boolean;
  mensagem?: string;
  erros?: Record<string, string[]>;
  /** Valor de retorno opcional (ex.: id criado). */
  dados?: Record<string, string>;
};

export const ESTADO_INICIAL: EstadoAcao = { ok: false };
