import { beforeAll, describe, expect, it } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import { criarEstrutura, criarUsuario, criarVagaServico, servico, sufixo } from "./ambiente";

type U = Awaited<ReturnType<typeof criarUsuario>>;
let rh: U, gestor: U;
let est: Awaited<ReturnType<typeof criarEstrutura>>;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

beforeAll(async () => {
  est = await criarEstrutura();
  [rh, gestor] = await Promise.all([criarUsuario("rh", { mfa: true }), criarUsuario("gestor", { mfa: true })]);
});

async function candidatar(slug: string, opcoes: { bancoTalentos?: boolean } = {}) {
  const s = sufixo();
  const r = await servico().rpc("registrar_candidatura", {
    p: {
      vaga_slug: slug,
      nome: `Pessoa Retenção ${s}`,
      email: `ret-${s}@teste.local`,
      telefone: "34999990000",
      telefone_normalizado: `+55349${Math.floor(10000000 + Math.random() * 89999999)}`,
      cidade: "Cidade A",
      storage_path: `teste/${s}.pdf`,
      nome_arquivo: `CV Pessoa ${s}.pdf`,
      mime: "application/pdf",
      tamanho: 100,
      sha256: sha(s),
      token_hash: sha(randomBytes(16).toString("hex")),
      dados_formulario: { nome: `Pessoa Retenção ${s}`, experiencias: "Caixa" },
      consentimento_banco_talentos: opcoes.bancoTalentos ?? false,
    },
  });
  expect(r.error).toBeNull();
  const candidaturaId = (r.data as { candidatura_id: string }).candidatura_id;
  const { data } = await servico().from("candidaturas").select("candidato_id").eq("id", candidaturaId).single();
  return { candidaturaId, candidatoId: data!.candidato_id as string };
}

async function encerrarHa(candidaturaId: string, meses: number) {
  const db = servico();
  expect((await db.from("candidaturas").update({ encerrada: true }).eq("id", candidaturaId)).error).toBeNull();
  const data = new Date();
  data.setMonth(data.getMonth() - meses);
  expect((await db.from("candidaturas").update({ encerrada_em: data.toISOString() }).eq("id", candidaturaId)).error).toBeNull();
}

describe("retenção de dados (LGPD)", () => {
  it("encerrar a candidatura marca a data de encerramento", async () => {
    const vaga = await criarVagaServico({ cargo_id: est.cargo, unidade_id: est.unidadeA, status: "aberta" });
    const c = await candidatar(vaga.slug);
    await servico().from("candidaturas").update({ encerrada: true }).eq("id", c.candidaturaId);
    const { data } = await servico().from("candidaturas").select("encerrada_em").eq("id", c.candidaturaId).single();
    expect(data!.encerrada_em).not.toBeNull();
  });

  it("anonimiza quem passou do prazo e mantém quem está no prazo ou no banco de talentos", async () => {
    const vaga = await criarVagaServico({ cargo_id: est.cargo, unidade_id: est.unidadeA, status: "aberta" });
    const vencido = await candidatar(vaga.slug);
    const banco = await candidatar(vaga.slug, { bancoTalentos: true });
    const recente = await candidatar(vaga.slug);
    await encerrarHa(vencido.candidaturaId, 13);
    await encerrarHa(banco.candidaturaId, 13);
    await encerrarHa(recente.candidaturaId, 2);

    const r = await servico().rpc("aplicar_retencao", { p_limite: 500 });
    expect(r.error).toBeNull();

    const { data: pessoas } = await servico()
      .from("candidatos")
      .select("id, nome, email, telefone, anonimizado_em")
      .in("id", [vencido.candidatoId, banco.candidatoId, recente.candidatoId]);
    const porId = new Map((pessoas ?? []).map((p) => [p.id, p]));
    expect(porId.get(vencido.candidatoId)).toMatchObject({ nome: "Candidato anonimizado", email: null, telefone: null });
    expect(porId.get(vencido.candidatoId)!.anonimizado_em).not.toBeNull();
    expect(porId.get(banco.candidatoId)!.anonimizado_em).toBeNull();
    expect(porId.get(recente.candidatoId)!.anonimizado_em).toBeNull();

    const { data: cv } = await servico().from("curriculos").select("nome_arquivo, excluido_em, texto_extraido").eq("candidato_id", vencido.candidatoId).single();
    expect(cv).toMatchObject({ nome_arquivo: "curriculo-removido.pdf", texto_extraido: null });
    expect(cv!.excluido_em).not.toBeNull();

    // Os números dos indicadores continuam: a candidatura fica, sem os dados pessoais.
    const { data: ca } = await servico().from("candidaturas").select("vaga_id, origem, recebida_em, dados_formulario").eq("id", vencido.candidaturaId).single();
    expect(ca).toMatchObject({ vaga_id: vaga.id, origem: "site", dados_formulario: {} });

    const { data: log } = await servico().from("logs_auditoria").select("acao").eq("acao", "anonimizar_candidato").eq("entidade_id", vencido.candidatoId);
    expect(log).toHaveLength(1);
  });

  it("não anonimiza quem ainda tem processo em andamento em outra vaga", async () => {
    const vaga1 = await criarVagaServico({ cargo_id: est.cargo, unidade_id: est.unidadeA, status: "aberta" });
    const vaga2 = await criarVagaServico({ cargo_id: est.cargo, unidade_id: est.unidadeA, status: "aberta" });
    const s = sufixo();
    const base = {
      nome: `Pessoa Duas Vagas ${s}`,
      email: `duas-${s}@teste.local`,
      telefone: "34999990000",
      telefone_normalizado: `+55349${Math.floor(10000000 + Math.random() * 89999999)}`,
      cidade: "Cidade A",
      mime: "application/pdf",
      tamanho: 100,
      dados_formulario: {},
    };
    const ids: string[] = [];
    for (const v of [vaga1, vaga2]) {
      const t = sufixo();
      const r = await servico().rpc("registrar_candidatura", {
        p: { ...base, vaga_slug: v.slug, storage_path: `teste/${t}.pdf`, nome_arquivo: "cv.pdf", sha256: sha(t), token_hash: sha(randomBytes(16).toString("hex")) },
      });
      expect(r.error).toBeNull();
      ids.push((r.data as { candidatura_id: string }).candidatura_id);
    }
    await encerrarHa(ids[0]!, 13);
    expect((await servico().rpc("aplicar_retencao", { p_limite: 500 })).error).toBeNull();
    const { data } = await servico().from("candidatos").select("anonimizado_em").eq("email_normalizado", base.email).single();
    expect(data!.anonimizado_em).toBeNull();
  });

  it("RH pode anonimizar por pedido de eliminação; gestor não", async () => {
    const vaga = await criarVagaServico({ cargo_id: est.cargo, unidade_id: est.unidadeA, status: "aberta" });
    const c = await candidatar(vaga.slug);
    const negado = await gestor.cliente.rpc("anonimizar_candidato", { p_candidato_id: c.candidatoId, p_motivo: "Pedido de eliminação" });
    expect(negado.error?.message).toMatch(/SEM_PERMISSAO/);
    const ok = await rh.cliente.rpc("anonimizar_candidato", { p_candidato_id: c.candidatoId, p_motivo: "Pedido de eliminação" });
    expect(ok.error).toBeNull();
    expect(ok.data).toBe(true);
  });

  it("a rotina não pode ser chamada por usuários do painel", async () => {
    const r = await rh.cliente.rpc("aplicar_retencao", { p_limite: 1 });
    expect(r.error).not.toBeNull();
  });
});
