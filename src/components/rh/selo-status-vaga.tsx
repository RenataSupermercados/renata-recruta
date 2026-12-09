import { Selo, type CorSelo } from "@/components/ui/basicos";
import { STATUS_VAGA, type StatusVaga } from "@/lib/validacao/vaga";

const COR: Record<StatusVaga, CorSelo> = {
  rascunho: "zinc",
  aguardando_aprovacao: "amber",
  aberta: "emerald",
  em_recrutamento: "blue",
  em_entrevistas: "indigo",
  pausada: "amber",
  preenchida: "cyan",
  cancelada: "rose",
  encerrada: "slate",
};

export function SeloStatusVaga({ status }: { status: StatusVaga }) {
  return <Selo cor={COR[status]}>{STATUS_VAGA[status]}</Selo>;
}
