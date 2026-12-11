import Link from "next/link";
import { Plus } from "lucide-react";
import { Cartao, CabecalhoPagina, Vazio } from "@/components/ui/basicos";
import { FaixaNumeros } from "@/components/rh/faixa-numeros";
import { Botao, BotaoLink } from "@/components/ui/button";
import { Entrada, Selecao } from "@/components/ui/campos";
import { SeloStatusVaga } from "@/components/rh/selo-status-vaga";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { codigoVaga, diasUteisDaVaga, formatarDiaCurto, STATUS_EM_ANDAMENTO } from "@/lib/dias-uteis";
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
    .select("id, numero, slug, titulo, status, quantidade, motivo, data_abertura, data_aprovacao, data_integracao, data_encerramento, data_fechamento, unidades(nome), departamentos(nome), recrutador:usuarios!vagas_recrutador_id_fkey(nome), candidaturas(count)", { count: "exact" })
    .order(ordem, { ascending: ordem === "titulo", nullsFirst: false })
    .range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
  if (q) consulta = consulta.ilike("titulo", `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  if (status) consulta = consulta.eq("status", status);
  if (unidade) consulta = consulta.eq("unidade_id", unidade);

  const [{ data: vagas, count, error }, { data: unidades }, { data: metaCfg }] = await Promise.all([
    consulta,
    db.from("unidades").select("id, nome").order("nome"),
    db.rpc("config_int", { p_chave: "vagas.meta_dias_uteis", p_padrao: 10 }),
  ]);
  const meta = typeof metaCfg === "number" ? metaCfg : 10;
  const podeGerenciar = sessao.permissoes.has("vagas.gerenciar");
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
      <FaixaNumeros sessao={sessao} />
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
            <option value="encerramento">Inscrições até</option>
          </Selecao>
          <Botao type="submit" variante="secundario">
            Filtrar
          </Botao>
        </form>
        {!vagas?.length ? (
          <Vazio titulo="Nenhuma vaga encontrada" descricao={q || status || unidade ? "Ajuste os filtros." : "Crie a primeira vaga para começar a receber candidaturas."} />
        ) : (
          <div className="grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
            {vagas.map((v) => {
              const contagem = diasUteisDaVaga(v, hoje);
              const acimaMeta = contagem && !contagem.fechada && contagem.dias > meta;
              const prazoVencido = v.data_encerramento && v.data_encerramento < hoje && (STATUS_EM_ANDAMENTO as readonly string[]).includes(v.status);
              const candidaturas = (v.candidaturas as unknown as { count: number }[])[0]?.count ?? 0;
              const detalhes = [
                codigoVaga(v.numero),
                (v.unidades as unknown as { nome: string } | null)?.nome,
                (v.departamentos as unknown as { nome: string } | null)?.nome,
                `${v.quantidade} ${v.quantidade === 1 ? "vaga" : "vagas"}`,
                v.motivo,
              ].filter(Boolean);
              return (
                <article key={v.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-lg font-bold leading-tight text-marca-950">
                      <Link href={`/rh/vagas/${v.id}`} className="hover:underline">
                        {v.titulo}
                      </Link>
                    </h2>
                    <SeloStatusVaga status={v.status as StatusVaga} />
                  </div>
                  <p className="mt-1 text-sm text-slate-500">{detalhes.join(" · ")}</p>
                  <p className="mt-2 text-sm text-slate-700">
                    Abertura <b>{formatarDiaCurto(v.data_abertura)}</b>
                    {v.data_integracao && (
                      <>
                        {" "}
                        → integração <b>{formatarDiaCurto(v.data_integracao)}</b>
                      </>
                    )}
                  </p>
                  {contagem && (
                    <p className={acimaMeta ? "text-sm font-semibold text-destaque-600" : "text-sm text-slate-500"}>
                      {contagem.fechada
                        ? `Fechada em ${contagem.dias} ${contagem.dias === 1 ? "dia útil" : "dias úteis"}`
                        : `${contagem.dias} ${contagem.dias === 1 ? "dia útil" : "dias úteis"} em aberto${acimaMeta ? ` — acima da meta de ${meta}` : ""}`}
                    </p>
                  )}
                  {prazoVencido && <p className="text-sm font-medium text-rose-600">Inscrições venceram em {formatarData(v.data_encerramento)}</p>}
                  <p className="mt-1 text-sm text-slate-500">
                    {candidaturas} {candidaturas === 1 ? "candidatura" : "candidaturas"}
                    {(v.recrutador as unknown as { nome: string } | null)?.nome && ` · ${(v.recrutador as unknown as { nome: string }).nome}`}
                  </p>
                  <div className="mt-auto flex gap-2 pt-3">
                    <BotaoLink href={`/rh/vagas/${v.id}`} tamanho="sm">
                      Ver vaga
                    </BotaoLink>
                    {podeGerenciar && !["preenchida", "cancelada", "encerrada"].includes(v.status) && (
                      <BotaoLink href={`/rh/vagas/${v.id}/editar`} variante="secundario" tamanho="sm">
                        Editar
                      </BotaoLink>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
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
