"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { errosZod, executarAcao, mensagemErroBanco } from "@/lib/acoes";
import type { EstadoAcao } from "@/lib/estado-acao";
import { exigirPermissaoAcao } from "@/lib/auth/dal";
import { supabaseServidor } from "@/lib/supabase/server";
import { cargoSchema, departamentoSchema, unidadeSchema } from "@/lib/validacao/cadastros";
import { criteriosSchema } from "@/lib/validacao/vaga";
import { dadosDoFormulario } from "@/lib/validacao/comum";

const idOpcional = z.uuid().nullable();

async function salvar(
  tabela: "unidades" | "departamentos" | "cargos",
  schema: z.ZodType<Record<string, unknown>>,
  caminho: string,
  id: string | null,
  fd: FormData,
): Promise<EstadoAcao> {
  return executarAcao(async () => {
    await exigirPermissaoAcao("cadastros.gerenciar");
    if (!idOpcional.safeParse(id).success) return { ok: false, mensagem: "Registro inválido." };
    const parsed = schema.safeParse(dadosDoFormulario(fd));
    if (!parsed.success) return errosZod(parsed.error as z.ZodError);
    const db = await supabaseServidor();
    const { data, error } = id
      ? await db.from(tabela).update(parsed.data).eq("id", id).select("id").single()
      : await db.from(tabela).insert(parsed.data).select("id").single();
    if (error) {
      if (error.code === "23505") return { ok: false, mensagem: "Já existe um cadastro com esse nome ou código.", erros: { nome: ["Já cadastrado."] } };
      return { ok: false, mensagem: mensagemErroBanco(error) };
    }
    revalidatePath(caminho);
    return { ok: true, mensagem: id ? "Alterações salvas." : "Cadastro criado.", dados: { id: data.id } };
  });
}

export async function salvarUnidade(id: string | null, _e: EstadoAcao, fd: FormData) {
  return salvar("unidades", unidadeSchema as never, "/rh/configuracoes/unidades", id, fd);
}
export async function salvarDepartamento(id: string | null, _e: EstadoAcao, fd: FormData) {
  return salvar("departamentos", departamentoSchema as never, "/rh/configuracoes/departamentos", id, fd);
}

export async function salvarCargo(id: string | null, _e: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  const r = await salvar("cargos", cargoSchema as never, "/rh/configuracoes/cargos", id, fd);
  if (r.ok && !id && r.dados?.id) redirect(`/rh/configuracoes/cargos/${r.dados.id}`);
  return r;
}

export async function salvarCriteriosCargo(cargoId: string, criteriosJson: string): Promise<EstadoAcao> {
  return executarAcao(async () => {
    await exigirPermissaoAcao("cadastros.gerenciar");
    if (!z.uuid().safeParse(cargoId).success) return { ok: false, mensagem: "Cargo inválido." };
    let bruto: unknown;
    try {
      bruto = JSON.parse(criteriosJson);
    } catch {
      return { ok: false, mensagem: "Dados inválidos." };
    }
    const parsed = criteriosSchema.safeParse(bruto);
    if (!parsed.success) return { ok: false, mensagem: parsed.error.issues[0]?.message ?? "Revise os critérios." };
    const db = await supabaseServidor();
    const { error } = await db.rpc("salvar_criterios_cargo", { p_cargo_id: cargoId, p_criterios: parsed.data });
    if (error) return { ok: false, mensagem: mensagemErroBanco(error) };
    revalidatePath(`/rh/configuracoes/cargos/${cargoId}`);
    return { ok: true, mensagem: "Critérios padrão salvos. Eles serão sugeridos nas próximas vagas deste cargo." };
  });
}
