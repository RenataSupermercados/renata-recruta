-- Renata Recruta: prazo de guarda dos dados (LGPD), dez/2026.
-- Rode UMA vez no Supabase: SQL Editor > New query > cole tudo > Run. Pode rodar de novo sem problema.
-- Rode ANTES de publicar a nova versão do site. Só acrescenta; não apaga nada ao rodar.
-- A anonimização acontece depois, pela rotina diária do site (precisa da variável CRON_SECRET na Vercel).

-- Retenção de dados (LGPD, dez/2026). Só acrescenta; nada existente é apagado ao rodar.
-- Quando o prazo de guarda vence, o candidato é ANONIMIZADO: saem nome, contato, endereço,
-- currículo e textos livres; ficam vaga, datas, origem, etapa e notas, que alimentam os indicadores.
-- Prazos em Configurações > Geral: lgpd.retencao_meses_candidatura (12) e
-- lgpd.retencao_meses_banco_talentos (24, quando há consentimento para o banco de talentos).

-- 1) Data em que a candidatura foi encerrada (o prazo conta a partir dela).
alter table public.candidaturas add column if not exists encerrada_em timestamptz;

create or replace function public.marcar_encerramento_candidatura()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.encerrada and not coalesce(old.encerrada, false) then
    new.encerrada_em := now();
  elsif not new.encerrada then
    new.encerrada_em := null;
  end if;
  return new;
end $$;

drop trigger if exists candidaturas_encerrada_em on public.candidaturas;
create trigger candidaturas_encerrada_em before update of encerrada on public.candidaturas
  for each row execute function public.marcar_encerramento_candidatura();

-- Candidaturas já encerradas antes desta mudança: usa a data da última movimentação.
update public.candidaturas
   set encerrada_em = ultima_movimentacao_em
 where encerrada and encerrada_em is null;

-- 2) Controle da remoção do arquivo no armazenamento (feita pelo site, que tem acesso ao Storage).
alter table public.curriculos add column if not exists arquivo_removido_em timestamptz;
create index if not exists curriculos_remover_arquivo_idx on public.curriculos (excluido_em)
  where excluido_em is not null and arquivo_removido_em is null;

-- 3) Anonimiza um candidato. Usada pela rotina de retenção (chave de serviço) e pelo RH
--    ao atender um pedido de eliminação (exige titulares.gerenciar).
create or replace function public.anonimizar_candidato(p_candidato_id uuid, p_motivo text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_motivo text := nullif(trim(coalesce(p_motivo, '')), '');
begin
  if auth.uid() is not null and not tem_permissao('titulares.gerenciar') then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;
  if v_motivo is null then
    raise exception 'MOTIVO_OBRIGATORIO' using errcode = '22023';
  end if;

  perform 1 from candidatos where id = p_candidato_id and anonimizado_em is null for update;
  if not found then
    return false; -- não existe ou já foi anonimizado
  end if;

  update candidatos
     set nome = 'Candidato anonimizado',
         email = null, email_normalizado = null,
         telefone = null, telefone_normalizado = null,
         cidade = null, bairro = null, cursos = null,
         anonimizado_em = now()
   where id = p_candidato_id;

  update curriculos
     set texto_extraido = null,
         nome_arquivo = 'curriculo-removido.' || case when mime = 'application/pdf' then 'pdf' else 'docx' end,
         excluido_em = coalesce(excluido_em, now())
   where candidato_id = p_candidato_id;

  update candidaturas
     set dados_formulario = '{}'::jsonb,
         disponibilidade_horario = null,
         origem_detalhe = null
   where candidato_id = p_candidato_id;

  update candidatura_movimentacoes m
     set observacao = null
    from candidaturas ca
   where ca.id = m.candidatura_id and ca.candidato_id = p_candidato_id and m.observacao is not null;

  update candidatura_avaliacoes a
     set observacao = null
    from candidaturas ca
   where ca.id = a.candidatura_id and ca.candidato_id = p_candidato_id and a.observacao is not null;

  update entrevistas e
     set observacao = null
    from candidaturas ca
   where ca.id = e.candidatura_id and ca.candidato_id = p_candidato_id and e.observacao is not null;

  -- Análise da IA: fica a nota e a situação de cada critério; saem resumo, trechos copiados e perguntas.
  update analises_ia i
     set resumo = null,
         criterios = coalesce((select jsonb_agg(c - 'evidencia') from jsonb_array_elements(i.criterios) c), '[]'::jsonb),
         pontos_atencao = '[]'::jsonb,
         perguntas = '[]'::jsonb
    from candidaturas ca
   where ca.id = i.candidatura_id and ca.candidato_id = p_candidato_id;

  -- Links enviados ao candidato deixam de funcionar.
  delete from links_acompanhamento l using candidaturas ca where ca.id = l.candidatura_id and ca.candidato_id = p_candidato_id;
  delete from convites_agendamento c using candidaturas ca where ca.id = c.candidatura_id and ca.candidato_id = p_candidato_id;
  delete from possiveis_duplicados where candidato_a = p_candidato_id or candidato_b = p_candidato_id;

  -- O registro da base legal fica como prova; o consentimento do banco de talentos se encerra.
  update registros_base_legal
     set revogado_em = now()
   where candidato_id = p_candidato_id and finalidade = 'banco_talentos' and revogado_em is null;

  insert into logs_auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (auth.uid(), 'anonimizar_candidato', 'candidatos', p_candidato_id::text, jsonb_build_object('motivo', left(v_motivo, 200)));
  return true;
end $$;

-- 4) Candidatos com prazo de guarda vencido: TODAS as candidaturas encerradas (ou a vaga encerrada,
--    cancelada ou preenchida) e o encerramento mais recente há mais tempo que o prazo.
create or replace function public.candidatos_retencao_vencida(p_limite int default 500)
returns setof uuid language sql stable security definer set search_path = public as $$
  with fechamento as (
    select ca.candidato_id,
           case
             when ca.encerrada then coalesce(ca.encerrada_em, ca.ultima_movimentacao_em)
             when v.status in ('preenchida', 'cancelada', 'encerrada') then coalesce(v.encerrada_em, v.preenchida_em, v.atualizado_em)
           end as encerrada_em
      from candidaturas ca
      join vagas v on v.id = ca.vaga_id
  ),
  por_candidato as (
    select candidato_id, bool_and(encerrada_em is not null) as tudo_encerrado, max(encerrada_em) as ultimo_encerramento
      from fechamento
     group by candidato_id
  )
  select p.candidato_id
    from por_candidato p
    join candidatos c on c.id = p.candidato_id and c.anonimizado_em is null
   where p.tudo_encerrado
     and p.ultimo_encerramento < now() - make_interval(months =>
           case when exists (select 1 from registros_base_legal r
                              where r.candidato_id = p.candidato_id and r.finalidade = 'banco_talentos' and r.revogado_em is null)
                then config_int('lgpd.retencao_meses_banco_talentos', 24)
                else config_int('lgpd.retencao_meses_candidatura', 12)
           end)
   order by p.ultimo_encerramento
   limit greatest(p_limite, 1);
$$;

-- 5) Rotina diária: anonimiza os vencidos (em lotes) e devolve quantos foram.
create or replace function public.aplicar_retencao(p_limite int default 500)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_total int := 0;
begin
  for v_id in select * from candidatos_retencao_vencida(p_limite) loop
    if anonimizar_candidato(v_id, 'Prazo de guarda vencido (rotina automática de retenção)') then
      v_total := v_total + 1;
    end if;
  end loop;
  -- A fila antiga não é usada pelo site; tarefas concluídas ou antigas não precisam ficar guardadas.
  delete from fila_tarefas where criado_em < now() - interval '30 days';
  return v_total;
end $$;

revoke all on function public.marcar_encerramento_candidatura() from public, anon, authenticated;
revoke all on function public.anonimizar_candidato(uuid, text) from public, anon;
revoke all on function public.candidatos_retencao_vencida(int) from public, anon, authenticated;
revoke all on function public.aplicar_retencao(int) from public, anon, authenticated;
grant execute on function public.anonimizar_candidato(uuid, text) to authenticated, service_role;
grant execute on function public.candidatos_retencao_vencida(int), public.aplicar_retencao(int) to service_role;
