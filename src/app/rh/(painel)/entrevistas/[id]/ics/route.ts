import { NextResponse, type NextRequest } from "next/server";
import { lerSessao } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { gerarIcs } from "@/lib/entrevistas";

/** Arquivo .ics da entrevista para Outlook, Google Agenda ou celular. Leitura pelo RLS. */
export async function GET(req: NextRequest, { params }: RouteContext<"/rh/entrevistas/[id]/ics">) {
  const { id } = await params;
  const r = await lerSessao();
  if (r.status !== "ok" || r.sessao.precisaMfa || !r.sessao.permissoes.has("candidatos.ver")) {
    return NextResponse.redirect(new URL("/rh/sem-permissao", req.url));
  }
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Não encontrado", { status: 404 });
  const veNome = r.sessao.permissoes.has("candidatos.dados_pessoais");
  const db = await supabaseServidor();
  const [{ data: e }, { data: end }] = await Promise.all([
    db
      .from("entrevistas")
      .select(`id, inicio, fim, local, candidaturas(dados_formulario, vagas(titulo)${veNome ? ", candidatos(nome)" : ""})`)
      .eq("id", id)
      .maybeSingle(),
    db.from("configuracoes").select("valor").eq("chave", "entrevista.endereco").maybeSingle(),
  ]);
  if (!e) return new NextResponse("Entrevista não encontrada.", { status: 404 });
  const ca = e.candidaturas as unknown as { dados_formulario: Record<string, string> | null; vagas: { titulo: string } | null; candidatos?: { nome: string } | null } | null;
  const nome = ca?.candidatos?.nome ?? ca?.dados_formulario?.nome ?? "Candidato";
  const ics = gerarIcs({
    uid: e.id,
    titulo: `Entrevista: ${nome} (${ca?.vagas?.titulo ?? "vaga"})`,
    inicio: e.inicio,
    fim: e.fim,
    local: e.local ?? (typeof end?.valor === "string" ? end.valor : null),
    detalhes: "Renata Supermercados · Recrutamento e Seleção",
  });
  return new NextResponse(ics, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="entrevista-${e.id.slice(0, 8)}.ics"`, "Cache-Control": "no-store" },
  });
}
