import Link from "next/link";
import { Cartao, CartaoCabecalho, CabecalhoPagina, Selo, Tabela, Td, Th } from "@/components/ui/basicos";
import { BotaoLink } from "@/components/ui/button";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { NOME_PAPEL, type Papel } from "@/lib/auth/permissoes";
import { supabaseServidor } from "@/lib/supabase/server";
import { formatarData } from "@/lib/texto";
import { FormularioConvite, FormularioEdicaoUsuario } from "./formularios";

export const metadata = { title: "Usuários e permissões" };

export default async function PaginaUsuarios({ searchParams }: PageProps<"/rh/configuracoes/usuarios">) {
  await exigirPermissaoPagina("usuarios.gerenciar");
  const sp = await searchParams;
  const db = await supabaseServidor();
  const [{ data: usuarios }, { data: unidades }, { data: vinculos }, { data: permissoes }, { data: papelPermissoes }] = await Promise.all([
    db.from("usuarios").select("id, nome, email, papel, ativo, criado_em").order("ativo", { ascending: false }).order("nome"),
    db.from("unidades").select("id, nome").eq("ativa", true).order("nome"),
    db.from("usuario_unidades").select("usuario_id, unidade_id"),
    db.from("permissoes").select("codigo, modulo, descricao").order("modulo"),
    db.from("papel_permissoes").select("papel, permissao"),
  ]);
  const editando = typeof sp.editar === "string" ? usuarios?.find((u) => u.id === sp.editar) : undefined;
  const unidadesDe = (id: string) => (vinculos ?? []).filter((v) => v.usuario_id === id).map((v) => v.unidade_id);
  const papeis: Papel[] = ["admin", "rh", "gestor", "entrevistador"];
  const tem = (p: Papel, c: string) => (papelPermissoes ?? []).some((x) => x.papel === p && x.permissao === c);

  return (
    <>
      <CabecalhoPagina titulo="Usuários e permissões" descricao="Convide a equipe, defina o perfil e as unidades de cada pessoa." />
      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <Cartao>
          <Tabela>
            <thead>
              <tr>
                <Th>Nome</Th>
                <Th>Perfil</Th>
                <Th>Situação</Th>
                <Th>Desde</Th>
                <Th className="text-right">Ações</Th>
              </tr>
            </thead>
            <tbody>
              {(usuarios ?? []).map((u) => (
                <tr key={u.id}>
                  <Td>
                    <p className="font-medium">{u.nome}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </Td>
                  <Td>{NOME_PAPEL[u.papel as Papel]}</Td>
                  <Td>{u.ativo ? <Selo cor="emerald">Ativo</Selo> : <Selo cor="zinc">Bloqueado</Selo>}</Td>
                  <Td>{formatarData(u.criado_em)}</Td>
                  <Td className="text-right">
                    <Link href={`?editar=${u.id}`} className="text-sm font-medium text-marinho-700 hover:underline">
                      Editar
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Tabela>
        </Cartao>
        <Cartao>
          {editando ? (
            <>
              <CartaoCabecalho titulo={`Editar ${editando.nome}`} acoes={<BotaoLink href="/rh/configuracoes/usuarios" variante="fantasma" tamanho="sm">Fechar</BotaoLink>} />
              <div className="p-5">
                <FormularioEdicaoUsuario usuario={{ id: editando.id, papel: editando.papel as Papel, ativo: editando.ativo, unidades: unidadesDe(editando.id) }} unidades={unidades ?? []} />
              </div>
            </>
          ) : (
            <>
              <CartaoCabecalho titulo="Convidar usuário" descricao="A pessoa recebe um e-mail para criar a senha. Administrador e RH configuram a verificação em duas etapas no primeiro acesso." />
              <div className="p-5">
                <FormularioConvite unidades={unidades ?? []} />
              </div>
            </>
          )}
        </Cartao>
      </div>

      <Cartao className="mt-6">
        <CartaoCabecalho titulo="O que cada perfil pode fazer" descricao="Permissões padrão por perfil, aplicadas no servidor e no banco de dados." />
        <Tabela>
          <thead>
            <tr>
              <Th>Permissão</Th>
              {papeis.map((p) => (
                <Th key={p} className="text-center">
                  {NOME_PAPEL[p]}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(permissoes ?? []).map((p) => (
              <tr key={p.codigo}>
                <Td>
                  <p>{p.descricao}</p>
                  <p className="text-xs text-slate-400">{p.modulo}</p>
                </Td>
                {papeis.map((papel) => (
                  <Td key={papel} className="text-center">
                    {tem(papel, p.codigo) ? <span aria-label="Sim">✓</span> : <span className="text-slate-300" aria-label="Não">—</span>}
                  </Td>
                ))}
              </tr>
            ))}
          </tbody>
        </Tabela>
      </Cartao>
    </>
  );
}
