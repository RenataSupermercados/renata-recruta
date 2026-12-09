import { BotaoLink } from "@/components/ui/button";
import { Cartao, Vazio } from "@/components/ui/basicos";

export default function NaoEncontrado() {
  return (
    <Cartao>
      <Vazio
        titulo="Página não encontrada"
        descricao="A vaga pode ter sido encerrada ou o endereço está incorreto."
        acao={<BotaoLink href="/">Ver vagas abertas</BotaoLink>}
      />
    </Cartao>
  );
}
