-- Renata Recruta: análise de currículos e agendamento de entrevistas, dez/2026.
-- Rode UMA vez no Supabase: SQL Editor > New query > cole tudo > Run. Pode rodar de novo sem problema.
-- Rode ANTES de publicar a nova versão do site. Só acrescenta; não apaga nada.

-- Análise de currículos (leitura do arquivo + apoio da IA) e agendamento de entrevistas.
-- Só acrescenta; nada é apagado. Pode rodar mais de uma vez.

create extension if not exists unaccent with schema extensions;

-- -------------------------------------------------------------------------------------
-- Análise de currículos
-- -------------------------------------------------------------------------------------
-- Erro da leitura do arquivo (ex.: PDF escaneado sem texto). O texto fica em curriculos.texto_extraido.
alter table public.curriculos add column if not exists erro_extracao text check (erro_extracao is null or length(erro_extracao) <= 500);
alter table public.curriculos add column if not exists extraido_em timestamptz;

-- Análise de apoio da IA. Nunca aprova nem reprova: a decisão é sempre do RH (LGPD, art. 20).
create table if not exists public.analises_ia (
  id               uuid primary key default gen_random_uuid(),
  candidatura_id   uuid not null references public.candidaturas (id) on delete cascade,
  curriculo_id     uuid references public.curriculos (id) on delete set null,
  versao_criterios int,
  versao_prompt    text not null,
  modelo           text,
  status           text not null default 'processando' check (status in ('processando', 'concluida', 'erro')),
  nota             int check (nota is null or nota between 0 and 100),
  resumo           text check (resumo is null or length(resumo) <= 2000),
  criterios        jsonb not null default '[]'::jsonb,
  pontos_atencao   jsonb not null default '[]'::jsonb,
  perguntas        jsonb not null default '[]'::jsonb,
  alerta_eliminatorio boolean not null default false,
  erro             text check (erro is null or length(erro) <= 500),
  solicitada_por   uuid references public.usuarios (id) on delete set null,
  criado_em        timestamptz not null default now(),
  concluida_em     timestamptz
);
create index if not exists analises_ia_candidatura_idx on public.analises_ia (candidatura_id, criado_em desc);
alter table public.analises_ia enable row level security;

drop policy if exists analises_ia_select on public.analises_ia;
create policy analises_ia_select on public.analises_ia for select to authenticated
  using (exists (select 1 from candidaturas ca where ca.id = candidatura_id and tem_permissao('candidatos.ver') and pode_ver_vaga(ca.vaga_id)));

grant select on public.analises_ia to authenticated;
grant all on public.analises_ia to service_role;

-- Busca por palavra no texto do currículo (sem acento, sem diferença de maiúsculas).
-- Devolve só os ids das candidaturas da vaga cujo currículo contém todas as palavras.
create or replace function public.buscar_no_curriculo(p_vaga_id uuid, p_termos text)
returns setof uuid language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_palavras text[];
begin
  if not (tem_permissao('candidatos.ver') and pode_ver_vaga(p_vaga_id)) then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  select array_agg(p) into v_palavras
    from unnest(regexp_split_to_array(lower(unaccent(left(coalesce(p_termos, ''), 200))), '\s+')) p
   where length(p) >= 2;
  if v_palavras is null then
    return;
  end if;
  return query
    select ca.id
      from candidaturas ca
      join curriculos cu on cu.id = ca.curriculo_id
     where ca.vaga_id = p_vaga_id
       and cu.texto_extraido is not null
       and (select bool_and(lower(unaccent(cu.texto_extraido)) like '%' || replace(replace(w, '%', ''), '_', '') || '%') from unnest(v_palavras) w);
end $$;

-- -------------------------------------------------------------------------------------
-- Entrevistas
-- -------------------------------------------------------------------------------------
-- Horários abertos para entrevista de uma vaga (gerados em lote pelo RH).
create table if not exists public.entrevista_horarios (
  id          uuid primary key default gen_random_uuid(),
  vaga_id     uuid not null references public.vagas (id) on delete cascade,
  inicio      timestamptz not null,
  fim         timestamptz not null,
  local       text check (local is null or length(local) <= 200),
  modalidade  text not null default 'presencial' check (modalidade in ('presencial', 'online', 'telefone')),
  criado_por  uuid references public.usuarios (id) on delete set null,
  criado_em   timestamptz not null default now(),
  check (fim > inicio),
  unique (vaga_id, inicio)
);
create index if not exists entrevista_horarios_inicio_idx on public.entrevista_horarios (inicio);
alter table public.entrevista_horarios enable row level security;

create table if not exists public.entrevistas (
  id             uuid primary key default gen_random_uuid(),
  candidatura_id uuid not null references public.candidaturas (id) on delete cascade,
  horario_id     uuid references public.entrevista_horarios (id) on delete set null,
  inicio         timestamptz not null,
  fim            timestamptz not null,
  local          text check (local is null or length(local) <= 200),
  modalidade     text not null default 'presencial' check (modalidade in ('presencial', 'online', 'telefone')),
  status         text not null default 'agendada' check (status in ('agendada', 'confirmada', 'realizada', 'faltou', 'cancelada', 'remarcada')),
  origem         text not null default 'rh' check (origem in ('rh', 'candidato')),
  observacao     text check (observacao is null or length(observacao) <= 2000),
  criado_por     uuid references public.usuarios (id) on delete set null,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  check (fim > inicio)
);
create index if not exists entrevistas_inicio_idx on public.entrevistas (inicio);
create index if not exists entrevistas_candidatura_idx on public.entrevistas (candidatura_id);
-- Um horário atende um candidato só; um candidato tem no máximo uma entrevista ativa por vaga.
create unique index if not exists entrevistas_horario_ativo_uidx on public.entrevistas (horario_id) where horario_id is not null and status in ('agendada', 'confirmada', 'realizada', 'faltou');
create unique index if not exists entrevistas_candidatura_ativa_uidx on public.entrevistas (candidatura_id) where status in ('agendada', 'confirmada');
alter table public.entrevistas enable row level security;

drop trigger if exists entrevistas_atualizado_em on public.entrevistas;
create trigger entrevistas_atualizado_em before update on public.entrevistas for each row execute function public.tocar_atualizado_em();
drop trigger if exists entrevistas_auditoria on public.entrevistas;
create trigger entrevistas_auditoria after insert or update or delete on public.entrevistas for each row execute function public.auditoria_trigger();
drop trigger if exists entrevista_horarios_auditoria on public.entrevista_horarios;
create trigger entrevista_horarios_auditoria after insert or update or delete on public.entrevista_horarios for each row execute function public.auditoria_trigger();

-- Link para o candidato escolher o próprio horário (guardamos só o hash do token).
create table if not exists public.convites_agendamento (
  id             uuid primary key default gen_random_uuid(),
  candidatura_id uuid not null references public.candidaturas (id) on delete cascade,
  token_hash     text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expira_em      timestamptz not null,
  revogado_em    timestamptz,
  criado_por     uuid references public.usuarios (id) on delete set null,
  criado_em      timestamptz not null default now()
);
create index if not exists convites_agendamento_candidatura_idx on public.convites_agendamento (candidatura_id);
alter table public.convites_agendamento enable row level security;

drop policy if exists entrevista_horarios_select on public.entrevista_horarios;
create policy entrevista_horarios_select on public.entrevista_horarios for select to authenticated
  using (tem_permissao('candidatos.ver') and pode_ver_vaga(vaga_id));
drop policy if exists entrevistas_select on public.entrevistas;
create policy entrevistas_select on public.entrevistas for select to authenticated
  using (exists (select 1 from candidaturas ca where ca.id = candidatura_id and tem_permissao('candidatos.ver') and pode_ver_vaga(ca.vaga_id)));
drop policy if exists convites_agendamento_select on public.convites_agendamento;
create policy convites_agendamento_select on public.convites_agendamento for select to authenticated
  using (exists (select 1 from candidaturas ca where ca.id = candidatura_id and tem_permissao('candidatos.editar') and pode_ver_vaga(ca.vaga_id)));

grant select on public.entrevista_horarios, public.entrevistas, public.convites_agendamento to authenticated;
grant all on public.entrevista_horarios, public.entrevistas, public.convites_agendamento to service_role;

-- Leva a candidatura para uma etapa pelo código, com registro na linha do tempo.
-- Só avança candidaturas em andamento; nunca encerra nem reprova.
create or replace function public.avancar_etapa_por_codigo(p_candidatura_id uuid, p_codigo text, p_observacao text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_ca    candidaturas%rowtype;
  v_etapa etapas_funil%rowtype;
begin
  select * into v_ca from candidaturas where id = p_candidatura_id for update;
  select * into v_etapa from etapas_funil where codigo = p_codigo and ativa;
  if v_ca.id is null or v_etapa.id is null or v_ca.encerrada or v_ca.etapa_id = v_etapa.id or v_etapa.tipo <> 'em_andamento' then
    if v_ca.id is not null then
      insert into candidatura_movimentacoes (candidatura_id, etapa_anterior_id, etapa_nova_id, usuario_id, observacao)
      values (v_ca.id, v_ca.etapa_id, v_ca.etapa_id, auth.uid(), left(p_observacao, 2000));
    end if;
    return;
  end if;
  update candidaturas
     set etapa_id = v_etapa.id,
         primeira_analise_em = coalesce(primeira_analise_em, now()),
         ultima_movimentacao_em = now()
   where id = v_ca.id;
  insert into candidatura_movimentacoes (candidatura_id, etapa_anterior_id, etapa_nova_id, usuario_id, observacao)
  values (v_ca.id, v_ca.etapa_id, v_etapa.id, auth.uid(), left(p_observacao, 2000));
end $$;
revoke all on function public.avancar_etapa_por_codigo(uuid, text, text) from public, anon, authenticated;

-- Gera horários de um dia para a vaga, nas janelas informadas (ex.: {'08:30-11:30','14:00-17:00'}), no fuso de Brasília.
-- Horários que já existem são mantidos. Retorna quantos foram criados.
create or replace function public.criar_horarios_entrevista(p_vaga_id uuid, p_data date, p_janelas text[], p_duracao_min int, p_local text, p_modalidade text default 'presencial')
returns int language plpgsql security definer set search_path = public as $$
declare
  v_janela text;
  v_ini timestamptz;
  v_fim timestamptz;
  v_criados int := 0;
  v_n int;
begin
  if not (tem_permissao('candidatos.editar') and pode_ver_vaga(p_vaga_id)) then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  if p_duracao_min is null or p_duracao_min not between 10 and 240 or p_data is null or p_data < current_date or p_data > current_date + 180 then
    raise exception 'HORARIO_INVALIDO' using errcode = '22023';
  end if;
  foreach v_janela in array coalesce(p_janelas, '{}') loop
    if v_janela !~ '^\d{2}:\d{2}-\d{2}:\d{2}$' then
      raise exception 'HORARIO_INVALIDO' using errcode = '22023';
    end if;
    v_ini := (p_data + split_part(v_janela, '-', 1)::time) at time zone 'America/Sao_Paulo';
    v_fim := (p_data + split_part(v_janela, '-', 2)::time) at time zone 'America/Sao_Paulo';
    while v_ini + make_interval(mins => p_duracao_min) <= v_fim loop
      if v_ini > now() then
        insert into entrevista_horarios (vaga_id, inicio, fim, local, modalidade, criado_por)
        values (p_vaga_id, v_ini, v_ini + make_interval(mins => p_duracao_min), nullif(trim(coalesce(p_local, '')), ''), coalesce(p_modalidade, 'presencial'), auth.uid())
        on conflict (vaga_id, inicio) do nothing;
        get diagnostics v_n = row_count;
        v_criados := v_criados + v_n;
      end if;
      v_ini := v_ini + make_interval(mins => p_duracao_min);
    end loop;
  end loop;
  return v_criados;
end $$;

-- Remove um horário livre (sem entrevista ativa).
create or replace function public.excluir_horario_entrevista(p_horario_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_h entrevista_horarios%rowtype;
begin
  select * into v_h from entrevista_horarios where id = p_horario_id for update;
  if not found then
    raise exception 'HORARIO_NAO_ENCONTRADO' using errcode = 'P0002';
  end if;
  if not (tem_permissao('candidatos.editar') and pode_ver_vaga(v_h.vaga_id)) then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  if exists (select 1 from entrevistas where horario_id = v_h.id and status in ('agendada', 'confirmada', 'realizada', 'faltou')) then
    raise exception 'HORARIO_OCUPADO' using errcode = '23505';
  end if;
  delete from entrevista_horarios where id = v_h.id;
end $$;

-- Núcleo do agendamento (usado pelo RH e pelo link do candidato). Não checa permissão: quem chama checa.
create or replace function public._reservar_entrevista(p_candidatura_id uuid, p_horario_id uuid, p_inicio timestamptz, p_fim timestamptz,
  p_local text, p_modalidade text, p_origem text, p_observacao text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_ca candidaturas%rowtype;
  v_h  entrevista_horarios%rowtype;
  v_id uuid;
  v_ini timestamptz := p_inicio;
  v_fim timestamptz := p_fim;
  v_local text := nullif(trim(coalesce(p_local, '')), '');
  v_mod text := coalesce(p_modalidade, 'presencial');
begin
  select * into v_ca from candidaturas where id = p_candidatura_id for update;
  if not found then
    raise exception 'CANDIDATURA_NAO_ENCONTRADA' using errcode = 'P0002';
  end if;
  if v_ca.encerrada then
    raise exception 'CANDIDATURA_ENCERRADA' using errcode = '22023';
  end if;
  if p_horario_id is not null then
    select * into v_h from entrevista_horarios where id = p_horario_id for update;
    if not found or v_h.vaga_id <> v_ca.vaga_id then
      raise exception 'HORARIO_NAO_ENCONTRADO' using errcode = 'P0002';
    end if;
    if exists (select 1 from entrevistas where horario_id = v_h.id and status in ('agendada', 'confirmada', 'realizada', 'faltou')) then
      raise exception 'HORARIO_OCUPADO' using errcode = '23505';
    end if;
    v_ini := v_h.inicio; v_fim := v_h.fim; v_local := coalesce(v_local, v_h.local); v_mod := v_h.modalidade;
  end if;
  if v_ini is null or v_fim is null or v_fim <= v_ini or v_ini < now() - interval '1 day' then
    raise exception 'HORARIO_INVALIDO' using errcode = '22023';
  end if;

  -- Remarcação: a entrevista ativa anterior fica registrada como remarcada.
  update entrevistas set status = 'remarcada' where candidatura_id = v_ca.id and status in ('agendada', 'confirmada');

  insert into entrevistas (candidatura_id, horario_id, inicio, fim, local, modalidade, origem, observacao, criado_por)
  values (v_ca.id, p_horario_id, v_ini, v_fim, v_local, v_mod, p_origem, nullif(trim(coalesce(p_observacao, '')), ''), auth.uid())
  returning id into v_id;

  perform avancar_etapa_por_codigo(v_ca.id, 'entrevista_agendada',
    'Entrevista marcada para ' || to_char(v_ini at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI')
    || case when p_origem = 'candidato' then ' (horário escolhido pelo candidato).' else '.' end);
  return v_id;
end $$;
revoke all on function public._reservar_entrevista(uuid, uuid, timestamptz, timestamptz, text, text, text, text) from public, anon, authenticated;

-- RH agenda (em horário da vaga ou em data/hora livre).
create or replace function public.agendar_entrevista(p_candidatura_id uuid, p_horario_id uuid, p_inicio timestamptz default null, p_fim timestamptz default null,
  p_local text default null, p_modalidade text default 'presencial', p_observacao text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_vaga uuid;
begin
  select vaga_id into v_vaga from candidaturas where id = p_candidatura_id;
  if v_vaga is null then
    raise exception 'CANDIDATURA_NAO_ENCONTRADA' using errcode = 'P0002';
  end if;
  if not (tem_permissao('candidatos.editar') and pode_ver_vaga(v_vaga)) then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  return _reservar_entrevista(p_candidatura_id, p_horario_id, p_inicio, p_fim, p_local, p_modalidade, 'rh', p_observacao);
end $$;

-- Atualiza a situação: confirmada, realizada, faltou ou cancelada.
create or replace function public.atualizar_entrevista(p_entrevista_id uuid, p_status text, p_observacao text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_e entrevistas%rowtype;
  v_vaga uuid;
  v_obs text := nullif(trim(coalesce(p_observacao, '')), '');
  v_quando text;
begin
  select * into v_e from entrevistas where id = p_entrevista_id for update;
  if not found then
    raise exception 'ENTREVISTA_NAO_ENCONTRADA' using errcode = 'P0002';
  end if;
  select vaga_id into v_vaga from candidaturas where id = v_e.candidatura_id;
  if not (tem_permissao('candidatos.editar') and pode_ver_vaga(v_vaga)) then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  if p_status not in ('confirmada', 'realizada', 'faltou', 'cancelada') or v_e.status in ('cancelada', 'remarcada') then
    raise exception 'STATUS_INVALIDO' using errcode = '22023';
  end if;
  update entrevistas set status = p_status, observacao = coalesce(v_obs, observacao) where id = v_e.id;

  v_quando := to_char(v_e.inicio at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI');
  if p_status = 'realizada' then
    perform avancar_etapa_por_codigo(v_e.candidatura_id, 'entrevista_realizada', 'Entrevista de ' || v_quando || ' realizada.' || coalesce(' ' || v_obs, ''));
  else
    insert into candidatura_movimentacoes (candidatura_id, etapa_anterior_id, etapa_nova_id, usuario_id, observacao)
    select ca.id, ca.etapa_id, ca.etapa_id, auth.uid(),
      left(case p_status when 'faltou' then 'Não compareceu à entrevista de ' when 'cancelada' then 'Entrevista cancelada: ' else 'Presença confirmada na entrevista de ' end
        || v_quando || '.' || coalesce(' ' || v_obs, ''), 2000)
      from candidaturas ca where ca.id = v_e.candidatura_id;
  end if;
end $$;

-- Gera (ou troca) o link de agendamento do candidato. O token em si nunca é gravado.
create or replace function public.criar_convite_agendamento(p_candidatura_id uuid, p_token_hash text, p_dias int default 7)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_vaga uuid;
begin
  select vaga_id into v_vaga from candidaturas where id = p_candidatura_id and not encerrada;
  if v_vaga is null then
    raise exception 'CANDIDATURA_NAO_ENCONTRADA' using errcode = 'P0002';
  end if;
  if not (tem_permissao('candidatos.editar') and pode_ver_vaga(v_vaga)) then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  update convites_agendamento set revogado_em = now() where candidatura_id = p_candidatura_id and revogado_em is null;
  insert into convites_agendamento (candidatura_id, token_hash, expira_em, criado_por)
  values (p_candidatura_id, p_token_hash, now() + make_interval(days => least(greatest(coalesce(p_dias, 7), 1), 30)), auth.uid());
  insert into candidatura_movimentacoes (candidatura_id, etapa_anterior_id, etapa_nova_id, usuario_id, observacao)
  select id, etapa_id, etapa_id, auth.uid(), 'Link para escolher horário de entrevista gerado.' from candidaturas where id = p_candidatura_id;
end $$;

-- Página pública do link: dados mínimos (sem dados pessoais além do primeiro nome) e horários livres.
create or replace function public.consultar_convite_agendamento(p_token_hash text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_c convites_agendamento%rowtype;
  v_ca candidaturas%rowtype;
  v_r jsonb;
begin
  select * into v_c from convites_agendamento where token_hash = p_token_hash;
  if not found or v_c.revogado_em is not null or v_c.expira_em < now() then
    return null;
  end if;
  select * into v_ca from candidaturas where id = v_c.candidatura_id;
  select jsonb_build_object(
    'primeiro_nome', split_part(trim(c.nome), ' ', 1),
    'vaga', v.titulo,
    'unidade', u.nome,
    'encerrada', v_ca.encerrada,
    'entrevista', (select jsonb_build_object('id', e.id, 'inicio', e.inicio, 'fim', e.fim, 'local', e.local, 'modalidade', e.modalidade, 'status', e.status)
                     from entrevistas e where e.candidatura_id = v_ca.id and e.status in ('agendada', 'confirmada') order by e.inicio desc limit 1),
    'horarios', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'inicio', h.inicio, 'fim', h.fim, 'local', h.local, 'modalidade', h.modalidade) order by h.inicio)
                     from entrevista_horarios h
                    where h.vaga_id = v_ca.vaga_id and h.inicio > now() + interval '1 hour'
                      and not exists (select 1 from entrevistas e where e.horario_id = h.id and e.status in ('agendada', 'confirmada', 'realizada', 'faltou'))), '[]'::jsonb)
  ) into v_r
  from candidatos c, vagas v left join unidades u on u.id = v.unidade_id
  where c.id = v_ca.candidato_id and v.id = v_ca.vaga_id;
  return v_r;
end $$;

-- Candidato escolhe (ou troca) o horário pelo link.
create or replace function public.escolher_horario_convite(p_token_hash text, p_horario_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_c convites_agendamento%rowtype;
  v_h entrevista_horarios%rowtype;
  v_id uuid;
begin
  select * into v_c from convites_agendamento where token_hash = p_token_hash for update;
  if not found or v_c.revogado_em is not null or v_c.expira_em < now() then
    raise exception 'CONVITE_INVALIDO' using errcode = 'P0002';
  end if;
  select * into v_h from entrevista_horarios where id = p_horario_id;
  if not found or v_h.inicio <= now() + interval '1 hour' then
    raise exception 'HORARIO_INDISPONIVEL' using errcode = '23505';
  end if;
  -- Troca só até 2 horas antes da entrevista já marcada.
  if exists (select 1 from entrevistas where candidatura_id = v_c.candidatura_id and status in ('agendada', 'confirmada') and inicio < now() + interval '2 hours') then
    raise exception 'TROCA_FORA_DO_PRAZO' using errcode = '22023';
  end if;
  begin
    v_id := _reservar_entrevista(v_c.candidatura_id, p_horario_id, null, null, null, null, 'candidato', null);
  exception when unique_violation then
    raise exception 'HORARIO_INDISPONIVEL' using errcode = '23505';
  end;
  return jsonb_build_object('entrevista_id', v_id, 'inicio', v_h.inicio, 'fim', v_h.fim, 'local', v_h.local, 'modalidade', v_h.modalidade);
end $$;

revoke all on function public.buscar_no_curriculo(uuid, text) from public, anon;
revoke all on function public.criar_horarios_entrevista(uuid, date, text[], int, text, text) from public, anon;
revoke all on function public.excluir_horario_entrevista(uuid) from public, anon;
revoke all on function public.agendar_entrevista(uuid, uuid, timestamptz, timestamptz, text, text, text) from public, anon;
revoke all on function public.atualizar_entrevista(uuid, text, text) from public, anon;
revoke all on function public.criar_convite_agendamento(uuid, text, int) from public, anon;
revoke all on function public.consultar_convite_agendamento(text) from public, anon, authenticated;
revoke all on function public.escolher_horario_convite(text, uuid) from public, anon, authenticated;
grant execute on function public.buscar_no_curriculo(uuid, text), public.criar_horarios_entrevista(uuid, date, text[], int, text, text),
  public.excluir_horario_entrevista(uuid), public.agendar_entrevista(uuid, uuid, timestamptz, timestamptz, text, text, text),
  public.atualizar_entrevista(uuid, text, text), public.criar_convite_agendamento(uuid, text, int) to authenticated;
grant execute on function public.consultar_convite_agendamento(text), public.escolher_horario_convite(text, uuid) to service_role;

-- Mensagem de WhatsApp com o link para o candidato escolher o horário (editável em Listas e mensagens).
insert into public.configuracoes (chave, valor, descricao) values
  ('whatsapp.msg_convite_entrevista', to_jsonb('Olá, {nome}! Aqui é do RH da Renata Supermercados. Seu currículo para a vaga de {cargo} foi selecionado para entrevista. 😊

Escolha o melhor dia e horário para você neste link: {link}

Qualquer dúvida, é só responder esta mensagem.'::text), 'Mensagem de WhatsApp com o link para o candidato escolher o horário da entrevista.')
on conflict (chave) do nothing;
