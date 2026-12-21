import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { aplicarRetencao } from "@/lib/lgpd/retencao";

export const maxDuration = 300;

function autorizado(req: NextRequest, segredo: string) {
  const recebido = Buffer.from(req.headers.get("authorization") ?? "");
  const esperado = Buffer.from(`Bearer ${segredo}`);
  return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
}

/**
 * Rotina diária de retenção (LGPD), chamada pelo agendamento da Vercel (vercel.json).
 * A Vercel envia "Authorization: Bearer <CRON_SECRET>" quando a variável CRON_SECRET está configurada.
 */
export async function GET(req: NextRequest) {
  const segredo = process.env.CRON_SECRET?.trim();
  if (!segredo || segredo.length < 32) {
    return NextResponse.json({ ok: false, erro: "CRON_SECRET não configurado (mínimo de 32 caracteres)." }, { status: 503 });
  }
  if (!autorizado(req, segredo)) return NextResponse.json({ ok: false }, { status: 401 });

  try {
    const r = await aplicarRetencao();
    console.info(JSON.stringify({ nivel: "info", evento: "retencao_aplicada", ...r }));
    return NextResponse.json({ ok: true, ...r }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(JSON.stringify({ nivel: "erro", evento: "retencao_falhou", erro: e instanceof Error ? e.message : String(e) }));
    return NextResponse.json({ ok: false, erro: "Falha ao aplicar a retenção. Veja os logs." }, { status: 500 });
  }
}
