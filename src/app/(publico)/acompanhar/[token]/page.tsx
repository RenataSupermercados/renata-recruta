import type { Metadata } from "next";
import { Cartao, CartaoCabecalho, Selo } from "@/components/ui/basicos";
import { BotaoLink } from "@/components/ui/button";
import { hashToken } from "@/lib/cripto";
import { supabaseServico } from "@/lib/supabase/admin";
import { formatarData, formatarDataHora } from "@/lib/texto";
import { solicitarDireitoTitular } from "./acoes";
import { FormularioTitular } from "./formulario-titular";

export const metadata: Metadata = { title: "Acompanhar candidatura", robots: { index: false }, referrer: "no-referrer" };

type Acompanhamento = {
  vaga: string;
  unidade: string;
  recebida_em: string;
  situacao: string;
  encerrada: boolean;
  atualizada_em: string;
  primeiro_nome: string;
  anonimizado: boolean;
};

export default async function Acompanhar({ params }: PageProps<"/acompanhar/[token]">) {
  const { token } = await params;
  const valido = /^[A-Za-z0-9_-]{40,60}$/.test(token);
  const { data } = valido
    ? await supabaseServico().rpc("consultar_acompanhamento", { p_token_hash: hashToken(token) })
    : { data: null };
  const a = data as Acompanhamento | null;

  if (!a || a.anonimizado) {
    return (
      <Cartao className="mx-auto max-w-xl p-8 text-center">
        <h1 className="text-xl font-semibold text-marinho-950">Link inválido ou expirado</h1>
        <p className="mt-2 text-sm text-slate-600">Confira se copiou o link completo. Se precisar, fale com o RH do Supermercado Renata.</p>
        <BotaoLink href="/" variante="secundario" className="mt-6">
          Ver vagas abertas
        </BotaoLink>
      </Cartao>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Cartao>
        <CartaoCabecalho titulo={`Olá, ${a.primeiro_nome}`} descricao="Situação da sua candidatura" />
        <dl className="grid gap-4 p-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Vaga</dt>
            <dd className="font-medium">{a.vaga}</dd>
            <dd className="text-sm text-slate-600">{a.unidade}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Situação</dt>
            <dd className="mt-1">
              <Selo cor={a.encerrada ? "zinc" : "marinho"}>{a.situacao}</Selo>
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Enviada em</dt>
            <dd className="text-sm">{formatarData(a.recebida_em)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Última atualização</dt>
            <dd className="text-sm">{formatarDataHora(a.atualizada_em)}</dd>
          </div>
        </dl>
      </Cartao>
      <Cartao>
        <CartaoCabecalho titulo="Seus dados pessoais" descricao="Pela LGPD, você pode pedir acesso, correção, informações ou exclusão dos seus dados." />
        <div className="p-5">
          <FormularioTitular acao={solicitarDireitoTitular.bind(null, token)} />
        </div>
      </Cartao>
    </div>
  );
}
