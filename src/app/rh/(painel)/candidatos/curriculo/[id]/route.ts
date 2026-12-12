import { NextResponse, type NextRequest } from "next/server";
import { lerSessao } from "@/lib/auth/dal";
import { supabaseServico } from "@/lib/supabase/admin";
import { supabaseServidor } from "@/lib/supabase/server";

/**
 * Abre o currículo original por um link temporário (60 s).
 * A leitura do registro passa pelo RLS (exige curriculos.ver e acesso à vaga); só depois o link é assinado.
 */
export async function GET(req: NextRequest, { params }: RouteContext<"/rh/candidatos/curriculo/[id]">) {
  const { id } = await params;
  const r = await lerSessao();
  if (r.status !== "ok" || r.sessao.precisaMfa || !r.sessao.permissoes.has("curriculos.ver")) {
    return NextResponse.redirect(new URL("/rh/sem-permissao", req.url));
  }
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Não encontrado", { status: 404 });
  const db = await supabaseServidor();
  const { data: cv } = await db.from("curriculos").select("id, storage_path, nome_arquivo, excluido_em").eq("id", id).maybeSingle();
  if (!cv || cv.excluido_em) return new NextResponse("Currículo não encontrado ou já excluído.", { status: 404 });
  const { data, error } = await supabaseServico().storage.from("curriculos").createSignedUrl(cv.storage_path, 60, { download: cv.nome_arquivo });
  if (error || !data) return new NextResponse("Não foi possível abrir o currículo.", { status: 502 });
  await db.rpc("registrar_auditoria", { p_acao: "abrir_curriculo", p_entidade: "curriculos", p_entidade_id: cv.id, p_detalhes: {} });
  return NextResponse.redirect(data.signedUrl);
}
