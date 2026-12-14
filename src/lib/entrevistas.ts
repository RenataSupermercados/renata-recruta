/** Utilidades de entrevista: datas no fuso de Brasília, link do Google Agenda e arquivo .ics. */

export const FUSO = "America/Sao_Paulo";

export const MODALIDADES = { presencial: "Presencial", online: "Online", telefone: "Por telefone" } as const;
export type Modalidade = keyof typeof MODALIDADES;

export const STATUS_ENTREVISTA = {
  agendada: { rotulo: "Agendada", cor: "amber" },
  confirmada: { rotulo: "Confirmada", cor: "blue" },
  realizada: { rotulo: "Realizada", cor: "emerald" },
  faltou: { rotulo: "Não compareceu", cor: "rose" },
  cancelada: { rotulo: "Cancelada", cor: "zinc" },
  remarcada: { rotulo: "Remarcada", cor: "zinc" },
} as const;
export type StatusEntrevista = keyof typeof STATUS_ENTREVISTA;

const fmtData = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "long", day: "2-digit", month: "2-digit" });
const fmtHora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });
const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" });

/** "segunda-feira, 15/12" */
export function dataPorExtenso(iso: string | Date): string {
  return fmtData.format(new Date(iso));
}
/** "08:30" */
export function hora(iso: string | Date): string {
  return fmtHora.format(new Date(iso));
}
/** "2026-12-15" no fuso de Brasília (para agrupar por dia). */
export function diaLocal(iso: string | Date): string {
  return fmtDia.format(new Date(iso));
}

/** Converte data (AAAA-MM-DD) e hora (HH:MM) de Brasília para ISO UTC. Brasil sem horário de verão: UTC-3. */
export function deBrasilia(data: string, horaMin: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !/^\d{2}:\d{2}$/.test(horaMin)) return null;
  const d = new Date(`${data}T${horaMin}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function utcCompacto(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

export type EventoAgenda = { titulo: string; inicio: string; fim: string; local?: string | null; detalhes?: string | null };

/** Link que abre o Google Agenda com o evento preenchido (não precisa de credenciais). */
export function linkGoogleAgenda(e: EventoAgenda): string {
  const p = new URLSearchParams({ action: "TEMPLATE", text: e.titulo, dates: `${utcCompacto(e.inicio)}/${utcCompacto(e.fim)}`, ctz: FUSO });
  if (e.local) p.set("location", e.local);
  if (e.detalhes) p.set("details", e.detalhes);
  return `https://calendar.google.com/calendar/render?${p}`;
}

function escaparIcs(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Arquivo .ics (Google Agenda, Outlook, celular). */
export function gerarIcs(e: EventoAgenda & { uid: string }): string {
  const linhas = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Renata Supermercados//Recrutamento//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${e.uid}@renata-recruta`,
    `DTSTAMP:${utcCompacto(new Date().toISOString())}`,
    `DTSTART:${utcCompacto(e.inicio)}`,
    `DTEND:${utcCompacto(e.fim)}`,
    `SUMMARY:${escaparIcs(e.titulo)}`,
    ...(e.local ? [`LOCATION:${escaparIcs(e.local)}`] : []),
    ...(e.detalhes ? [`DESCRIPTION:${escaparIcs(e.detalhes)}`] : []),
    "BEGIN:VALARM",
    "TRIGGER:-PT1H",
    "ACTION:DISPLAY",
    "DESCRIPTION:Entrevista em 1 hora",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return linhas.join("\r\n") + "\r\n";
}

/** Troca {nome}, {cargo} etc. na mensagem de WhatsApp. */
export function preencherMensagem(modelo: string, dados: Record<string, string>): string {
  return modelo.replace(/\{(\w+)\}/g, (_, k: string) => dados[k] ?? "");
}

export function linkWhatsApp(telefone: string, texto: string): string | null {
  const t = telefone.replace(/\D/g, "");
  if (t.length < 10) return null;
  return `https://wa.me/${t.length <= 11 ? `55${t}` : t}?text=${encodeURIComponent(texto)}`;
}
