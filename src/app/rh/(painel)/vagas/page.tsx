import Link from "next/link";
import { Plus } from "lucide-react";
import { Aviso, Cartao, CabecalhoPagina, Tabela, Td, Th, Vazio } from "@/components/ui/basicos";
import { Botao, BotaoLink } from "@/components/ui/button";
import { Entrada, Selecao } from "@/components/ui/campos";
import { SeloStatusVaga } from "@/components/rh/selo-status-vaga";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { formatarData, hojeSP } from "@/lib/texto";
import { STATUS_VAGA, type StatusVaga } from "@/lib/validacao/vaga";

export const metadata = { title: "Vagas" };
const POR_PAGINA = 25;

export default async function PaginaVagas({ searchParams }: PageProps<"/rh/vagas">) {
  const sessao = await exigirPermissaoPagina("vagas.ver");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const status = typeof sp.status === "string" && sp.status in STATUS_VAGA ? (sp.status as StatusVaga) : "";
  const unidade = typeof sp.unidade === "string" && /^[0-9a-f-]{36}$/.test(sp.unidade) ? sp.unidade : "";
  const ordem = sp.ordem === "titulo" ? "titulo" : sp.ordem === "encerramento" ? "data_encerramento" : "criado_em";
  const pagina = Math.max(1, Number(sp.pagina) || 1);

  const db = await supabaseServidor();
  let consulta = db
    .from("vagas")
    .select("id, numero, slug, titulo, status, quantidade, data_abertura, data_encerramento, unidades(nome), recrutador:usuarios!vagas_recrutador_id_fkey(nome), candidaturas(count)", { count: "exact" })
    .order(ordem, { ascending: ordem === "titulo", nullsFirst: false })
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
  if (q) consulta = consulta.ilike("titulo", `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  if (status) consulta = consulta.eq("status", status);
  if (unidade) consulta = consulta.eq("unidade_id", unidade);

  const [{ data: vagas, count, error }, { data: unidades }] = await Promise.all([
    consulta,
    db.from("unidades").select("id, nome").order("nome"),
  ]);
  if (error) throw new Error(error.message);
  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const hoje = hojeSP();
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (status) u.set("status", status);
    if (unidade) u.set("unidade", unidade);
    if (sp.ordem) u.set("ordem", String(sp.ordem));
    u.set("pagina", String(p));
    return `?${u}`;
  };

  return (
    <>
      <CabecalhoPagina
        titulo="Vagas"
        descricao={`${total} ${total === 1 ? "vaga" : "vagas"} encontradas.`}
        acoes={
          sessao.permissoes.has("vagas.gerenciar") ? (
            <BotaoLink href="/rh/vagas/nova">
              <Plus className="size-4" /> Nova vaga
            </BotaoLink>
          ) : undefined
        }
      />
      {sp.excluida && (
        <div className="mb-6">
          <Aviso tipo="sucesso">Vaga excluída. A exclusão ficou registrada na auditoria.</Aviso>
        </div>
      )}
      <Cartao>
        <form className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-[1fr_12rem_12rem_12rem_auto]">
          <Entrada name="q" defaultValue={q} placeholder="Buscar pelo título" aria-label="Buscar pelo título" />
          <Selecao name="status" defaultValue={status} aria-label="Status">
            <option value="">Todos os status</option>
            {Object.entries(STATUS_VAGA).map(([k, r]) => (
              <option key={k} value={k}>
                {r}
              </option>
            ))}
          </Selecao>
          <Selecao name="unidade" defaultValue={unidade} aria-label="Unidade">
            <option value="">Todas as unidades</option>
            {(unidades ?? []).map((u) => (
              <option key={u.id} value={u.id}>
                {u.nome}
              </option>
            ))}
          </Selecao>
          <Selecao name="ordem" defaultValue={String(sp.ordem ?? "")} aria-label="Ordenar">
            <option value="">Mais recentes</option>
            <option value="titulo">Título (A–Z)</option>
            <option value="encerramento">Prazo de encerramento</option>
          </Selecao>
          <Botao type="submit" variante="secundario">
            Filtrar
          </Botao>
        </form>
        {!vagas?.length ? (
          <Vazio titulo="Nenhuma vaga encontrada" descricao={q || status || unidade ? "Ajuste os filtros." : "Crie a primeira vaga para começar a receber candidaturas."} />
        ) : (
          <Tabela>
            <thead>
              <tr>
                <Th>Vaga</Th>
                <Th>Unidade</Th>
                <Th>Status</Th>
                <Th className="text-right">Candidaturas</Th>
                <Th>Abertura</Th>
                <Th>Prazo</Th>
                <Th>Recrutador</Th>
              </tr>
            </thead>
            <tbody>
              {vagas.map((v) => {
                const atrasada = v.data_encerramento && v.data_encerramento < hoje && ["aberta", "em_recrutamento", "em_entrevistas"].includes(v.status);
                return (
                  <tr key={v.id} className="hover:bg-slate-50">
                    <Td>
                      <Link href={`/rh/vagas/${v.id}`} className="font-medium text-marca-800 hover:underline">
                        {v.titulo}
                      </Link>
                      <p className="text-xs text-slate-500">
                        #{v.numero} · {v.quantidade} {v.quantidade === 1 ? "posição" : "posições"}
                      </p>
                    </Td>
                    <Td>{(v.unidades as unknown as { nome: string })?.nome}</Td>
                    <Td>
                      <SeloStatusVaga status={v.status as StatusVaga} />
                    </Td>
                    <Td className="text-right tabular-nums">{(v.candidaturas as unknown as { count: number }[])[0]?.count ?? 0}</Td>
                    <Td>{formatarData(v.data_abertura)}</Td>
                    <Td className={atrasada ? "font-medium text-rose-600" : undefined}>
                      {formatarData(v.data_encerramento)}
                      {atrasada && <span className="block text-xs">Prazo vencido</span>}
                    </Td>
                    <Td>{(v.recrutador as unknown as { nome: string } | null)?.nome ?? "—"}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Tabela>
        )}
        {paginas > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm">
            <span className="text-slate-600">
              Página {pagina} de {paginas}
            </span>
            <div className="flex gap-2">
              {pagina > 1 && <BotaoLink href={qs(pagina - 1)} variante="secundario" tamanho="sm">Anterior</BotaoLink>}
              {pagina < paginas && <BotaoLink href={qs(pagina + 1)} variante="secundario" tamanho="sm">Próxima</BotaoLink>}
            </div>
          </div>
        )}
      </Cartao>
    </>
  );
}
