import Link from "next/link";
import { Cartao, CartaoCabecalho, CabecalhoPagina, Tabela, Td, Th, Vazio } from "@/components/ui/basicos";
import { SeloStatusVaga } from "@/components/rh/selo-status-vaga";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import {
  PERIODOS,
  calcularIndicadores,
  formatarDuracaoHoras,
  formatarNumero,
  inicioPeriodo,
  type CandidaturaIndicador,
  type Periodo,
  type VagaIndicador,
} from "@/lib/indicadores";
import { supabaseServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/cn";
import { STATUS_VAGA } from "@/lib/validacao/vaga";

export const metadata = { title: "Indicadores de R&S" };

const LOTE = 1000;

/** Relações vindas do Supabase podem chegar como objeto ou lista de um item. */
const um = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? (x[0] ?? null) : (x ?? null));

/** Lê todas as linhas em lotes (o Supabase devolve no máximo 1.000 por consulta). */
async function lerTudo<T>(consulta: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const linhas: T[] = [];
  for (let de = 0; ; de += LOTE) {
    const { data, error } = await consulta(de, de + LOTE - 1);
    if (error) throw new Error(error.message);
    linhas.push(...(data ?? []));
    if (!data || data.length < LOTE) return linhas;
  }
}

function Numero({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return (
    <Cartao className="h-full p-5">
      <p className="text-sm text-slate-500">{rotulo}</p>
      <p className={cn("mt-1 font-semibold tabular-nums text-marca-950", valor === "Sem dados" ? "text-lg text-slate-400" : "text-3xl")}>{valor}</p>
      {detalhe && <p className="mt-1 text-xs text-slate-500">{detalhe}</p>}
    </Cartao>
  );
}

function Barras({ itens, vazio }: { itens: { rotulo: React.ReactNode; chave: string; total: number }[]; vazio: string }) {
  if (itens.length === 0) return <Vazio titulo={vazio} />;
  const maior = Math.max(...itens.map((i) => i.total));
  const soma = itens.reduce((s, i) => s + i.total, 0);
  return (
    <ul className="space-y-3 px-5 py-4">
      {itens.map((i) => (
        <li key={i.chave}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="text-slate-700">{i.rotulo}</span>
            <span className="shrink-0 tabular-nums text-slate-900">
              <strong>{i.total}</strong> <span className="text-xs text-slate-500">({formatarNumero((i.total / soma) * 100)}%)</span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-100" aria-hidden>
            <div className="h-2 rounded-full bg-marca-600" style={{ width: `${Math.max(2, (i.total / maior) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default async function PaginaIndicadores({ searchParams }: PageProps<"/rh/indicadores">) {
  await exigirPermissaoPagina("relatorios.ver");
  const sp = await searchParams;
  const periodo: Periodo = typeof sp.periodo === "string" && sp.periodo in PERIODOS ? (sp.periodo as Periodo) : "90";
  const inicio = inicioPeriodo(periodo);
  const db = await supabaseServidor();

  const [vagasBrutas, candBrutas] = await Promise.all([
    lerTudo((de, ate) =>
      db.from("vagas").select("id, titulo, status, quantidade, data_abertura, publicada_em, preenchida_em, unidades(nome)").order("id").range(de, ate),
    ),
    lerTudo((de, ate) => {
      let q = db.from("candidaturas").select("id, vaga_id, origem, recebida_em, primeira_analise_em, etapas_funil(nome, tipo, ordem)").order("id").range(de, ate);
      if (inicio) q = q.gte("recebida_em", inicio);
      return q;
    }),
  ]);

  const vagas: VagaIndicador[] = vagasBrutas.map((v) => ({ ...v, unidade: um(v.unidades)?.nome ?? null }));
  const candidaturas: CandidaturaIndicador[] = candBrutas.map((c) => ({ ...c, etapa: um(c.etapas_funil) }));
  const ind = calcularIndicadores(vagas, candidaturas, inicio);
  const nomePeriodo = PERIODOS[periodo].toLowerCase();

  return (
    <>
      <CabecalhoPagina
        titulo="Indicadores de Recrutamento e Seleção"
        descricao="Números calculados na hora, a partir das vagas e candidaturas registradas no sistema. Você vê apenas as vagas que tem permissão para acompanhar."
      />

      <nav className="mb-6 flex flex-wrap gap-2" aria-label="Período">
        {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
          <Link
            key={p}
            href={`?periodo=${p}`}
            aria-current={p === periodo ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-1.5 text-sm ring-1 ring-inset",
              p === periodo ? "bg-marca-700 text-white ring-marca-700" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50",
            )}
          >
            {PERIODOS[p]}
          </Link>
        ))}
      </nav>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Numero rotulo="Vagas abertas agora" valor={formatarNumero(ind.vagasAbertas)} detalhe={`${ind.posicoesAbertas} ${ind.posicoesAbertas === 1 ? "posição" : "posições"} a preencher`} />
        <Numero rotulo="Candidaturas recebidas" valor={formatarNumero(ind.candidaturas)} detalhe={nomePeriodo} />
        <Numero rotulo="Média de candidaturas por vaga" valor={formatarNumero(ind.mediaPorVaga, 1)} detalhe="entre as vagas que receberam candidaturas no período" />
        <Numero rotulo="Vagas preenchidas" valor={formatarNumero(ind.vagasPreenchidas)} detalhe={nomePeriodo} />
        <Numero
          rotulo="Tempo médio para preencher a vaga"
          valor={ind.mediaDiasParaPreencher === null ? "Sem dados" : `${formatarNumero(ind.mediaDiasParaPreencher, 1)} dias`}
          detalhe="da publicação até a vaga ser marcada como preenchida"
        />
        <Numero rotulo="Tempo médio até a primeira análise" valor={formatarDuracaoHoras(ind.mediaHorasAteAnalise)} detalhe="começa a ser registrado com a triagem (Fase 2)" />
        <Numero rotulo="Contratações" valor={formatarNumero(ind.contratacoes)} detalhe="candidaturas do período na etapa Contratado" />
        <Numero
          rotulo="Taxa de contratação"
          valor={ind.taxaContratacao === null ? "Sem dados" : `${formatarNumero(ind.taxaContratacao * 100, 1)}%`}
          detalhe="contratações ÷ candidaturas do período"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Cartao>
          <CartaoCabecalho titulo="Funil do processo seletivo" descricao="Em que etapa estão hoje as candidaturas recebidas no período." />
          <Barras itens={ind.porEtapa.map((e) => ({ chave: e.rotulo, rotulo: e.rotulo, total: e.total }))} vazio="Nenhuma candidatura no período." />
        </Cartao>
        <Cartao>
          <CartaoCabecalho titulo="Candidaturas por unidade" />
          <Barras itens={ind.porUnidade.map((u) => ({ chave: u.rotulo, rotulo: u.rotulo, total: u.total }))} vazio="Nenhuma candidatura no período." />
        </Cartao>
        <Cartao>
          <CartaoCabecalho titulo="De onde vêm os candidatos" />
          <Barras itens={ind.porOrigem.map((o) => ({ chave: o.rotulo, rotulo: o.rotulo, total: o.total }))} vazio="Nenhuma candidatura no período." />
        </Cartao>
        <Cartao>
          <CartaoCabecalho titulo="Vagas por situação" descricao="Todas as vagas cadastradas, independente do período." />
          <Barras itens={ind.porStatus.map((s) => ({ chave: s.rotulo, rotulo: STATUS_VAGA[s.rotulo], total: s.total }))} vazio="Nenhuma vaga cadastrada." />
        </Cartao>
      </div>

      <Cartao className="mt-6">
        <CartaoCabecalho titulo="Candidaturas por vaga" descricao={`Vagas que mais receberam candidaturas (${nomePeriodo}).`} />
        {ind.porVaga.length === 0 ? (
          <Vazio titulo="Nenhuma candidatura no período." />
        ) : (
          <Tabela>
            <thead>
              <tr>
                <Th>Vaga</Th>
                <Th>Unidade</Th>
                <Th>Situação</Th>
                <Th className="text-right">Candidaturas</Th>
              </tr>
            </thead>
            <tbody>
              {ind.porVaga.slice(0, 15).map((l) => (
                <tr key={l.vagaId}>
                  <Td>
                    <Link href={`/rh/vagas/${l.vagaId}`} className="font-medium text-marca-800 hover:underline">
                      {l.vaga?.titulo ?? "Vaga"}
                    </Link>
                  </Td>
                  <Td>{l.vaga?.unidade ?? "—"}</Td>
                  <Td>{l.vaga && <SeloStatusVaga status={l.vaga.status} />}</Td>
                  <Td className="text-right tabular-nums">{l.total}</Td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        )}
      </Cartao>
    </>
  );
}
