-- Renata Recruta: triagem (fila de candidatos e ficha de avaliação), dez/2026.
-- Rode UMA vez no Supabase: SQL Editor > New query > cole tudo > Run. Pode rodar de novo sem problema.
-- Rode ANTES de publicar a nova versão do site. Só acrescenta; não apaga nada.

-- Triagem (Fase 2, parte 1): mover candidaturas entre etapas com motivo e ficha de avaliação 1 a 4.
-- Só acrescenta; nada é apagado. Pode rodar mais de uma vez.

-- Ficha de avaliação da seleção (notas 1 a 4 por competência + prova prática).
-- A sugestão (Aprovado / Banco de talentos / Não aprovado) é calculada na tela e é só apoio:
-- a decisão é sempre do RH, registrada ao mover a candidatura, com motivo.
create table if not exists public.candidatura_avaliacoes (
  id             uuid primary key default gen_random_uuid(),
  candidatura_id uuid not null unique references public.candidaturas (id) on delete cascade,
  notas          jsonb not null default '{}'::jsonb,
  observacao     text check (observacao is null or length(observacao) <= 4000),
  avaliado_por   uuid references public.usuarios (id) on delete set null,
  avaliado_em    timestamptz not null default now()
);
alter table public.candidatura_avaliacoes enable row level security;

drop trigger if exists candidatura_avaliacoes_auditoria on public.candidatura_avaliacoes;
create trigger candidatura_avaliacoes_auditoria after insert or update or delete on public.candidatura_avaliacoes
  for each row execute function public.auditoria_trigger();

drop policy if exists candidatura_avaliacoes_select on public.candidatura_avaliacoes;
create policy candidatura_avaliacoes_select on public.candidatura_avaliacoes for select to authenticated
  using (exists (select 1 from candidaturas ca where ca.id = candidatura_id and tem_permissao('candidatos.ver') and pode_ver_vaga(ca.vaga_id)));

-- Supabase novo não dá privilégios de tabela por padrão: conceder explicitamente.
grant select on public.candidatura_avaliacoes to authenticated;
grant all on public.candidatura_avaliacoes to service_role;

-- Move a candidatura de etapa (ou só registra uma observação, com p_etapa_id nulo).
-- Encerrar (reprovado, banco de talentos, desistência) exige motivo: decisão humana registrada (LGPD art. 20).
create or replace function public.mover_candidatura(p_candidatura_id uuid, p_etapa_id uuid, p_motivo text default null, p_observacao text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_ca    candidaturas%rowtype;
  v_etapa etapas_funil%rowtype;
  v_motivo text := nullif(trim(coalesce(p_motivo, '')), '');
  v_obs    text := nullif(trim(coalesce(p_observacao, '')), '');
begin
  select * into v_ca from candidaturas where id = p_candidatura_id for update;
  if not found then
    raise exception 'CANDIDATURA_NAO_ENCONTRADA' using errcode = 'P0002';
  end if;
  if not (tem_permissao('candidatos.editar') and pode_ver_vaga(v_ca.vaga_id)) then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;

  if p_etapa_id is null then
    if v_obs is null then
      raise exception 'OBSERVACAO_VAZIA' using errcode = '22023';
    end if;
    insert into candidatura_movimentacoes (candidatura_id, etapa_anterior_id, etapa_nova_id, usuario_id, observacao)
    values (v_ca.id, v_ca.etapa_id, v_ca.etapa_id, auth.uid(), left(v_obs, 2000));
    return;
  end if;

  select * into v_etapa from etapas_funil where id = p_etapa_id and ativa;
  if not found then
    raise exception 'ETAPA_INVALIDA' using errcode = '22023';
  end if;
  if v_etapa.id = v_ca.etapa_id then
    raise exception 'MESMA_ETAPA' using errcode = '22023';
  end if;
  if v_etapa.tipo in ('reprovado', 'banco_talentos', 'desistencia') and v_motivo is null then
    raise exception 'MOTIVO_OBRIGATORIO_CANDIDATURA' using errcode = '22023';
  end if;

  update candidaturas
     set etapa_id = v_etapa.id,
         encerrada = v_etapa.tipo in ('reprovado', 'banco_talentos', 'desistencia', 'contratado'),
         primeira_analise_em = coalesce(primeira_analise_em, now()),
         ultima_movimentacao_em = now()
   where id = v_ca.id;

  insert into candidatura_movimentacoes (candidatura_id, etapa_anterior_id, etapa_nova_id, usuario_id, motivo, observacao)
  values (v_ca.id, v_ca.etapa_id, v_etapa.id, auth.uid(), left(v_motivo, 500), left(v_obs, 2000));
end $$;

-- Salva (ou atualiza) a ficha de avaliação. Notas: chaves A, B, C, D e P, valores 1 a 4 (ou vazias).
create or replace function public.salvar_avaliacao_candidatura(p_candidatura_id uuid, p_notas jsonb, p_observacao text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_vaga uuid;
  v_k text;
  v_v jsonb;
begin
  select vaga_id into v_vaga from candidaturas where id = p_candidatura_id;
  if v_vaga is null then
    raise exception 'CANDIDATURA_NAO_ENCONTRADA' using errcode = 'P0002';
  end if;
  if not (tem_permissao('candidatos.editar') and pode_ver_vaga(v_vaga)) then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  if jsonb_typeof(p_notas) <> 'object' then
    raise exception 'NOTAS_INVALIDAS' using errcode = '22023';
  end if;
  for v_k, v_v in select * from jsonb_each(p_notas) loop
    if v_k not in ('A', 'B', 'C', 'D', 'P') or jsonb_typeof(v_v) <> 'number' or (v_v #>> '{}')::int not between 1 and 4 then
      raise exception 'NOTAS_INVALIDAS' using errcode = '22023';
    end if;
  end loop;

  insert into candidatura_avaliacoes (candidatura_id, notas, observacao, avaliado_por, avaliado_em)
  values (p_candidatura_id, p_notas, nullif(trim(coalesce(p_observacao, '')), ''), auth.uid(), now())
  on conflict (candidatura_id) do update
    set notas = excluded.notas, observacao = excluded.observacao, avaliado_por = excluded.avaliado_por, avaliado_em = excluded.avaliado_em;
end $$;

revoke all on function public.mover_candidatura(uuid, uuid, text, text) from public, anon;
revoke all on function public.salvar_avaliacao_candidatura(uuid, jsonb, text) from public, anon;
grant execute on function public.mover_candidatura(uuid, uuid, text, text) to authenticated;
grant execute on function public.salvar_avaliacao_candidatura(uuid, jsonb, text) to authenticated;
