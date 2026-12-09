import "server-only";
import { supabasePublico } from "@/lib/supabase/publico";

export const POR_PAGINA_PUBLICA = 12;

export type VagaPublica = {
  id: string;
  slug: string;
  titulo: string;
  quantidade: number;
  data_abertura: string;
  data_encerramento: string | null;
  tipo_contratacao: string;
  jornada: string | null;
  horario: string | null;
  escala: string | null;
  salario: number | null;
  beneficios: string | null;
  requisitos_obrigatorios: string | null;
  requisitos_desejaveis: string | null;
  experiencia: string | null;
  escolaridade: string | null;
  conhecimentos: string | null;
  atividades: string | null;
  descricao: string | null;
  publicada_em: string | null;
  cargo: string;
  departamento: string | null;
  unidade_id: string;
  unidade: string;
  unidade_cidade: string;
  unidade_uf: string;
  unidade_bairro: string | null;
};

/** Escapa curingas do ILIKE para a busca do candidato. */
function escaparBusca(q: string) {
  return q.replace(/[\\%_,()]/g, (c) => `\\${c}`);
}

export async function listarVagasPublicas({ q, unidade, pagina }: { q?: string; unidade?: string; pagina: number }) {
  const db = supabasePublico();
  let consulta = db
    .from("vagas_publicas")
    .select("*", { count: "exact" })
    .order("publicada_em", { ascending: false })
    .range((pagina - 1) * POR_PAGINA_PUBLICA, pagina * POR_PAGINA_PUBLICA - 1);
  if (q) {
    const termo = escaparBusca(q.slice(0, 60));
    consulta = consulta.or(`titulo.ilike.%${termo}%,cargo.ilike.%${termo}%`);
  }
  if (unidade && /^[0-9a-f-]{36}$/.test(unidade)) consulta = consulta.eq("unidade_id", unidade);
  const { data, count, error } = await consulta;
  if (error) throw new Error(`Falha ao listar vagas: ${error.message}`);
  return { vagas: (data ?? []) as VagaPublica[], total: count ?? 0 };
}

export async function unidadesComVagas() {
  const db = supabasePublico();
  const { data, error } = await db.from("vagas_publicas").select("unidade_id, unidade, unidade_cidade");
  if (error) throw new Error(`Falha ao listar unidades: ${error.message}`);
  const mapa = new Map<string, string>();
  for (const v of data ?? []) mapa.set(v.unidade_id, `${v.unidade} (${v.unidade_cidade})`);
  return [...mapa.entries()].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome));
}

export async function obterVagaPublica(slug: string): Promise<VagaPublica | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const { data, error } = await supabasePublico().from("vagas_publicas").select("*").eq("slug", slug).maybeSingle();
  if (error) throw new Error(`Falha ao carregar vaga: ${error.message}`);
  return data as VagaPublica | null;
}
