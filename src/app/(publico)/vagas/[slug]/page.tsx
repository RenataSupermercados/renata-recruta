import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, Briefcase, CalendarDays, Clock, MapPin, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { BotaoLink } from "@/components/ui/button";
import { Cartao } from "@/components/ui/basicos";
import { obterVagaPublica } from "@/lib/vagas-publicas";
import { formatarData, formatarMoeda } from "@/lib/texto";
import { TIPOS_CONTRATACAO } from "@/lib/validacao/vaga";

export async function generateMetadata({ params }: PageProps<"/vagas/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const vaga = await obterVagaPublica(slug);
  if (!vaga) return { title: "Vaga não encontrada" };
  const descricao = `${vaga.unidade} · ${vaga.unidade_cidade}/${vaga.unidade_uf}. Candidate-se pelo site.`;
  return { title: vaga.titulo, description: descricao, openGraph: { title: `${vaga.titulo} — Supermercado Renata`, description: descricao } };
}

function Secao({ titulo, texto }: { titulo: string; texto: string | null }) {
  if (!texto) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold text-marinho-950">{titulo}</h2>
      <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{texto}</p>
    </section>
  );
}

export default async function PaginaVaga({ params }: PageProps<"/vagas/[slug]">) {
  const { slug } = await params;
  const vaga = await obterVagaPublica(slug);
  if (!vaga) notFound();

  const itens = [
    { Icone: MapPin, rotulo: "Unidade", valor: `${vaga.unidade} · ${vaga.unidade_bairro ? `${vaga.unidade_bairro}, ` : ""}${vaga.unidade_cidade}/${vaga.unidade_uf}` },
    { Icone: Briefcase, rotulo: "Contratação", valor: TIPOS_CONTRATACAO[vaga.tipo_contratacao as keyof typeof TIPOS_CONTRATACAO] ?? vaga.tipo_contratacao },
    { Icone: Clock, rotulo: "Jornada e horário", valor: [vaga.jornada, vaga.horario, vaga.escala && `Escala ${vaga.escala}`].filter(Boolean).join(" · ") || null },
    { Icone: Wallet, rotulo: "Salário", valor: vaga.salario !== null ? formatarMoeda(vaga.salario) : null },
    { Icone: Users, rotulo: "Vagas", valor: String(vaga.quantidade) },
    { Icone: CalendarDays, rotulo: "Inscrições até", valor: vaga.data_encerramento ? formatarData(vaga.data_encerramento) : null },
  ].filter((i) => i.valor);

  return (
    <div className="space-y-6">
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-marinho-700 hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Todas as vagas
      </Link>
      <Cartao className="p-6 sm:p-8">
        <p className="text-sm font-medium text-marinho-600">{vaga.cargo}{vaga.departamento ? ` · ${vaga.departamento}` : ""}</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-marinho-950">{vaga.titulo}</h1>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          {itens.map(({ Icone, rotulo, valor }) => (
            <div key={rotulo} className="flex gap-3">
              <Icone className="mt-0.5 size-5 text-marinho-500" aria-hidden />
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-500">{rotulo}</dt>
                <dd className="text-sm font-medium text-slate-800">{valor}</dd>
              </div>
            </div>
          ))}
        </dl>
        <div className="mt-8">
          <BotaoLink href={`/vagas/${vaga.slug}/candidatar`} tamanho="lg" className="w-full sm:w-auto">
            Candidatar-se a esta vaga
          </BotaoLink>
        </div>
      </Cartao>

      <Cartao className="space-y-6 p-6 sm:p-8">
        <Secao titulo="Sobre a vaga" texto={vaga.descricao} />
        <Secao titulo="Principais atividades" texto={vaga.atividades} />
        <Secao titulo="Requisitos obrigatórios" texto={vaga.requisitos_obrigatorios} />
        <Secao titulo="Requisitos desejáveis" texto={vaga.requisitos_desejaveis} />
        <Secao titulo="Experiência" texto={vaga.experiencia} />
        <Secao titulo="Escolaridade" texto={vaga.escolaridade} />
        <Secao titulo="Conhecimentos" texto={vaga.conhecimentos} />
        <Secao titulo="Benefícios" texto={vaga.beneficios} />
      </Cartao>

      <div className="text-center">
        <BotaoLink href={`/vagas/${vaga.slug}/candidatar`} tamanho="lg">
          Candidatar-se
        </BotaoLink>
      </div>
    </div>
  );
}
