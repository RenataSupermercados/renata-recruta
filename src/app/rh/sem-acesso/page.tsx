import { LayoutAcesso } from "../layout-acesso";
import { sair } from "../acoes-auth";
import { Botao } from "@/components/ui/button";

export default function SemAcesso() {
  return (
    <LayoutAcesso titulo="Acesso não liberado" descricao="Sua conta não está ativa na plataforma de Recrutamento e Seleção. Fale com o administrador do sistema.">
      <form action={sair}>
        <Botao variante="secundario" className="w-full">Sair</Botao>
      </form>
    </LayoutAcesso>
  );
}
