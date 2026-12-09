import type { Metadata } from "next";
import { cookies } from "next/headers";
import { CheckCircle2 } from "lucide-react";
import { Aviso, Cartao } from "@/components/ui/basicos";
import { BotaoLink } from "@/components/ui/button";
import { CopiarLink } from "@/components/publico/copiar-link";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "Candidatura recebida", robots: { index: false }, referrer: "no-referrer" };

export default async function CandidaturaRecebida() {
  const token = (await cookies()).get("rr_acompanhamento")?.value;
  const link = token && /^[A-Za-z0-9_-]{40,60}$/.test(token) ? `${env().APP_URL}/acompanhar/${token}` : null;

  return (
    <div className="mx-auto max-w-2xl">
      <Cartao className="space-y-6 p-6 text-center sm:p-10">
        <CheckCircle2 className="mx-auto size-14 text-emerald-600" aria-hidden />
        <h1 className="text-2xl font-bold text-marinho-950">Recebemos sua candidatura!</h1>
        <p className="text-slate-700">
          Agradecemos seu interesse em fazer parte do Supermercado Renata. Nossa equipe de Recursos Humanos analisará seu
          perfil e, caso haja compatibilidade com a oportunidade, entraremos em contato.
        </p>
        {link ? (
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-left">
            <p className="text-sm font-medium text-slate-800">Acompanhe sua candidatura por este link seguro:</p>
            <CopiarLink link={link} />
            <Aviso tipo="atencao">
              Guarde este link: ele é pessoal e não será mostrado de novo nesta tela. Por ele você vê a situação da
              candidatura e pode pedir acesso, correção ou exclusão dos seus dados.
            </Aviso>
          </div>
        ) : null}
        <BotaoLink href="/" variante="secundario">
          Ver outras vagas
        </BotaoLink>
      </Cartao>
    </div>
  );
}
