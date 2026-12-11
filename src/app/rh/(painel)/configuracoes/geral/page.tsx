import { Cartao, CabecalhoPagina } from "@/components/ui/basicos";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { FormularioConfiguracoes } from "./formulario";

export const metadata = { title: "Configurações" };

export default async function Geral() {
  await exigirPermissaoPagina("configuracoes.gerenciar");
  const db = await supabaseServidor();
  const { data } = await db.from("configuracoes").select("chave, valor, descricao");
  const cfg = Object.fromEntries((data ?? []).map((c) => [c.chave, c]));
  return (
    <>
      <CabecalhoPagina titulo="Segurança e LGPD" descricao="Segurança, arquivos e privacidade (LGPD)." />
      <Cartao className="p-5 sm:p-8">
        <FormularioConfiguracoes cfg={cfg} />
      </Cartao>
    </>
  );
}
