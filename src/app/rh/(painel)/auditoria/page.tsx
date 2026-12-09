import { Cartao, CabecalhoPagina, Tabela, Td, Th, Vazio } from "@/components/ui/basicos";
import { Botao, BotaoLink } from "@/components/ui/button";
import { Selecao } from "@/components/ui/campos";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { formatarDataHora } from "@/lib/texto";

export const metadata = { title: "Auditoria" };
const POR_PAGINA = 50;
const ENTIDADES = ["vagas", "candidaturas", "candidatos", "usuarios", "unidades", "departamentos", "cargos", "etapas_funil", "configuracoes", "solicitacoes_titular"];

export default async function Auditoria({ searchParams }: PageProps<"/rh/auditoria">) {
  await exigirPermissaoPagina("auditoria.ver");
  const sp = await searchParams;
  const entidade = typeof sp.entidade === "string" && ENTIDADES.includes(sp.entidade) ? sp.entidade : "";
  const pagina = Math.max(1, Number(sp.pagina) || 1);
  const db = await supabaseServidor();
  let q = db
    .from("logs_auditoria")
    .select("id, acao, entidade, entidade_id, detalhes, criado_em, usuarios(nome)", { count: "exact" })
    .order("criado_em", { ascending: false })
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
  if (entidade) q = q.eq("entidade", entidade);
  const { data, count } = await q;
  const paginas = Math.max(1, Math.ceil((count ?? 0) / POR_PAGINA));
  const link = (p: number) => `?${new URLSearchParams({ ...(entidade ? { entidade } : {}), pagina: String(p) })}`;

  return (
    <>
      <CabecalhoPagina titulo="Auditoria" descricao="Quem criou, alterou, visualizou ou exportou informações relevantes. Os registros não podem ser alterados." />
      <Cartao>
        <form className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
          <Selecao name="entidade" defaultValue={entidade} className="w-60" aria-label="Filtrar por área">
            <option value="">Todas as áreas</option>
            {ENTIDADES.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </Selecao>
          <Botao type="submit" variante="secundario">
            Filtrar
          </Botao>
        </form>
        {!data?.length ? (
          <Vazio titulo="Nenhum registro." />
        ) : (
          <Tabela>
            <thead>
              <tr>
                <Th>Quando</Th>
                <Th>Quem</Th>
                <Th>Ação</Th>
                <Th>Área</Th>
                <Th>Detalhes</Th>
              </tr>
            </thead>
            <tbody>
              {data.map((l) => (
                <tr key={l.id}>
                  <Td className="whitespace-nowrap">{formatarDataHora(l.criado_em)}</Td>
                  <Td>{(l.usuarios as unknown as { nome: string } | null)?.nome ?? "Sistema / portal público"}</Td>
                  <Td>{l.acao}</Td>
                  <Td>
                    {l.entidade}
                    <span className="block font-mono text-[11px] text-slate-400">{l.entidade_id}</span>
                  </Td>
                  <Td className="max-w-md font-mono text-xs text-slate-600">{JSON.stringify(l.detalhes)}</Td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        )}
        {paginas > 1 && (
          <div className="flex justify-between border-t border-slate-100 px-4 py-3 text-sm">
            <span>
              Página {pagina} de {paginas}
            </span>
            <div className="flex gap-2">
              {pagina > 1 && <BotaoLink href={link(pagina - 1)} variante="secundario" tamanho="sm">Anterior</BotaoLink>}
              {pagina < paginas && <BotaoLink href={link(pagina + 1)} variante="secundario" tamanho="sm">Próxima</BotaoLink>}
            </div>
          </div>
        )}
      </Cartao>
    </>
  );
}
