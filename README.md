# Renata Recruta — Gestão Inteligente de Talentos

Plataforma de Recrutamento e Seleção do Supermercado Renata. Planejamento completo em [`docs/PLANEJAMENTO.md`](docs/PLANEJAMENTO.md).

**Estado atual: Fase 1 (estrutura principal) concluída e testada.**

## O que está funcionando (Fase 1)

| Área | Funcionalidade | Onde |
|---|---|---|
| Portal público | Lista de vagas abertas com busca por cargo, filtro por unidade e paginação | `/` |
| | Página da vaga com link individual (`/vagas/operador-de-caixa`) | `/vagas/[slug]` |
| | Formulário de candidatura (celular e computador), sem senha, com anexo PDF/DOCX validado pelo conteúdo real | `/vagas/[slug]/candidatar` |
| | Mensagem de confirmação pedida + link seguro de acompanhamento (token de 256 bits; só o hash fica no banco) | `/candidatura/recebida` |
| | Acompanhamento sem expor dados pessoais e pedidos LGPD (acesso, correção, exclusão, revogação) | `/acompanhar/[token]` |
| | Aviso de privacidade com prazos de retenção configuráveis | `/privacidade` |
| | Registro de data, hora, vaga, origem (`?origem=whatsapp` etc.) e base legal da candidatura | banco |
| | Proteções: limite de envios por IP e e-mail, campo armadilha anti-robô, recusa de PDF com conteúdo ativo e DOCX com macro | servidor |
| Acesso | Login, recuperação de senha por e-mail, sessão por cookie seguro | `/rh/entrar` |
| | MFA (aplicativo autenticador) obrigatório para Administrador e RH, exigido também no banco (RLS) | `/rh/mfa` |
| | Perfis Administrador, RH, Gestor e Entrevistador com permissões granulares; gestor restrito às suas unidades e sem ver contato dos candidatos | `/rh/configuracoes/usuarios` |
| | Convite de usuários por e-mail, bloqueio de acesso | idem |
| Cadastros | Unidades, departamentos, cargos (com critérios padrão), nomes das 13 etapas do processo | `/rh/configuracoes/*` |
| Vagas | Cadastro completo (todos os campos pedidos), edição, duplicação, 9 status com transições controladas e motivo obrigatório para pausar/cancelar/encerrar | `/rh/vagas` |
| | Critérios por vaga (eliminatório com justificativa legal, obrigatório, desejável, experiência, competências), pesos que precisam somar 100 para publicar, versão congelada a cada publicação/alteração | detalhe da vaga |
| | Fluxo de aprovação (rascunho → aguardando aprovação → aberta) | idem |
| | Lista de candidaturas recebidas por vaga | idem |
| Painel | Resumo do dia com números reais (mostra "Sem dados" quando não há) e vagas com prazo vencido | `/rh` |
| LGPD e segurança | Pedidos de titulares com prazo, auditoria imutável (quem criou/alterou o quê, sem copiar dados pessoais no log), currículos em bucket privado, cabeçalhos de segurança | `/rh/titulares`, `/rh/auditoria` |

Cada currículo recebido entra numa fila (`fila_tarefas`) para antivírus, leitura e análise por IA, que serão processadas a partir da **Fase 2**. Até lá ele fica com status "pendente" e não é lido por IA.

## O que depende de configuração externa

| Item | Situação | O que é preciso |
|---|---|---|
| Banco, login e arquivos | Pronto para conectar | Projeto Supabase (recomendado região São Paulo, `sa-east-1`) |
| E-mail de convite e recuperação de senha | Funciona com o SMTP do Supabase | Para produção, configurar SMTP próprio (ex.: Resend) em Supabase > Authentication > SMTP |
| Link de acompanhamento por e-mail/WhatsApp | Hoje é mostrado na tela de confirmação | Fase 4 (integração de e-mail e WhatsApp Business) |
| Antivírus, leitura de currículo e IA | Fila pronta | Fase 2 (ClamAV e chave de API do provedor de IA) |
| Logotipo e cores oficiais | Assinatura provisória em azul-marinho | Enviar arquivos da marca |
| Aviso de privacidade e prazos | Modelo pronto, painel alerta enquanto não validado | Validação do jurídico/encarregado; marcar em Configurações |

## Como rodar localmente

Requisitos: Node.js 22+, Docker.

```bash
npm install
npx supabase start            # sobe Postgres, Auth, Storage e caixa de e-mail local (http://127.0.0.1:54324)
npx supabase db reset         # aplica as migrations
cp .env.example .env.local    # preencha com os valores mostrados por `npx supabase status`
npm run criar-admin -- --email voce@empresa.com.br --nome "Seu Nome" --senha "SenhaForte123"
npm run dev                   # http://localhost:3000 (portal) e http://localhost:3000/rh (painel)
```

No primeiro acesso, o administrador configura o aplicativo autenticador (MFA).

## Como publicar (produção)

1. **Supabase**: crie o projeto (região São Paulo). Em *Authentication > Sign In / Providers* desative "Allow new users to sign up"; em *Authentication > MFA* habilite TOTP; em *URL Configuration* defina `Site URL` = seu domínio e adicione `https://SEU-DOMINIO/auth/confirmar` às Redirect URLs.
2. **Migrations**: `npx supabase link --project-ref SEU_REF` e `npx supabase db push`.
3. **Hospedagem (Vercel)**: importe o repositório e defina as variáveis de `.env.example` (a `SUPABASE_SECRET_KEY` só no servidor). Gere `SEGREDO_HASH` com `openssl rand -base64 48`.
4. **Domínio**: aponte `renatarecruta.com.br` para a Vercel e ajuste `APP_URL`.
5. **Primeiro administrador**: rode `npm run criar-admin -- --email ... --nome "..."` com as variáveis de produção (sem `--senha`, a pessoa recebe convite por e-mail).
6. Use projetos separados para homologação e produção.

## Usuários e permissões

Em **Administração > Usuários e permissões** o administrador convida pessoas, escolhe o perfil e as unidades, e bloqueia acessos. A tabela da mesma página mostra o que cada perfil pode fazer. As regras valem no servidor e no banco (RLS); sempre deve existir ao menos um administrador ativo.

## Backups

- Supabase faz backup diário automático (plano Pro: 7 dias; com PITR, recuperação a qualquer ponto no tempo). Recomendado: plano Pro + PITR em produção.
- Cópia adicional sob seu controle: `npx supabase db dump --linked -f backup-$(date +%F).sql` (estrutura) e `--data-only` (dados), guardada em local criptografado.
- Os currículos ficam no Storage do Supabase (bucket privado `curriculos`), incluído na infraestrutura do projeto; para cópia externa use a API S3 do Storage.
- Teste a restauração em um projeto de homologação a cada trimestre.

## Testes

```bash
npm test                  # unidade: validações, telefone, slug, validação de arquivo (32 testes)
npm run test:integracao   # permissões e regras no banco real local, com usuários e MFA reais (26 testes)
npm run build && npm start
CHROME_PATH=/usr/bin/google-chrome npm run test:e2e   # fluxo completo no navegador (8 cenários, inclui celular)
```

Os testes de integração e ponta a ponta só rodam contra o Supabase local.

## Estrutura

```
supabase/migrations/   banco de dados (tabelas, RLS, funções, auditoria, bucket)
src/app/(publico)/     portal do candidato
src/app/rh/            painel do RH (login, MFA, páginas restritas)
src/lib/               regras compartilhadas: autenticação (DAL), validações, arquivos, cripto
src/components/        componentes de interface
tests/                 unidade, integração (banco) e ponta a ponta (navegador)
scripts/criar-admin.ts criação do primeiro administrador
```
