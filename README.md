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

## Análise de currículos e entrevistas (dez/2026, SQL `implantacao/6-analise-e-entrevistas.sql`)

| Área | Funcionalidade | Onde |
|---|---|---|
| Leitura do currículo | Logo depois da candidatura, o servidor lê o texto do PDF (`unpdf`) ou DOCX (`mammoth`) e guarda em `curriculos.texto_extraido`. PDF só com imagem fica marcado como "sem texto legível". Botão "Ler/Analisar currículos pendentes" refaz o que faltou | `/rh/candidatos` |
| Busca por palavra | Busca no texto de todos os currículos da vaga, sem acento e sem diferenciar maiúsculas | `/rh/candidatos` |
| Análise da IA (apoio) | Adaptador `src/lib/ia` (Claude padrão, `ANTHROPIC_API_KEY`). Antes de enviar, retira nome, e-mail, telefone, CPF e CEP do texto. Devolve resumo, cada critério da vaga como atende/parcial/não identificado com o trecho que comprova, pontos a confirmar e perguntas para a entrevista. Nota de 0 a 100 calculada pelos pesos dos critérios (etiqueta amarela). Critério eliminatório só gera alerta. Nunca aprova nem reprova. Sem chave, aparece "não configurada" | ficha do candidato |
| Horários por vaga | RH abre horários do dia em lote (janelas e duração de Listas e mensagens) | `/rh/entrevistas` |
| Agendamento | Pela ficha: agenda num horário livre ou em data/hora livre; remarcar mantém histórico; um horário atende um candidato só (garantido no banco). Etapa vai para "Entrevista agendada" e, ao marcar realizada, "Entrevista realizada" | ficha do candidato |
| Link para o candidato escolher | Link seguro (só o hash no banco, vale 7 dias, um novo cancela o anterior), enviado pelo WhatsApp com mensagem editável. O candidato vê só horários livres, escolhe e pode trocar até 2 h antes | `/agendar/[token]` |
| Agenda | Entrevistas por dia e por vaga, com realizada/faltou, link do Google Agenda e arquivo .ics (Outlook/celular) | `/rh/entrevistas` |

A ligação direta com a API do Google Calendar (criar evento sozinho e consultar livre/ocupado) fica para quando houver credenciais do Google; até lá, o botão "Google Agenda" abre o evento preenchido para salvar com um clique.

## Excluir vaga (dez/2026, SQL `implantacao/7-excluir-vaga.sql`)

Cartão "Excluir vaga" na página da vaga, abaixo de "Status da vaga", para quem pode gerenciar vagas. Pede confirmação e apaga de vez a vaga com os critérios, o histórico de status e os horários de entrevista dela. Só vale para vagas **sem nenhuma candidatura** (o banco garante, pela função `excluir_vaga`); com candidaturas, o cartão orienta usar "Cancelada" ou "Encerrada", para guardar os dados dos candidatos (LGPD) e o histórico. Cada exclusão fica na auditoria (ação `excluir_vaga`, com número, título e status da vaga).

## Prazo de guarda dos dados (dez/2026, SQL `implantacao/8-retencao-dados.sql`)

Cumpre o prazo de guarda informado no aviso de privacidade. Todo dia, às 3h17 (horário de Brasília), a Vercel chama `/api/rotinas/retencao`, que:

1. **Anonimiza** os candidatos cujas candidaturas estão **todas** encerradas (ou cuja vaga foi encerrada, cancelada ou preenchida) há mais tempo que o prazo: **12 meses** (`lgpd.retencao_meses_candidatura`) ou **24 meses** com consentimento para o banco de talentos (`lgpd.retencao_meses_banco_talentos`). Os prazos ficam em Configurações > Geral.
2. **Apaga do armazenamento** os arquivos dos currículos excluídos. Se algum arquivo falhar, ele entra na próxima execução.

**O que sai:** nome (vira "Candidato anonimizado"), e-mail, telefone, cidade, bairro, cursos, currículo (arquivo e texto), respostas do formulário, observações das movimentações, das entrevistas e da ficha de avaliação, resumo, trechos e perguntas da análise da IA, links de acompanhamento e de agendamento, e possíveis duplicados.
**O que fica, para os indicadores:** vaga, datas, origem, etapa, motivo da movimentação, notas da ficha e da IA, e o registro da base legal como prova (o consentimento do banco de talentos é marcado como encerrado).

A data de encerramento (`candidaturas.encerrada_em`) é gravada sozinha quando a candidatura vai para uma etapa final. Nas candidaturas encerradas antes desta mudança, vale a data da última movimentação. A mesma função (`anonimizar_candidato`) pode ser usada pelo RH (permissão `titulares.gerenciar`) para atender um pedido de eliminação. Cada anonimização fica na auditoria (ação `anonimizar_candidato`, só com o motivo).

**Para ligar:** rode o SQL 8 no Supabase, crie a variável `CRON_SECRET` na Vercel (`openssl rand -base64 48`) e publique. Sem `CRON_SECRET`, a rotina responde 503 e nada é anonimizado. Para conferir: Vercel > projeto > Settings > Cron Jobs (botão "Run" executa na hora) e, em seguida, Logs (evento `retencao_aplicada`).

## O que depende de configuração externa

| Item | Situação | O que é preciso |
|---|---|---|
| Banco, login e arquivos | Pronto para conectar | Projeto Supabase (recomendado região São Paulo, `sa-east-1`) |
| E-mail de convite e recuperação de senha | Funciona com o SMTP do Supabase | Para produção, configurar SMTP próprio (ex.: Resend) em Supabase > Authentication > SMTP |
| Link de acompanhamento por e-mail/WhatsApp | Hoje é mostrado na tela de confirmação | Fase 4 (integração de e-mail e WhatsApp Business) |
| Análise de currículo por IA | Pronta; leitura do arquivo e busca já funcionam sem chave | `ANTHROPIC_API_KEY` na hospedagem (opcional `IA_MODELO`) |
| Antivírus | Não ligado | ClamAV |
| Prazo de guarda (anonimização automática) | Pronto | `CRON_SECRET` na Vercel |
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
3. **Hospedagem (Vercel)**: importe o repositório e defina as variáveis de `.env.example` (a `SUPABASE_SECRET_KEY` só no servidor). Gere `SEGREDO_HASH` e `CRON_SECRET` com `openssl rand -base64 48`.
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
