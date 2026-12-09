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
