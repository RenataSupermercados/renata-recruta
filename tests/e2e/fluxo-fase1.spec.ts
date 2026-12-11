/**
 * Fluxo completo da Fase 1 no navegador (Testes 1, 2, 7, 8 e 10 do plano):
 * login com MFA → cadastros → vaga com critérios → publicação → candidatura com currículo →
 * acompanhamento e pedido LGPD → conferência no painel e na auditoria → telas no celular.
 * Roda contra o Supabase LOCAL; cria registros de teste identificados pelo sufixo.
 */
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { authenticator } from "otplib";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const s = randomUUID().slice(0, 6);
const SENHA = "SenhaAdmin12345";
const EMAIL = `admin-e2e-${s}@teste.local`;
const UNIDADE = `Loja Teste ${s}`;
const CARGO = `Operador de Caixa ${s}`;
const TITULO = `Operador de Caixa Teste ${s}`;
const SAIDA = path.join(process.cwd(), "tests/e2e/capturas");
fs.mkdirSync(SAIDA, { recursive: true });

let segredoMfa = "";

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  const { data, error } = await db.auth.admin.createUser({ email: EMAIL, password: SENHA, email_confirm: true });
  if (error) throw error;
  await db.from("usuarios").insert({ id: data.user.id, nome: "Admin E2E", email: EMAIL, papel: "admin" });
});

async function entrar(page: Page) {
  await page.goto("/rh/entrar");
  await page.locator("#email").fill(EMAIL);
  await page.getByLabel("Senha").fill(SENHA);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/\/rh\/mfa/);
  if (!segredoMfa) {
    const chave = page.locator("code.font-mono");
    await expect(chave).toBeVisible();
    segredoMfa = (await chave.textContent())!.trim();
  }
  await page.getByLabel("Código do aplicativo").fill(authenticator.generate(segredoMfa));
  await page.getByRole("button", { name: /Ativar e entrar|Verificar/ }).click();
  await page.waitForURL(/\/rh$/);
}

test("painel exige login", async ({ page }) => {
  await page.goto("/rh/vagas");
  await expect(page).toHaveURL(/\/rh\/entrar/);
});

test("senha errada não entra", async ({ page }) => {
  await page.goto("/rh/entrar");
  await page.locator("#email").fill(EMAIL);
  await page.getByLabel("Senha").fill("errada123456");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
});

test("Teste 1: cadastros, vaga com critérios e publicação", async ({ page }) => {
  await entrar(page);
  await expect(page.getByRole("heading", { name: /Olá, Admin/ })).toBeVisible();
  await page.screenshot({ path: `${SAIDA}/01-resumo.png`, fullPage: true });

  await page.goto("/rh/configuracoes/unidades");
  await page.getByLabel("Nome da unidade").fill(UNIDADE);
  await page.getByLabel("Endereço").fill("Rua das Flores, 100");
  await page.locator("#cidade").fill("Campinas");
  await page.getByLabel("UF").fill("SP");
  await page.getByRole("button", { name: "Cadastrar unidade" }).click();
  await expect(page.getByText("Cadastro criado.")).toBeVisible();
  await expect(page.getByRole("cell", { name: new RegExp(UNIDADE) })).toBeVisible();

  await page.goto("/rh/configuracoes/departamentos");
  await page.getByLabel("Nome").fill(`Frente de caixa ${s}`);
  await page.getByRole("button", { name: "Cadastrar" }).click();
  await expect(page.getByText("Cadastro criado.")).toBeVisible();

  await page.goto("/rh/configuracoes/cargos");
  await page.getByLabel("Nome do cargo").fill(CARGO);
  await page.getByLabel("Departamento").selectOption({ label: `Frente de caixa ${s}` });
  await page.getByLabel("Descrição").fill("Atendimento ao cliente no caixa.");
  await page.getByLabel("Principais atividades").fill("Registrar compras, receber pagamentos, fechar o caixa.");
  await page.getByRole("button", { name: "Cadastrar cargo" }).click();
  await page.waitForURL(/\/rh\/configuracoes\/cargos\/[0-9a-f-]{36}/);
  await page.getByRole("button", { name: "Começar com o modelo sugerido" }).click();
  await expect(page.getByText("Total: 100/100")).toBeVisible();
  await page.getByRole("button", { name: "Salvar critérios" }).click();
  await expect(page.getByText(/Critérios padrão salvos/)).toBeVisible();

  await page.goto("/rh/vagas/nova");
  await page.getByLabel("Cargo").selectOption({ label: CARGO });
  await expect(page.getByLabel("Título da vaga")).toHaveValue(CARGO); // preenchido pelo cargo
  await page.getByLabel("Título da vaga").fill(TITULO);
  await page.getByLabel("Unidade").selectOption({ label: UNIDADE });
  await page.getByLabel("Quantidade de vagas").fill("2");
  await page.getByLabel("Jornada de trabalho").fill("44h semanais");
  await page.getByLabel("Horário de trabalho").fill("14h às 22h20");
  await page.getByLabel("Escala").fill("6x1");
  await page.getByLabel("Salário (R$)").fill("1.900,00");
  await page.getByLabel("Requisitos eliminatórios").fill("Ensino médio completo.");
  await page.getByRole("button", { name: "Criar vaga como rascunho" }).click();
  await page.waitForURL(/\/rh\/vagas\/[0-9a-f-]{36}\?criada=1/);
  await expect(page.getByText("Vaga criada como rascunho")).toBeVisible();
  // critérios do cargo foram copiados
  await expect(page.getByText("Total: 100/100")).toBeVisible();

  await page.getByLabel("Novo status").selectOption({ label: "Publicar (Aberta)" });
  await page.getByRole("button", { name: "Confirmar mudança" }).click();
  await expect(page.getByText('Status alterado para "Aberta"')).toBeVisible();
  await expect(page.locator("a", { hasText: "/vagas/operador-de-caixa-teste" })).toBeVisible();
  await page.screenshot({ path: `${SAIDA}/02-vaga-publicada.png`, fullPage: true });
});

test("Teste 2: candidatura pelo link público com currículo", async ({ page }) => {
  await page.goto("/");
  await page.getByPlaceholder(/Buscar por cargo/).fill(`Teste ${s}`);
  await page.getByRole("button", { name: "Buscar" }).click();
  await page.getByRole("link", { name: new RegExp(TITULO) }).click();
  await expect(page.getByRole("heading", { name: TITULO })).toBeVisible();
  await expect(page.getByText("R$")).toHaveCount(0); // salário não autorizado para divulgação
  await page.getByRole("link", { name: "Candidatar-se a esta vaga" }).click();

  // tentativa sem aceite e sem arquivo
  await page.getByRole("button", { name: "Enviar candidatura" }).click();
  await expect(page.getByText(/Revise os campos|Anexe/).first()).toBeVisible();

  await page.getByLabel("Nome completo").fill("Ana Teste Silva");
  await page.getByLabel("Celular com WhatsApp").fill("(19) 98765-4321");
  await page.locator("#email").fill(`ana-${s}@teste.local`);
  await page.locator("#cidade").fill("Campinas");
  await page.getByLabel("Escolaridade").selectOption("Ensino médio completo");
  await page.getByLabel("Experiências profissionais").fill("Operadora de caixa por 2 anos em supermercado.");
  await page.getByLabel("Quando pode começar").selectOption("Imediata");
  const pdf = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n", "latin1");
  await page.getByLabel("Anexar currículo").setInputFiles({ name: "curriculo-ana.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.getByText(/Li o aviso de privacidade/).click();
  await page.getByText(/autorizo manter meu currículo no banco de talentos/).click();
  await page.getByRole("button", { name: "Enviar candidatura" }).click();

  await page.waitForURL(/\/candidatura\/recebida/);
  await expect(page.getByRole("heading", { name: "Recebemos sua candidatura!" })).toBeVisible();
  await expect(page.getByText(/Nossa equipe de Recursos Humanos analisará seu perfil/)).toBeVisible();
  const link = await page.getByLabel("Link de acompanhamento").inputValue();
  expect(link).toMatch(/\/acompanhar\/[A-Za-z0-9_-]{43}$/);
  await page.screenshot({ path: `${SAIDA}/03-confirmacao.png`, fullPage: true });

  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Olá, Ana" })).toBeVisible();
  await expect(page.getByText("Candidatura recebida")).toBeVisible();
  await expect(page.getByText(`ana-${s}@teste.local`)).toHaveCount(0); // sem dados pessoais expostos
  await page.getByLabel("O que você deseja?").selectOption("acesso");
  await page.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(page.getByText(/Pedido registrado/)).toBeVisible();

  await page.goto("/acompanhar/token-invalido-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  await expect(page.getByRole("heading", { name: "Link inválido ou expirado" })).toBeVisible();
});

test("arquivo malicioso é recusado no envio", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: new RegExp(TITULO) }).click();
  await page.getByRole("link", { name: "Candidatar-se a esta vaga" }).click();
  await page.getByLabel("Nome completo").fill("Teste Arquivo");
  await page.getByLabel("Celular com WhatsApp").fill("(19) 98765-0000");
  await page.locator("#email").fill(`arq-${s}@teste.local`);
  await page.locator("#cidade").fill("Campinas");
  await page.getByLabel("Escolaridade").selectOption("Ensino médio completo");
  await page.getByLabel("Quando pode começar").selectOption("Imediata");
  await page.getByLabel("Anexar currículo").setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ\x90\x00 executavel disfarçado", "latin1") });
  await page.getByText(/Li o aviso de privacidade/).click();
  await page.getByRole("button", { name: "Enviar candidatura" }).click();
  await expect(page.getByText("Formato não aceito. Envie o currículo em PDF ou DOCX.").first()).toBeVisible();
  // Nada do que foi digitado se perde quando o servidor recusa o envio.
  await expect(page.getByLabel("Nome completo")).toHaveValue("Teste Arquivo");
  await expect(page.locator("#cidade")).toHaveValue("Campinas");
});

test("RH vê a candidatura, o pedido LGPD e a auditoria", async ({ page }) => {
  await entrar(page);
  await page.goto("/rh/vagas");
  await page.getByRole("link", { name: TITULO }).click();
  await expect(page.getByRole("cell", { name: /Ana Teste Silva/ })).toBeVisible();
  await expect(page.getByText("Currículo recebido")).toBeVisible();

  await page.goto("/rh/titulares");
  await expect(page.getByText(/Ana Teste Silva/)).toBeVisible();

  await page.goto("/rh/auditoria");
  await expect(page.getByRole("cell", { name: "candidatura_recebida" }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "salvar_criterios_padrao" }).first()).toBeVisible();
});

test("RH convida usuário e o e-mail de convite é enviado", async ({ page }) => {
  await entrar(page);
  await page.goto("/rh/configuracoes/usuarios");
  const email = `gestor-${s}@teste.local`;
  await page.locator("#nome").fill("Gestor Convidado");
  await page.locator("#email").fill(email);
  await page.getByLabel("Perfil").selectOption("gestor");
  await page.getByText(UNIDADE).click();
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect(page.getByText(`Convite enviado para ${email}`)).toBeVisible();
  // Caixa de e-mail local do Supabase (Mailpit)
  const r = await fetch(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
  const json = (await r.json()) as { messages_count: number };
  expect(json.messages_count).toBeGreaterThan(0);
});

test("Teste 10: telas no celular", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "pt-BR" });
  const page = await ctx.newPage();
  await page.goto("/");
  await page.screenshot({ path: `${SAIDA}/04-celular-vagas.png`, fullPage: true });
  await page.getByRole("link", { name: new RegExp(TITULO) }).click();
  await page.screenshot({ path: `${SAIDA}/05-celular-vaga.png`, fullPage: true });
  await page.getByRole("link", { name: "Candidatar-se a esta vaga" }).click();
  await page.screenshot({ path: `${SAIDA}/06-celular-formulario.png`, fullPage: true });
  const largura = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(largura).toBeLessThanOrEqual(390);
  await ctx.close();
});
