import { notFound } from "next/navigation";
import { Cartao, CartaoCabecalho, CabecalhoPagina } from "@/components/ui/basicos";
import { BotaoLink } from "@/components/ui/button";
import { EditorCriterios, type Criterio } from "@/components/rh/editor-criterios";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { salvarCriteriosCargo } from "../../acoes-cadastros";
import { FormularioCargo, type Cargo } from "../formulario";

export default async function PaginaCargo({ params }: PageProps<"/rh/configuracoes/cargos/[id]">) {
  await exigirPermissaoPagina("cadastros.gerenciar");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await supabaseServidor();
  const [{ data: cargo }, { data: criterios }, { data: departamentos }] = await Promise.all([
    db.from("cargos").select("id, nome, departamento_id, descricao, atividades, escolaridade, escala, requisitos_obrigatorios, requisitos_desejaveis, ativo").eq("id", id).maybeSingle(),
    db.from("cargo_criterios_padrao").select("nome, tipo, peso, descricao, justificativa_legal").eq("cargo_id", id).order("ordem"),
    db.from("departamentos").select("id, nome").order("nome"),
  ]);
  if (!cargo) notFound();

  return (
    <>
      <CabecalhoPagina titulo={cargo.nome} descricao="Dados do cargo e critérios padrão de triagem." acoes={<BotaoLink href="/rh/configuracoes/cargos" variante="secundario">Voltar</BotaoLink>} />
      <div className="grid gap-6 xl:grid-cols-[26rem_1fr]">
        <Cartao>
          <CartaoCabecalho titulo="Dados do cargo" />
          <div className="p-5">
            <FormularioCargo cargo={cargo as Cargo} departamentos={departamentos ?? []} />
          </div>
        </Cartao>
        <Cartao>
          <CartaoCabecalho titulo="Critérios padrão" descricao="Copiados para cada nova vaga deste cargo; podem ser ajustados vaga a vaga." />
          <div className="p-5">
            <EditorCriterios iniciais={(criterios ?? []) as Criterio[]} salvar={salvarCriteriosCargo.bind(null, cargo.id)} />
          </div>
        </Cartao>
      </div>
    </>
  );
}
