import "server-only";
import { z } from "zod";
import { ErroPermissao } from "@/lib/auth/dal";

import type { EstadoAcao } from "@/lib/estado-acao";
export type { EstadoAcao } from "@/lib/estado-acao";

/** Mensagens claras para os erros de negócio levantados pelo banco. */
const MENSAGENS_BANCO: Record<string, string> = {
  SEM_PERMISSAO: "Você não tem permissão para esta ação.",
  PESOS_INVALIDOS: "A soma dos pesos dos critérios deve ser exatamente 100 para publicar.",
  CAMPOS_OBRIGATORIOS: "Preencha a descrição e as principais atividades antes de publicar.",
  PRAZO_VENCIDO: "O prazo de encerramento já passou. Atualize a data antes de publicar.",
  TRANSICAO_INVALIDA: "Essa mudança de status não é permitida a partir do status atual.",
  MOTIVO_OBRIGATORIO: "Informe o motivo para pausar, cancelar ou encerrar a vaga.",
  VAGA_FINALIZADA: "Os critérios de uma vaga finalizada não podem ser alterados.",
  VAGA_NAO_ENCONTRADA: "Vaga não encontrada.",
  VAGA_COM_CANDIDATURAS: "Esta vaga já tem candidaturas e não pode ser excluída. Para tirá-la do ar, use \"Cancelada\" ou \"Encerrada\" em Status da vaga.",
  VAGA_INDISPONIVEL: "Esta vaga não está mais recebendo candidaturas.",
  ULTIMO_ADMIN: "Deve existir ao menos um administrador ativo.",
  CARGO_NAO_ENCONTRADO: "Cargo não encontrado.",
  USUARIO_NAO_ENCONTRADO: "Usuário não encontrado.",
  CANDIDATURA_NAO_ENCONTRADA: "Candidatura não encontrada.",
  MOTIVO_OBRIGATORIO_CANDIDATURA: "Informe o motivo para encerrar a candidatura (reprovação, banco de talentos ou desistência).",
  MESMA_ETAPA: "A candidatura já está nessa etapa.",
  ETAPA_INVALIDA: "Etapa inválida.",
  OBSERVACAO_VAZIA: "Escreva a observação antes de salvar.",
  NOTAS_INVALIDAS: "As notas devem ser de 1 a 4.",
  HORARIO_INVALIDO: "Confira a data e os horários (data a partir de hoje, formato 08:30-11:30).",
  HORARIO_OCUPADO: "Esse horário já está ocupado. Escolha outro.",
  HORARIO_NAO_ENCONTRADO: "Horário não encontrado.",
  HORARIO_INDISPONIVEL: "Esse horário acabou de ser escolhido por outra pessoa. Escolha outro.",
  CANDIDATURA_ENCERRADA: "Esta candidatura já foi encerrada.",
  ENTREVISTA_NAO_ENCONTRADA: "Entrevista não encontrada.",
  STATUS_INVALIDO: "Essa mudança não é possível para esta entrevista.",
  CONVITE_INVALIDO: "Este link não vale mais. Peça um novo ao RH.",
  TROCA_FORA_DO_PRAZO: "Faltam menos de 2 horas para a entrevista. Para trocar, fale com o RH.",
};

export function mensagemErroBanco(erro: { message?: string; code?: string } | null | undefined): string {
  const msg = erro?.message ?? "";
  for (const [codigo, texto] of Object.entries(MENSAGENS_BANCO)) {
    if (msg.startsWith(codigo)) {
      const detalhe = msg.slice(codigo.length).replace(/^:\s*/, "");
      return codigo === "PESOS_INVALIDOS" && detalhe ? `${texto} ${detalhe.replace(/^.*\(/, "(")}` : texto;
    }
  }
  if (erro?.code === "23505") return "Já existe um registro com esses dados.";
  if (erro?.code === "42501") return MENSAGENS_BANCO.SEM_PERMISSAO;
  if (erro?.code === "23503") return "Este registro está em uso e não pode ser removido.";
  return "Não foi possível concluir a operação. Tente novamente; se persistir, avise o administrador.";
}

export function errosZod(erro: z.ZodError): EstadoAcao {
  return {
    ok: false,
    mensagem: "Revise os campos destacados.",
    erros: z.flattenError(erro).fieldErrors as Record<string, string[]>,
  };
}

/** Executa uma ação tratando permissão e erros inesperados sem vazar detalhes. */
export async function executarAcao(fn: () => Promise<EstadoAcao>): Promise<EstadoAcao> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ErroPermissao) return { ok: false, mensagem: e.message };
    // redirect()/notFound() do Next precisam propagar
    if (e && typeof e === "object" && "digest" in e) throw e;
    console.error(JSON.stringify({ nivel: "erro", evento: "acao_falhou", erro: String(e) }));
    return { ok: false, mensagem: "Ocorreu um erro inesperado. Nenhum dado foi perdido; tente novamente." };
  }
}
