import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { Aviso, Cartao, CartaoCabecalho, CabecalhoPagina, Selo, Tabela, Td, Th, Vazio } from "@/components/ui/basicos";
import { BotaoLink } from "@/components/ui/button";
import { EditorCriterios, type Criterio } from "@/components/rh/editor-criterios";
import { SeloStatusVaga } from "@/components/rh/selo-status-vaga";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { env } from "@/lib/env";
import { supabaseServidor } from "@/lib/supabase/server";
import { diasUteisDaVaga, formatarDiaCurto } from "@/lib/dias-uteis";
import { formatarData, formatarDataHora, formatarMoeda, hojeSP } from "@/lib/texto";
import { ORIGENS } from "@/lib/validacao/candidatura";
import { STATUS_PUBLICADOS, STATUS_VAGA, TIPOS_CONTRATACAO, type StatusVaga } from "@/lib/validacao/vaga";
import { alterarStatusVaga, duplicarVaga, excluirVaga, salvarCriteriosVaga } from "../acoes";
import { AlterarStatus, BotaoDuplicar, ExcluirVaga, LinkPublico } from "./componentes";

export const metadata = { title: "Vaga" };

export default async function PaginaVaga({ params, searchParams }: PageProps<"/rh/vagas/[id]">) {
  const sessao = await exigirPermissaoPagina("vagas.ver");
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await supabaseServidor();

  const { data: vaga } = await db
    .from("vagas")
    .select("*, cargos(nome), unidades(nome, cidade, uf), departamentos(nome), gestor:usuarios!vagas_gestor_id_fkey(nome), recrutador:usuarios!vagas_recrutador_id_fkey(nome)")
    .eq("id", id)
    .maybeSingle();
  if (!vaga) notFound();

  const podeGerenciar = sessao.permissoes.has("vagas.gerenciar");
  const veCandidatos = sessao.permissoes.has("candidatos.ver");
  const veContato = sessao.permissoes.has("candidatos.dados_pessoais");

  const [{ data: criterios }, { data: historico }, candidaturasRes] = await Promise.all([
    db.from("vaga_criterios").select("nome, tipo, peso, descricao, justificativa_legal").eq("vaga_id", id).order("ordem"),
    db.from("vaga_status_historico").select("id, status_anterior, status_novo, motivo, criado_em, usuarios(nome)").eq("vaga_id", id).order("criado_em", { ascending: false }).limit(20),
    veCandidatos
      ? db
          .from("candidaturas")
          .select(`id, recebida_em, origem, dados_formulario, etapas_funil(nome, cor)${veContato ? ", candidatos(nome, cidade)" : ""}`, { count: "exact" })
          .eq("vaga_id", id)
          .order("recebida_em", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: null, count: null }),
  ]);

  const status = vaga.status as StatusVaga;
  const publicada = STATUS_PUBLICADOS.includes(status);
  const urlPublica = `${env().APP_URL}/vagas/${vaga.slug}`;
  const finalizada = ["preenchida", "cancelada", "encerrada"].includes(status);
  type Linha = { id: string; recebida_em: string; origem: string; dados_formulario: Record<string, string>; etapas_funil: { nome: string } | null; candidatos?: { nome: string; cidade: string | null } | null };
  const candidaturas = (candidaturasRes.data ?? []) as unknown as Linha[];

  const { data: metaCfg } = await db.rpc("config_int", { p_chave: "vagas.meta_dias_uteis", p_padrao: 10 });
  const meta = typeof metaCfg === "number" ? metaCfg : 10;
  const contagem = diasUteisDaVaga(vaga, hojeSP());

  const dados: [string, string | null][] = [
    ["Cargo", (vaga.cargos as { nome: string } | null)?.nome ?? null],
    ["Unidade", vaga.unidades ? `${(vaga.unidades as { nome: string }).nome}` : null],
    ["Departamento", (vaga.departamentos as { nome: string } | null)?.nome ?? null],
    ["Quantidade", String(vaga.quantidade)],
    ["Gestor responsável", (vaga.gestor as { nome: string } | null)?.nome ?? null],
    ["Recrutador", (vaga.recrutador as { nome: string } | null)?.nome ?? null],
    ["Motivo", vaga.motivo ? `${vaga.motivo}${vaga.substitui ? ` (substitui ${vaga.substitui})` : ""}` : null],
    ["Solicitante", vaga.solicitante],
    ["Aprovado por", vaga.aprovado_por],
    ["Requisição", vaga.data_requisicao ? formatarData(vaga.data_requisicao) : null],
    ["Aprovação", vaga.data_aprovacao ? formatarData(vaga.data_aprovacao) : null],
    ["Abertura", formatarDiaCurto(vaga.data_abertura)],
    ["Integração", vaga.data_integracao ? formatarDiaCurto(vaga.data_integracao) : null],
    ["Prazo de encerramento", vaga.data_encerramento ? formatarData(vaga.data_encerramento) : null],
    ["Proposta aceita", vaga.data_fechamento ? formatarData(vaga.data_fechamento) : null],
    [
      "Dias úteis",
      contagem ? `${contagem.dias} ${contagem.fechada ? "até o fechamento" : "em aberto"}${!contagem.fechada && contagem.dias > meta ? ` (acima da meta de ${meta})` : ""}` : null,
    ],
    ["Contratação", TIPOS_CONTRATACAO[vaga.tipo_contratacao as keyof typeof TIPOS_CONTRATACAO]],
    ["Jornada", vaga.jornada],
    ["Horário", vaga.horario],
    ["Escala", vaga.escala],
    ["Salário", vaga.salario !== null ? `${formatarMoeda(vaga.salario)}${vaga.salario_divulgar ? " (divulgado)" : " (não divulgado)"}` : null],
  ];

  return (
    <>
      <CabecalhoPagina
        titulo={
          <span className="flex flex-wrap items-center gap-3">
            {vaga.titulo} <SeloStatusVaga status={status} />
          </span>
        }
        descricao={`Vaga #${vaga.numero} · criada em ${formatarDataHora(vaga.criado_em)}${vaga.versao_criterios ? ` · critérios v${vaga.versao_criterios}` : ""}`}
        acoes={
          podeGerenciar ? (
            <>
              {!finalizada && (
                <BotaoLink href={`/rh/vagas/${id}/editar`} variante="secundario">
                  <Pencil className="size-4" /> Editar
                </BotaoLink>
              )}
              <BotaoDuplicar acao={duplicarVaga.bind(null, id)} />
            </>
          ) : undefined
        }
      />

      <div className="mb-6 space-y-3">
        {sp.criada && <Aviso tipo="sucesso">Vaga criada como rascunho. Revise os critérios e publique quando estiver pronta.</Aviso>}
        {sp.duplicada && <Aviso tipo="sucesso">Vaga duplicada como rascunho, com os mesmos dados e critérios. Ajuste o que precisar.</Aviso>}
        {sp.salva && <Aviso tipo="sucesso">Alterações salvas.</Aviso>}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Cartao>
            <CartaoCabecalho titulo="Link de divulgação" descricao={publicada ? "Compartilhe no WhatsApp, redes sociais ou em cartazes." : "O link fica ativo quando a vaga é publicada."} />
            <div className="p-5">
              {publicada ? (
                <div className="space-y-3">
                  <LinkPublico url={urlPublica} />
                  <p className="text-xs text-slate-500">
                    Para medir a origem das candidaturas, acrescente <code>?origem=</code> ao link de candidatura:{" "}
                    {Object.keys(ORIGENS)
                      .filter((o) => o !== "site")
                      .map((o) => (
                        <code key={o} className="mr-1">
                          {o}
                        </code>
                      ))}
                    (ex.: <code>{`${urlPublica}/candidatar?origem=whatsapp`}</code>).
                  </p>
                </div>
              ) : (
                <p className="font-mono text-sm text-slate-400">{urlPublica}</p>
              )}
            </div>
          </Cartao>

          <Cartao>
            <CartaoCabecalho titulo="Critérios de triagem" descricao="Usados na análise de compatibilidade. Cada alteração em vaga publicada gera nova versão registrada." />
            <div className="p-5">
              <EditorCriterios
                iniciais={(criterios ?? []) as Criterio[]}
                salvar={salvarCriteriosVaga.bind(null, id)}
                somenteLeitura={!podeGerenciar || finalizada}
                exigir100={publicada || status === "pausada"}
              />
            </div>
          </Cartao>

          {veCandidatos && (
            <Cartao>
              <CartaoCabecalho titulo="Candidaturas recebidas" descricao={`${candidaturasRes.count ?? 0} no total${(candidaturasRes.count ?? 0) > 50 ? " (exibindo as 50 mais recentes)" : ""}.`} />
              {candidaturas.length === 0 ? (
                <Vazio titulo="Nenhuma candidatura ainda" descricao={publicada ? "Divulgue o link para começar a receber currículos." : "Publique a vaga para receber candidaturas."} />
              ) : (
                <Tabela>
                  <thead>
                    <tr>
                      <Th>Candidato</Th>
                      <Th>Escolaridade</Th>
                      <Th>Origem</Th>
                      <Th>Etapa</Th>
                      <Th>Recebida em</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidaturas.map((c) => (
                      <tr key={c.id}>
                        <Td>
                          <Link href={`/rh/candidatos?vaga=${id}&c=${c.id}`} className="font-medium text-marca-800 hover:underline">
                            {c.candidatos?.nome ?? c.dados_formulario?.nome ?? "—"}
                          </Link>
                          <p className="text-xs text-slate-500">{c.candidatos?.cidade ?? c.dados_formulario?.cidade ?? ""}</p>
                        </Td>
                        <Td>{c.dados_formulario?.escolaridade ?? "—"}</Td>
                        <Td>{ORIGENS[c.origem as keyof typeof ORIGENS] ?? c.origem}</Td>
                        <Td>
                          <Selo>{c.etapas_funil?.nome}</Selo>
                        </Td>
                        <Td>{formatarDataHora(c.recebida_em)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </Tabela>
              )}
            </Cartao>
          )}
        </div>

        <div className="space-y-6">
          {podeGerenciar && (
            <Cartao>
              <CartaoCabecalho titulo="Status da vaga" />
              <div className="p-5">
                <AlterarStatus statusAtual={status} acao={alterarStatusVaga.bind(null, id)} podeAprovar={sessao.permissoes.has("vagas.aprovar")} />
              </div>
            </Cartao>
          )}
          {podeGerenciar && (
            <Cartao>
              <CartaoCabecalho titulo="Excluir vaga" />
              <div className="p-5">
                <ExcluirVaga acao={excluirVaga.bind(null, id)} titulo={vaga.titulo} totalCandidaturas={veCandidatos ? (candidaturasRes.count ?? 0) : null} />
              </div>
            </Cartao>
          )}
          <Cartao>
            <CartaoCabecalho titulo="Dados da vaga" />
            <dl className="divide-y divide-slate-100 px-5 text-sm">
              {dados
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="text-right font-medium text-slate-800">{v}</dd>
                  </div>
                ))}
            </dl>
          </Cartao>
          <Cartao>
            <CartaoCabecalho titulo="Histórico de status" />
            <ol className="space-y-3 p-5 text-sm">
              {(historico ?? []).map((h) => (
                <li key={h.id} className="border-l-2 border-marca-200 pl-3">
                  <p className="font-medium">
                    {h.status_anterior ? `${STATUS_VAGA[h.status_anterior as StatusVaga]} → ` : ""}
                    {STATUS_VAGA[h.status_novo as StatusVaga]}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatarDataHora(h.criado_em)} · {(h.usuarios as unknown as { nome: string } | null)?.nome ?? "Sistema"}
                  </p>
                  {h.motivo && <p className="mt-1 text-xs text-slate-600">{h.motivo}</p>}
                </li>
              ))}
            </ol>
          </Cartao>
        </div>
      </div>
    </>
  );
}
