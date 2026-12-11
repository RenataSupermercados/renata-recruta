-- Renata Recruta — instalação do banco (Fase 1). Gerado a partir de supabase/migrations/. Rodar UMA vez no SQL Editor do Supabase.
-- Pode ser reexecutado apenas o último bloco (privilégios), que é idempotente.
begin;

-- ===== supabase/migrations/20261209120000_fase1_estrutura.sql =====
-- =====================================================================================
-- Renata Recruta — Fase 1: estrutura principal
-- Acesso, cadastros, vagas e critérios, candidatos, candidaturas, LGPD, auditoria e fila.
-- Convenções: nomes em português, snake_case, uuid, criado_em/atualizado_em.
-- =====================================================================================

create extension if not exists pg_trgm with schema extensions;

-- -------------------------------------------------------------------------------------
-- Tipos
-- -------------------------------------------------------------------------------------
create type public.papel_usuario as enum ('admin', 'rh', 'gestor', 'entrevistador');

create type public.status_vaga as enum (
  'rascunho', 'aguardando_aprovacao', 'aberta', 'em_recrutamento', 'em_entrevistas',
  'pausada', 'preenchida', 'cancelada', 'encerrada'
);

create type public.tipo_criterio as enum (
  'eliminatorio', 'obrigatorio', 'desejavel', 'experiencia',
  'competencia_tecnica', 'competencia_profissional'
);

create type public.tipo_contratacao as enum (
  'clt', 'temporario', 'intermitente', 'estagio', 'jovem_aprendiz', 'pj', 'outro'
);

create type public.status_verificacao_arquivo as enum ('pendente', 'limpo', 'infectado', 'erro', 'nao_configurado');
create type public.status_processamento as enum ('pendente', 'processando', 'concluido', 'erro');
create type public.status_tarefa as enum ('pendente', 'processando', 'concluida', 'erro', 'cancelada');
create type public.tipo_etapa as enum ('em_andamento', 'aprovado', 'contratado', 'reprovado', 'banco_talentos', 'desistencia');

create type public.base_legal as enum (
  'procedimentos_preliminares_contrato',  -- LGPD art. 7º, V
  'consentimento',                        -- LGPD art. 7º, I
  'legitimo_interesse',                   -- LGPD art. 7º, IX
  'obrigacao_legal',                      -- LGPD art. 7º, II
  'exercicio_regular_direitos'            -- LGPD art. 7º, VI
);

create type public.tipo_solicitacao_titular as enum (
  'acesso', 'correcao', 'eliminacao', 'informacao', 'revogacao_consentimento', 'oposicao'
);
create type public.status_solicitacao as enum ('aberta', 'em_andamento', 'concluida', 'recusada');

-- -------------------------------------------------------------------------------------
-- Funções utilitárias
-- -------------------------------------------------------------------------------------
create or replace function public.tocar_atualizado_em()
returns trigger language plpgsql as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

-- -------------------------------------------------------------------------------------
-- Configurações (chave/valor)
-- -------------------------------------------------------------------------------------
create table public.configuracoes (
  chave          text primary key,
  valor          jsonb not null,
  descricao      text not null,
  atualizado_por uuid,
  atualizado_em  timestamptz not null default now()
);

insert into public.configuracoes (chave, valor, descricao) values
  ('seguranca.mfa_obrigatorio', 'true', 'Exige autenticação em dois fatores para Administrador e RH.'),
  ('arquivos.tamanho_maximo_mb', '5', 'Tamanho máximo do currículo enviado, em MB.'),
  ('lgpd.retencao_meses_candidatura', '12', 'Meses de guarda dos dados após o encerramento da candidatura, sem banco de talentos. Validar com o jurídico.'),
  ('lgpd.retencao_meses_banco_talentos', '24', 'Meses de guarda no banco de talentos com consentimento. Validar com o jurídico.'),
  ('lgpd.aviso_versao', '"2026-12-v1"', 'Versão vigente do aviso de privacidade exibido no formulário.'),
  ('lgpd.aviso_validado_juridico', 'false', 'Marque quando o jurídico/encarregado validar o aviso de privacidade.'),
  ('lgpd.contato_encarregado', '""', 'E-mail ou canal do encarregado de dados (DPO) exibido no aviso de privacidade.'),
  ('candidatura.dias_link_acompanhamento', '180', 'Validade, em dias, do link de acompanhamento enviado ao candidato.');

create or replace function public.config_bool(p_chave text, p_padrao boolean)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (valor #>> '{}')::boolean from configuracoes where chave = p_chave), p_padrao);
$$;

create or replace function public.config_int(p_chave text, p_padrao int)
returns int language sql stable security definer set search_path = public as $$
  select coalesce((select (valor #>> '{}')::int from configuracoes where chave = p_chave), p_padrao);
$$;

-- -------------------------------------------------------------------------------------
-- Usuários, perfis e permissões
-- -------------------------------------------------------------------------------------
create table public.usuarios (
  id            uuid primary key references auth.users (id) on delete cascade,
  nome          text not null check (length(trim(nome)) between 2 and 120),
  email         text not null unique,
  papel         public.papel_usuario not null,
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create trigger usuarios_atualizado_em before update on public.usuarios
  for each row execute function public.tocar_atualizado_em();

create table public.permissoes (
  codigo    text primary key,
  modulo    text not null,
  descricao text not null
);

create table public.papel_permissoes (
  papel     public.papel_usuario not null,
  permissao text not null references public.permissoes (codigo) on delete cascade,
  primary key (papel, permissao)
);

-- Ajustes individuais: concedida = true acrescenta, false retira a permissão do papel.
create table public.usuario_permissoes (
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  permissao  text not null references public.permissoes (codigo) on delete cascade,
  concedida  boolean not null,
  primary key (usuario_id, permissao)
);

insert into public.permissoes (codigo, modulo, descricao) values
  ('usuarios.gerenciar',        'Administração', 'Criar, editar e desativar usuários e permissões'),
  ('configuracoes.gerenciar',   'Administração', 'Alterar configurações, integrações e políticas'),
  ('auditoria.ver',             'Administração', 'Consultar registros de auditoria'),
  ('cadastros.gerenciar',       'Cadastros',     'Gerenciar unidades, departamentos, cargos e etapas'),
  ('vagas.ver',                 'Vagas',         'Visualizar vagas'),
  ('vagas.gerenciar',           'Vagas',         'Criar, editar, duplicar vagas e critérios'),
  ('vagas.aprovar',             'Vagas',         'Aprovar e publicar vagas'),
  ('candidatos.ver',            'Candidatos',    'Visualizar candidaturas das vagas permitidas'),
  ('candidatos.dados_pessoais', 'Candidatos',    'Ver contato (e-mail, telefone, endereço) dos candidatos'),
  ('candidatos.editar',         'Candidatos',    'Editar dados, mover etapas e registrar observações'),
  ('curriculos.ver',            'Candidatos',    'Abrir o arquivo original do currículo'),
  ('titulares.gerenciar',       'LGPD',          'Atender solicitações de titulares de dados'),
  ('relatorios.ver',            'Relatórios',    'Visualizar indicadores e relatórios'),
  ('relatorios.exportar',       'Relatórios',    'Exportar relatórios e listas');

insert into public.papel_permissoes (papel, permissao)
select 'admin', codigo from public.permissoes;

insert into public.papel_permissoes (papel, permissao) values
  ('rh', 'cadastros.gerenciar'), ('rh', 'vagas.ver'), ('rh', 'vagas.gerenciar'), ('rh', 'vagas.aprovar'),
  ('rh', 'candidatos.ver'), ('rh', 'candidatos.dados_pessoais'), ('rh', 'candidatos.editar'),
  ('rh', 'curriculos.ver'), ('rh', 'titulares.gerenciar'), ('rh', 'relatorios.ver'), ('rh', 'relatorios.exportar'),
  ('gestor', 'vagas.ver'), ('gestor', 'candidatos.ver'), ('gestor', 'curriculos.ver'), ('gestor', 'relatorios.ver'),
  ('entrevistador', 'candidatos.ver');

create or replace function public.mfa_satisfeito()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;

-- Papel do usuário logado, somente se ativo e, para perfis privilegiados, com MFA quando exigido.
create or replace function public.papel_atual()
returns public.papel_usuario language sql stable security definer set search_path = public as $$
  select u.papel from usuarios u
  where u.id = auth.uid() and u.ativo
    and (u.papel not in ('admin', 'rh')
         or not config_bool('seguranca.mfa_obrigatorio', true)
         or mfa_satisfeito());
$$;

create or replace function public.eh_equipe()
returns boolean language sql stable security definer set search_path = public as $$
  select papel_atual() is not null;
$$;

create or replace function public.tem_permissao(p_codigo text)
returns boolean language sql stable security definer set search_path = public as $$
  select papel_atual() is not null and coalesce(
    (select up.concedida from usuario_permissoes up where up.usuario_id = auth.uid() and up.permissao = p_codigo),
    exists (select 1 from papel_permissoes pp where pp.papel = papel_atual() and pp.permissao = p_codigo)
  );
$$;

create or replace function public.minhas_permissoes()
returns setof text language sql stable security definer set search_path = public as $$
  select p.codigo from permissoes p where tem_permissao(p.codigo);
$$;

-- -------------------------------------------------------------------------------------
-- Auditoria (somente inserção; nenhum perfil altera ou apaga)
-- -------------------------------------------------------------------------------------
create table public.logs_auditoria (
  id          bigint generated always as identity primary key,
  usuario_id  uuid references public.usuarios (id) on delete set null,
  acao        text not null,
  entidade    text not null,
  entidade_id text,
  detalhes    jsonb not null default '{}'::jsonb,
  ip          text,
  criado_em   timestamptz not null default now()
);
create index logs_auditoria_entidade_idx on public.logs_auditoria (entidade, entidade_id);
create index logs_auditoria_criado_em_idx on public.logs_auditoria (criado_em desc);
create index logs_auditoria_usuario_idx on public.logs_auditoria (usuario_id, criado_em desc);

-- Registra só os nomes das colunas alteradas: o log não copia dados pessoais.
create or replace function public.auditoria_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_id text;
  v_detalhes jsonb := '{}'::jsonb;
  v_usuario uuid := auth.uid();
begin
  if v_usuario is not null and not exists (select 1 from usuarios where id = v_usuario) then
    v_usuario := null;
  end if;
  if tg_op = 'DELETE' then
    v_id := (to_jsonb(old) ->> 'id');
  else
    v_id := (to_jsonb(new) ->> 'id');
  end if;
  if tg_op = 'UPDATE' then
    select jsonb_build_object('campos', coalesce(jsonb_agg(n.key order by n.key), '[]'::jsonb))
      into v_detalhes
      from jsonb_each(to_jsonb(new)) n
      join jsonb_each(to_jsonb(old)) o using (key)
     where n.value is distinct from o.value and n.key not in ('atualizado_em');
    if v_detalhes -> 'campos' = '[]'::jsonb then
      return new;
    end if;
  end if;
  insert into logs_auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (v_usuario, lower(tg_op), tg_table_name, v_id, v_detalhes);
  return coalesce(new, old);
end $$;

-- Registro explícito (visualização de ficha, download de currículo, exportação…)
create or replace function public.registrar_auditoria(p_acao text, p_entidade text, p_entidade_id text, p_detalhes jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not eh_equipe() then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  insert into logs_auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (auth.uid(), p_acao, p_entidade, p_entidade_id, coalesce(p_detalhes, '{}'::jsonb));
end $$;

create trigger usuarios_auditoria after insert or update or delete on public.usuarios
  for each row execute function public.auditoria_trigger();

-- -------------------------------------------------------------------------------------
-- Estrutura da empresa
-- -------------------------------------------------------------------------------------
create table public.unidades (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null unique check (length(trim(nome)) between 2 and 120),
  codigo        text unique,
  endereco      text,
  bairro        text,
  cidade        text not null,
  uf            char(2) not null check (uf ~ '^[A-Z]{2}$'),
  cep           text check (cep is null or cep ~ '^[0-9]{5}-?[0-9]{3}$'),
  telefone      text,
  ativa         boolean not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.departamentos (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null unique check (length(trim(nome)) between 2 and 120),
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.cargos (
  id              uuid primary key default gen_random_uuid(),
  nome            text not null unique check (length(trim(nome)) between 2 and 120),
  departamento_id uuid references public.departamentos (id) on delete set null,
  descricao       text,
  atividades      text,
  escolaridade    text,
  ativo           boolean not null default true,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);

-- Critérios sugeridos por cargo: copiados para a vaga ao criá-la (sempre editáveis na vaga).
create table public.cargo_criterios_padrao (
  id                  uuid primary key default gen_random_uuid(),
  cargo_id            uuid not null references public.cargos (id) on delete cascade,
  nome                text not null check (length(trim(nome)) between 2 and 160),
  tipo                public.tipo_criterio not null,
  peso                int not null default 0 check (peso between 0 and 100),
  descricao           text,
  justificativa_legal text,
  ordem               int not null default 0,
  check (tipo <> 'eliminatorio' or (peso = 0 and length(trim(coalesce(justificativa_legal, ''))) > 0))
);
create index cargo_criterios_padrao_cargo_idx on public.cargo_criterios_padrao (cargo_id, ordem);

create table public.usuario_unidades (
  usuario_id uuid not null references public.usuarios (id) on delete cascade,
  unidade_id uuid not null references public.unidades (id) on delete cascade,
  primary key (usuario_id, unidade_id)
);

create trigger unidades_atualizado_em before update on public.unidades for each row execute function public.tocar_atualizado_em();
create trigger departamentos_atualizado_em before update on public.departamentos for each row execute function public.tocar_atualizado_em();
create trigger cargos_atualizado_em before update on public.cargos for each row execute function public.tocar_atualizado_em();
create trigger unidades_auditoria after insert or update or delete on public.unidades for each row execute function public.auditoria_trigger();
create trigger departamentos_auditoria after insert or update or delete on public.departamentos for each row execute function public.auditoria_trigger();
create trigger cargos_auditoria after insert or update or delete on public.cargos for each row execute function public.auditoria_trigger();

-- -------------------------------------------------------------------------------------
-- Etapas do funil (personalizáveis)
-- -------------------------------------------------------------------------------------
create table public.etapas_funil (
  id            uuid primary key default gen_random_uuid(),
  codigo        text not null unique check (codigo ~ '^[a-z0-9_]+$'),
  nome          text not null,
  nome_publico  text not null,  -- o que o candidato vê no link de acompanhamento
  tipo          public.tipo_etapa not null default 'em_andamento',
  ordem         int not null,
  cor           text not null default 'slate',
  ativa         boolean not null default true,
  sistema       boolean not null default false,  -- etapas padrão usadas pelas automações
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create trigger etapas_funil_atualizado_em before update on public.etapas_funil for each row execute function public.tocar_atualizado_em();
create trigger etapas_funil_auditoria after insert or update or delete on public.etapas_funil for each row execute function public.auditoria_trigger();

insert into public.etapas_funil (codigo, nome, nome_publico, tipo, ordem, cor, sistema) values
  ('curriculo_recebido',   'Currículo recebido',   'Candidatura recebida',            'em_andamento',   1, 'slate',   true),
  ('aguardando_analise',   'Aguardando análise',   'Em análise pelo RH',              'em_andamento',   2, 'slate',   true),
  ('em_triagem',           'Em triagem',           'Em análise pelo RH',              'em_andamento',   3, 'blue',    true),
  ('pre_selecionado',      'Pré-selecionado',      'Em análise pelo RH',              'em_andamento',   4, 'indigo',  true),
  ('aguardando_contato',   'Aguardando contato',   'Em análise pelo RH',              'em_andamento',   5, 'indigo',  true),
  ('entrevista_agendada',  'Entrevista agendada',  'Entrevista agendada',             'em_andamento',   6, 'amber',   true),
  ('entrevista_realizada', 'Entrevista realizada', 'Entrevista realizada',            'em_andamento',   7, 'amber',   true),
  ('aguardando_avaliacao', 'Aguardando avaliação', 'Em avaliação',                    'em_andamento',   8, 'amber',   true),
  ('aprovado',             'Aprovado',             'Em contato com o RH',             'aprovado',       9, 'emerald', true),
  ('banco_talentos',       'Banco de talentos',    'Processo encerrado para esta vaga','banco_talentos', 10, 'cyan',    true),
  ('reprovado',            'Reprovado',            'Processo encerrado para esta vaga','reprovado',     11, 'rose',    true),
  ('desistencia',          'Desistência',          'Processo encerrado para esta vaga','desistencia',   12, 'zinc',    true),
  ('contratado',           'Contratado',           'Processo concluído',              'contratado',    13, 'emerald', true);

-- -------------------------------------------------------------------------------------
-- Vagas e critérios
-- -------------------------------------------------------------------------------------
create table public.vagas (
  id                      uuid primary key default gen_random_uuid(),
  numero                  bigint generated always as identity unique,
  slug                    text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  titulo                  text not null check (length(trim(titulo)) between 3 and 120),
  cargo_id                uuid not null references public.cargos (id),
  unidade_id              uuid not null references public.unidades (id),
  departamento_id         uuid references public.departamentos (id),
  quantidade              int not null default 1 check (quantidade between 1 and 500),
  gestor_id               uuid references public.usuarios (id) on delete set null,
  recrutador_id           uuid references public.usuarios (id) on delete set null,
  data_abertura           date not null default current_date,
  data_encerramento       date,
  tipo_contratacao        public.tipo_contratacao not null default 'clt',
  jornada                 text,
  horario                 text,
  escala                  text,
  salario                 numeric(12, 2) check (salario is null or salario >= 0),
  salario_divulgar        boolean not null default false,
  beneficios              text,
  requisitos_obrigatorios text,
  requisitos_desejaveis   text,
  experiencia             text,
  escolaridade            text,
  conhecimentos           text,
  atividades              text,
  descricao               text,
  status                  public.status_vaga not null default 'rascunho',
  versao_criterios        int not null default 0,
  publicada_em            timestamptz,
  preenchida_em           timestamptz,
  encerrada_em            timestamptz,
  duplicada_de            uuid references public.vagas (id) on delete set null,
  criado_por              uuid references public.usuarios (id) on delete set null,
  criado_em               timestamptz not null default now(),
  atualizado_em           timestamptz not null default now(),
  check (data_encerramento is null or data_encerramento >= data_abertura)
);
create index vagas_status_idx on public.vagas (status);
create index vagas_unidade_idx on public.vagas (unidade_id);
create index vagas_cargo_idx on public.vagas (cargo_id);
create index vagas_gestor_idx on public.vagas (gestor_id);
create index vagas_recrutador_idx on public.vagas (recrutador_id);
create index vagas_titulo_trgm_idx on public.vagas using gin (titulo extensions.gin_trgm_ops);
create trigger vagas_atualizado_em before update on public.vagas for each row execute function public.tocar_atualizado_em();
create trigger vagas_auditoria after insert or update or delete on public.vagas for each row execute function public.auditoria_trigger();

create table public.vaga_criterios (
  id                  uuid primary key default gen_random_uuid(),
  vaga_id             uuid not null references public.vagas (id) on delete cascade,
  nome                text not null check (length(trim(nome)) between 2 and 160),
  tipo                public.tipo_criterio not null,
  peso                int not null default 0 check (peso between 0 and 100),
  descricao           text,
  justificativa_legal text,
  ordem               int not null default 0,
  criado_em           timestamptz not null default now(),
  -- Eliminatório não pontua e exige justificativa legal; nunca elimina automaticamente (só alerta o RH).
  check (tipo <> 'eliminatorio' or (peso = 0 and length(trim(coalesce(justificativa_legal, ''))) > 0))
);
create index vaga_criterios_vaga_idx on public.vaga_criterios (vaga_id, ordem);

create table public.vaga_criterios_versoes (
  id        uuid primary key default gen_random_uuid(),
  vaga_id   uuid not null references public.vagas (id) on delete cascade,
  versao    int not null,
  criterios jsonb not null,
  criado_por uuid references public.usuarios (id) on delete set null,
  criado_em timestamptz not null default now(),
  unique (vaga_id, versao)
);

create table public.vaga_status_historico (
  id              uuid primary key default gen_random_uuid(),
  vaga_id         uuid not null references public.vagas (id) on delete cascade,
  status_anterior public.status_vaga,
  status_novo     public.status_vaga not null,
  usuario_id      uuid references public.usuarios (id) on delete set null,
  motivo          text,
  criado_em       timestamptz not null default now()
);
create index vaga_status_historico_vaga_idx on public.vaga_status_historico (vaga_id, criado_em desc);

-- Escopo: gestor e entrevistador veem só as vagas atribuídas a eles ou às suas unidades.
create or replace function public.pode_ver_vaga(p_vaga_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select tem_permissao('vagas.ver') and (
    papel_atual() in ('admin', 'rh')
    or exists (
      select 1 from vagas v
      where v.id = p_vaga_id
        and (v.gestor_id = auth.uid() or v.recrutador_id = auth.uid()
             or v.unidade_id in (select unidade_id from usuario_unidades where usuario_id = auth.uid()))
    )
  );
$$;

create or replace function public.soma_pesos_vaga(p_vaga_id uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(sum(peso), 0)::int from vaga_criterios where vaga_id = p_vaga_id and tipo <> 'eliminatorio';
$$;

-- Congela os critérios atuais como nova versão (usada pelas análises de IA).
create or replace function public.versionar_criterios(p_vaga_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_snapshot jsonb;
  v_ultima jsonb;
  v_versao int;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'nome', c.nome, 'tipo', c.tipo, 'peso', c.peso,
           'descricao', c.descricao, 'justificativa_legal', c.justificativa_legal, 'ordem', c.ordem)
         order by c.ordem, c.nome), '[]'::jsonb)
    into v_snapshot
    from vaga_criterios c where c.vaga_id = p_vaga_id;

  select criterios into v_ultima from vaga_criterios_versoes
   where vaga_id = p_vaga_id order by versao desc limit 1;

  if v_ultima is not null and v_ultima = v_snapshot then
    select versao_criterios into v_versao from vagas where id = p_vaga_id;
    return v_versao;
  end if;

  update vagas set versao_criterios = versao_criterios + 1 where id = p_vaga_id
    returning versao_criterios into v_versao;
  insert into vaga_criterios_versoes (vaga_id, versao, criterios, criado_por)
  values (p_vaga_id, v_versao, v_snapshot, auth.uid());
  return v_versao;
end $$;

-- Substitui todos os critérios da vaga de uma vez (validação de pesos no servidor e no banco).
create or replace function public.salvar_criterios_vaga(p_vaga_id uuid, p_criterios jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_status status_vaga;
  v_soma int;
  v_item jsonb;
  v_ordem int := 0;
begin
  if not tem_permissao('vagas.gerenciar') or not pode_ver_vaga(p_vaga_id) then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  select status into v_status from vagas where id = p_vaga_id for update;
  if v_status is null then
    raise exception 'VAGA_NAO_ENCONTRADA' using errcode = 'P0002';
  end if;
  if v_status in ('preenchida', 'cancelada', 'encerrada') then
    raise exception 'VAGA_FINALIZADA: critérios não podem ser alterados em vaga finalizada' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_criterios) <> 'array' then
    raise exception 'CRITERIOS_INVALIDOS' using errcode = '22023';
  end if;

  delete from vaga_criterios where vaga_id = p_vaga_id;
  for v_item in select * from jsonb_array_elements(p_criterios) loop
    insert into vaga_criterios (vaga_id, nome, tipo, peso, descricao, justificativa_legal, ordem)
    values (p_vaga_id, trim(v_item ->> 'nome'), (v_item ->> 'tipo')::tipo_criterio,
            coalesce((v_item ->> 'peso')::int, 0), nullif(trim(v_item ->> 'descricao'), ''),
            nullif(trim(v_item ->> 'justificativa_legal'), ''), v_ordem);
    v_ordem := v_ordem + 1;
  end loop;

  v_soma := soma_pesos_vaga(p_vaga_id);
  if v_status not in ('rascunho', 'aguardando_aprovacao') then
    if v_soma <> 100 then
      raise exception 'PESOS_INVALIDOS: vaga publicada exige soma de pesos igual a 100 (atual: %)', v_soma using errcode = 'P0001';
    end if;
    perform versionar_criterios(p_vaga_id);
  end if;

  insert into logs_auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (auth.uid(), 'salvar_criterios', 'vagas', p_vaga_id::text, jsonb_build_object('quantidade', v_ordem, 'soma_pesos', v_soma));
  return v_soma;
end $$;

-- Transições de status permitidas (a publicação valida campos e pesos).
create or replace function public.alterar_status_vaga(p_vaga_id uuid, p_status public.status_vaga, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_vaga vagas%rowtype;
  v_soma int;
  v_ok boolean;
  v_publicada constant status_vaga[] := array['aberta', 'em_recrutamento', 'em_entrevistas']::status_vaga[];
begin
  if not tem_permissao('vagas.gerenciar') or not pode_ver_vaga(p_vaga_id) then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  select * into v_vaga from vagas where id = p_vaga_id for update;
  if not found then
    raise exception 'VAGA_NAO_ENCONTRADA' using errcode = 'P0002';
  end if;
  if v_vaga.status = p_status then
    return;
  end if;

  v_ok := case v_vaga.status
    when 'rascunho'             then p_status in ('aguardando_aprovacao', 'aberta', 'cancelada')
    when 'aguardando_aprovacao' then p_status in ('rascunho', 'aberta', 'cancelada')
    when 'aberta'               then p_status in ('em_recrutamento', 'em_entrevistas', 'pausada', 'preenchida', 'cancelada', 'encerrada')
    when 'em_recrutamento'      then p_status in ('aberta', 'em_entrevistas', 'pausada', 'preenchida', 'cancelada', 'encerrada')
    when 'em_entrevistas'       then p_status in ('aberta', 'em_recrutamento', 'pausada', 'preenchida', 'cancelada', 'encerrada')
    when 'pausada'              then p_status in ('aberta', 'em_recrutamento', 'em_entrevistas', 'cancelada', 'encerrada')
    when 'preenchida'           then p_status in ('encerrada', 'em_recrutamento')
    else false
  end;
  if not v_ok then
    raise exception 'TRANSICAO_INVALIDA: de % para %', v_vaga.status, p_status using errcode = 'P0001';
  end if;

  if p_status = 'aberta' and v_vaga.status in ('rascunho', 'aguardando_aprovacao') and not tem_permissao('vagas.aprovar') then
    raise exception 'SEM_PERMISSAO: publicar exige permissão de aprovação' using errcode = '42501';
  end if;

  if p_status in ('cancelada', 'pausada', 'encerrada') and length(trim(coalesce(p_motivo, ''))) = 0 then
    raise exception 'MOTIVO_OBRIGATORIO' using errcode = 'P0001';
  end if;

  if p_status = any (v_publicada) then
    v_soma := soma_pesos_vaga(p_vaga_id);
    if v_soma <> 100 then
      raise exception 'PESOS_INVALIDOS: a soma dos pesos dos critérios deve ser 100 (atual: %)', v_soma using errcode = 'P0001';
    end if;
    if length(trim(coalesce(v_vaga.descricao, ''))) = 0 or length(trim(coalesce(v_vaga.atividades, ''))) = 0 then
      raise exception 'CAMPOS_OBRIGATORIOS: descrição e atividades são obrigatórias para publicar' using errcode = 'P0001';
    end if;
    if v_vaga.data_encerramento is not null and v_vaga.data_encerramento < current_date then
      raise exception 'PRAZO_VENCIDO: atualize o prazo de encerramento antes de publicar' using errcode = 'P0001';
    end if;
    perform versionar_criterios(p_vaga_id);
  end if;

  update vagas set
    status = p_status,
    publicada_em = case when p_status = any (v_publicada) and publicada_em is null then now() else publicada_em end,
    preenchida_em = case when p_status = 'preenchida' then now() when v_vaga.status = 'preenchida' and p_status <> 'encerrada' then null else preenchida_em end,
    encerrada_em = case when p_status in ('encerrada', 'cancelada') then now() else encerrada_em end
  where id = p_vaga_id;

  insert into vaga_status_historico (vaga_id, status_anterior, status_novo, usuario_id, motivo)
  values (p_vaga_id, v_vaga.status, p_status, auth.uid(), nullif(trim(p_motivo), ''));
end $$;

-- Duplica uma vaga (dados e critérios) como novo rascunho.
create or replace function public.duplicar_vaga(p_vaga_id uuid, p_novo_slug text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_nova uuid;
begin
  if not tem_permissao('vagas.gerenciar') or not pode_ver_vaga(p_vaga_id) then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  insert into vagas (slug, titulo, cargo_id, unidade_id, departamento_id, quantidade, gestor_id, recrutador_id,
                     data_abertura, data_encerramento, tipo_contratacao, jornada, horario, escala, salario,
                     salario_divulgar, beneficios, requisitos_obrigatorios, requisitos_desejaveis, experiencia,
                     escolaridade, conhecimentos, atividades, descricao, status, duplicada_de, criado_por)
  select p_novo_slug, titulo, cargo_id, unidade_id, departamento_id, quantidade, gestor_id, recrutador_id,
         current_date, null, tipo_contratacao, jornada, horario, escala, salario,
         salario_divulgar, beneficios, requisitos_obrigatorios, requisitos_desejaveis, experiencia,
         escolaridade, conhecimentos, atividades, descricao, 'rascunho', id, auth.uid()
    from vagas where id = p_vaga_id
  returning id into v_nova;
  if v_nova is null then
    raise exception 'VAGA_NAO_ENCONTRADA' using errcode = 'P0002';
  end if;
  insert into vaga_criterios (vaga_id, nome, tipo, peso, descricao, justificativa_legal, ordem)
  select v_nova, nome, tipo, peso, descricao, justificativa_legal, ordem from vaga_criterios where vaga_id = p_vaga_id;
  insert into vaga_status_historico (vaga_id, status_anterior, status_novo, usuario_id, motivo)
  values (v_nova, null, 'rascunho', auth.uid(), 'Duplicada da vaga ' || p_vaga_id::text);
  return v_nova;
end $$;

-- Registra o status inicial de toda vaga criada.
create or replace function public.vaga_historico_inicial()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.duplicada_de is null then
    insert into vaga_status_historico (vaga_id, status_anterior, status_novo, usuario_id, motivo)
    values (new.id, null, new.status, auth.uid(), 'Vaga criada');
  end if;
  return new;
end $$;
create trigger vagas_historico_inicial after insert on public.vagas for each row execute function public.vaga_historico_inicial();

-- Impede alterar o status por UPDATE direto da equipe: use alterar_status_vaga.
create or replace function public.vaga_bloquear_status_direto()
returns trigger language plpgsql as $$
begin
  -- Dentro de alterar_status_vaga (SECURITY DEFINER) current_user é o dono da função;
  -- num UPDATE direto vindo da API é 'authenticated'.
  if new.status is distinct from old.status and current_user = 'authenticated' then
    raise exception 'Use alterar_status_vaga para mudar o status' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger vagas_bloquear_status before update on public.vagas for each row execute function public.vaga_bloquear_status_direto();

-- Vagas visíveis ao público: só colunas públicas e status publicados.
create view public.vagas_publicas
with (security_barrier = true) as
select v.id, v.slug, v.titulo, v.quantidade, v.data_abertura, v.data_encerramento, v.tipo_contratacao,
       v.jornada, v.horario, v.escala,
       case when v.salario_divulgar then v.salario end as salario,
       v.beneficios, v.requisitos_obrigatorios, v.requisitos_desejaveis, v.experiencia, v.escolaridade,
       v.conhecimentos, v.atividades, v.descricao, v.publicada_em,
       c.nome as cargo, d.nome as departamento,
       u.id as unidade_id, u.nome as unidade, u.cidade as unidade_cidade, u.uf as unidade_uf, u.bairro as unidade_bairro
  from public.vagas v
  join public.cargos c on c.id = v.cargo_id
  join public.unidades u on u.id = v.unidade_id
  left join public.departamentos d on d.id = v.departamento_id
 where v.status in ('aberta', 'em_recrutamento', 'em_entrevistas')
   and (v.data_encerramento is null or v.data_encerramento >= current_date);

-- -------------------------------------------------------------------------------------
-- Candidatos, currículos e candidaturas
-- -------------------------------------------------------------------------------------
create table public.candidatos (
  id                    uuid primary key default gen_random_uuid(),
  nome                  text not null,
  email                 text,
  email_normalizado     text,
  telefone              text,
  telefone_normalizado  text,
  cidade                text,
  bairro                text,
  uf                    char(2),
  escolaridade          text,
  cursos                text,
  origem                text not null default 'site',
  anonimizado_em        timestamptz,
  criado_em             timestamptz not null default now(),
  atualizado_em         timestamptz not null default now()
);
create index candidatos_email_idx on public.candidatos (email_normalizado);
create index candidatos_telefone_idx on public.candidatos (telefone_normalizado);
create index candidatos_nome_trgm_idx on public.candidatos using gin (nome extensions.gin_trgm_ops);
create trigger candidatos_atualizado_em before update on public.candidatos for each row execute function public.tocar_atualizado_em();
create trigger candidatos_auditoria after insert or update or delete on public.candidatos for each row execute function public.auditoria_trigger();

create table public.curriculos (
  id                 uuid primary key default gen_random_uuid(),
  candidato_id       uuid not null references public.candidatos (id) on delete cascade,
  storage_path       text not null unique,
  nome_arquivo       text not null,
  mime               text not null check (mime in ('application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  tamanho            int not null check (tamanho > 0),
  sha256             text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  status_verificacao public.status_verificacao_arquivo not null default 'pendente',
  verificado_em      timestamptz,
  texto_extraido     text,
  status_extracao    public.status_processamento not null default 'pendente',
  excluido_em        timestamptz,
  criado_em          timestamptz not null default now()
);
create index curriculos_candidato_idx on public.curriculos (candidato_id);
create index curriculos_sha_idx on public.curriculos (sha256);

create table public.candidaturas (
  id                          uuid primary key default gen_random_uuid(),
  candidato_id                uuid not null references public.candidatos (id) on delete cascade,
  vaga_id                     uuid not null references public.vagas (id) on delete restrict,
  curriculo_id                uuid references public.curriculos (id) on delete set null,
  etapa_id                    uuid not null references public.etapas_funil (id),
  dados_formulario            jsonb not null default '{}'::jsonb,
  disponibilidade_horario     text,
  disponibilidade_inicio      text,
  origem                      text not null default 'site',
  origem_detalhe              text,
  responsavel_id              uuid references public.usuarios (id) on delete set null,
  encerrada                   boolean not null default false,
  recebida_em                 timestamptz not null default now(),
  primeira_analise_em         timestamptz,
  ultima_movimentacao_em      timestamptz not null default now(),
  criado_em                   timestamptz not null default now(),
  atualizado_em               timestamptz not null default now(),
  unique (candidato_id, vaga_id)
);
create index candidaturas_vaga_idx on public.candidaturas (vaga_id, recebida_em desc);
create index candidaturas_etapa_idx on public.candidaturas (etapa_id);
create index candidaturas_recebida_idx on public.candidaturas (recebida_em desc);
create trigger candidaturas_atualizado_em before update on public.candidaturas for each row execute function public.tocar_atualizado_em();
create trigger candidaturas_auditoria after insert or update or delete on public.candidaturas for each row execute function public.auditoria_trigger();

create table public.candidatura_movimentacoes (
  id                uuid primary key default gen_random_uuid(),
  candidatura_id    uuid not null references public.candidaturas (id) on delete cascade,
  etapa_anterior_id uuid references public.etapas_funil (id),
  etapa_nova_id     uuid references public.etapas_funil (id),
  usuario_id        uuid references public.usuarios (id) on delete set null,
  motivo            text,
  observacao        text,
  criado_em         timestamptz not null default now()
);
create index candidatura_movimentacoes_idx on public.candidatura_movimentacoes (candidatura_id, criado_em desc);

create table public.possiveis_duplicados (
  id           uuid primary key default gen_random_uuid(),
  candidato_a  uuid not null references public.candidatos (id) on delete cascade,
  candidato_b  uuid not null references public.candidatos (id) on delete cascade,
  motivo       text not null check (motivo in ('mesmo_email', 'mesmo_telefone', 'mesmo_arquivo')),
  status       text not null default 'pendente' check (status in ('pendente', 'unido', 'descartado')),
  decidido_por uuid references public.usuarios (id) on delete set null,
  decidido_em  timestamptz,
  criado_em    timestamptz not null default now(),
  unique (candidato_a, candidato_b, motivo),
  check (candidato_a <> candidato_b)
);

-- -------------------------------------------------------------------------------------
-- LGPD
-- -------------------------------------------------------------------------------------
create table public.registros_base_legal (
  id             uuid primary key default gen_random_uuid(),
  candidato_id   uuid not null references public.candidatos (id) on delete cascade,
  candidatura_id uuid references public.candidaturas (id) on delete cascade,
  finalidade     text not null check (finalidade in ('processo_seletivo', 'banco_talentos', 'comunicacao')),
  base_legal     public.base_legal not null,
  aviso_versao   text not null,
  registrado_em  timestamptz not null default now(),
  ip_hash        text,
  revogado_em    timestamptz
);
create index registros_base_legal_candidato_idx on public.registros_base_legal (candidato_id);

create table public.links_acompanhamento (
  id             uuid primary key default gen_random_uuid(),
  candidatura_id uuid not null references public.candidaturas (id) on delete cascade,
  token_hash     text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expira_em      timestamptz not null,
  ultimo_acesso_em timestamptz,
  criado_em      timestamptz not null default now()
);

create table public.solicitacoes_titular (
  id              uuid primary key default gen_random_uuid(),
  candidato_id    uuid references public.candidatos (id) on delete set null,
  candidatura_id  uuid references public.candidaturas (id) on delete set null,
  tipo            public.tipo_solicitacao_titular not null,
  descricao       text,
  origem          text not null check (origem in ('link_acompanhamento', 'formulario_publico', 'registro_rh')),
  status          public.status_solicitacao not null default 'aberta',
  prazo_em        date not null default (current_date + 15),
  resposta        text,
  respondida_por  uuid references public.usuarios (id) on delete set null,
  respondida_em   timestamptz,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);
create trigger solicitacoes_titular_atualizado_em before update on public.solicitacoes_titular for each row execute function public.tocar_atualizado_em();
create trigger solicitacoes_titular_auditoria after insert or update or delete on public.solicitacoes_titular for each row execute function public.auditoria_trigger();

-- -------------------------------------------------------------------------------------
-- Fila de tarefas assíncronas e limite de taxa
-- -------------------------------------------------------------------------------------
create table public.fila_tarefas (
  id             uuid primary key default gen_random_uuid(),
  tipo           text not null,
  payload        jsonb not null default '{}'::jsonb,
  status         public.status_tarefa not null default 'pendente',
  tentativas     int not null default 0,
  max_tentativas int not null default 5,
  executar_apos  timestamptz not null default now(),
  travado_em     timestamptz,
  travado_por    text,
  ultimo_erro    text,
  criado_em      timestamptz not null default now(),
  concluida_em   timestamptz
);
create index fila_tarefas_pendentes_idx on public.fila_tarefas (executar_apos) where status = 'pendente';

create table public.limites_taxa (
  chave         text not null,
  janela_inicio timestamptz not null,
  contagem      int not null default 0,
  primary key (chave, janela_inicio)
);

-- Retorna true se ainda dentro do limite (e conta a tentativa).
create or replace function public.consumir_limite_taxa(p_chave text, p_limite int, p_janela_segundos int)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_janela timestamptz := to_timestamp(floor(extract(epoch from now()) / p_janela_segundos) * p_janela_segundos);
  v_contagem int;
begin
  insert into limites_taxa (chave, janela_inicio, contagem) values (p_chave, v_janela, 1)
  on conflict (chave, janela_inicio) do update set contagem = limites_taxa.contagem + 1
  returning contagem into v_contagem;
  delete from limites_taxa where janela_inicio < now() - interval '2 days';
  return v_contagem <= p_limite;
end $$;

-- -------------------------------------------------------------------------------------
-- Candidatura pública (transação única, chamada só pelo servidor com chave de serviço)
-- -------------------------------------------------------------------------------------
create or replace function public.registrar_candidatura(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_vaga            vagas%rowtype;
  v_email_norm      text := nullif(lower(trim(p ->> 'email')), '');
  v_tel_norm        text := nullif(p ->> 'telefone_normalizado', '');
  v_match_email     uuid;
  v_match_tel       uuid;
  v_candidato       uuid;
  v_reutilizado     boolean := false;
  v_curriculo       uuid;
  v_candidatura     uuid;
  v_existente       boolean := false;
  v_etapa           uuid;
  v_aviso           text;
  v_dias_link       int := config_int('candidatura.dias_link_acompanhamento', 180);
begin
  select * into v_vaga from vagas
   where slug = p ->> 'vaga_slug'
     and status in ('aberta', 'em_recrutamento', 'em_entrevistas')
     and (data_encerramento is null or data_encerramento >= current_date)
   for share;
  if not found then
    raise exception 'VAGA_INDISPONIVEL' using errcode = 'P0001';
  end if;

  select (valor #>> '{}') into v_aviso from configuracoes where chave = 'lgpd.aviso_versao';

  select id into v_match_email from candidatos
   where email_normalizado = v_email_norm and anonimizado_em is null order by criado_em limit 1;
  select id into v_match_tel from candidatos
   where telefone_normalizado = v_tel_norm and anonimizado_em is null order by criado_em limit 1;

  if v_match_email is not null and v_match_email = v_match_tel then
    -- Mesmo e-mail e mesmo telefone: mesma pessoa. Não sobrescreve o cadastro;
    -- os dados enviados ficam registrados na candidatura (dados_formulario).
    v_candidato := v_match_email;
    v_reutilizado := true;
  else
    insert into candidatos (nome, email, email_normalizado, telefone, telefone_normalizado, cidade, bairro, uf,
                            escolaridade, cursos, origem)
    values (trim(p ->> 'nome'), trim(p ->> 'email'), v_email_norm, trim(p ->> 'telefone'), v_tel_norm,
            nullif(trim(p ->> 'cidade'), ''), nullif(trim(p ->> 'bairro'), ''), nullif(upper(trim(p ->> 'uf')), ''),
            nullif(trim(p ->> 'escolaridade'), ''), nullif(trim(p ->> 'cursos'), ''), coalesce(nullif(p ->> 'origem', ''), 'site'))
    returning id into v_candidato;
    -- Coincidência parcial: marca para decisão humana (nunca une automaticamente).
    if v_match_email is not null then
      insert into possiveis_duplicados (candidato_a, candidato_b, motivo)
      values (v_match_email, v_candidato, 'mesmo_email') on conflict do nothing;
    end if;
    if v_match_tel is not null then
      insert into possiveis_duplicados (candidato_a, candidato_b, motivo)
      values (v_match_tel, v_candidato, 'mesmo_telefone') on conflict do nothing;
    end if;
  end if;

  insert into curriculos (candidato_id, storage_path, nome_arquivo, mime, tamanho, sha256)
  values (v_candidato, p ->> 'storage_path', left(p ->> 'nome_arquivo', 200), p ->> 'mime',
          (p ->> 'tamanho')::int, p ->> 'sha256')
  returning id into v_curriculo;

  select id into v_etapa from etapas_funil where codigo = 'curriculo_recebido';

  select id into v_candidatura from candidaturas where candidato_id = v_candidato and vaga_id = v_vaga.id for update;
  if found then
    v_existente := true;
    update candidaturas
       set curriculo_id = v_curriculo,
           dados_formulario = coalesce(p -> 'dados_formulario', '{}'::jsonb),
           ultima_movimentacao_em = now()
     where id = v_candidatura;
    insert into candidatura_movimentacoes (candidatura_id, etapa_anterior_id, etapa_nova_id, observacao)
    select v_candidatura, etapa_id, etapa_id, 'Candidato reenviou a candidatura com novo currículo.'
      from candidaturas where id = v_candidatura;
  else
    insert into candidaturas (candidato_id, vaga_id, curriculo_id, etapa_id, dados_formulario,
                              disponibilidade_horario, disponibilidade_inicio, origem, origem_detalhe, responsavel_id)
    values (v_candidato, v_vaga.id, v_curriculo, v_etapa, coalesce(p -> 'dados_formulario', '{}'::jsonb),
            nullif(trim(p ->> 'disponibilidade_horario'), ''), nullif(trim(p ->> 'disponibilidade_inicio'), ''),
            coalesce(nullif(p ->> 'origem', ''), 'site'), nullif(left(p ->> 'origem_detalhe', 120), ''),
            v_vaga.recrutador_id)
    returning id into v_candidatura;
    insert into candidatura_movimentacoes (candidatura_id, etapa_anterior_id, etapa_nova_id, observacao)
    values (v_candidatura, null, v_etapa, 'Candidatura recebida pelo portal.');
  end if;

  insert into registros_base_legal (candidato_id, candidatura_id, finalidade, base_legal, aviso_versao, ip_hash)
  values (v_candidato, v_candidatura, 'processo_seletivo', 'procedimentos_preliminares_contrato', v_aviso, p ->> 'ip_hash');

  if coalesce((p ->> 'consentimento_banco_talentos')::boolean, false) then
    insert into registros_base_legal (candidato_id, candidatura_id, finalidade, base_legal, aviso_versao, ip_hash)
    values (v_candidato, v_candidatura, 'banco_talentos', 'consentimento', v_aviso, p ->> 'ip_hash');
  end if;

  insert into links_acompanhamento (candidatura_id, token_hash, expira_em)
  values (v_candidatura, p ->> 'token_hash', now() + make_interval(days => v_dias_link));

  insert into fila_tarefas (tipo, payload)
  values ('processar_curriculo', jsonb_build_object('curriculo_id', v_curriculo, 'candidatura_id', v_candidatura));

  insert into logs_auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (null, 'candidatura_recebida', 'candidaturas', v_candidatura::text,
          jsonb_build_object('vaga_id', v_vaga.id, 'reenvio', v_existente, 'cadastro_reutilizado', v_reutilizado));

  return jsonb_build_object('candidatura_id', v_candidatura, 'candidato_id', v_candidato, 'reenvio', v_existente);
end $$;

-- Acompanhamento público pelo token (o servidor envia apenas o hash).
create or replace function public.consultar_acompanhamento(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_res jsonb;
begin
  update links_acompanhamento set ultimo_acesso_em = now()
   where token_hash = p_token_hash and expira_em > now();
  select jsonb_build_object(
           'candidatura_id', ca.id,
           'vaga', v.titulo,
           'unidade', u.nome,
           'recebida_em', ca.recebida_em,
           'situacao', e.nome_publico,
           'encerrada', ca.encerrada or e.tipo <> 'em_andamento',
           'atualizada_em', ca.ultima_movimentacao_em,
           'primeiro_nome', split_part(c.nome, ' ', 1),
           'anonimizado', c.anonimizado_em is not null)
    into v_res
    from links_acompanhamento l
    join candidaturas ca on ca.id = l.candidatura_id
    join candidatos c on c.id = ca.candidato_id
    join vagas v on v.id = ca.vaga_id
    join unidades u on u.id = v.unidade_id
    join etapas_funil e on e.id = ca.etapa_id
   where l.token_hash = p_token_hash and l.expira_em > now();
  return v_res;
end $$;

create or replace function public.registrar_solicitacao_titular(p_token_hash text, p_tipo public.tipo_solicitacao_titular, p_descricao text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_candidatura uuid;
  v_candidato uuid;
  v_id uuid;
begin
  select ca.id, ca.candidato_id into v_candidatura, v_candidato
    from links_acompanhamento l join candidaturas ca on ca.id = l.candidatura_id
   where l.token_hash = p_token_hash and l.expira_em > now();
  if v_candidatura is null then
    raise exception 'LINK_INVALIDO' using errcode = 'P0002';
  end if;
  insert into solicitacoes_titular (candidato_id, candidatura_id, tipo, descricao, origem)
  values (v_candidato, v_candidatura, p_tipo, left(nullif(trim(p_descricao), ''), 2000), 'link_acompanhamento')
  returning id into v_id;
  return v_id;
end $$;

-- -------------------------------------------------------------------------------------
-- Row Level Security
-- -------------------------------------------------------------------------------------
alter table public.configuracoes            enable row level security;
alter table public.usuarios                 enable row level security;
alter table public.permissoes               enable row level security;
alter table public.papel_permissoes         enable row level security;
alter table public.usuario_permissoes       enable row level security;
alter table public.usuario_unidades         enable row level security;
alter table public.logs_auditoria           enable row level security;
alter table public.unidades                 enable row level security;
alter table public.departamentos            enable row level security;
alter table public.cargos                   enable row level security;
alter table public.cargo_criterios_padrao   enable row level security;
alter table public.etapas_funil             enable row level security;
alter table public.vagas                    enable row level security;
alter table public.vaga_criterios           enable row level security;
alter table public.vaga_criterios_versoes   enable row level security;
alter table public.vaga_status_historico    enable row level security;
alter table public.candidatos               enable row level security;
alter table public.curriculos               enable row level security;
alter table public.candidaturas             enable row level security;
alter table public.candidatura_movimentacoes enable row level security;
alter table public.possiveis_duplicados     enable row level security;
alter table public.registros_base_legal     enable row level security;
alter table public.links_acompanhamento     enable row level security;
alter table public.solicitacoes_titular     enable row level security;
alter table public.fila_tarefas             enable row level security;
alter table public.limites_taxa             enable row level security;

-- Configurações
create policy configuracoes_select on public.configuracoes for select to authenticated using (eh_equipe());
create policy configuracoes_update on public.configuracoes for update to authenticated
  using (tem_permissao('configuracoes.gerenciar')) with check (tem_permissao('configuracoes.gerenciar'));

-- Usuários (a criação de contas é feita pelo servidor com a chave de serviço)
create policy usuarios_select on public.usuarios for select to authenticated
  using (id = auth.uid() or eh_equipe());
create policy usuarios_update on public.usuarios for update to authenticated
  using (tem_permissao('usuarios.gerenciar')) with check (tem_permissao('usuarios.gerenciar'));

create policy permissoes_select on public.permissoes for select to authenticated using (eh_equipe());
create policy papel_permissoes_select on public.papel_permissoes for select to authenticated using (eh_equipe());
create policy papel_permissoes_write on public.papel_permissoes for all to authenticated
  using (tem_permissao('usuarios.gerenciar')) with check (tem_permissao('usuarios.gerenciar'));
create policy usuario_permissoes_select on public.usuario_permissoes for select to authenticated
  using (usuario_id = auth.uid() or tem_permissao('usuarios.gerenciar'));
create policy usuario_permissoes_write on public.usuario_permissoes for all to authenticated
  using (tem_permissao('usuarios.gerenciar')) with check (tem_permissao('usuarios.gerenciar'));
create policy usuario_unidades_select on public.usuario_unidades for select to authenticated
  using (usuario_id = auth.uid() or tem_permissao('usuarios.gerenciar'));
create policy usuario_unidades_write on public.usuario_unidades for all to authenticated
  using (tem_permissao('usuarios.gerenciar')) with check (tem_permissao('usuarios.gerenciar'));

-- Auditoria: leitura restrita, sem escrita direta
create policy logs_auditoria_select on public.logs_auditoria for select to authenticated using (tem_permissao('auditoria.ver'));

-- Cadastros
create policy unidades_select on public.unidades for select to authenticated using (eh_equipe());
create policy unidades_write on public.unidades for all to authenticated
  using (tem_permissao('cadastros.gerenciar')) with check (tem_permissao('cadastros.gerenciar'));
create policy departamentos_select on public.departamentos for select to authenticated using (eh_equipe());
create policy departamentos_write on public.departamentos for all to authenticated
  using (tem_permissao('cadastros.gerenciar')) with check (tem_permissao('cadastros.gerenciar'));
create policy cargos_select on public.cargos for select to authenticated using (eh_equipe());
create policy cargos_write on public.cargos for all to authenticated
  using (tem_permissao('cadastros.gerenciar')) with check (tem_permissao('cadastros.gerenciar'));
create policy cargo_criterios_padrao_select on public.cargo_criterios_padrao for select to authenticated using (eh_equipe());
create policy cargo_criterios_padrao_write on public.cargo_criterios_padrao for all to authenticated
  using (tem_permissao('cadastros.gerenciar')) with check (tem_permissao('cadastros.gerenciar'));
create policy etapas_funil_select on public.etapas_funil for select to authenticated using (eh_equipe());
create policy etapas_funil_write on public.etapas_funil for all to authenticated
  using (tem_permissao('cadastros.gerenciar')) with check (tem_permissao('cadastros.gerenciar'));

-- Vagas
create policy vagas_select on public.vagas for select to authenticated using (pode_ver_vaga(id));
create policy vagas_insert on public.vagas for insert to authenticated
  with check (tem_permissao('vagas.gerenciar') and status = 'rascunho');
create policy vagas_update on public.vagas for update to authenticated
  using (tem_permissao('vagas.gerenciar') and pode_ver_vaga(id))
  with check (tem_permissao('vagas.gerenciar'));
create policy vaga_criterios_select on public.vaga_criterios for select to authenticated using (pode_ver_vaga(vaga_id));
create policy vaga_criterios_versoes_select on public.vaga_criterios_versoes for select to authenticated using (pode_ver_vaga(vaga_id));
create policy vaga_status_historico_select on public.vaga_status_historico for select to authenticated using (pode_ver_vaga(vaga_id));

-- Candidaturas: acesso pela vaga; dados de contato só para quem tem candidatos.dados_pessoais (ver view abaixo)
create policy candidaturas_select on public.candidaturas for select to authenticated
  using (tem_permissao('candidatos.ver') and pode_ver_vaga(vaga_id));
create policy candidaturas_update on public.candidaturas for update to authenticated
  using (tem_permissao('candidatos.editar') and pode_ver_vaga(vaga_id))
  with check (tem_permissao('candidatos.editar'));
create policy candidatura_movimentacoes_select on public.candidatura_movimentacoes for select to authenticated
  using (exists (select 1 from candidaturas ca where ca.id = candidatura_id and tem_permissao('candidatos.ver') and pode_ver_vaga(ca.vaga_id)));

create or replace function public.pode_ver_candidato(p_candidato_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select tem_permissao('candidatos.ver') and (
    papel_atual() in ('admin', 'rh')
    or exists (select 1 from candidaturas ca where ca.candidato_id = p_candidato_id and pode_ver_vaga(ca.vaga_id))
  );
$$;

-- A tabela candidatos (com contato) só é lida diretamente por quem tem candidatos.dados_pessoais.
create policy candidatos_select on public.candidatos for select to authenticated
  using (tem_permissao('candidatos.dados_pessoais') and pode_ver_candidato(id));
create policy candidatos_update on public.candidatos for update to authenticated
  using (tem_permissao('candidatos.editar') and tem_permissao('candidatos.dados_pessoais') and pode_ver_candidato(id))
  with check (tem_permissao('candidatos.editar'));

create policy curriculos_select on public.curriculos for select to authenticated
  using (tem_permissao('curriculos.ver') and pode_ver_candidato(candidato_id));

create policy possiveis_duplicados_select on public.possiveis_duplicados for select to authenticated
  using (tem_permissao('candidatos.editar') and tem_permissao('candidatos.dados_pessoais'));

create policy registros_base_legal_select on public.registros_base_legal for select to authenticated
  using (tem_permissao('titulares.gerenciar') or (tem_permissao('candidatos.dados_pessoais') and pode_ver_candidato(candidato_id)));

create policy solicitacoes_titular_select on public.solicitacoes_titular for select to authenticated using (tem_permissao('titulares.gerenciar'));
create policy solicitacoes_titular_update on public.solicitacoes_titular for update to authenticated
  using (tem_permissao('titulares.gerenciar')) with check (tem_permissao('titulares.gerenciar'));
create policy solicitacoes_titular_insert on public.solicitacoes_titular for insert to authenticated
  with check (tem_permissao('titulares.gerenciar') and origem = 'registro_rh');

-- links_acompanhamento, fila_tarefas e limites_taxa: sem políticas = sem acesso para anon/authenticated.

-- Nome do candidato sem dados de contato (para gestor/entrevistador sem candidatos.dados_pessoais).
create or replace function public.nome_candidato(p_candidato_id uuid)
returns text language sql stable security definer set search_path = public as $$
  select case when pode_ver_candidato(p_candidato_id) then (select nome from candidatos where id = p_candidato_id) end;
$$;

-- -------------------------------------------------------------------------------------
-- Privilégios
-- -------------------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon, public;
grant select on public.vagas_publicas to anon, authenticated;

revoke insert, update, delete, truncate on public.logs_auditoria from authenticated;
revoke all on public.fila_tarefas, public.limites_taxa, public.links_acompanhamento from authenticated;
revoke delete on public.candidatos, public.candidaturas, public.curriculos, public.vagas from authenticated;

grant execute on function
  public.tem_permissao(text), public.minhas_permissoes(), public.papel_atual(), public.eh_equipe(),
  public.pode_ver_vaga(uuid), public.pode_ver_candidato(uuid), public.nome_candidato(uuid),
  public.soma_pesos_vaga(uuid), public.salvar_criterios_vaga(uuid, jsonb),
  public.alterar_status_vaga(uuid, public.status_vaga, text), public.duplicar_vaga(uuid, text),
  public.registrar_auditoria(text, text, text, jsonb), public.mfa_satisfeito(),
  public.config_bool(text, boolean), public.config_int(text, int)
to authenticated;

-- Funções de uso exclusivo do servidor (chave de serviço)
revoke all on function public.registrar_candidatura(jsonb) from authenticated;
revoke all on function public.consultar_acompanhamento(text) from authenticated;
revoke all on function public.registrar_solicitacao_titular(text, public.tipo_solicitacao_titular, text) from authenticated;
revoke all on function public.consumir_limite_taxa(text, int, int) from authenticated;
revoke all on function public.versionar_criterios(uuid) from authenticated;
grant execute on function public.registrar_candidatura(jsonb), public.consultar_acompanhamento(text),
  public.registrar_solicitacao_titular(text, public.tipo_solicitacao_titular, text),
  public.consumir_limite_taxa(text, int, int), public.versionar_criterios(uuid) to service_role;

alter default privileges in schema public revoke execute on functions from public, anon;

-- -------------------------------------------------------------------------------------
-- Storage: bucket privado de currículos (acesso só pelo servidor, via URL assinada curta)
-- -------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('curriculos', 'curriculos', false, 5242880,
        array['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

-- ===== supabase/migrations/20261209120100_fase1_criterios_cargo.sql =====
-- Critérios padrão por cargo: salvar em transação e copiar para novas vagas.

create or replace function public.salvar_criterios_cargo(p_cargo_id uuid, p_criterios jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_item jsonb;
  v_ordem int := 0;
begin
  if not tem_permissao('cadastros.gerenciar') then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  if not exists (select 1 from cargos where id = p_cargo_id) then
    raise exception 'CARGO_NAO_ENCONTRADO' using errcode = 'P0002';
  end if;
  delete from cargo_criterios_padrao where cargo_id = p_cargo_id;
  for v_item in select * from jsonb_array_elements(p_criterios) loop
    insert into cargo_criterios_padrao (cargo_id, nome, tipo, peso, descricao, justificativa_legal, ordem)
    values (p_cargo_id, trim(v_item ->> 'nome'), (v_item ->> 'tipo')::tipo_criterio, coalesce((v_item ->> 'peso')::int, 0),
            nullif(trim(v_item ->> 'descricao'), ''), nullif(trim(v_item ->> 'justificativa_legal'), ''), v_ordem);
    v_ordem := v_ordem + 1;
  end loop;
  insert into logs_auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (auth.uid(), 'salvar_criterios_padrao', 'cargos', p_cargo_id::text, jsonb_build_object('quantidade', v_ordem));
end $$;

revoke all on function public.salvar_criterios_cargo(uuid, jsonb) from public, anon;
grant execute on function public.salvar_criterios_cargo(uuid, jsonb) to authenticated;

-- Nova vaga (não duplicada) recebe os critérios padrão do cargo como ponto de partida.
create or replace function public.vaga_copiar_criterios_cargo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.duplicada_de is null then
    insert into vaga_criterios (vaga_id, nome, tipo, peso, descricao, justificativa_legal, ordem)
    select new.id, nome, tipo, peso, descricao, justificativa_legal, ordem
      from cargo_criterios_padrao where cargo_id = new.cargo_id;
  end if;
  return new;
end $$;
create trigger vagas_copiar_criterios after insert on public.vagas
  for each row execute function public.vaga_copiar_criterios_cargo();

-- ===== supabase/migrations/20261209120200_fase1_usuarios.sql =====
-- Gestão de perfis de usuário (contas criadas pelo servidor; perfil gravado com a sessão do administrador).

create or replace function public.criar_perfil_usuario(p_id uuid, p_nome text, p_email text, p_papel public.papel_usuario, p_unidades uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not tem_permissao('usuarios.gerenciar') then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users where id = p_id) then
    raise exception 'CONTA_NAO_ENCONTRADA' using errcode = 'P0002';
  end if;
  insert into usuarios (id, nome, email, papel) values (p_id, trim(p_nome), lower(trim(p_email)), p_papel);
  insert into usuario_unidades (usuario_id, unidade_id) select p_id, unnest(coalesce(p_unidades, '{}'));
end $$;

create or replace function public.atualizar_perfil_usuario(p_id uuid, p_papel public.papel_usuario, p_ativo boolean, p_unidades uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not tem_permissao('usuarios.gerenciar') then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  update usuarios set papel = p_papel, ativo = p_ativo where id = p_id;
  if not found then
    raise exception 'USUARIO_NAO_ENCONTRADO' using errcode = 'P0002';
  end if;
  -- Garante ao menos um administrador ativo.
  if not exists (select 1 from usuarios where papel = 'admin' and ativo) then
    raise exception 'ULTIMO_ADMIN: deve existir ao menos um administrador ativo' using errcode = 'P0001';
  end if;
  delete from usuario_unidades where usuario_id = p_id;
  insert into usuario_unidades (usuario_id, unidade_id) select p_id, unnest(coalesce(p_unidades, '{}'));
  insert into logs_auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (auth.uid(), 'atualizar_unidades_usuario', 'usuarios', p_id::text, jsonb_build_object('unidades', coalesce(array_length(p_unidades, 1), 0)));
end $$;

revoke all on function public.criar_perfil_usuario(uuid, text, text, public.papel_usuario, uuid[]) from public, anon;
revoke all on function public.atualizar_perfil_usuario(uuid, public.papel_usuario, boolean, uuid[]) from public, anon;
grant execute on function public.criar_perfil_usuario(uuid, text, text, public.papel_usuario, uuid[]) to authenticated;
grant execute on function public.atualizar_perfil_usuario(uuid, public.papel_usuario, boolean, uuid[]) to authenticated;

-- ===== supabase/migrations/20261211120000_privilegios_explicitos.sql =====
-- Privilégios explícitos para authenticated e service_role.
-- Projetos Supabase novos podem não conceder privilégios de tabela/sequência a esses papéis
-- por padrão; sem isso, o login cai em "sem acesso" (o servidor não consegue ler public.usuarios).
-- O controle de linhas continua no RLS; os revokes abaixo restringem o que é só do servidor.
-- Idempotente: pode ser executado de novo sem efeito colateral.

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Tabelas e sequências criadas pelas próximas fases recebem os mesmos privilégios (nunca para anon).
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from public, anon;

-- service_role (somente servidor) executa todas as funções.
grant execute on all functions in schema public to service_role;

-- Reaplica as restrições da Fase 1 (mesmas da seção "Privilégios" da migration inicial).
revoke all on all tables in schema public from anon;
grant select on public.vagas_publicas to anon, authenticated;

revoke insert, update, delete, truncate on public.logs_auditoria from authenticated;
revoke all on public.fila_tarefas, public.limites_taxa, public.links_acompanhamento from authenticated;
revoke delete on public.candidatos, public.candidaturas, public.curriculos, public.vagas from authenticated;

revoke all on function public.registrar_candidatura(jsonb) from public, anon, authenticated;
revoke all on function public.consultar_acompanhamento(text) from public, anon, authenticated;
revoke all on function public.registrar_solicitacao_titular(text, public.tipo_solicitacao_titular, text) from public, anon, authenticated;
revoke all on function public.consumir_limite_taxa(text, int, int) from public, anon, authenticated;
revoke all on function public.versionar_criterios(uuid) from public, anon, authenticated;

grant execute on function
  public.tem_permissao(text), public.minhas_permissoes(), public.papel_atual(), public.eh_equipe(),
  public.pode_ver_vaga(uuid), public.pode_ver_candidato(uuid), public.nome_candidato(uuid),
  public.soma_pesos_vaga(uuid), public.salvar_criterios_vaga(uuid, jsonb),
  public.alterar_status_vaga(uuid, public.status_vaga, text), public.duplicar_vaga(uuid, text),
  public.registrar_auditoria(text, text, text, jsonb), public.mfa_satisfeito(),
  public.config_bool(text, boolean), public.config_int(text, int),
  public.salvar_criterios_cargo(uuid, jsonb),
  public.criar_perfil_usuario(uuid, text, text, public.papel_usuario, uuid[]),
  public.atualizar_perfil_usuario(uuid, public.papel_usuario, boolean, uuid[])
to authenticated;

commit;
