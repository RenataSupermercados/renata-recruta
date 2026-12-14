import Link from "next/link";
import { CalendarPlus, X } from "lucide-react";
import { Cartao, CartaoCabecalho, CabecalhoPagina, Selo, Vazio, type CorSelo } from "@/components/ui/basicos";
import { Botao } from "@/components/ui/button";
import { Selecao } from "@/components/ui/campos";
import { BotaoAcao, FormularioHorarios } from "@/components/rh/entrevista-componentes";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { MODALIDADES, STATUS_ENTREVISTA, dataPorExtenso, diaLocal, hora, linkGoogleAgenda, type StatusEntrevista } from "@/lib/entrevistas";
import { atualizarEntrevista, criarHorarios, excluirHorario } from "./acoes";

export const metadata = { title: "Entrevistas" };

const EM_ANDAMENTO = ["aberta", "em_recrutamento", "em_entrevistas"];

type Vaga = { id: string; numero: number; titulo: string; status: string; cargos: { nome: string } | null; unidades: { nome: string } | null };
type Ent = {
  id: string;
  inicio: string;
  fim: string;
  local: string | null;
  modalidade: string;
  status: StatusEntrevista;
  origem: string;
  horario_id: string | null;
  candidaturas: { id: string; vaga_id: string; dados_formulario: Record<string, string> | null; candidatos?: { nome: string } | null } | null;
};

export default async function Entrevistas({ searchParams }: PageProps<"/rh/entrevistas">) {
  const sessao = await exigirPermissaoPagina("candidatos.ver");
  const sp = await searchParams;
  const podeEditar = sessao.permissoes.has("candidatos.editar");
  const veNome = sessao.permissoes.has("candidatos.dados_pessoais");
  const db = await supabaseServidor();

  const { data: vagasRaw } = await db.from("vagas").select("id, numero, titulo, status, cargos(nome), unidades(nome)").neq("status", "rascunho").order("criado_em", { ascending: false }).limit(200);
  const vagas = ((vagasRaw ?? []) as unknown as Vaga[]).sort((a, b) => Number(!EM_ANDAMENTO.includes(a.status)) - Number(!EM_ANDAMENTO.includes(b.status)));
  const vagaId = typeof sp.vaga === "string" && vagas.some((v) => v.id === sp.vaga) ? sp.vaga : "";
  const passadas = sp.ver === "passadas";

  const agora = new Date();
  const desde = passadas ? new Date(agora.getTime() - 30 * 86400_000) : new Date(agora.getTime() - 12 * 3600_000);
  const ate = passadas ? agora : new Date(agora.getTime() + 60 * 86400_000);

  let qe = db
    .from("entrevistas")
    .select(`id, inicio, fim, local, modalidade, status, origem, horario_id, candidaturas!inner(id, vaga_id, dados_formulario${veNome ? ", candidatos(nome)" : ""})`)
    .gte("inicio", desde.toISOString())
    .lte("inicio", ate.toISOString())
    .not("status", "in", "(remarcada)")
    .order("inicio", { ascending: !passadas })
    .limit(500);
  let qh = db.from("entrevista_horarios").select("id, vaga_id, inicio, local").gt("inicio", agora.toISOString()).lte("inicio", ate.toISOString()).order("inicio").limit(1000);
  if (vagaId) {
    qe = qe.eq("candidaturas.vaga_id", vagaId);
    qh = qh.eq("vaga_id", vagaId);
  }
  const [{ data: entsRaw, error }, { data: hsRaw }, { data: cfgRaw }] = await Promise.all([
    qe,
    passadas ? Promise.resolve({ data: [] }) : qh,
    db.from("configuracoes").select("chave, valor").like("chave", "entrevista.%"),
  ]);
  if (error) throw new Error(error.message);
  const ents = (entsRaw ?? []) as unknown as Ent[];
  const ocupados = new Set(ents.filter((e) => e.horario_id && e.status !== "cancelada").map((e) => e.horario_id));
  const livres = ((hsRaw ?? []) as { id: string; vaga_id: string; inicio: string; local: string | null }[]).filter((h) => !ocupados.has(h.id));
  const cfg = Object.fromEntries((cfgRaw ?? []).map((x) => [x.chave, x.valor]));
  const janelas = Array.isArray(cfg["entrevista.janelas"]) ? (cfg["entrevista.janelas"] as string[]) : ["08:30-11:30", "14:00-17:00"];
  const duracao = Number(cfg["entrevista.duracao_min"]) || 30;
  const endereco = typeof cfg["entrevista.endereco"] === "string" ? (cfg["entrevista.endereco"] as string) : "";

  const nomeVaga = (id: string) => {
    const v = vagas.find((x) => x.id === id);
    return v ? `#${v.numero} ${v.titulo}` : "Vaga";
  };
  const nomeDe = (e: Ent) => e.candidaturas?.candidatos?.nome ?? e.candidaturas?.dados_formulario?.nome ?? "Candidato";

  // Agrupa por dia (fuso de Brasília).
  const dias = new Map<string, { ents: Ent[]; livres: typeof livres }>();
  for (const e of ents) {
    const d = diaLocal(e.inicio);
    if (!dias.has(d)) dias.set(d, { ents: [], livres: [] });
    dias.get(d)!.ents.push(e);
  }
  for (const h of livres) {
    const d = diaLocal(h.inicio);
    if (!dias.has(d)) dias.set(d, { ents: [], livres: [] });
    dias.get(d)!.livres.push(h);
  }
  const ordemDias = [...dias.keys()].sort((a, b) => (passadas ? b.localeCompare(a) : a.localeCompare(b)));
  const hoje = diaLocal(agora);
  const qs = (o: Record<string, string>) => {
    const u = new URLSearchParams();
    if (o.vaga ?? vagaId) u.set("vaga", o.vaga ?? vagaId);
    if (o.ver) u.set("ver", o.ver);
    return `/rh/entrevistas${u.size ? `?${u}` : ""}`;
  };

  return (
    <>
      <CabecalhoPagina titulo="Entrevistas" descricao="Agenda por vaga. Abra horários, e o candidato escolhe pelo link ou você agenda pela ficha em Candidatos." />

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <Cartao>
          <form className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
            <Selecao name="vaga" defaultValue={vagaId} aria-label="Vaga" className="max-w-md">
              <option value="">Todas as vagas</option>
              {vagas.map((v) => (
                <option key={v.id} value={v.id}>
                  #{v.numero} {v.titulo}
                  {v.unidades?.nome ? ` — ${v.unidades.nome}` : ""}
                  {EM_ANDAMENTO.includes(v.status) ? "" : " (encerrada)"}
                </option>
              ))}
            </Selecao>
            {passadas && <input type="hidden" name="ver" value="passadas" />}
            <Botao type="submit" variante="secundario">
              Filtrar
            </Botao>
            <Link href={qs({ ver: passadas ? "" : "passadas" })} className="ml-auto text-sm text-marca-800 hover:underline">
              {passadas ? "Ver próximas" : "Ver últimos 30 dias"}
            </Link>
          </form>

          {!ordemDias.length ? (
            <Vazio
              titulo={passadas ? "Nenhuma entrevista nos últimos 30 dias" : "Nenhuma entrevista nem horário aberto"}
              descricao={passadas ? undefined : "Abra horários ao lado. Depois, na ficha do candidato, envie o link para ele escolher ou agende direto."}
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {ordemDias.map((d) => {
                const g = dias.get(d)!;
                return (
                  <section key={d} className="space-y-2 p-4">
                    <h2 className="font-semibold first-letter:uppercase text-marca-950">
                      {dataPorExtenso(`${d}T12:00:00-03:00`)}
                      {d === hoje && <span className="ml-2 text-sm font-normal text-marca-700">hoje</span>}
                    </h2>
                    {g.ents.length > 0 && (
                      <ul className="space-y-2">
                        {g.ents.map((e) => {
                          const st = STATUS_ENTREVISTA[e.status];
                          const aberta = e.status === "agendada" || e.status === "confirmada";
                          return (
                            <li key={e.id} className="flex flex-wrap items-start gap-3 rounded-lg border border-slate-200 p-3">
                              <span className="w-24 shrink-0 font-mono text-sm text-slate-900">
                                {hora(e.inicio)}–{hora(e.fim)}
                              </span>
                              <div className="min-w-0 flex-1 space-y-1">
                                <p className="flex flex-wrap items-center gap-2">
                                  <Link href={`/rh/candidatos?vaga=${e.candidaturas?.vaga_id}&c=${e.candidaturas?.id}`} className="font-medium text-marca-800 hover:underline">
                                    {nomeDe(e)}
                                  </Link>
                                  <Selo cor={st.cor as CorSelo}>{st.rotulo}</Selo>
                                  {e.origem === "candidato" && <span className="text-xs text-slate-500">escolheu pelo link</span>}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {nomeVaga(e.candidaturas?.vaga_id ?? "")} · {MODALIDADES[e.modalidade as keyof typeof MODALIDADES] ?? e.modalidade}
                                  {e.local ? ` · ${e.local}` : ""}
                                </p>
                                {aberta && (
                                  <div className="flex flex-wrap gap-2 pt-1">
                                    <a
                                      href={linkGoogleAgenda({ titulo: `Entrevista: ${nomeDe(e)}`, inicio: e.inicio, fim: e.fim, local: e.local ?? endereco })}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 hover:bg-slate-50"
                                    >
                                      <CalendarPlus className="size-4" /> Google Agenda
                                    </a>
                                    {podeEditar && (
                                      <>
                                        <BotaoAcao acao={atualizarEntrevista.bind(null, e.id, "realizada")} variante="primario">
                                          Realizada
                                        </BotaoAcao>
                                        <BotaoAcao acao={atualizarEntrevista.bind(null, e.id, "faltou")} pergunta="Não compareceu?">
                                          Faltou
                                        </BotaoAcao>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {g.livres.length > 0 && (
                      <div>
                        <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">Horários livres</p>
                        <ul className="flex flex-wrap gap-2">
                          {g.livres.map((h) => (
                            <li key={h.id} className="flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 py-0.5 pl-3 pr-1 text-sm text-emerald-800" title={vagaId ? undefined : nomeVaga(h.vaga_id)}>
                              {hora(h.inicio)}
                              {!vagaId && <span className="text-xs text-emerald-700">· #{vagas.find((v) => v.id === h.vaga_id)?.numero}</span>}
                              {podeEditar && <RemoverHorario id={h.id} />}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </Cartao>

        {podeEditar && (
          <Cartao className="h-fit">
            <CartaoCabecalho titulo="Abrir horários" descricao="Gera os horários do dia para a vaga. O candidato só vê horários livres, sem choque." />
            <div className="p-4">
              {vagas.filter((v) => EM_ANDAMENTO.includes(v.status)).length ? (
                <FormularioHorarios
                  acao={criarHorarios}
                  vagas={vagas.filter((v) => EM_ANDAMENTO.includes(v.status)).map((v) => ({ id: v.id, rotulo: `#${v.numero} ${v.titulo}` }))}
                  vagaPadrao={vagaId || undefined}
                  janelasPadrao={janelas}
                  duracaoPadrao={duracao}
                  localPadrao={endereco}
                />
              ) : (
                <p className="text-sm text-slate-600">Nenhuma vaga em andamento.</p>
              )}
            </div>
          </Cartao>
        )}
      </div>
    </>
  );
}

function RemoverHorario({ id }: { id: string }) {
  return (
    <form action={async () => {
      "use server";
      await excluirHorario(id);
    }}>
      <button type="submit" className="rounded-full p-0.5 text-emerald-700 hover:bg-emerald-100" aria-label="Remover horário" title="Remover horário">
        <X className="size-3.5" />
      </button>
    </form>
  );
}
