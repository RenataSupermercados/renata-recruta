"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { executarAcao, mensagemErroBanco } from "@/lib/acoes";
import type { EstadoAcao } from "@/lib/estado-acao";
import { exigirPermissaoAcao } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";

const uuid = z.uuid();
const STATUS = ["confirmada", "realizada", "faltou", "cancelada"] as const;
const MENSAGEM_STATUS: Record<(typeof STATUS)[number], string> = {
  confirmada: "Presença confirmada.",
  realizada: "Entrevista marcada como realizada. Preencha a ficha de avaliação do candidato.",
  faltou: "Registrado que o candidato não compareceu.",
  cancelada: "Entrevista cancelada.",
};

function revalidar() {
  revalidatePath("/rh/entrevistas");
  revalidatePath("/rh/candidatos");
}

/** Gera os horários de um dia para a vaga, nas janelas informadas. */
export async function criarHorarios(_e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  return executarAcao(async () => {
    await exigirPermissaoAcao("candidatos.editar");
    const vaga = String(fd.get("vaga_id") ?? "");
    const data = String(fd.get("data") ?? "");
    const janelas = String(fd.get("janelas") ?? "")
      .split(/[\n,;]+/)
      .map((j) => j.replace(/\s/g, "").replace(/h/gi, ":"))
      .filter(Boolean);
    const duracao = Number(fd.get("duracao") ?? 30);
    const local = String(fd.get("local") ?? "").trim().slice(0, 200);
    const modalidade = String(fd.get("modalidade") ?? "presencial");
    const erros: Record<string, string[]> = {};
    if (!uuid.safeParse(vaga).success) erros.vaga_id = ["Escolha a vaga."];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) erros.data = ["Escolha o dia."];
    if (!janelas.length || janelas.some((j) => !/^\d{2}:\d{2}-\d{2}:\d{2}$/.test(j) || j.slice(0, 5) >= j.slice(6))) erros.janelas = ["Use o formato 08:30-11:30, um por linha."];
    if (!Number.isInteger(duracao) || duracao < 10 || duracao > 240) erros.duracao = ["Entre 10 e 240 minutos."];
    if (!["presencial", "online", "telefone"].includes(modalidade)) erros.modalidade = ["Modalidade inválida."];
    if (Object.keys(erros).length) return { ok: false, mensagem: "Revise os campos destacados.", erros };
    const db = await supabaseServidor();
    const { data: n, error } = await db.rpc("criar_horarios_entrevista", {
      p_vaga_id: vaga,
      p_data: data,
      p_janelas: janelas,
      p_duracao_min: duracao,
      p_local: local || null,
      p_modalidade: modalidade,
    });
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    revalidar();
    const criados = Number(n ?? 0);
    return { ok: true, mensagem: criados ? `${criados} horário(s) criado(s).` : "Nenhum horário novo: eles já existiam ou já passaram." };
  });
}

export async function excluirHorario(horarioId: string): Promise<EstadoAcao> {
  return executarAcao(async () => {
    await exigirPermissaoAcao("candidatos.editar");
    if (!uuid.safeParse(horarioId).success) return { ok: false, mensagem: "Horário inválido." };
    const db = await supabaseServidor();
    const { error } = await db.rpc("excluir_horario_entrevista", { p_horario_id: horarioId });
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    revalidar();
    return { ok: true, mensagem: "Horário removido." };
  });
}

export async function atualizarEntrevista(entrevistaId: string, status: string, _e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  return executarAcao(async () => {
    await exigirPermissaoAcao("candidatos.editar");
    if (!uuid.safeParse(entrevistaId).success || !(STATUS as readonly string[]).includes(status)) return { ok: false, mensagem: "Ação inválida." };
    const obs = String(fd.get("observacao") ?? "").trim().slice(0, 2000);
    const db = await supabaseServidor();
    const { error } = await db.rpc("atualizar_entrevista", { p_entrevista_id: entrevistaId, p_status: status, p_observacao: obs || null });
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    revalidar();
    return { ok: true, mensagem: MENSAGEM_STATUS[status as (typeof STATUS)[number]] };
  });
}
