import { beforeAll, describe, expect, it } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import { anonimo, criarEstrutura, criarUsuario, criarVagaServico, CRITERIOS_100, servico, sufixo } from "./ambiente";

type U = Awaited<ReturnType<typeof criarUsuario>>;
let est: Awaited<ReturnType<typeof criarEstrutura>>;
let admin: U, rh: U, rhSemMfa: U, gestor: U, entrevistador: U, inativo: U;
let vagaA: { id: string; slug: string }, vagaB: { id: string; slug: string };

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

async function candidatar(slug: string, email: string, telefone: string) {
  const token = randomBytes(32).toString("base64url");
  const r = await servico().rpc("registrar_candidatura", {
    p: {
      vaga_slug: slug,
      nome: "Pessoa Teste",
      email,
      telefone,
      telefone_normalizado: telefone,
      cidade: "Cidade A",
      storage_path: `teste/${sufixo()}.pdf`,
      nome_arquivo: "cv.pdf",
      mime: "application/pdf",
      tamanho: 100,
      sha256: sha(sufixo()),
      token_hash: sha(token),
      dados_formulario: { nome: "Pessoa Teste" },
    },
  });
  return { ...r, token };
}

beforeAll(async () => {
  est = await criarEstrutura();
  [admin, rh, rhSemMfa, gestor, entrevistador, inativo] = await Promise.all([
    criarUsuario("admin", { mfa: true }),
    criarUsuario("rh", { mfa: true }),
    criarUsuario("rh"),
    criarUsuario("gestor", { unidades: [] }),
    criarUsuario("entrevistador"),
    criarUsuario("rh", { mfa: true, ativo: false }),
  ]);
  await servico().from("usuario_unidades").insert({ usuario_id: gestor.id, unidade_id: est.unidadeA });
  vagaA = await criarVagaServico({ cargo_id: est.cargo, unidade_id: est.unidadeA, salario: 2000, salario_divulgar: false });
  vagaB = await criarVagaServico({ cargo_id: est.cargo, unidade_id: est.unidadeB });
});

describe("Acesso anônimo (portal público)", () => {
  it("não lê tabelas internas", async () => {
    const db = anonimo();
    for (const t of ["vagas", "candidatos", "candidaturas", "curriculos", "usuarios", "logs_auditoria", "configuracoes", "links_acompanhamento"]) {
      const { data, error } = await db.from(t).select("*").limit(1);
      expect(error !== null || (data ?? []).length === 0, `anon leu ${t}`).toBe(true);
    }
  });
  it("não executa funções de servidor", async () => {
    const { error } = await anonimo().rpc("registrar_candidatura", { p: {} });
    expect(error).not.toBeNull();
  });
  it("não baixa nem lista currículos", async () => {
    const { data } = await anonimo().storage.from("curriculos").list("");
    expect(data ?? []).toHaveLength(0);
  });
});

describe("MFA e situação da conta", () => {
  it("RH sem segundo fator não acessa dados", async () => {
    const { data } = await rhSemMfa.cliente.from("vagas").select("id");
    expect(data).toHaveLength(0);
    const { data: perms } = await rhSemMfa.cliente.rpc("minhas_permissoes");
    expect(perms).toHaveLength(0);
  });
  it("usuário inativo não acessa nada", async () => {
    const { data } = await inativo.cliente.from("vagas").select("id");
    expect(data).toHaveLength(0);
  });
  it("RH com MFA vê todas as vagas", async () => {
    const { data } = await rh.cliente.from("vagas").select("id").in("id", [vagaA.id, vagaB.id]);
    expect(data).toHaveLength(2);
  });
});

describe("Ciclo da vaga (RH)", () => {
  let vaga: string;
  it("cria vaga apenas como rascunho", async () => {
    const proibida = await rh.cliente.from("vagas").insert({ slug: `x-${sufixo()}`, titulo: "Aberta direto", cargo_id: est.cargo, unidade_id: est.unidadeA, status: "aberta" });
    expect(proibida.error).not.toBeNull();
    const { data, error } = await rh.cliente
      .from("vagas")
      .insert({ slug: `rh-${sufixo()}`, titulo: "Vaga do RH", cargo_id: est.cargo, unidade_id: est.unidadeA, descricao: "D", atividades: "A" })
      .select("id")
      .single();
    expect(error).toBeNull();
    vaga = data!.id;
  });
  it("não publica com pesos diferentes de 100", async () => {
    await rh.cliente.rpc("salvar_criterios_vaga", { p_vaga_id: vaga, p_criterios: [{ nome: "Exp", tipo: "experiencia", peso: 50 }] });
    const { error } = await rh.cliente.rpc("alterar_status_vaga", { p_vaga_id: vaga, p_status: "aberta" });
    expect(error?.message).toMatch(/PESOS_INVALIDOS/);
  });
  it("recusa eliminatório sem justificativa legal", async () => {
    const { error } = await rh.cliente.rpc("salvar_criterios_vaga", { p_vaga_id: vaga, p_criterios: [{ nome: "X", tipo: "eliminatorio", peso: 0 }] });
    expect(error).not.toBeNull();
  });
  it("publica com 100 pontos e congela a versão dos critérios", async () => {
    expect((await rh.cliente.rpc("salvar_criterios_vaga", { p_vaga_id: vaga, p_criterios: CRITERIOS_100 })).data).toBe(100);
    expect((await rh.cliente.rpc("alterar_status_vaga", { p_vaga_id: vaga, p_status: "aberta" })).error).toBeNull();
    const { data: v } = await rh.cliente.from("vagas").select("status, versao_criterios, publicada_em").eq("id", vaga).single();
    expect(v).toMatchObject({ status: "aberta", versao_criterios: 1 });
    expect(v!.publicada_em).not.toBeNull();
    const { data: versoes } = await rh.cliente.from("vaga_criterios_versoes").select("versao, criterios").eq("vaga_id", vaga);
    expect(versoes).toHaveLength(1);
    expect(versoes![0]!.criterios).toHaveLength(3);
  });
  it("alterar critérios de vaga publicada gera nova versão", async () => {
    const novos = [{ ...CRITERIOS_100[0], peso: 70 }, { ...CRITERIOS_100[1], peso: 30 }];
    expect((await rh.cliente.rpc("salvar_criterios_vaga", { p_vaga_id: vaga, p_criterios: novos })).error).toBeNull();
    const { data: v } = await rh.cliente.from("vagas").select("versao_criterios").eq("id", vaga).single();
    expect(v!.versao_criterios).toBe(2);
  });
  it("não muda status por UPDATE direto", async () => {
    const { error } = await rh.cliente.from("vagas").update({ status: "encerrada" }).eq("id", vaga);
    expect(error).not.toBeNull();
  });
  it("exige motivo para pausar", async () => {
    const { error } = await rh.cliente.rpc("alterar_status_vaga", { p_vaga_id: vaga, p_status: "pausada" });
    expect(error?.message).toMatch(/MOTIVO_OBRIGATORIO/);
  });
  it("recusa transição inválida", async () => {
    const { error } = await rh.cliente.rpc("alterar_status_vaga", { p_vaga_id: vaga, p_status: "rascunho" });
    expect(error?.message).toMatch(/TRANSICAO_INVALIDA/);
  });
  it("duplica com critérios, como rascunho", async () => {
    const { data: nova, error } = await rh.cliente.rpc("duplicar_vaga", { p_vaga_id: vaga, p_novo_slug: `dup-${sufixo()}` });
    expect(error).toBeNull();
    const { data: v } = await rh.cliente.from("vagas").select("status, duplicada_de").eq("id", nova).single();
    expect(v).toMatchObject({ status: "rascunho", duplicada_de: vaga });
    const { count } = await rh.cliente.from("vaga_criterios").select("id", { count: "exact", head: true }).eq("vaga_id", nova);
    expect(count).toBe(2);
  });
  it("vaga publicada aparece no portal sem salário não autorizado", async () => {
    await servico().rpc("salvar_criterios_vaga", { p_vaga_id: vagaA.id, p_criterios: CRITERIOS_100 });
    // publica a vaga A como RH
    expect((await rh.cliente.rpc("salvar_criterios_vaga", { p_vaga_id: vagaA.id, p_criterios: CRITERIOS_100 })).error).toBeNull();
    expect((await rh.cliente.rpc("alterar_status_vaga", { p_vaga_id: vagaA.id, p_status: "aberta" })).error).toBeNull();
    const { data } = await anonimo().from("vagas_publicas").select("*").eq("slug", vagaA.slug).single();
    expect(data!.salario).toBeNull();
    const rascunho = await anonimo().from("vagas_publicas").select("id").eq("slug", vagaB.slug);
    expect(rascunho.data).toHaveLength(0);
  });
});

describe("Gestor e entrevistador", () => {
  it("gestor vê só vagas da sua unidade", async () => {
    const { data } = await gestor.cliente.from("vagas").select("id").in("id", [vagaA.id, vagaB.id]);
    expect(data!.map((v) => v.id)).toEqual([vagaA.id]);
  });
  it("gestor não edita vagas", async () => {
    const { data } = await gestor.cliente.from("vagas").update({ titulo: "Hack" }).eq("id", vagaA.id).select("id");
    expect(data ?? []).toHaveLength(0);
  });
  it("gestor vê candidaturas da unidade, mas não os contatos", async () => {
    const r = await candidatar(vagaA.slug, `g-${sufixo()}@teste.local`, `+55119${Math.floor(10000000 + Math.random() * 89999999)}`);
    expect(r.error).toBeNull();
    const { data: cands } = await gestor.cliente.from("candidaturas").select("id").eq("vaga_id", vagaA.id);
    expect((cands ?? []).length).toBeGreaterThan(0);
    const { data: pessoas } = await gestor.cliente.from("candidatos").select("email");
    expect(pessoas).toHaveLength(0);
  });
  it("entrevistador não vê vagas nem auditoria", async () => {
    expect((await entrevistador.cliente.from("vagas").select("id")).data).toHaveLength(0);
    expect((await entrevistador.cliente.from("logs_auditoria").select("id")).data).toHaveLength(0);
  });
});

describe("Candidatura, duplicados e acompanhamento", () => {
  it("mesmo e-mail e telefone reaproveita o cadastro; só e-mail marca possível duplicado", async () => {
    const email = `d-${sufixo()}@teste.local`;
    const tel = `+55119${Math.floor(10000000 + Math.random() * 89999999)}`;
    const a = await candidatar(vagaA.slug, email, tel);
    expect(a.error).toBeNull();
    // mesma pessoa, outra vaga publicada
    const novaVaga = await criarVagaServico({ cargo_id: est.cargo, unidade_id: est.unidadeA });
    await rh.cliente.rpc("salvar_criterios_vaga", { p_vaga_id: novaVaga.id, p_criterios: CRITERIOS_100 });
    await rh.cliente.rpc("alterar_status_vaga", { p_vaga_id: novaVaga.id, p_status: "aberta" });
    const b = await candidatar(novaVaga.slug, email, tel);
    expect((b.data as { candidato_id: string }).candidato_id).toBe((a.data as { candidato_id: string }).candidato_id);
    const c = await candidatar(novaVaga.slug, email, `+55219${Math.floor(10000000 + Math.random() * 89999999)}`);
    const novoId = (c.data as { candidato_id: string }).candidato_id;
    expect(novoId).not.toBe((a.data as { candidato_id: string }).candidato_id);
    const { data: dup } = await rh.cliente.from("possiveis_duplicados").select("motivo, status").eq("candidato_b", novoId);
    expect(dup).toEqual([{ motivo: "mesmo_email", status: "pendente" }]);
  });
  it("não aceita candidatura em vaga em rascunho", async () => {
    const r = await candidatar(vagaB.slug, `r-${sufixo()}@teste.local`, "+5511900000000");
    expect(r.error?.message).toMatch(/VAGA_INDISPONIVEL/);
  });
  it("link de acompanhamento funciona só com o token correto", async () => {
    const r = await candidatar(vagaA.slug, `t-${sufixo()}@teste.local`, `+55119${Math.floor(10000000 + Math.random() * 89999999)}`);
    const ok = await servico().rpc("consultar_acompanhamento", { p_token_hash: sha(r.token) });
    expect(ok.data).toMatchObject({ situacao: "Candidatura recebida", primeiro_nome: "Pessoa" });
    expect(JSON.stringify(ok.data)).not.toMatch(/@teste\.local/);
    const errado = await servico().rpc("consultar_acompanhamento", { p_token_hash: sha("outro") });
    expect(errado.data).toBeNull();
    const pedido = await servico().rpc("registrar_solicitacao_titular", { p_token_hash: sha(r.token), p_tipo: "acesso", p_descricao: "Quero meus dados" });
    expect(pedido.error).toBeNull();
    const { data: lista } = await rh.cliente.from("solicitacoes_titular").select("id").eq("id", pedido.data);
    expect(lista).toHaveLength(1);
    const { data: gestorVe } = await gestor.cliente.from("solicitacoes_titular").select("id");
    expect(gestorVe).toHaveLength(0);
  });
  it("tabelas de token e fila não são acessíveis pela equipe", async () => {
    expect((await admin.cliente.from("links_acompanhamento").select("id")).error).not.toBeNull();
    expect((await admin.cliente.from("fila_tarefas").select("id")).error).not.toBeNull();
  });
});

describe("Auditoria", () => {
  it("registra alterações e só o administrador lê", async () => {
    const { data: adm } = await admin.cliente.from("logs_auditoria").select("id, acao").eq("entidade_id", vagaA.id);
    expect((adm ?? []).length).toBeGreaterThan(0);
    const { data: rhVe } = await rh.cliente.from("logs_auditoria").select("id");
    expect(rhVe).toHaveLength(0);
  });
  it("ninguém altera ou apaga registros", async () => {
    const { data: um } = await admin.cliente.from("logs_auditoria").select("id").limit(1).single();
    const upd = await admin.cliente.from("logs_auditoria").update({ acao: "x" }).eq("id", um!.id);
    expect(upd.error).not.toBeNull();
    const del = await admin.cliente.from("logs_auditoria").delete().eq("id", um!.id);
    expect(del.error).not.toBeNull();
  });
});
