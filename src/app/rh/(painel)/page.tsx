import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Aviso, Cartao, CartaoCabecalho, CabecalhoPagina, Tabela, Td, Th, Vazio } from "@/components/ui/basicos";
import { SeloStatusVaga } from "@/components/rh/selo-status-vaga";
import { exigirSessao } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { diasAtrasISO, formatarData, hojeSP } from "@/lib/texto";
import type { StatusVaga } from "@/lib/validacao/vaga";

export const metadata = { title: "Resumo do dia" };

function Indicador({ rotulo, valor, href, detalhe }: { rotulo: string; valor: number | null; href?: string; detalhe?: string }) {
  const conteudo = (
    <Cartao className="h-full p-5 transition hover:border-marinho-300">
      <p className="text-sm text-slate-500">{rotulo}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums text-marinho-950">{valor === null ? "Sem dados" : valor}</p>
      {detalhe && <p className="mt-1 text-xs text-slate-500">{detalhe}</p>}
    </Cartao>
  );
  return href ? <Link href={href}>{conteudo}</Link> : conteudo;
}

export default async function Resumo() {
  const sessao = await exigirSessao();
  const db = await supabaseServidor();
  const hoje = hojeSP();
  const inicioHoje = `${hoje}T00:00:00-03:00`;
  const seteDias = diasAtrasISO(7);
  const veVagas = sessao.permissoes.has("vagas.ver");
  const veCand = sessao.permissoes.has("candidatos.ver");

  const contar = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const [abertas, rascunhos, recebidasHoje, recebidas7, aguardando, prazoVencido, pedidosLgpd, aviso] = await Promise.all([
    veVagas ? contar(db.from("vagas").select("id", { count: "exact", head: true }).in("status", ["aberta", "em_recrutamento", "em_entrevistas"])) : null,
    veVagas ? contar(db.from("vagas").select("id", { count: "exact", head: true }).in("status", ["rascunho", "aguardando_aprovacao"])) : null,
    veCand ? contar(db.from("candidaturas").select("id", { count: "exact", head: true }).gte("recebida_em", inicioHoje)) : null,
    veCand ? contar(db.from("candidaturas").select("id", { count: "exact", head: true }).gte("recebida_em", seteDias)) : null,
    veCand ? contar(db.from("candidaturas").select("id, etapas_funil!inner(codigo)", { count: "exact", head: true }).in("etapas_funil.codigo", ["curriculo_recebido", "aguardando_analise"])) : null,
    veVagas
      ? db.from("vagas").select("id, titulo, status, data_encerramento").in("status", ["aberta", "em_recrutamento", "em_entrevistas"]).lt("data_encerramento", hoje).order("data_encerramento").limit(10)
      : null,
    sessao.permissoes.has("titulares.gerenciar") ? contar(db.from("solicitacoes_titular").select("id", { count: "exact", head: true }).in("status", ["aberta", "em_andamento"])) : null,
    sessao.permissoes.has("configuracoes.gerenciar") ? db.rpc("config_bool", { p_chave: "lgpd.aviso_validado_juridico", p_padrao: false }) : null,
  ]);
  const vencidas = prazoVencido?.data ?? [];

  return (
    <>
      <CabecalhoPagina titulo={`Olá, ${sessao.nome.split(" ")[0]}`} descricao={`Resumo de ${formatarData(hoje)}.`} />
      {aviso && aviso.data === false && (
        <Aviso tipo="atencao" titulo="Aviso de privacidade pendente de validação jurídica" className="mb-6">
          O texto do aviso de privacidade e os prazos de retenção precisam ser validados pelo jurídico ou encarregado de dados.{" "}
          <Link href="/rh/configuracoes/geral" className="font-medium underline">
            Abrir configurações
          </Link>
        </Aviso>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {veVagas && <Indicador rotulo="Vagas abertas" valor={abertas} href="/rh/vagas?status=aberta" detalhe={`${rascunhos} em rascunho ou aguardando aprovação`} />}
        {veCand && <Indicador rotulo="Currículos recebidos hoje" valor={recebidasHoje} />}
        {veCand && <Indicador rotulo="Currículos nos últimos 7 dias" valor={recebidas7} />}
        {veCand && <Indicador rotulo="Aguardando análise" valor={aguardando} />}
        {pedidosLgpd !== null && <Indicador rotulo="Pedidos LGPD em aberto" valor={pedidosLgpd} href="/rh/titulares" />}
      </div>

      {veVagas && (
        <Cartao className="mt-6">
          <CartaoCabecalho titulo="Vagas que exigem atenção" descricao="Vagas publicadas com prazo de encerramento vencido." />
          {vencidas.length === 0 ? (
            <Vazio titulo="Nenhuma vaga com prazo vencido." />
          ) : (
            <Tabela>
              <thead>
                <tr>
                  <Th>Vaga</Th>
                  <Th>Status</Th>
                  <Th>Prazo</Th>
                </tr>
              </thead>
              <tbody>
                {vencidas.map((v) => (
                  <tr key={v.id}>
                    <Td>
                      <Link href={`/rh/vagas/${v.id}`} className="inline-flex items-center gap-2 font-medium text-marinho-800 hover:underline">
                        <AlertTriangle className="size-4 text-amber-500" /> {v.titulo}
                      </Link>
                    </Td>
                    <Td>
                      <SeloStatusVaga status={v.status as StatusVaga} />
                    </Td>
                    <Td className="text-rose-600">{formatarData(v.data_encerramento)}</Td>
                  </tr>
                ))}
              </tbody>
            </Tabela>
          )}
        </Cartao>
      )}
    </>
  );
}
