import Link from "next/link";
import { Cartao, CartaoCabecalho, CabecalhoPagina, Selo, Tabela, Td, Th, Vazio } from "@/components/ui/basicos";
import { BotaoLink } from "@/components/ui/button";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { FormularioDepartamento } from "./formulario";

export const metadata = { title: "Departamentos" };

export default async function PaginaDepartamentos({ searchParams }: PageProps<"/rh/configuracoes/departamentos">) {
  await exigirPermissaoPagina("cadastros.gerenciar");
  const sp = await searchParams;
  const db = await supabaseServidor();
  const { data } = await db.from("departamentos").select("id, nome, ativo").order("ativo", { ascending: false }).order("nome");
  const lista = data ?? [];
  const editando = typeof sp.editar === "string" ? lista.find((d) => d.id === sp.editar) : undefined;

  return (
    <>
      <CabecalhoPagina titulo="Departamentos" descricao="Setores usados para organizar cargos e vagas (ex.: Frente de caixa, Açougue, Padaria)." />
      <div className="grid gap-6 xl:grid-cols-[1fr_24rem]">
        <Cartao>
          {lista.length === 0 ? (
            <Vazio titulo="Nenhum departamento cadastrado" />
          ) : (
            <Tabela>
              <thead>
                <tr>
                  <Th>Departamento</Th>
                  <Th>Situação</Th>
                  <Th className="text-right">Ações</Th>
                </tr>
              </thead>
              <tbody>
                {lista.map((d) => (
                  <tr key={d.id}>
                    <Td className="font-medium">{d.nome}</Td>
                    <Td>{d.ativo ? <Selo cor="emerald">Ativo</Selo> : <Selo cor="zinc">Inativo</Selo>}</Td>
                    <Td className="text-right">
                      <Link href={`?editar=${d.id}`} className="text-sm font-medium text-marinho-700 hover:underline">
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
            titulo={editando ? `Editar ${editando.nome}` : "Novo departamento"}
            acoes={editando ? <BotaoLink href="/rh/configuracoes/departamentos" variante="fantasma" tamanho="sm">Cancelar</BotaoLink> : undefined}
          />
          <div className="p-5">
            <FormularioDepartamento departamento={editando} />
          </div>
        </Cartao>
      </div>
    </>
  );
}
