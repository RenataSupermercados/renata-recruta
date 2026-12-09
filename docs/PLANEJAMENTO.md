# Renata Recruta: planejamento técnico

Gestão Inteligente de Talentos do Supermercado Renata. Este documento responde aos 8 itens pedidos antes do desenvolvimento e é a referência da implementação.

## 1. Arquitetura geral da solução

```
                 ┌──────────────────────────── Navegador (celular, tablet, computador) ───────────────────────────┐
                 │  Portal do Candidato (público)                    Painel RH (restrito, login + MFA)             │
                 └───────────────┬──────────────────────────────────────────────┬──────────────────────────────┘
                                 │ HTTPS                                        │ HTTPS (cookie de sessão httpOnly)
                 ┌───────────────▼──────────────────────────────────────────────▼──────────────────────────────┐
                 │  Aplicação Next.js (App Router, Server Components, Server Actions, Route Handlers)           │
                 │  • Validação no servidor (Zod)  • Checagem de permissão em toda ação  • Auditoria           │
                 │  • Rotas públicas com limite de taxa  • Nenhuma chave privada no navegador                  │
                 └───────┬───────────────────────┬───────────────────────────┬──────────────────────────────┘
                         │                       │                           │ enfileira tarefas
          ┌──────────────▼─────┐   ┌─────────────▼───────────┐   ┌───────────▼────────────────────────────────┐
          │ Supabase Postgres  │   │ Supabase Storage        │   │ Worker assíncrono (Node)                   │
          │ RLS por perfil     │   │ bucket privado          │   │ fila em Postgres (SKIP LOCKED + retentativa)│
          │ migrations         │   │ URLs assinadas curtas   │   │ extração de texto, IA, mensagens, agenda,  │
          │ auditoria          │   │                         │   │ lembretes, automações, retenção LGPD       │
          └────────────────────┘   └─────────────────────────┘   └───────┬────────────────────────────────────┘
                 ▲ Supabase Auth (senha, recuperação, MFA TOTP)          │ adaptadores trocáveis
                                                                         ▼
                          Provedor de IA (API) · Google Calendar · WhatsApp Cloud API · E-mail (Resend/SMTP) · ClamAV
```

Princípios:
- **Monólito modular**: uma aplicação Next.js dividida em módulos de domínio (`vagas`, `candidatos`, `triagem`, `entrevistas`, `comunicacao`, `lgpd`, `relatorios`). Mais simples de manter para uma equipe pequena e fácil de separar depois.
- **Segurança em duas camadas**: o servidor verifica a permissão de cada ação e o banco aplica RLS. Um erro em uma camada não expõe dados.
- **Tarefas pesadas fora da interface**: currículo, IA, envio de mensagens e sincronização de agenda vão para uma fila no Postgres, processada por um worker com status, novas tentativas e registro de falha.
- **Integrações por adaptador**: IA, e-mail, WhatsApp e agenda ficam atrás de interfaces. Trocar o fornecedor não exige reconstruir a plataforma. Sem credenciais, o módulo aparece como "não configurado" e nada é simulado.

## 2. Tecnologias escolhidas e justificativa

| Camada | Escolha | Por quê |
|---|---|---|
| Frontend e backend | Next.js 16 (App Router), React, TypeScript estrito | Um único projeto com páginas públicas rápidas (renderização no servidor, bom para links de vagas no WhatsApp) e APIs seguras no servidor. |
| Estilo e componentes | Tailwind CSS 4 + componentes acessíveis no padrão shadcn/ui (Radix) | Interface consistente, responsiva e acessível sem depender de tema pronto. |
| Banco | PostgreSQL via Supabase | Relacional, integridade referencial, RLS nativo, backups automáticos, região São Paulo disponível. |
| Autenticação | Supabase Auth | Senha, recuperação por e-mail, controle de sessão e MFA (TOTP) prontos e auditados. |
| Arquivos | Supabase Storage (bucket privado) | Currículos fora de pasta pública, acesso só por URL assinada de poucos minutos. |
| Validação | Zod | O mesmo esquema valida formulários, APIs e as respostas da IA (JSON validado). |
| Fila e worker | Tabela `fila_tarefas` no Postgres + worker Node | Não exige serviço extra; `FOR UPDATE SKIP LOCKED` evita processamento duplicado; recuperação após falha. |
| Leitura de currículo | `unpdf` (PDF) e `mammoth` (DOCX) | Bibliotecas maduras, rodam no servidor; IA só recebe texto. |
| IA | Adaptador com Claude (Anthropic) como padrão | Saída estruturada, bom em português; adaptador permite trocar de fornecedor. Prompts e critérios versionados. |
| Antivírus | ClamAV (clamd) | Padrão aberto para análise de arquivos enviados. |
| E-mail | Resend (ou SMTP) | Envio transacional com status de entrega via webhook. |
| WhatsApp | WhatsApp Business Platform (Cloud API oficial da Meta) | Única via oficial; modelos aprovados e status de entrega. |
| Agenda | Google Calendar API (OAuth) + agenda interna | Funciona sem Google; com Google, consulta livre/ocupado e cria eventos. |
| Gráficos e relatórios | Recharts, exportação XLSX (`exceljs`) e PDF | Leitura simples; exportação registrada na auditoria. |
| Testes | Vitest (unidade), testes de RLS em SQL, Playwright (ponta a ponta) | Cobre regra de negócio, permissões no banco e fluxo real. |
| Hospedagem | Vercel (app) + Supabase Cloud região São Paulo + worker (Railway/Fly ou cron) | Gerenciado, escalável, ambientes separados (dev, homologação, produção). |
| Monitoramento | Sentry + logs estruturados (JSON) | Erros e desempenho visíveis. |

## 3. Mapa de navegação

**Ambiente 1: Candidato (público)**
- `/` Vagas abertas, com busca por cargo e filtro por unidade
- `/vagas/[slug]` Detalhe da vaga (ex.: `/vagas/operador-de-caixa`)
- `/vagas/[slug]/candidatar` Formulário de candidatura com anexo
- `/candidatura/recebida` Confirmação com link seguro de acompanhamento
- `/acompanhar/[token]` Situação da candidatura, sem expor dados pessoais; pedidos LGPD
- `/agendar/[token]` Escolha de horário de entrevista (Fase 3)
- `/privacidade` Aviso de privacidade
- `/meus-dados` Solicitação do titular (acesso, correção, eliminação)

**Ambiente 2: RH (restrito, prefixo `/rh`)**
- `/rh/entrar`, `/rh/recuperar-senha`, `/rh/mfa`
- `/rh` Resumo diário (Fase 1: atalhos e contadores reais; completo na Fase 4/5)
- `/rh/vagas` lista · `/rh/vagas/nova` · `/rh/vagas/[id]` detalhe, critérios, link público, duplicar
- `/rh/candidatos` triagem (Fase 2) · `/rh/candidatos/[id]` ficha completa
- `/rh/funil` Kanban (Fase 2)
- `/rh/entrevistas`, `/rh/agenda` (Fase 3)
- `/rh/banco-talentos`, `/rh/mensagens`, `/rh/automacoes`, `/rh/pesquisa` (Fase 4)
- `/rh/indicadores`, `/rh/relatorios` (Fase 5)
- `/rh/configuracoes/unidades`, `/departamentos`, `/cargos`, `/usuarios`, `/etapas`, `/modelos`, `/integracoes`, `/privacidade`
- `/rh/auditoria`, `/rh/titulares` (pedidos LGPD)

## 4. Modelagem do banco de dados

Nomes em português, `snake_case`, chaves `uuid`, `criado_em`/`atualizado_em` em todas as tabelas.

**Acesso**
- `usuarios` (id = auth.users.id, nome, email, papel: admin | rh | gestor | entrevistador, ativo)
- `permissoes` (codigo, descricao) · `papel_permissoes` (papel, permissao) · `usuario_permissoes` (ajustes individuais)
- `usuario_unidades` (escopo do gestor e do entrevistador por unidade)

**Estrutura da empresa**
- `unidades` (nome, cidade, endereço, ativa) · `departamentos` (nome) · `cargos` (nome, departamento, descrição, critérios padrão)

**Vagas**
- `vagas` (slug único, cargo, unidade, departamento, quantidade, gestor_id, recrutador_id, abertura, encerramento_previsto, tipo_contratacao, jornada, horario, escala, salario + salario_divulgar, beneficios, experiencia, escolaridade, conhecimentos, atividades, descricao, status, preenchida_em)
- `vaga_criterios` (vaga, nome, tipo: eliminatório | obrigatório | desejável | experiência | competência técnica | competência profissional, peso, justificativa_legal) com regra: soma dos pesos = 100 para publicar
- `vaga_criterios_versoes` (vaga, versão, snapshot JSON) gerada ao publicar ou alterar critérios; a análise de IA guarda qual versão usou
- `vaga_status_historico`

**Candidatos e candidaturas**
- `candidatos` (nome, email + email_normalizado, telefone + telefone_normalizado E.164, cidade, bairro, escolaridade, cursos, origem)
- `curriculos` (candidato, caminho no storage, nome original, tipo, tamanho, sha256, status_verificacao: pendente | limpo | infectado | erro, texto_extraido, status_extracao)
- `candidaturas` (candidato, vaga, curriculo, etapa_id, respostas do formulário, disponibilidade, origem, responsável, recebida_em, ultima_movimentacao_em) · único (candidato, vaga)
- `candidatura_movimentacoes` (etapa anterior, nova etapa, usuário, motivo, observação, data)
- `etapas_funil` (13 etapas padrão, personalizáveis, ordem, tipo final)
- `experiencias`, `formacoes`, `cursos_candidato` (dados extraídos, com origem: ia | rh | candidato e marcação de correção)
- `analises_ia` (candidatura, versão de critérios, versão do prompt, modelo, pontuação, atendidos/parciais/não identificados com evidências, resumo, confiança, status, erro)
- `possiveis_duplicados` (candidato A, candidato B, motivo, status: pendente | unido | descartado, decidido_por)
- `observacoes_internas`

**Entrevistas (Fase 3)**
- `entrevistadores` · `agendas` (vaga, unidade, entrevistador, data, início, fim, duração, intervalo, modalidade, local, limite) · `horarios` (slot, reservado_por) com restrição de exclusão contra sobreposição · `entrevistas` (candidatura, horário, status, evento_google_id) · `avaliacoes` (entrevista, avaliador, notas 1 a 5 por critério, resultado)

**Comunicação e automação (Fase 4)**
- `modelos_mensagem` · `mensagens` (canal, destinatário, modelo, status, tentativas, id externo, erro) · `automacoes` (regra, ativa, parâmetros) · `automacao_execucoes`
- `banco_talentos` (candidato, cargos de interesse, base legal, validade)

**LGPD, segurança e operação**
- `bases_legais` / `consentimentos` (candidato, finalidade, base legal, texto do aviso e versão, data, IP resumido)
- `solicitacoes_titular` (tipo: acesso | correção | eliminação | informação, status, prazo, resposta)
- `links_acompanhamento` (candidatura, hash do token, expira_em) — o token em si nunca é gravado
- `logs_auditoria` (usuário, ação, entidade, id, dados resumidos, IP, data) — só inserção
- `fila_tarefas` (tipo, payload, status, tentativas, próxima tentativa, erro, travado_por)
- `configuracoes` (retenção em meses, limites de arquivo, textos) · `integracoes` (tipo, status, metadados; segredos ficam em variáveis de ambiente/cofre, não no banco em texto puro)
- `limites_taxa` (proteção do formulário público)

Relações principais: candidato 1:N candidaturas N:1 vaga; candidatura 1:N movimentações, análises, entrevistas; vaga 1:N critérios e versões.

## 5. Fluxo completo do candidato

1. Abre o link da vaga (site, WhatsApp, redes) e lê requisitos, atividades, jornada e benefícios.
2. Clica em "Candidatar-se", preenche o formulário curto (pensado para celular), anexa PDF ou DOCX (até 5 MB) e aceita o aviso de privacidade (finalidade e base legal informadas).
3. O servidor valida tudo, confere o tipo real do arquivo (assinatura binária, não só a extensão), grava o currículo em bucket privado e registra data, hora, vaga, origem e base legal.
4. Se já existe cadastro com o mesmo e-mail e telefone, a candidatura é ligada a ele; se só um dos dois coincide, cria um cadastro novo e marca "possível duplicado" para o RH decidir.
5. Vê a mensagem de confirmação pedida e recebe o link seguro de acompanhamento (na tela e, com e-mail/WhatsApp configurados, por mensagem).
6. Pelo link acompanha a situação (sem dados pessoais expostos) e pode pedir acesso, correção ou eliminação dos dados.
7. Se pré-selecionado, recebe convite com link para escolher horário de entrevista, confirmação e lembretes (Fase 3/4); pode remarcar ou cancelar quando permitido.

## 6. Fluxo de trabalho do RH

1. Cadastra unidades, departamentos e cargos (uma vez).
2. Cria a vaga (ou duplica uma anterior), configura critérios e pesos (total 100), envia para aprovação ou publica. A publicação gera o link e congela a versão dos critérios.
3. Cada candidatura entra na fila: antivírus, extração de texto, leitura com IA e análise de compatibilidade (Fase 2). O RH vê status de processamento e pode reprocessar.
4. Na triagem, filtra e ordena; abre a ficha, confere evidências, corrige dados extraídos e move o candidato no funil (com histórico e motivo). A pontuação é apoio: nenhuma etapa é decidida pelo sistema.
5. Pré-selecionado → envia convite de agendamento; candidato escolhe horário; evento vai para a agenda; lembretes automáticos.
6. Após a entrevista, o avaliador registra notas e resultado; RH/gestor decide aprovação, banco de talentos ou encerramento.
7. Contratação → candidatura encerrada; ao atingir a quantidade, alerta para encerrar a vaga; comunicação final aos demais.
8. Indicadores e relatórios acompanham prazos, gargalos e conversão; exportações ficam registradas.

## 7. Plano de implementação

| Fase | Entregas | Pronto quando |
|---|---|---|
| 1. Estrutura principal | Identidade visual, login com perfis e MFA para Admin/RH, banco com RLS e auditoria, unidades, departamentos, cargos, vagas com critérios e pesos, publicação com link, duplicar vaga, portal público, formulário com currículo, aviso de privacidade, link de acompanhamento | Testes 1, 2, 7 e parte do 8 passam em ambiente local com Supabase |
| 2. Gestão de candidatos | Fila e worker, antivírus, extração de texto, IA de extração e compatibilidade com evidências, ficha do candidato, correção manual, triagem com filtros e paginação, duplicados, funil Kanban com histórico | Testes 3 e 4 |
| 3. Entrevistas | Agenda interna, lotes de horários, link de agendamento sem conflito, Google Calendar, avaliação de entrevista, não comparecimento | Teste 5 |
| 4. Automação | E-mail e WhatsApp com fila e retentativa, modelos editáveis, regras de automação com histórico, alertas, banco de talentos com base legal, pesquisa em linguagem natural (somente leitura, com consulta mostrada) | Teste 6 |
| 5. Gestão estratégica | Dashboard com fórmulas documentadas, filtros de período, gargalos, relatórios, exportação XLSX/PDF auditada | Teste 9 e 10 completos |

Cada fase termina com o sistema rodando, testes automatizados e a lista do que funciona e do que depende de configuração externa.

## 8. Riscos técnicos e medidas de proteção

| Risco | Medida |
|---|---|
| Vazamento de currículos | Bucket privado, URLs assinadas de 5 minutos, RLS, nada de link público permanente, auditoria de visualização e download. |
| Arquivo malicioso | Limite de tamanho, checagem da assinatura binária (PDF/DOCX), ClamAV antes de liberar para leitura; arquivo não verificado não é aberto pela IA. |
| Viés ou decisão automática da IA | IA recebe só o texto e os critérios; dados sensíveis são removidos do prompt; proibição explícita no prompt; pontuação nunca move etapa; evidências obrigatórias; "Não identificado no currículo" em vez de suposição; RH corrige e decide. |
| IA inventando informação | Saída em JSON validado por esquema; cada item exige trecho do currículo como evidência; análise guarda modelo, versão do prompt e dos critérios. |
| Spam e robôs no formulário | Limite de envios por IP e por e-mail, campo armadilha, opção de Cloudflare Turnstile. |
| Acesso indevido entre perfis | Permissão checada no servidor e RLS no banco, testes automatizados por perfil, MFA para Admin e RH. |
| Agendamento duplo | Restrição de exclusão no Postgres e reserva em transação; o banco recusa o segundo pedido. |
| Falha de integração (IA, WhatsApp, e-mail, Google) | Fila com novas tentativas exponenciais, status visível, nada é marcado como enviado sem confirmação da API. |
| Perda de dados | Backups diários do Supabase (PITR no plano Pro), migrations versionadas, exclusão lógica onde há obrigação de histórico. |
| Retenção indevida (LGPD) | Prazo configurável, tarefa periódica que anonimiza e apaga currículos vencidos, registro da base legal por finalidade. Prazos e textos devem ser validados pelo jurídico/encarregado. |
| Crescimento de volume | Paginação no servidor, índices em filtros, busca com `pg_trgm`, processamento assíncrono. |
| Credenciais expostas | Variáveis de ambiente, chave de serviço só no servidor/worker, `.env` fora do Git, verificação no CI. |

## O que depende da Renata (credenciais e decisões)

- Repositório GitHub para o código.
- Projeto Supabase (URL, chave anônima, chave de serviço) — recomendado região São Paulo.
- Chave de API do provedor de IA (Fase 2).
- Conta Google Workspace para o Calendar (Fase 3).
- Conta Meta Business com WhatsApp Business Platform e número verificado (Fase 4).
- Domínio de e-mail e serviço de envio, por exemplo Resend (Fase 4).
- Domínio `renatarecruta.com.br` e hospedagem (Vercel ou outra).
- Logotipo e cores oficiais em arquivo.
- Validação jurídica do aviso de privacidade, bases legais e prazos de retenção.
