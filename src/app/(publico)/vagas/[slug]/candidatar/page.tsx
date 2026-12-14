import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Cartao } from "@/components/ui/basicos";
import { supabaseServico } from "@/lib/supabase/admin";
import { obterVagaPublica } from "@/lib/vagas-publicas";
import { ORIGENS } from "@/lib/validacao/candidatura";
import { enviarCandidatura } from "./acoes";
import { FormularioCandidatura } from "./formulario";

export const metadata: Metadata = { title: "Candidatura", robots: { index: false } };
/** Dá tempo para ler o currículo e rodar a análise da IA depois de responder ao candidato. */
export const maxDuration = 300;

export default async function PaginaCandidatar({ params, searchParams }: PageProps<"/vagas/[slug]/candidatar">) {
  const { slug } = await params;
  const sp = await searchParams;
  const vaga = await obterVagaPublica(slug);
  if (!vaga) notFound();
  const origem = typeof sp.origem === "string" && sp.origem in ORIGENS ? sp.origem : "site";
  const { data: cfg } = await supabaseServico().from("configuracoes").select("valor").eq("chave", "arquivos.tamanho_maximo_mb").maybeSingle();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href={`/vagas/${vaga.slug}`} className="inline-flex items-center gap-1 text-sm text-marca-700 hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Voltar para a vaga
      </Link>
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-marca-950">Candidatura: {vaga.titulo}</h1>
        <p className="mt-1 text-sm text-slate-600">
          {vaga.unidade} · {vaga.unidade_cidade}/{vaga.unidade_uf}. Leva cerca de 3 minutos. Não é preciso criar senha.
        </p>
      </div>
      <Cartao className="p-5 sm:p-8">
        <FormularioCandidatura
          acao={enviarCandidatura.bind(null, vaga.slug)}
          cargo={vaga.cargo}
          vaga={`${vaga.titulo} — ${vaga.unidade}`}
          origem={origem}
          tamanhoMaximoMb={Number(cfg?.valor ?? 5) || 5}
        />
      </Cartao>
    </div>
  );
}
