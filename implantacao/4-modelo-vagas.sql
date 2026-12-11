-- Renata Recruta: atualização "modelo de vagas" (dez/2026).
-- Rode UMA vez no Supabase: SQL Editor > New query > cole tudo > Run. Pode rodar de novo sem problema.
-- Rode ANTES de publicar a nova versão do site.

-- Modelo enviado pelo RH (dezembro/2026): dados de controle da vaga, modelos por cargo e ajustes.
-- Só acrescenta colunas e configurações; nada é apagado. Pode rodar mais de uma vez.

-- Vaga: dados de controle da requisição (uso interno do RH; não aparecem no portal público).
alter table public.vagas add column if not exists motivo text check (motivo is null or length(motivo) <= 120);
alter table public.vagas add column if not exists substitui text check (substitui is null or length(substitui) <= 120);
alter table public.vagas add column if not exists solicitante text check (solicitante is null or length(solicitante) <= 120);
alter table public.vagas add column if not exists aprovado_por text check (aprovado_por is null or length(aprovado_por) <= 120);
alter table public.vagas add column if not exists data_requisicao date;
alter table public.vagas add column if not exists data_aprovacao date;
alter table public.vagas add column if not exists data_integracao date;
alter table public.vagas add column if not exists data_fechamento date;

comment on column public.vagas.motivo is 'Motivo da vaga (lista em configuracoes: vagas.motivos).';
comment on column public.vagas.substitui is 'Nome de quem a vaga substitui, quando o motivo for substituição.';
comment on column public.vagas.data_aprovacao is 'Início da contagem de dias úteis da vaga (meta em vagas.meta_dias_uteis).';
comment on column public.vagas.data_integracao is 'Data prevista da integração dos admitidos.';
comment on column public.vagas.data_fechamento is 'Data da proposta aceita: encerra a contagem de dias úteis.';

-- Cargo: modelo de requisitos sugerido ao abrir vaga do cargo (sempre editável na vaga).
alter table public.cargos add column if not exists escala text check (escala is null or length(escala) <= 120);
alter table public.cargos add column if not exists requisitos_obrigatorios text check (requisitos_obrigatorios is null or length(requisitos_obrigatorios) <= 4000);
alter table public.cargos add column if not exists requisitos_desejaveis text check (requisitos_desejaveis is null or length(requisitos_desejaveis) <= 4000);

-- Ajustes. Textos das mensagens e motivos vieram do modelo enviado pelo RH.
insert into public.configuracoes (chave, valor, descricao) values
  ('vagas.meta_dias_uteis', '10', 'Meta de fechamento da vaga, em dias úteis, contados da aprovação até a proposta aceita.'),
  ('vagas.motivos', '["Substituição", "Aumento de quadro", "Sazonal / fim de ano", "Cota PcD", "Cota aprendiz"]', 'Motivos de abertura de vaga, um por linha.'),
  ('testes.link_herrmann', '""', 'Link da versão online do teste Ned Herrmann.'),
  ('testes.link_veca', '""', 'Link da versão online do teste VECA.'),
  ('entrevista.endereco', '"Supermercado Renata — Sacramento/MG"', 'Endereço onde acontecem as entrevistas.'),
  ('entrevista.janelas', '["08:30-11:30", "14:00-17:00"]', 'Janelas de horário para entrevistas, uma por linha.'),
  ('entrevista.duracao_min', '30', 'Duração de cada entrevista, em minutos.'),
  ('whatsapp.msg_testes', to_jsonb('Olá, {nome}! Aqui é a Viviane, do RH da Renata Supermercados. Seu currículo para a vaga de {cargo} foi selecionado para a próxima etapa. 😊

Por favor, responda aos dois testes abaixo até amanhã:
1) {herrmann}
2) {veca}

Qualquer dúvida, é só me chamar por aqui.'::text), 'Mensagem de WhatsApp com os testes comportamentais.'),
  ('whatsapp.msg_entrevista', to_jsonb('Olá, {nome}! Sua entrevista para a vaga de {cargo} está marcada para {data}, às {hora}, no endereço: {endereco}.

Traga documento com foto e carteira de trabalho. Pode confirmar sua presença respondendo esta mensagem?'::text), 'Mensagem de WhatsApp de confirmação da entrevista.'),
  ('whatsapp.msg_aprovacao', to_jsonb('Olá, {nome}! Temos uma ótima notícia: você foi aprovado(a) para a vaga de {cargo}! 🎉 Vou te passar a lista de documentos para a admissão. A integração será na segunda-feira, {integracao}.'::text), 'Mensagem de WhatsApp de aprovação.'),
  ('whatsapp.msg_retorno', to_jsonb('Olá, {nome}! Obrigada pelo interesse na vaga de {cargo} na Renata Supermercados. Neste momento seguimos com outros perfis, mas desejamos sucesso na sua caminhada.'::text), 'Mensagem de WhatsApp de retorno negativo.')
on conflict (chave) do nothing;
