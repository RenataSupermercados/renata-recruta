/** Gera o trecho de URL da vaga: "Operador de Caixa" → "operador-de-caixa". */
export function gerarSlug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

/** Remove tudo que não é dígito. */
export function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}

/**
 * Normaliza celular brasileiro para E.164 (+55DDD9XXXXXXXX).
 * Retorna null se não for um celular válido (o campo pede telefone com WhatsApp).
 */
export function normalizarCelularBR(valor: string): string | null {
  let d = somenteDigitos(valor);
  if (d.startsWith("55") && (d.length === 13 || d.length === 12)) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length !== 11) return null;
  const ddd = Number(d.slice(0, 2));
  if (ddd < 11 || ddd > 99 || d[2] !== "9") return null;
  return `+55${d}`;
}

export function formatarCelular(e164: string | null | undefined): string {
  if (!e164) return "";
  const d = somenteDigitos(e164).replace(/^55/, "");
  if (d.length !== 11) return e164;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function normalizarEmail(valor: string): string {
  return valor.trim().toLowerCase();
}

const fmtData = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short" });
const fmtDataHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
  timeStyle: "short",
});
const fmtMoeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatarData(valor: string | Date | null | undefined): string {
  if (!valor) return "—";
  // Datas puras (AAAA-MM-DD) não devem sofrer fuso.
  if (typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [a, m, d] = valor.split("-");
    return `${d}/${m}/${a}`;
  }
  return fmtData.format(new Date(valor));
}

export function formatarDataHora(valor: string | Date | null | undefined): string {
  if (!valor) return "—";
  return fmtDataHora.format(new Date(valor));
}

export function formatarMoeda(valor: number | string | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  return fmtMoeda.format(Number(valor));
}

/** Data de hoje em São Paulo (AAAA-MM-DD). */
export function hojeSP(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

/** Instante de N dias atrás, em ISO (para filtros de período). */
export function diasAtrasISO(dias: number): string {
  return new Date(Date.now() - dias * 86_400_000).toISOString();
}
