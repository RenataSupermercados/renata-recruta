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
