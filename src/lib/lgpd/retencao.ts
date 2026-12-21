import "server-only";
import { supabaseServico } from "@/lib/supabase/admin";

const LOTE_ARQUIVOS = 100;

export type ResultadoRetencao = { anonimizados: number; arquivosRemovidos: number; falhas: number };

/**
 * Aplica o prazo de guarda (LGPD): anonimiza no banco os candidatos com prazo vencido e
 * apaga do armazenamento os currículos marcados como excluídos (pela rotina ou por pedido de eliminação).
 * Um arquivo que falhar fica para a próxima execução.
 */
export async function aplicarRetencao(): Promise<ResultadoRetencao> {
  const db = supabaseServico();
  const { data: anonimizados, error } = await db.rpc("aplicar_retencao", { p_limite: 500 });
  if (error) throw new Error(`aplicar_retencao: ${error.message}`);

  let arquivosRemovidos = 0;
  let falhas = 0;
  for (let rodada = 0; rodada < 20; rodada++) {
    const { data: pendentes, error: erroLista } = await db
      .from("curriculos")
      .select("id, storage_path")
      .not("excluido_em", "is", null)
      .is("arquivo_removido_em", null)
      .order("excluido_em")
      .limit(LOTE_ARQUIVOS);
    if (erroLista) throw new Error(`listar curriculos: ${erroLista.message}`);
    if (!pendentes?.length) break;

    const { error: erroStorage } = await db.storage.from("curriculos").remove(pendentes.map((c) => c.storage_path));
    if (erroStorage) {
      falhas += pendentes.length;
      console.error(JSON.stringify({ nivel: "erro", evento: "retencao_remover_arquivos_falhou", erro: erroStorage.message }));
      break;
    }
    const { error: erroMarca } = await db
      .from("curriculos")
      .update({ arquivo_removido_em: new Date().toISOString() })
      .in("id", pendentes.map((c) => c.id));
    if (erroMarca) throw new Error(`marcar arquivos removidos: ${erroMarca.message}`);
    arquivosRemovidos += pendentes.length;
    if (pendentes.length < LOTE_ARQUIVOS) break;
  }

  return { anonimizados: Number(anonimizados ?? 0), arquivosRemovidos, falhas };
}
