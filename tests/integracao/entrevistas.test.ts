import { beforeAll, describe, expect, it } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import { criarEstrutura, criarUsuario, criarVagaServico, CRITERIOS_100, servico, sufixo } from "./ambiente";

type U = Awaited<ReturnType<typeof criarUsuario>>;
let rh: U, entrevistador: U, gestorB: U;
let vaga: { id: string; slug: string };
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const amanha = () => new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);

async function candidatar(slug: string) {
  const s = sufixo();
  const r = await servico().rpc("registrar_candidatura", {
    p: {
      vaga_slug: slug,
      nome: "Pessoa Agenda",
      email: `ag-${s}@teste.local`,
      telefone: "34999990000",
      telefone_normalizado: `+55349${Math.floor(10000000 + Math.random() * 89999999)}`,
      cidade: "Cidade A",
      storage_path: `teste/${s}.pdf`,
      nome_arquivo: "cv.pdf",
      mime: "application/pdf",
      tamanho: 100,
      sha256: sha(s),
      token_hash: sha(randomBytes(16).toString("hex")),
      dados_formulario: { nome: "Pessoa Agenda" },
    },
  });
  if (r.error) throw r.error;
  return (r.data as { candidatura_id: string }).candidatura_id;
}

beforeAll(async () => {
  const est = await criarEstrutura();
  [rh, entrevistador, gestorB] = await Promise.all([criarUsuario("rh", { mfa: true }), criarUsuario("entrevistador"), criarUsuario("gestor")]);
  await servico().from("usuario_unidades").insert({ usuario_id: gestorB.id, unidade_id: est.unidadeB });
  vaga = await criarVagaServico({ cargo_id: est.cargo, unidade_id: est.unidadeA });
  await rh.cliente.rpc("salvar_criterios_vaga", { p_vaga_id: vaga.id, p_criterios: CRITERIOS_100 });
  const pub = await rh.cliente.rpc("alterar_status_vaga", { p_vaga_id: vaga.id, p_status: "aberta" });
  if (pub.error) throw pub.error;
});

describe("Horários e agendamento pelo RH", () => {
  it("gera horários nas janelas e não duplica", async () => {
    const a = await rh.cliente.rpc("criar_horarios_entrevista", { p_vaga_id: vaga.id, p_data: amanha(), p_janelas: ["08:00-09:00", "14:00-15:00"], p_duracao_min: 30, p_local: "Loja", p_modalidade: "presencial" });
    expect(a.error).toBeNull();
    expect(a.data).toBe(4);
    const b = await rh.cliente.rpc("criar_horarios_entrevista", { p_vaga_id: vaga.id, p_data: amanha(), p_janelas: ["08:00-09:00"], p_duracao_min: 30, p_local: "Loja", p_modalidade: "presencial" });
    expect(b.data).toBe(0);
    const { data: hs } = await rh.cliente.from("entrevista_horarios").select("inicio").eq("vaga_id", vaga.id).order("inicio");
    expect(new Date(hs![0].inicio).toISOString()).toBe(`${amanha()}T11:00:00.000Z`); // 08:00 em Brasília
  });

  it("agenda, move a etapa e não deixa dois candidatos no mesmo horário", async () => {
    const c1 = await candidatar(vaga.slug);
    const c2 = await candidatar(vaga.slug);
    const { data: h } = await rh.cliente.from("entrevista_horarios").select("id").eq("vaga_id", vaga.id).order("inicio").limit(1).single();
    const r1 = await rh.cliente.rpc("agendar_entrevista", { p_candidatura_id: c1, p_horario_id: h!.id });
    expect(r1.error).toBeNull();
    const r2 = await rh.cliente.rpc("agendar_entrevista", { p_candidatura_id: c2, p_horario_id: h!.id });
    expect(r2.error?.message).toMatch(/HORARIO_OCUPADO/);
    const { data: ca } = await rh.cliente.from("candidaturas").select("etapas_funil(codigo)").eq("id", c1).single();
    expect((ca!.etapas_funil as unknown as { codigo: string }).codigo).toBe("entrevista_agendada");
    const ocupado = await rh.cliente.rpc("excluir_horario_entrevista", { p_horario_id: h!.id });
    expect(ocupado.error?.message).toMatch(/HORARIO_OCUPADO/);

    // Realizada leva para "Entrevista realizada"; nunca reprova.
    const fim = await rh.cliente.rpc("atualizar_entrevista", { p_entrevista_id: r1.data, p_status: "realizada" });
    expect(fim.error).toBeNull();
    const { data: ca2 } = await rh.cliente.from("candidaturas").select("encerrada, etapas_funil(codigo)").eq("id", c1).single();
    expect(ca2).toMatchObject({ encerrada: false, etapas_funil: { codigo: "entrevista_realizada" } });
  });

  it("remarcar mantém só uma entrevista ativa", async () => {
    const c = await candidatar(vaga.slug);
    const ini = new Date(Date.now() + 3 * 86400_000);
    const fim = new Date(ini.getTime() + 1800_000);
    await rh.cliente.rpc("agendar_entrevista", { p_candidatura_id: c, p_horario_id: null, p_inicio: ini.toISOString(), p_fim: fim.toISOString(), p_local: "Sala RH" });
    await rh.cliente.rpc("agendar_entrevista", { p_candidatura_id: c, p_horario_id: null, p_inicio: fim.toISOString(), p_fim: new Date(fim.getTime() + 1800_000).toISOString() });
    const { data } = await rh.cliente.from("entrevistas").select("status").eq("candidatura_id", c).order("criado_em");
    expect(data!.map((e) => e.status)).toEqual(["remarcada", "agendada"]);
  });

  it("entrevistador e gestor de outra unidade não agendam nem veem", async () => {
    const c = await candidatar(vaga.slug);
    const e = await entrevistador.cliente.rpc("agendar_entrevista", { p_candidatura_id: c, p_horario_id: null, p_inicio: new Date(Date.now() + 86400_000).toISOString(), p_fim: new Date(Date.now() + 86400_000 + 1800_000).toISOString() });
    expect(e.error?.message).toMatch(/SEM_PERMISSAO/);
    const { data } = await gestorB.cliente.from("entrevista_horarios").select("id").eq("vaga_id", vaga.id);
    expect(data).toEqual([]);
  });
});

describe("Link para o candidato escolher", () => {
  it("mostra só horários livres e reserva o escolhido", async () => {
    const c = await candidatar(vaga.slug);
    const token = randomBytes(32).toString("base64url");
    const g = await rh.cliente.rpc("criar_convite_agendamento", { p_candidatura_id: c, p_token_hash: sha(token), p_dias: 7 });
    expect(g.error).toBeNull();
    const svc = servico();
    const { data: conv } = await svc.rpc("consultar_convite_agendamento", { p_token_hash: sha(token) });
    const c1 = conv as { primeiro_nome: string; horarios: { id: string }[]; entrevista: null };
    expect(c1.primeiro_nome).toBe("Pessoa");
    expect(c1.entrevista).toBeNull();
    expect(c1.horarios.length).toBe(3); // 4 abertos, 1 ocupado
    const esc = await svc.rpc("escolher_horario_convite", { p_token_hash: sha(token), p_horario_id: c1.horarios[0].id });
    expect(esc.error).toBeNull();
    const { data: depois } = await svc.rpc("consultar_convite_agendamento", { p_token_hash: sha(token) });
    expect((depois as { horarios: unknown[]; entrevista: { status: string } }).horarios.length).toBe(2);
    expect((depois as { entrevista: { status: string } }).entrevista.status).toBe("agendada");
    // token errado / link revogado
    expect((await svc.rpc("consultar_convite_agendamento", { p_token_hash: sha("x") })).data).toBeNull();
    await rh.cliente.rpc("criar_convite_agendamento", { p_candidatura_id: c, p_token_hash: sha(token + "novo"), p_dias: 7 });
    expect((await svc.rpc("consultar_convite_agendamento", { p_token_hash: sha(token) })).data).toBeNull();
  });

  it("funções do link não são acessíveis pelo navegador logado", async () => {
    const r = await rh.cliente.rpc("consultar_convite_agendamento", { p_token_hash: sha("x") });
    expect(r.error).not.toBeNull();
  });
});

describe("Análise e busca no currículo", () => {
  it("busca por palavra sem acento e respeita permissão", async () => {
    const c = await candidatar(vaga.slug);
    const svc = servico();
    const { data: ca } = await svc.from("candidaturas").select("curriculo_id").eq("id", c).single();
    await svc.from("curriculos").update({ texto_extraido: "Operador de EMPILHADEIRA e repositor. Experiência em padaria.", status_extracao: "concluido" }).eq("id", ca!.curriculo_id);
    const r = await rh.cliente.rpc("buscar_no_curriculo", { p_vaga_id: vaga.id, p_termos: "empilhadeira padária" });
    expect(r.data).toEqual([c]);
    const nada = await rh.cliente.rpc("buscar_no_curriculo", { p_vaga_id: vaga.id, p_termos: "empilhadeira açougue" });
    expect(nada.data).toEqual([]);
    const sem = await gestorB.cliente.rpc("buscar_no_curriculo", { p_vaga_id: vaga.id, p_termos: "empilhadeira" });
    expect(sem.error?.message).toMatch(/SEM_PERMISSAO/);
  });

  it("análise da IA: RH lê, mas não grava pelo navegador", async () => {
    const c = await candidatar(vaga.slug);
    await servico().from("analises_ia").insert({ candidatura_id: c, versao_prompt: "teste", status: "concluida", nota: 80 });
    const { data } = await rh.cliente.from("analises_ia").select("nota").eq("candidatura_id", c);
    expect(data).toEqual([{ nota: 80 }]);
    const ins = await rh.cliente.from("analises_ia").insert({ candidatura_id: c, versao_prompt: "x", status: "concluida", nota: 100 });
    expect(ins.error).not.toBeNull();
  });
});
