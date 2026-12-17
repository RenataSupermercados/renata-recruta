-- Renata Recruta: opção "Excluir vaga", dez/2026.
-- Rode UMA vez no Supabase: SQL Editor > New query > cole tudo > Run. Pode rodar de novo sem problema.
-- Rode ANTES de publicar a nova versão do site. Só acrescenta; não apaga nada.

-- Excluir vaga (dez/2026). Só acrescenta; nada existente é alterado.
-- Exclui de fato apenas vagas SEM candidaturas (ex.: rascunho criado por engano).
-- Vagas com candidaturas não podem ser excluídas: os dados dos candidatos e o histórico
-- precisam ser mantidos (LGPD e auditoria). Para essas, use Cancelar ou Encerrar.

create or replace function public.excluir_vaga(p_vaga_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_vaga record;
begin
  if not tem_permissao('vagas.gerenciar') or not pode_ver_vaga(p_vaga_id) then
    raise exception 'SEM_PERMISSAO' using errcode = '42501';
  end if;

  select id, numero, titulo, status into v_vaga from vagas where id = p_vaga_id for update;
  if not found then
    raise exception 'VAGA_NAO_ENCONTRADA' using errcode = 'P0002';
  end if;

  if exists (select 1 from candidaturas where vaga_id = p_vaga_id) then
    raise exception 'VAGA_COM_CANDIDATURAS' using errcode = 'P0001';
  end if;

  -- Registro na auditoria com o que identifica a vaga (sem dados pessoais).
  insert into logs_auditoria (usuario_id, acao, entidade, entidade_id, detalhes)
  values (auth.uid(), 'excluir_vaga', 'vagas', p_vaga_id::text,
          jsonb_build_object('numero', v_vaga.numero, 'titulo', v_vaga.titulo, 'status', v_vaga.status));

  -- Critérios, versões, histórico de status e horários de entrevista da vaga saem junto (on delete cascade).
  delete from vagas where id = p_vaga_id;
end $$;

revoke all on function public.excluir_vaga(uuid) from public, anon;
grant execute on function public.excluir_vaga(uuid) to authenticated;
