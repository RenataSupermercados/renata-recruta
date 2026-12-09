import Link from "next/link";
import { Cartao, CartaoCabecalho, CabecalhoPagina, Selo, Tabela, Td, Th, Vazio } from "@/components/ui/basicos";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { FormularioCargo } from "./formulario";

export const metadata = { title: "Cargos" };

export default async function PaginaCargos() {
  await exigirPermissaoPagina("cadastros.gerenciar");
  const db = await supabaseServidor();
  const [{ data: cargos }, { data: departamentos }] = await Promise.all([
    db.from("cargos").select("id, nome, ativo, departamentos(nome), cargo_criterios_padrao(count)").order("ativo", { ascending: false }).order("nome"),
    db.from("departamentos").select("id, nome").eq("ativo", true).order("nome"),
  ]);

  return (
    <>
      <CabecalhoPagina titulo="Cargos" descricao="Cada cargo pode ter critérios de triagem padrão, sugeridos ao abrir novas vagas." />
      <div className="grid gap-6 xl:grid-cols-[1fr_28rem]">
        <Cartao>
          {!cargos?.length ? (
            <Vazio titulo="Nenhum cargo cadastrado" />
          ) : (
            <Tabela>
              <thead>
                <tr>
                  <Th>Cargo</Th>
                  <Th>Departamento</Th>
                  <Th>Critérios padrão</Th>
                  <Th>Situação</Th>
                </tr>
              </thead>
              <tbody>
                {cargos.map((c) => (
                  <tr key={c.id}>
                    <Td>
                      <Link href={`/rh/configuracoes/cargos/${c.id}`} className="font-medium text-marinho-800 hover:underline">
                        {c.nome}
                      </Link>
                    </Td>
                    <Td>{(c.departamentos as unknown as { nome: string } | null)?.nome ?? "—"}</Td>
                    <Td>{(c.cargo_criterios_padrao as unknown as { count: number }[])[0]?.count ?? 0}</Td>
                    <Td>{c.ativo ? <Selo cor="emerald">Ativo</Selo> : <Selo cor="zinc">Inativo</Selo>}</Td>
                  </tr>
                ))}
              </tbody>
            </Tabela>
          )}
        </Cartao>
        <Cartao>
          <CartaoCabecalho titulo="Novo cargo" descricao="Depois de criar, configure os critérios padrão." />
          <div className="p-5">
            <FormularioCargo departamentos={departamentos ?? []} />
          </div>
        </Cartao>
      </div>
    </>
  );
}
