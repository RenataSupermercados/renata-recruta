import { Aviso, Cartao, CabecalhoPagina } from "@/components/ui/basicos";
import { BotaoLink } from "@/components/ui/button";
import { exigirPermissaoPagina } from "@/lib/auth/dal";
import { hojeSP } from "@/lib/texto";
import { criarVaga } from "../acoes";
import { FormularioVaga } from "../formulario-vaga";
import { opcoesVaga } from "../opcoes";

export const metadata = { title: "Nova vaga" };

export default async function NovaVaga() {
  await exigirPermissaoPagina("vagas.gerenciar");
  const opcoes = await opcoesVaga();
  const faltam = [!opcoes.cargos.length && "cargos", !opcoes.unidades.length && "unidades"].filter(Boolean);
  return (
    <>
      <CabecalhoPagina titulo="Nova vaga" descricao="A vaga nasce como rascunho. Depois configure os critérios e publique." acoes={<BotaoLink href="/rh/vagas" variante="secundario">Cancelar</BotaoLink>} />
      {faltam.length > 0 ? (
        <Aviso tipo="atencao" titulo="Cadastros necessários">
          Antes de abrir vagas, cadastre {faltam.join(" e ")} em Cadastros.
        </Aviso>
      ) : (
        <Cartao className="p-5 sm:p-8">
          <FormularioVaga acao={criarVaga} {...opcoes} hoje={hojeSP()} />
        </Cartao>
      )}
    </>
  );
}
