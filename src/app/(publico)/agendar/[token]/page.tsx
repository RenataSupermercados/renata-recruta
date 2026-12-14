import type { Metadata } from "next";
import { CalendarPlus } from "lucide-react";
import { Cartao, CartaoCabecalho } from "@/components/ui/basicos";
import { BotaoLink } from "@/components/ui/button";
import { hashToken } from "@/lib/cripto";
import { supabaseServico } from "@/lib/supabase/admin";
import { MODALIDADES, dataPorExtenso, diaLocal, hora, linkGoogleAgenda } from "@/lib/entrevistas";
import { escolherHorario } from "./acoes";
import { FormularioEscolha } from "./formulario";

export const metadata: Metadata = { title: "Agendar entrevista", robots: { index: false }, referrer: "no-referrer" };

type Horario = { id: string; inicio: string; fim: string; local: string | null; modalidade: string };
type Convite = {
  primeiro_nome: string;
  vaga: string;
  unidade: string | null;
  encerrada: boolean;
  entrevista: (Horario & { status: string }) | null;
  horarios: Horario[];
};

export default async function Agendar({ params }: PageProps<"/agendar/[token]">) {
  const { token } = await params;
  const valido = /^[A-Za-z0-9_-]{40,60}$/.test(token);
  const { data } = valido ? await supabaseServico().rpc("consultar_convite_agendamento", { p_token_hash: hashToken(token) }) : { data: null };
  const c = data as Convite | null;

  if (!c || c.encerrada) {
    return (
      <Cartao className="mx-auto max-w-xl p-8 text-center">
        <h1 className="text-xl font-semibold text-marca-950">Link inválido ou expirado</h1>
        <p className="mt-2 text-sm text-slate-600">Confira se abriu o link completo. Se precisar, fale com o RH do Renata Supermercados pelo WhatsApp.</p>
        <BotaoLink href="/" variante="secundario" className="mt-6">
          Ver vagas abertas
        </BotaoLink>
      </Cartao>
    );
  }

  const dias = new Map<string, { dia: string; horarios: { id: string; hora: string }[] }>();
  for (const h of c.horarios) {
    const k = diaLocal(h.inicio);
    if (!dias.has(k)) dias.set(k, { dia: dataPorExtenso(h.inicio), horarios: [] });
    dias.get(k)!.horarios.push({ id: h.id, hora: hora(h.inicio) });
  }
  const e = c.entrevista;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {e && (
        <Cartao>
          <CartaoCabecalho titulo={`${c.primeiro_nome}, sua entrevista está marcada`} descricao={`${c.vaga}${c.unidade ? ` · ${c.unidade}` : ""}`} />
          <div className="space-y-3 p-5">
            <p className="text-lg font-semibold first-letter:uppercase text-marca-950">
              {dataPorExtenso(e.inicio)}, às {hora(e.inicio)}
            </p>
            <p className="text-slate-700">
              {MODALIDADES[e.modalidade as keyof typeof MODALIDADES] ?? e.modalidade}
              {e.local ? ` · ${e.local}` : ""}
            </p>
            <p className="text-sm text-slate-600">Leve documento com foto e carteira de trabalho. Se não puder ir, troque o horário abaixo ou avise o RH.</p>
            <a
              href={linkGoogleAgenda({ titulo: `Entrevista Renata Supermercados (${c.vaga})`, inicio: e.inicio, fim: e.fim, local: e.local })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <CalendarPlus className="size-4" /> Salvar na minha agenda
            </a>
          </div>
        </Cartao>
      )}
      <Cartao>
        <CartaoCabecalho
          titulo={e ? "Precisa trocar?" : `Olá, ${c.primeiro_nome}! Escolha o horário da sua entrevista`}
          descricao={e ? "Escolha outro horário livre. Dá para trocar até 2 horas antes." : `${c.vaga}${c.unidade ? ` · ${c.unidade}` : ""}`}
        />
        <div className="p-5">
          {dias.size ? (
            <FormularioEscolha acao={escolherHorario.bind(null, token)} dias={[...dias.values()]} trocar={Boolean(e)} />
          ) : (
            <p className="text-slate-600">No momento não há horários livres. Fale com o RH pelo WhatsApp para combinar outro horário.</p>
          )}
        </div>
      </Cartao>
    </div>
  );
}
