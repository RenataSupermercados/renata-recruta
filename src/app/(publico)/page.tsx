import Link from "next/link";
import { Briefcase, MapPin, Search } from "lucide-react";
import { Cartao, Vazio } from "@/components/ui/basicos";
import { Entrada, Selecao } from "@/components/ui/campos";
import { Botao, BotaoLink } from "@/components/ui/button";
import { listarVagasPublicas, POR_PAGINA_PUBLICA, unidadesComVagas } from "@/lib/vagas-publicas";
import { TIPOS_CONTRATACAO } from "@/lib/validacao/vaga";

export default async function PaginaVagas({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const unidade = typeof sp.unidade === "string" ? sp.unidade : "";
  const pagina = Math.max(1, Number(sp.pagina) || 1);

  const [{ vagas, total }, unidades] = await Promise.all([
    listarVagasPublicas({ q, unidade, pagina }),
    unidadesComVagas(),
  ]);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA_PUBLICA));
  const link = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (unidade) u.set("unidade", unidade);
    if (p > 1) u.set("pagina", String(p));
    const s = u.toString();
    return s ? `/?${s}` : "/";
  };

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-gradient-to-br from-marinho-800 to-marinho-950 px-6 py-10 text-white sm:px-10">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Faça parte do time Renata</h1>
        <p className="mt-2 max-w-2xl text-marinho-100">
          Consulte as vagas abertas nas nossas unidades e candidate-se em poucos minutos, pelo celular ou computador.
        </p>
        <form className="mt-6 grid gap-3 sm:grid-cols-[1fr_16rem_auto]" role="search" action="/">
          <label className="sr-only" htmlFor="q">
            Buscar por cargo
          </label>
          <Entrada id="q" name="q" defaultValue={q} placeholder="Buscar por cargo (ex.: operador de caixa)" className="h-12 border-0" />
          <label className="sr-only" htmlFor="unidade">
            Unidade
          </label>
          <Selecao id="unidade" name="unidade" defaultValue={unidade} className="h-12 border-0">
            <option value="">Todas as unidades</option>
            {unidades.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nome}
              </option>
            ))}
          </Selecao>
          <Botao type="submit" variante="destaque" tamanho="lg">
            <Search className="size-4" aria-hidden /> Buscar
          </Botao>
        </form>
      </section>

      <section aria-labelledby="titulo-lista">
        <h2 id="titulo-lista" className="mb-4 text-lg font-semibold text-marinho-950">
          {total === 0 ? "Vagas abertas" : `${total} ${total === 1 ? "vaga aberta" : "vagas abertas"}`}
        </h2>
        {vagas.length === 0 ? (
          <Cartao>
            <Vazio
              titulo={q || unidade ? "Nenhuma vaga encontrada com esses filtros." : "No momento não há vagas abertas."}
              descricao="Volte em breve: novas oportunidades são publicadas aqui."
              acao={q || unidade ? <BotaoLink href="/" variante="secundario">Ver todas as vagas</BotaoLink> : undefined}
            />
          </Cartao>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {vagas.map((v) => (
              <li key={v.id}>
                <Link
                  href={`/vagas/${v.slug}`}
                  className="group flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-marinho-300 hover:shadow-md"
                >
                  <span className="text-lg font-semibold text-marinho-900 group-hover:underline">{v.titulo}</span>
                  <span className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
                    <MapPin className="size-4" aria-hidden />
                    {v.unidade} · {v.unidade_cidade}/{v.unidade_uf}
                  </span>
                  <span className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
                    <Briefcase className="size-4" aria-hidden />
                    {TIPOS_CONTRATACAO[v.tipo_contratacao as keyof typeof TIPOS_CONTRATACAO] ?? v.tipo_contratacao}
                    {v.jornada ? ` · ${v.jornada}` : ""}
                  </span>
                  <span className="mt-4 text-sm font-medium text-marinho-700">Ver detalhes e candidatar-se →</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {paginas > 1 && (
          <nav className="mt-6 flex items-center justify-center gap-2" aria-label="Paginação">
            {pagina > 1 && <BotaoLink href={link(pagina - 1)} variante="secundario" tamanho="sm">Anterior</BotaoLink>}
            <span className="text-sm text-slate-600">
              Página {pagina} de {paginas}
            </span>
            {pagina < paginas && <BotaoLink href={link(pagina + 1)} variante="secundario" tamanho="sm">Próxima</BotaoLink>}
          </nav>
        )}
      </section>
    </div>
  );
}
