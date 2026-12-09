import { notFound } from "next/navigation";
import { Cartao, CabecalhoPagina } from "@/components/ui/basicos";
import { BotaoLink } from "@/components/ui/button";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { hojeSP } from "@/lib/texto";
import { atualizarVaga } from "../../acoes";
import { FormularioVaga, type VagaForm } from "../../formulario-vaga";
import { opcoesVaga } from "../../opcoes";

export const metadata = { title: "Editar vaga" };

export default async function EditarVaga({ params }: PageProps<"/rh/vagas/[id]/editar">) {
  await exigirPermissaoPagina("vagas.gerenciar");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await supabaseServidor();
  const { data: vaga } = await db.from("vagas").select("*").eq("id", id).maybeSingle();
  if (!vaga) notFound();
  const opcoes = await opcoesVaga();
  return (
    <>
      <CabecalhoPagina titulo={`Editar: ${vaga.titulo}`} descricao={`O link público (/vagas/${vaga.slug}) não muda ao editar.`} acoes={<BotaoLink href={`/rh/vagas/${id}`} variante="secundario">Cancelar</BotaoLink>} />
      <Cartao className="p-5 sm:p-8">
        <FormularioVaga acao={atualizarVaga.bind(null, id)} vaga={vaga as VagaForm} {...opcoes} hoje={hojeSP()} />
      </Cartao>
    </>
  );
}
