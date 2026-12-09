import { Cartao, CabecalhoPagina, Selo, Vazio } from "@/components/ui/basicos";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { formatarData, formatarDataHora, hojeSP } from "@/lib/texto";
import { FormularioResposta } from "./formulario";

export const metadata = { title: "Pedidos LGPD" };

const TIPOS: Record<string, string> = {
  acesso: "Acesso aos dados",
  correcao: "Correção",
  eliminacao: "Eliminação",
  informacao: "Informação sobre o tratamento",
  revogacao_consentimento: "Revogação de consentimento",
  oposicao: "Oposição",
};
const STATUS: Record<string, string> = { aberta: "Aberta", em_andamento: "Em andamento", concluida: "Concluída", recusada: "Recusada" };

export default async function Titulares({ searchParams }: PageProps<"/rh/titulares">) {
  await exigirPermissaoPagina("titulares.gerenciar");
  const sp = await searchParams;
  const filtro = sp.todas ? null : ["aberta", "em_andamento"];
  const db = await supabaseServidor();
  let q = db
    .from("solicitacoes_titular")
    .select("id, tipo, descricao, status, prazo_em, resposta, criado_em, respondida_em, candidatos(nome, email, telefone), candidaturas(vagas(titulo))")
    .order("prazo_em")
    .limit(100);
  if (filtro) q = q.in("status", filtro);
  const { data } = await q;
  const hoje = hojeSP();

  return (
    <>
      <CabecalhoPagina
        titulo="Pedidos de titulares (LGPD)"
        descricao="Solicitações de acesso, correção e exclusão feitas pelos candidatos. Prazo de referência: 15 dias."
        acoes={
          <a href={sp.todas ? "/rh/titulares" : "/rh/titulares?todas=1"} className="text-sm font-medium text-marinho-700 hover:underline">
            {sp.todas ? "Ver só em aberto" : "Ver todas"}
          </a>
        }
      />
      {!data?.length ? (
        <Cartao>
          <Vazio titulo="Nenhum pedido em aberto." />
        </Cartao>
      ) : (
        <div className="space-y-4">
          {data.map((s) => {
            const c = s.candidatos as unknown as { nome: string; email: string; telefone: string } | null;
            const vaga = (s.candidaturas as unknown as { vagas: { titulo: string } } | null)?.vagas?.titulo;
            const atrasado = ["aberta", "em_andamento"].includes(s.status) && s.prazo_em < hoje;
            return (
              <Cartao key={s.id} className="grid gap-4 p-5 lg:grid-cols-[1fr_24rem]">
                <div className="space-y-2 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-marinho-950">{TIPOS[s.tipo]}</span>
                    <Selo cor={s.status === "concluida" ? "emerald" : s.status === "recusada" ? "rose" : "amber"}>{STATUS[s.status]}</Selo>
                    {atrasado && <Selo cor="rose">Prazo vencido</Selo>}
                  </div>
                  <p className="text-slate-600">
                    {c ? `${c.nome} · ${c.email} · ${c.telefone}` : "Titular removido"} {vaga ? `· Vaga: ${vaga}` : ""}
                  </p>
                  <p className="text-xs text-slate-500">
                    Recebido em {formatarDataHora(s.criado_em)} · prazo {formatarData(s.prazo_em)}
                  </p>
                  {s.descricao && <p className="rounded-lg bg-slate-50 p-3 text-slate-700">{s.descricao}</p>}
                  <p className="text-xs text-slate-500">
                    Confirme a identidade do titular pelos contatos cadastrados antes de enviar dados. A exclusão completa e a exportação automática dos dados chegam na próxima fase; até lá, registre aqui o atendimento feito.
                  </p>
                </div>
                <FormularioResposta id={s.id} status={s.status} resposta={s.resposta} />
              </Cartao>
            );
          })}
        </div>
      )}
    </>
  );
}
