/**
 * Excluir vaga no navegador: rascunho sem candidaturas é excluído (com confirmação);
 * vaga com candidatura mostra o aviso e não tem o botão.
 * Roda contra o Supabase LOCAL.
 */
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { authenticator } from "otplib";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const s = randomUUID().slice(0, 6);
const SENHA = "SenhaAdmin12345";
const EMAIL = `rh-excluir-${s}@teste.local`;
const SAIDA = path.join(process.cwd(), "tests/e2e/capturas");
fs.mkdirSync(SAIDA, { recursive: true });
const URL_SB = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const servico = () => createClient(URL_SB, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

let segredo = "";
let rascunhoId = "";
let comCandidatoId = "";
const TITULO_RASCUNHO = `Repositor criado por engano ${s}`;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const db = servico();
  const { data: u, error } = await db.auth.admin.createUser({ email: EMAIL, password: SENHA, email_confirm: true });
  if (error) throw error;
  await db.from("usuarios").insert({ id: u.user.id, nome: "RH Excluir", email: EMAIL, papel: "rh" });
  const cli = createClient(URL_SB, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  await cli.auth.signInWithPassword({ email: EMAIL, password: SENHA });
  const en = await cli.auth.mfa.enroll({ factorType: "totp" });
  if (en.error) throw en.error;
  segredo = en.data.totp.secret;
  await cli.auth.mfa.challengeAndVerify({ factorId: en.data.id, code: authenticator.generate(segredo) });

  const { data: un } = await db.from("unidades").insert({ nome: `Loja Excluir ${s}`, cidade: "Sacramento", uf: "MG" }).select("id").single();
  const { data: cg } = await db.from("cargos").insert({ nome: `Repositor ${s}` }).select("id").single();
  const base = { cargo_id: cg!.id, unidade_id: un!.id, descricao: "Reposição de mercadorias.", atividades: "Abastecer gôndolas." };
  const { data: r } = await db.from("vagas").insert({ ...base, slug: `repositor-engano-${s}`, titulo: TITULO_RASCUNHO }).select("id").single();
  rascunhoId = r!.id;
  const slug = `repositor-candidatos-${s}`;
  const { data: v } = await db.from("vagas").insert({ ...base, slug, titulo: `Repositor com candidatos ${s}` }).select("id").single();
  comCandidatoId = v!.id;
  await cli.rpc("salvar_criterios_vaga", { p_vaga_id: comCandidatoId, p_criterios: [{ nome: "Experiência como repositor", tipo: "experiencia", peso: 100 }] });
  const p = await cli.rpc("alterar_status_vaga", { p_vaga_id: comCandidatoId, p_status: "aberta" });
  if (p.error) throw p.error;
  const c = await db.rpc("registrar_candidatura", {
    p: {
      vaga_slug: slug,
      nome: "Pessoa Teste Excluir",
      email: `px-${s}@teste.local`,
      telefone: "34999990000",
      telefone_normalizado: `+55349${Math.floor(10000000 + Math.random() * 89999999)}`,
      cidade: "Sacramento",
      storage_path: `teste/${s}.pdf`,
      nome_arquivo: "cv.pdf",
      mime: "application/pdf",
      tamanho: 100,
      sha256: sha(s),
      token_hash: sha(randomBytes(16).toString("hex")),
      dados_formulario: { nome: "Pessoa Teste Excluir" },
    },
  });
  if (c.error) throw c.error;
});

async function entrar(page: Page) {
  await page.goto("/rh/entrar");
  await page.locator("#email").fill(EMAIL);
  await page.getByLabel("Senha").fill(SENHA);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/\/rh\/mfa/);
  await page.getByLabel("Código do aplicativo").fill(authenticator.generate(segredo));
  await page.getByRole("button", { name: /Verificar|Ativar e entrar/ }).click();
  await page.waitForURL(/\/rh$/);
}

test("rascunho sem candidaturas: excluir com confirmação", async ({ page }) => {
  await entrar(page);
  await page.goto(`/rh/vagas/${rascunhoId}`);
  await page.getByRole("button", { name: "Excluir vaga" }).click();
  await expect(page.getByText(/Tem certeza que deseja excluir a vaga/)).toBeVisible();
  await page.screenshot({ path: path.join(SAIDA, "excluir-01-confirmacao.png"), fullPage: true });
  await page.getByRole("button", { name: "Não, voltar" }).click();
  await expect(page.getByText(/Tem certeza/)).toHaveCount(0);
  await page.getByRole("button", { name: "Excluir vaga" }).click();
  await page.getByRole("button", { name: "Sim, excluir" }).click();
  await page.waitForURL(/\/rh\/vagas\?excluida=1/);
  await expect(page.getByText("Vaga excluída.", { exact: false })).toBeVisible();
  await expect(page.getByText(TITULO_RASCUNHO)).toHaveCount(0);
  await page.screenshot({ path: path.join(SAIDA, "excluir-02-lista.png"), fullPage: true });
  const { data: log } = await servico().from("logs_auditoria").select("id").eq("acao", "excluir_vaga").eq("entidade_id", rascunhoId);
  expect(log).toHaveLength(1);
});

test("vaga com candidatura: sem botão, com orientação", async ({ page }) => {
  await entrar(page);
  await page.goto(`/rh/vagas/${comCandidatoId}`);
  await expect(page.getByText(/tem 1 candidatura e não pode ser excluída/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Excluir vaga" })).toHaveCount(0);
  await page.screenshot({ path: path.join(SAIDA, "excluir-03-com-candidatos.png"), fullPage: true });
});
