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
