import { Aviso, Cartao, CabecalhoPagina } from "@/components/ui/basicos";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { FormularioListas } from "./formulario";

export const metadata = { title: "Listas e mensagens" };

export default async function ListasMensagens() {
  await exigirPermissaoPagina("configuracoes.gerenciar");
  const db = await supabaseServidor();
  const { data } = await db.from("configuracoes").select("chave, valor").or("chave.like.vagas.%,chave.like.testes.%,chave.like.entrevista.%,chave.like.whatsapp.%");
  const cfg = Object.fromEntries((data ?? []).map((c) => [c.chave, c.valor as unknown]));
  const instalado = "whatsapp.msg_testes" in cfg;
  return (
    <>
      <CabecalhoPagina titulo="Listas e mensagens" descricao="Motivos de vaga, meta de fechamento, testes, entrevistas e mensagens de WhatsApp." />
      {!instalado ? (
        <Aviso tipo="atencao" titulo="Falta atualizar o banco de dados">
          Rode o arquivo <b>4-modelo-vagas.sql</b> no SQL Editor do Supabase para liberar esta tela.
        </Aviso>
      ) : (
        <Cartao className="p-5 sm:p-8">
          <FormularioListas cfg={cfg} />
        </Cartao>
      )}
    </>
  );
}
