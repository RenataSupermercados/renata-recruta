import type { EstadoAcao } from "@/lib/estado-acao";
import { Aviso } from "./basicos";

export function MensagemAcao({ estado }: { estado: EstadoAcao }) {
  if (!estado.mensagem) return null;
  return <Aviso tipo={estado.ok ? "sucesso" : "erro"}>{estado.mensagem}</Aviso>;
}
