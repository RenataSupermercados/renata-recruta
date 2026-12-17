import { beforeAll, describe, expect, it } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import { criarEstrutura, criarUsuario, criarVagaServico, CRITERIOS_100, servico, sufixo } from "./ambiente";

type U = Awaited<ReturnType<typeof criarUsuario>>;
let rh: U, gestor: U;
let est: Awaited<ReturnType<typeof criarEstrutura>>;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

beforeAll(async () => {
  est = await criarEstrutura();
  [rh, gestor] = await Promise.all([criarUsuario("rh", { mfa: true }), criarUsuario("gestor", { mfa: true })]);
  await servico().from("usuario_unidades").insert({ usuario_id: gestor.id, unidade_id: est.unidadeA });
});

describe("excluir vaga", () => {
  it("RH exclui vaga sem candidaturas e a exclusão fica na auditoria", async () => {
    const vaga = await criarVagaServico({ cargo_id: est.cargo, unidade_id: est.unidadeA });
    const r = await rh.cliente.rpc("excluir_vaga", { p_vaga_id: vaga.id });
    expect(r.error).toBeNull();
    const { data: resta } = await servico().from("vagas").select("id").eq("id", vaga.id);
    expect(resta).toHaveLength(0);
    const { data: hist } = await servico().from("vaga_status_historico").select("id").eq("vaga_id", vaga.id);
    expect(hist).toHaveLength(0);
    const { data: log } = await servico().from("logs_auditoria").select("usuario_id, detalhes").eq("acao", "excluir_vaga").eq("entidade_id", vaga.id);
    expect(log).toHaveLength(1);
    expect(log![0].usuario_id).toBe(rh.id);
    expect(log![0].detalhes.titulo).toMatch(/^Vaga teste/);
  });

  it("quem não gerencia vagas não consegue excluir", async () => {
    const vaga = await criarVagaServico({ cargo_id: est.cargo, unidade_id: est.unidadeA });
    const r = await gestor.cliente.rpc("excluir_vaga", { p_vaga_id: vaga.id });
    expect(r.error?.message).toMatch(/SEM_PERMISSAO/);
    const { data: resta } = await servico().from("vagas").select("id").eq("id", vaga.id);
    expect(resta).toHaveLength(1);
  });

  it("vaga com candidatura não pode ser excluída", async () => {
    const vaga = await criarVagaServico({ cargo_id: est.cargo, unidade_id: est.unidadeA });
    await rh.cliente.rpc("salvar_criterios_vaga", { p_vaga_id: vaga.id, p_criterios: CRITERIOS_100 });
    const pub = await rh.cliente.rpc("alterar_status_vaga", { p_vaga_id: vaga.id, p_status: "aberta" });
    expect(pub.error).toBeNull();
    const s = sufixo();
    const cand = await servico().rpc("registrar_candidatura", {
      p: {
        vaga_slug: vaga.slug,
        nome: "Pessoa Exclusão",
        email: `ex-${s}@teste.local`,
        telefone: "34999990000",
        telefone_normalizado: `+55349${Math.floor(10000000 + Math.random() * 89999999)}`,
        cidade: "Cidade A",
        storage_path: `teste/${s}.pdf`,
        nome_arquivo: "cv.pdf",
        mime: "application/pdf",
        tamanho: 100,
        sha256: sha(s),
        token_hash: sha(randomBytes(16).toString("hex")),
        dados_formulario: { nome: "Pessoa Exclusão" },
      },
    });
    expect(cand.error).toBeNull();
    const r = await rh.cliente.rpc("excluir_vaga", { p_vaga_id: vaga.id });
    expect(r.error?.message).toMatch(/VAGA_COM_CANDIDATURAS/);
    const { data: resta } = await servico().from("vagas").select("id").eq("id", vaga.id);
    expect(resta).toHaveLength(1);
  });

  it("DELETE direto na tabela continua bloqueado", async () => {
    const vaga = await criarVagaServico({ cargo_id: est.cargo, unidade_id: est.unidadeA });
    const r = await rh.cliente.from("vagas").delete().eq("id", vaga.id);
    expect(r.error).not.toBeNull();
    const { data: resta } = await servico().from("vagas").select("id").eq("id", vaga.id);
    expect(resta).toHaveLength(1);
  });
});
