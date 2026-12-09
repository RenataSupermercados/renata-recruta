import { Cartao, CabecalhoPagina, Selo, type CorSelo } from "@/components/ui/basicos";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { FormularioEtapa } from "./formulario";

export const metadata = { title: "Etapas do processo" };

export default async function Etapas() {
  await exigirPermissaoPagina("cadastros.gerenciar");
  const db = await supabaseServidor();
  const { data } = await db.from("etapas_funil").select("id, codigo, nome, nome_publico, tipo, ordem, cor").order("ordem");
  return (
    <>
      <CabecalhoPagina
        titulo="Etapas do processo seletivo"
        descricao="Nome interno usado pelo RH e nome exibido ao candidato no link de acompanhamento. As etapas padrão são usadas pelas automações."
      />
      <Cartao className="divide-y divide-slate-100">
        {(data ?? []).map((e) => (
          <div key={e.id} className="grid gap-3 p-4 md:grid-cols-[3rem_1fr]">
            <div className="pt-2">
              <Selo cor={e.cor as CorSelo}>{e.ordem}</Selo>
            </div>
            <FormularioEtapa etapa={e} />
          </div>
        ))}
      </Cartao>
    </>
  );
}
