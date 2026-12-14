/**
 * Análise de currículos e agendamento de entrevistas no navegador:
 * candidatura com PDF real → leitura automática do currículo → busca por palavra na fila →
 * RH abre horários → gera link → candidato escolhe o horário → agenda em Entrevistas.
 * Roda contra o Supabase LOCAL, sem chave de IA (a IA aparece como "não configurada").
 */
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { authenticator } from "otplib";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const s = randomUUID().slice(0, 6);
const SENHA = "SenhaAdmin12345";
const EMAIL = `rh-agenda-${s}@teste.local`;
const TITULO = `Operador de Caixa Agenda ${s}`;
const SAIDA = path.join(process.cwd(), "tests/e2e/capturas");
fs.mkdirSync(SAIDA, { recursive: true });
const URL_SB = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const servico = () => createClient(URL_SB, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

let segredo = "";
let vagaId = "";
let slug = "";
let linkAgendar = "";

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const db = servico();
  const { data: u, error } = await db.auth.admin.createUser({ email: EMAIL, password: SENHA, email_confirm: true });
  if (error) throw error;
  await db.from("usuarios").insert({ id: u.user.id, nome: "RH Agenda", email: EMAIL, papel: "rh" });
  // Sessão com MFA para publicar a vaga pelas regras do banco.
  const cli = createClient(URL_SB, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  await cli.auth.signInWithPassword({ email: EMAIL, password: SENHA });
  const en = await cli.auth.mfa.enroll({ factorType: "totp" });
  if (en.error) throw en.error;
  segredo = en.data.totp.secret;
  await cli.auth.mfa.challengeAndVerify({ factorId: en.data.id, code: authenticator.generate(segredo) });

  const { data: un } = await db.from("unidades").insert({ nome: `Loja Agenda ${s}`, cidade: "Sacramento", uf: "MG" }).select("id").single();
  const { data: cg } = await db.from("cargos").insert({ nome: `Operador de caixa ${s}` }).select("id").single();
  slug = `operador-caixa-agenda-${s}`;
  const { data: v, error: ev } = await db
    .from("vagas")
    .insert({ slug, titulo: TITULO, cargo_id: cg!.id, unidade_id: un!.id, descricao: "Atendimento no caixa.", atividades: "Registrar compras e receber pagamentos.", requisitos_obrigatorios: "Ensino médio completo." })
    .select("id")
    .single();
  if (ev) throw ev;
  vagaId = v!.id;
  const c = await cli.rpc("salvar_criterios_vaga", {
    p_vaga_id: vagaId,
    p_criterios: [
      { nome: "Experiência como operador de caixa", tipo: "experiencia", peso: 70 },
      { nome: "Ensino médio completo", tipo: "obrigatorio", peso: 30 },
    ],
  });
  if (c.error) throw c.error;
  const p = await cli.rpc("alterar_status_vaga", { p_vaga_id: vagaId, p_status: "aberta" });
  if (p.error) throw p.error;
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

test("candidatura com PDF: o currículo é lido sozinho", async ({ page }) => {
  await page.goto(`/vagas/${slug}/candidatar`);
  await page.getByLabel("Nome completo").fill("Bruna Teste Agenda");
  await page.getByLabel("Celular com WhatsApp").fill("(34) 99876-1234");
  await page.locator("#email").fill(`bruna-${s}@teste.local`);
  await page.locator("#cidade").fill("Sacramento");
  await page.getByLabel("Escolaridade").selectOption("Ensino médio completo");
  await page.getByLabel("Quando pode começar").selectOption("Imediata");
  await page.getByLabel("Anexar currículo").setInputFiles(path.join(process.cwd(), "tests/e2e/arquivos/curriculo-teste.pdf"));
  await page.getByText(/Li o aviso de privacidade/).click();
  await page.getByRole("button", { name: "Enviar candidatura" }).click();
  await page.waitForURL(/\/candidatura\/recebida/);

  // A leitura roda logo depois da resposta ao candidato.
  await expect
    .poll(async () => {
      const { data } = await servico().from("candidaturas").select("curriculos(status_extracao)").eq("vaga_id", vagaId).single();
      return (data?.curriculos as unknown as { status_extracao: string } | null)?.status_extracao;
    }, { timeout: 20_000 })
    .toBe("concluido");
});

test("fila: busca por palavra do currículo", async ({ page }) => {
  await entrar(page);
  await page.goto(`/rh/candidatos?vaga=${vagaId}`);
  await expect(page.getByText("Bruna Teste Agenda")).toBeVisible();
  await page.getByLabel("Buscar no texto do currículo").fill("empilhadeira");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByRole("link", { name: "Bruna Teste Agenda" })).toBeVisible();
  await page.getByLabel("Buscar no texto do currículo").fill("açougueiro");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByText(/Nenhum currículo desta vaga tem "açougueiro"/)).toBeVisible();
});

test("RH abre horários em Entrevistas", async ({ page }) => {
  await entrar(page);
  await page.goto(`/rh/entrevistas?vaga=${vagaId}`);
  await expect(page.getByRole("link", { name: "Entrevistas" })).toHaveAttribute("aria-current", "page");
  const dia = new Date(Date.now() + 2 * 86400_000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  await page.locator("#vaga_id_h").selectOption(vagaId);
  await page.locator("#data_h").fill(dia);
  await page.locator("#janelas_h").fill("08:30-10:00");
  await page.getByRole("button", { name: "Abrir horários" }).click();
  await expect(page.getByText("3 horário(s) criado(s).")).toBeVisible();
  await expect(page.getByText("Horários livres", { exact: true })).toBeVisible();
});

test("ficha: leitura do currículo, aviso da IA e link de agendamento", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await entrar(page);
  await page.goto(`/rh/candidatos?vaga=${vagaId}`);
  await page.getByRole("link", { name: "Bruna Teste Agenda" }).click();
  const gaveta = page.getByRole("dialog");
  await expect(gaveta.getByRole("heading", { name: "Análise do currículo" })).toBeVisible();
  await expect(gaveta.getByText(/A análise por IA ainda não está ligada/)).toBeVisible();
  await gaveta.getByText("Ver o texto do currículo").click();
  await expect(gaveta.getByText(/Operador de empilhadeira/)).toBeVisible();
  await gaveta.getByRole("button", { name: "Gerar link para o candidato escolher o horário" }).click();
  const campo = gaveta.getByLabel("Link de agendamento");
  await expect(campo).toBeVisible();
  linkAgendar = await campo.inputValue();
  expect(linkAgendar).toMatch(/\/agendar\/[A-Za-z0-9_-]{43}$/);
  const whats = gaveta.getByRole("link", { name: "Enviar pelo WhatsApp" });
  await expect(whats).toHaveAttribute("href", /^https:\/\/wa\.me\/5534998761234\?text=.*agendar/);
  await page.screenshot({ path: `${SAIDA}/10-ficha-analise-entrevista.png`, fullPage: false });
});

test("candidato escolhe o horário pelo link (celular)", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", timezoneId: "America/Sao_Paulo" });
  const page = await ctx.newPage();
  await page.goto(new URL(linkAgendar).pathname);
  await expect(page.getByRole("heading", { name: /Olá, Bruna! Escolha o horário/ })).toBeVisible();
  await page.screenshot({ path: `${SAIDA}/11-celular-escolher-horario.png`, fullPage: true });
  await page.getByText("09:00").click();
  await page.getByRole("button", { name: "Confirmar horário" }).click();
  await expect(page.getByText("Pronto! Sua entrevista está marcada.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: /Bruna, sua entrevista está marcada/ })).toBeVisible();
  await expect(page.getByText(/às 09:00/)).toBeVisible();
  await page.screenshot({ path: `${SAIDA}/12-celular-entrevista-marcada.png`, fullPage: true });
  await ctx.close();
});

test("agenda mostra a entrevista e a ficha permite marcar como realizada", async ({ page }) => {
  await entrar(page);
  await page.goto(`/rh/entrevistas?vaga=${vagaId}`);
  await expect(page.getByRole("link", { name: "Bruna Teste Agenda" })).toBeVisible();
  await expect(page.getByText("escolheu pelo link")).toBeVisible();
  await page.screenshot({ path: `${SAIDA}/13-agenda-entrevistas.png`, fullPage: true });

  await page.getByRole("link", { name: "Bruna Teste Agenda" }).click();
  const gaveta = page.getByRole("dialog");
  await expect(gaveta.getByText(/· horário escolhido pelo candidato/)).toBeVisible();
  const ics = await page.request.get((await gaveta.getByRole("link", { name: /\.ics/ }).getAttribute("href"))!);
  expect(ics.headers()["content-type"]).toContain("text/calendar");
  expect(await ics.text()).toContain("BEGIN:VEVENT");
  await gaveta.getByRole("button", { name: "Entrevista realizada" }).click();
  // A entrevista sai de "marcada" e vai para o histórico; a candidatura avança para "Entrevista realizada".
  await expect(gaveta.getByText(/· Realizada$/)).toBeVisible();
  await expect(gaveta.getByText(/Entrevista realizada$/).first()).toBeVisible();
});
