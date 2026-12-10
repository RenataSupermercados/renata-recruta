-- Renata Recruta — liberar o primeiro administrador.
-- Antes: em Authentication > Users > "Add user" > "Create new user", crie o seu usuário
-- com e-mail e senha e marque "Auto Confirm User".
-- Depois troque os dois textos entre aspas abaixo (seu e-mail e seu nome) e clique em Run.

insert into public.usuarios (id, nome, email, papel)
select id, 'SEU NOME COMPLETO', email, 'admin'
from auth.users
where email = lower('seu.email@exemplo.com.br');

-- Deve aparecer 1 linha com papel "admin":
select nome, email, papel, ativo from public.usuarios;
