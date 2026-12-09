import Link from "next/link";
import { Cartao, CartaoCabecalho, CabecalhoPagina, Selo, Tabela, Td, Th, Vazio } from "@/components/ui/basicos";
import { BotaoLink } from "@/components/ui/button";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { FormularioUnidade, type Unidade } from "./formulario";

export const metadata = { title: "Unidades" };

export default async function PaginaUnidades({ searchParams }: PageProps<"/rh/configuracoes/unidades">) {
  await exigirPermissaoPagina("cadastros.gerenciar");
  const sp = await searchParams;
  const db = await supabaseServidor();
  const { data } = await db.from("unidades").select("*").order("ativa", { ascending: false }).order("nome");
  const unidades = (data ?? []) as Unidade[];
  const editando = typeof sp.editar === "string" ? unidades.find((u) => u.id === sp.editar) : undefined;

  return (
    <>
      <CabecalhoPagina titulo="Unidades" descricao="Lojas e locais de trabalho onde as vagas são abertas." />
      <div className="grid gap-6 xl:grid-cols-[1fr_26rem]">
        <Cartao>
          {unidades.length === 0 ? (
            <Vazio titulo="Nenhuma unidade cadastrada" descricao="Cadastre as unidades do Supermercado Renata para abrir vagas." />
          ) : (
            <Tabela>
              <thead>
                <tr>
                  <Th>Unidade</Th>
                  <Th>Cidade</Th>
                  <Th>Situação</Th>
                  <Th className="text-right">Ações</Th>
                </tr>
              </thead>
              <tbody>
                {unidades.map((u) => (
                  <tr key={u.id}>
                    <Td>
                      <p className="font-medium">{u.nome}</p>
                      {u.endereco && <p className="text-xs text-slate-500">{u.endereco}</p>}
                    </Td>
                    <Td>
                      {u.cidade}/{u.uf}
                    </Td>
                    <Td>{u.ativa ? <Selo cor="emerald">Ativa</Selo> : <Selo cor="zinc">Inativa</Selo>}</Td>
                    <Td className="text-right">
                      <Link href={`?editar=${u.id}`} className="text-sm font-medium text-marinho-700 hover:underline">
                        Editar
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Tabela>
          )}
        </Cartao>
        <Cartao>
          <CartaoCabecalho
            titulo={editando ? `Editar ${editando.nome}` : "Nova unidade"}
            acoes={editando ? <BotaoLink href="/rh/configuracoes/unidades" variante="fantasma" tamanho="sm">Cancelar</BotaoLink> : undefined}
          />
          <div className="p-5">
            <FormularioUnidade unidade={editando} />
          </div>
        </Cartao>
      </div>
    </>
  );
}
