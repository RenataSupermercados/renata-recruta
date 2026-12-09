import { LayoutAcesso } from "../layout-acesso";
import { BotaoLink } from "@/components/ui/button";

export default function SemPermissao() {
  return (
    <LayoutAcesso titulo="Sem permissão" descricao="Seu perfil não tem acesso a esta área. Se precisar, peça ao administrador.">
      <BotaoLink href="/rh" variante="secundario" className="w-full">Voltar ao painel</BotaoLink>
    </LayoutAcesso>
  );
}
