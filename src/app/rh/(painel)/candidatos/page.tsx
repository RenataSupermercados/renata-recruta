import type { ReactNode } from "react";
import Link from "next/link";
import { FileText, MessageCircle, X } from "lucide-react";
import { Aviso, Cartao, CabecalhoPagina, Selo, Tabela, Td, Th, Vazio, type CorSelo } from "@/components/ui/basicos";
import { Botao } from "@/components/ui/button";
import { Entrada, Selecao } from "@/components/ui/campos";
import { BotaoAcao } from "@/components/rh/entrevista-componentes";
import { iaConfigurada } from "@/lib/ia";
import { linkWhatsApp } from "@/lib/entrevistas";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { formatarCelular, formatarData, formatarDataHora } from "@/lib/texto";
import { formatarDiaCurto } from "@/lib/dias-uteis";
import { competenciasDoCargo, formatarMedia, sugestaoFicha, type ChaveNota } from "@/lib/triagem";
import { ORIGENS } from "@/lib/validacao/candidatura";
import { analisarPendentesVaga, moverCandidatura, registrarObservacao, salvarAvaliacao } from "./acoes";
import { EtiquetaIA, SecaoAnalise, SecaoEntrevista } from "./secoes";
import { FichaAvaliacao, MoverEtapa, NovaObservacao } from "./componentes";

export const metadata = { title: "Candidatos" };
/** A análise da IA roda depois da resposta; dá tempo para terminar. */
export const maxDuration = 300;

const UUID = /^[0-9a-f-]{36}$/;
const EM_ANDAMENTO = ["aberta", "em_recrutamento", "em_entrevistas"];
const CORES: CorSelo[] = ["slate", "blue", "indigo", "amber", "emerald", "rose", "cyan", "zinc", "marca"];

type Etapa = { id: string; codigo: string; nome: string; tipo: string; cor: string; ordem: number };
type Linha = {
  id: string;
  recebida_em: string;
  origem: string;
  etapa_id: string;
  dados_formulario: Record<string, string> | null;
  candidatos?: { nome: string; cidade: string | null } | null;
  candidatura_avaliacoes: { notas: Partial<Record<ChaveNota, number>> } | null;
  analises_ia: { nota: number | null; status: string; criado_em: string }[] | null;
};

function cor(c: string): CorSelo {
  return (CORES as string[]).includes(c) ? (c as CorSelo) : "slate";
}

/** Troca {nome}, {cargo} etc. na mensagem de WhatsApp. */
function preencher(modelo: string, dados: Record<string, string>) {
  return modelo.replace(/\{(\w+)\}/g, (_, k: string) => dados[k] ?? "");
}

export default async function Candidatos({ searchParams }: PageProps<"/rh/candidatos">) {
  const sessao = await exigirPermissaoPagina("candidatos.ver");
  const sp = await searchParams;
  const veContato = sessao.permissoes.has("candidatos.dados_pessoais");
  const podeEditar = sessao.permissoes.has("candidatos.editar");
  const db = await supabaseServidor();

  const [{ data: vagasRaw }, { data: etapasRaw }] = await Promise.all([
    db.from("vagas").select("id, numero, titulo, status, data_integracao, cargos(nome), unidades(nome)").neq("status", "rascunho").order("criado_em", { ascending: false }).limit(200),
    db.from("etapas_funil").select("id, codigo, nome, tipo, cor, ordem").eq("ativa", true).order("ordem"),
  ]);
  const vagas = (vagasRaw ?? []) as unknown as { id: string; numero: number; titulo: string; status: string; data_integracao: string | null; cargos: { nome: string } | null; unidades: { nome: string } | null }[];
  const etapas = (etapasRaw ?? []) as Etapa[];
  const ordenadas = [...vagas].sort((a, b) => Number(!EM_ANDAMENTO.includes(a.status)) - Number(!EM_ANDAMENTO.includes(b.status)));
  const vagaId = typeof sp.vaga === "string" && vagas.some((v) => v.id === sp.vaga) ? sp.vaga : ordenadas[0]?.id;
  const vaga = vagas.find((v) => v.id === vagaId);
  const etapaFiltro = typeof sp.etapa === "string" && etapas.some((e) => e.id === sp.etapa) ? sp.etapa : "";
  const aberta = typeof sp.c === "string" && UUID.test(sp.c) ? sp.c : "";
  const busca = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";

  const url = (o: { etapa?: string; c?: string }) => {
    const u = new URLSearchParams();
    if (vagaId) u.set("vaga", vagaId);
    const et = o.etapa ?? etapaFiltro;
    if (et) u.set("etapa", et);
    if (busca) u.set("q", busca);
    if (o.c) u.set("c", o.c);
    return `/rh/candidatos?${u}`;
  };

  let todas: Linha[] = [];
  if (vagaId) {
    const { data, error } = await db
      .from("candidaturas")
      .select(`id, recebida_em, origem, etapa_id, dados_formulario, candidatura_avaliacoes(notas), analises_ia(nota, status, criado_em)${veContato ? ", candidatos(nome, cidade)" : ""}`)
      .eq("vaga_id", vagaId)
      .order("recebida_em", { ascending: false })
      .limit(1000);
    if (error) throw new Error(error.message);
    todas = (data ?? []) as unknown as Linha[];
  }
  // Busca por palavra no texto do currículo (ex.: "empilhadeira", "caixa").
  let achados: Set<string> | null = null;
  if (vagaId && busca) {
    const { data: ids, error } = await db.rpc("buscar_no_curriculo", { p_vaga_id: vagaId, p_termos: busca });
    achados = error ? new Set() : new Set((ids ?? []) as string[]);
  }
  const notaIA = (c: Linha) => [...(c.analises_ia ?? [])].filter((a) => a.status === "concluida").sort((a, b) => b.criado_em.localeCompare(a.criado_em))[0]?.nota ?? null;
  const cargo = vaga?.cargos?.nome ?? vaga?.titulo ?? "";
  const comp = competenciasDoCargo(cargo);
  const linhas = todas
    .filter((c) => (!etapaFiltro || c.etapa_id === etapaFiltro) && (!achados || achados.has(c.id)))
    .map((c) => ({ c, ficha: sugestaoFicha(c.candidatura_avaliacoes?.notas ?? {}, comp), ia: notaIA(c) }))
    .sort((a, b) => (b.ficha?.media ?? -1) - (a.ficha?.media ?? -1) || (b.ia ?? -1) - (a.ia ?? -1) || b.c.recebida_em.localeCompare(a.c.recebida_em));
  const etapaDe = (id: string) => etapas.find((e) => e.id === id);
  const nomeDe = (c: Linha) => c.candidatos?.nome ?? c.dados_formulario?.nome ?? "Candidato";

  return (
    <>
      <CabecalhoPagina titulo="Candidatos" descricao="Fila de triagem por vaga. A decisão é sempre do RH, com o motivo registrado." />
      {!vagas.length ? (
        <Cartao>
          <Vazio titulo="Nenhuma vaga publicada ainda" descricao="Publique uma vaga para receber candidaturas." />
        </Cartao>
      ) : (
        <Cartao>
          <form className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
            <Selecao name="vaga" defaultValue={vagaId} aria-label="Vaga" className="max-w-md">
              {ordenadas.map((v) => (
                <option key={v.id} value={v.id}>
                  #{v.numero} {v.titulo}
                  {v.unidades?.nome ? ` — ${v.unidades.nome}` : ""}
                  {EM_ANDAMENTO.includes(v.status) ? "" : " (encerrada)"}
                </option>
              ))}
            </Selecao>
            <Botao type="submit" variante="secundario">
              Ver candidatos
            </Botao>
          </form>
          {vagaId && (
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
              <form className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="vaga" value={vagaId} />
                {etapaFiltro && <input type="hidden" name="etapa" value={etapaFiltro} />}
                <Entrada name="q" defaultValue={busca} placeholder="Buscar no currículo (ex.: empilhadeira)" aria-label="Buscar no texto do currículo" className="w-72 max-w-full" />
                <Botao type="submit" variante="secundario">
                  Buscar
                </Botao>
                {busca && (
                  <Link href={url({}).replace(/&q=[^&]*/, "")} className="text-sm text-marca-800 hover:underline">
                    Limpar busca
                  </Link>
                )}
              </form>
              {podeEditar && (
                <BotaoAcao acao={analisarPendentesVaga.bind(null, vagaId)} textoEnviando="Enviando…">
                  {iaConfigurada() ? "Analisar currículos pendentes com IA" : "Ler currículos pendentes"}
                </BotaoAcao>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2 border-b border-slate-100 px-4 py-3">
            <Link href={url({ etapa: "" })} className={`rounded-full border px-3 py-1 text-sm ${!etapaFiltro ? "border-marca-700 bg-marca-700 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-marca-400"}`}>
              Todas {todas.length}
            </Link>
            {etapas.map((e) => {
              const n = todas.filter((c) => c.etapa_id === e.id).length;
              if (!n && etapaFiltro !== e.id) return null;
              return (
                <Link
                  key={e.id}
                  href={url({ etapa: e.id })}
                  className={`rounded-full border px-3 py-1 text-sm ${etapaFiltro === e.id ? "border-marca-700 bg-marca-700 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-marca-400"}`}
                >
                  {e.nome} {n}
                </Link>
              );
            })}
          </div>
          {!linhas.length ? (
            <Vazio titulo="Nenhum candidato aqui" descricao={busca ? `Nenhum currículo desta vaga tem "${busca}". Currículos ainda não lidos não entram na busca.` : todas.length ? "Escolha outra etapa." : "Esta vaga ainda não recebeu candidaturas."} />
          ) : (
            <Tabela>
              <thead>
                <tr>
                  <Th>Candidato</Th>
                  <Th className="hidden md:table-cell">Escolaridade</Th>
                  <Th className="hidden md:table-cell">Ficha</Th>
                  <Th className="hidden md:table-cell">IA</Th>
                  <Th>Etapa</Th>
                  <Th className="hidden sm:table-cell">Recebida</Th>
                </tr>
              </thead>
              <tbody>
                {linhas.map(({ c, ficha, ia }) => {
                  const e = etapaDe(c.etapa_id);
                  return (
                    <tr key={c.id} className={aberta === c.id ? "bg-marca-50" : "hover:bg-slate-50"}>
                      <Td>
                        <Link href={url({ c: c.id })} scroll={false} className="font-medium text-marca-800 hover:underline">
                          {nomeDe(c)}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {[c.candidatos?.cidade ?? c.dados_formulario?.cidade, ORIGENS[c.origem as keyof typeof ORIGENS] ?? c.origem].filter(Boolean).join(" · ")}
                        </p>
                      </Td>
                      <Td className="hidden md:table-cell">{c.dados_formulario?.escolaridade ?? "—"}</Td>
                      <Td className="hidden md:table-cell">
                        {ficha ? (
                          <>
                            {formatarMedia(ficha.media)} ·{" "}
                            <span className={ficha.sugestao === "Aprovado" ? "text-emerald-700" : ficha.sugestao === "Banco de talentos" ? "text-amber-700" : "text-rose-700"}>{ficha.sugestao}</span>
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </Td>
                      <Td className="hidden md:table-cell">{ia !== null ? <EtiquetaIA nota={ia} /> : <span className="text-slate-400">—</span>}</Td>
                      <Td>{e && <Selo cor={cor(e.cor)}>{e.nome}</Selo>}</Td>
                      <Td className="hidden sm:table-cell">{formatarData(c.recebida_em)}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Tabela>
          )}
          <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
            A coluna Ficha mostra a média das notas de 1 a 4 e a sugestão da regra do kit. A etiqueta amarela é a nota de apoio da IA (0 a 100){iaConfigurada() ? "" : ", que aparece quando a chave da IA for configurada"}; ela só ajuda a ordenar a fila e nunca aprova nem reprova.
          </p>
        </Cartao>
      )}

      {aberta && vaga && (
        <Gaveta
          id={aberta}
          fechar={url({})}
          vaga={{ id: vaga.id, titulo: vaga.titulo, cargo, integracao: vaga.data_integracao }}
          etapas={etapas}
          veContato={veContato}
          podeEditar={podeEditar}
          veCurriculo={sessao.permissoes.has("curriculos.ver")}
        />
      )}
    </>
  );
}

async function Gaveta({
  id,
  fechar,
  vaga,
  etapas,
  veContato,
  podeEditar,
  veCurriculo,
}: {
  id: string;
  fechar: string;
  vaga: { id: string; titulo: string; cargo: string; integracao: string | null };
  etapas: Etapa[];
  veContato: boolean;
  podeEditar: boolean;
  veCurriculo: boolean;
}) {
  const db = await supabaseServidor();
  const [{ data: ca }, { data: movs }, { data: cfg }] = await Promise.all([
    db
      .from("candidaturas")
      .select(`id, recebida_em, origem, etapa_id, curriculo_id, dados_formulario, disponibilidade_horario, disponibilidade_inicio, candidatura_avaliacoes(notas, observacao, avaliado_em)${veContato ? ", candidatos(nome, email, telefone, cidade, bairro, uf)" : ""}`)
      .eq("id", id)
      .maybeSingle(),
    db.from("candidatura_movimentacoes").select("id, criado_em, motivo, observacao, etapa_anterior_id, etapa_nova_id, usuarios(nome)").eq("candidatura_id", id).order("criado_em", { ascending: false }).limit(50),
    db.from("configuracoes").select("chave, valor").or("chave.like.whatsapp.%,chave.like.testes.%,chave.like.entrevista.%"),
  ]);
  if (!ca) {
    return (
      <Painel fechar={fechar} titulo="Candidatura não encontrada">
        <Aviso tipo="atencao">Esta candidatura não existe ou você não tem acesso a ela.</Aviso>
      </Painel>
    );
  }
  type Detalhe = {
    id: string;
    recebida_em: string;
    origem: string;
    etapa_id: string;
    curriculo_id: string | null;
    dados_formulario: Record<string, string> | null;
    disponibilidade_horario: string | null;
    disponibilidade_inicio: string | null;
    candidatura_avaliacoes: { notas: Partial<Record<ChaveNota, number>>; observacao: string | null; avaliado_em: string } | null;
    candidatos?: { nome: string; email: string | null; telefone: string | null; cidade: string | null; bairro: string | null; uf: string | null } | null;
  };
  const d = ca as unknown as Detalhe;
  const f = d.dados_formulario ?? {};
  const nome = d.candidatos?.nome ?? f.nome ?? "Candidato";
  const etapaAtual = etapas.find((e) => e.id === d.etapa_id);
  const nomeEtapa = (eid: string | null) => etapas.find((e) => e.id === eid)?.nome ?? "—";
  const c = Object.fromEntries((cfg ?? []).map((x) => [x.chave, String(x.valor ?? "")]));

  const telefone = d.candidatos?.telefone ?? "";
  const dadosMsg = {
    nome: nome.split(" ")[0],
    cargo: vaga.cargo || vaga.titulo,
    endereco: c["entrevista.endereco"] ?? "",
    herrmann: c["testes.link_herrmann"] || "(link do teste Ned Herrmann)",
    veca: c["testes.link_veca"] || "(link do teste VECA)",
    integracao: vaga.integracao ? formatarDiaCurto(vaga.integracao) : "",
  };
  const mensagens = [
    ["Enviar testes", "whatsapp.msg_testes"],
    ["Aprovação", "whatsapp.msg_aprovacao"],
    ["Retorno negativo", "whatsapp.msg_retorno"],
  ].filter(([, k]) => c[k]);

  const linhas: [string, string | null | undefined][] = [
    ["Cidade", [d.candidatos?.bairro, d.candidatos?.cidade ?? f.cidade, d.candidatos?.uf].filter(Boolean).join(", ")],
    ["Escolaridade", f.escolaridade],
    ["Cursos", f.cursos],
    ["Experiências", f.experiencias],
    ["Disponibilidade de horário", d.disponibilidade_horario ?? f.disponibilidade_horario],
    ["Pode começar", d.disponibilidade_inicio ?? f.disponibilidade_inicio],
    ["Informações adicionais", f.informacoes],
    ["Origem", ORIGENS[d.origem as keyof typeof ORIGENS] ?? d.origem],
    ["Recebida em", formatarDataHora(d.recebida_em)],
  ];

  return (
    <Painel fechar={fechar} titulo={nome} subtitulo={`${vaga.titulo} · ${etapaAtual?.nome ?? ""}`}>
      {veContato && (d.candidatos?.telefone || d.candidatos?.email) && (
        <p className="text-sm text-slate-700">
          {d.candidatos?.telefone && <span className="mr-3">{formatarCelular(d.candidatos.telefone)}</span>}
          {d.candidatos?.email}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {veCurriculo && d.curriculo_id && (
          <a
            href={`/rh/candidatos/curriculo/${d.curriculo_id}`}
            target="_blank"
            rel="noopener"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileText className="size-4" /> Abrir currículo
          </a>
        )}
        {veContato &&
          telefone &&
          mensagens.map(([rotulo, k]) => (
            <a
              key={k}
              href={linkWhatsApp(telefone, preencher(c[k], dadosMsg)) ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <MessageCircle className="size-4" /> {rotulo}
            </a>
          ))}
      </div>

      <Secao titulo="Dados da candidatura">
        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
          {linhas
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-slate-500">{k}</dt>
                <dd className="whitespace-pre-line text-slate-800">{v}</dd>
              </div>
            ))}
        </dl>
      </Secao>

      <Secao titulo="Análise do currículo">
        <SecaoAnalise candidaturaId={d.id} curriculoId={d.curriculo_id} podeEditar={podeEditar} veCurriculo={veCurriculo} />
      </Secao>

      <Secao titulo="Entrevista">
        <SecaoEntrevista
          candidaturaId={d.id}
          vagaId={vaga.id}
          podeEditar={podeEditar}
          veContato={veContato}
          telefone={d.candidatos?.telefone ?? null}
          nome={nome}
          cargo={vaga.cargo || vaga.titulo}
          cfg={c}
        />
      </Secao>

      {podeEditar && (
        <Secao titulo="Etapa">
          <MoverEtapa acao={moverCandidatura.bind(null, d.id)} etapas={etapas} etapaAtual={d.etapa_id} />
        </Secao>
      )}

      <Secao titulo="Ficha de avaliação (notas de 1 a 4)">
        <FichaAvaliacao
          acao={salvarAvaliacao.bind(null, d.id)}
          cargo={vaga.cargo}
          notas={d.candidatura_avaliacoes?.notas ?? {}}
          observacao={d.candidatura_avaliacoes?.observacao ?? null}
          somenteLeitura={!podeEditar}
        />
        {d.candidatura_avaliacoes && <p className="mt-2 text-xs text-slate-500">Última atualização em {formatarDataHora(d.candidatura_avaliacoes.avaliado_em)}.</p>}
      </Secao>

      <Secao titulo="Linha do tempo">
        {podeEditar && <NovaObservacao acao={registrarObservacao.bind(null, d.id)} />}
        <ol className="mt-3 space-y-3 border-l-2 border-slate-200 pl-4">
          {(movs ?? []).map((m) => {
            const mudou = m.etapa_anterior_id !== m.etapa_nova_id;
            const quem = (m.usuarios as unknown as { nome: string } | null)?.nome;
            return (
              <li key={m.id} className="text-sm">
                <p className="text-xs text-slate-500">
                  {formatarDataHora(m.criado_em)}
                  {quem ? ` · ${quem}` : ""}
                </p>
                {mudou && (
                  <p className="font-medium text-slate-800">
                    {m.etapa_anterior_id ? `${nomeEtapa(m.etapa_anterior_id)} → ` : ""}
                    {nomeEtapa(m.etapa_nova_id)}
                  </p>
                )}
                {m.motivo && <p className="text-slate-700">Motivo: {m.motivo}</p>}
                {m.observacao && <p className="whitespace-pre-line text-slate-600">{m.observacao}</p>}
              </li>
            );
          })}
        </ol>
      </Secao>
    </Painel>
  );
}

function Painel({ fechar, titulo, subtitulo, children }: { fechar: string; titulo: string; subtitulo?: string; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={titulo}>
      <Link href={fechar} scroll={false} className="absolute inset-0 bg-black/30" aria-label="Fechar" />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-xl flex-col bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-xl font-semibold text-marca-950">{titulo}</h2>
            {subtitulo && <p className="text-sm text-slate-500">{subtitulo}</p>}
          </div>
          <Link href={fechar} scroll={false} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Fechar">
            <X className="size-5" />
          </Link>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">{children}</div>
      </aside>
    </div>
  );
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-2 border-t border-slate-100 pt-4">
      <h3 className="font-semibold text-marca-950">{titulo}</h3>
      {children}
    </section>
  );
}
