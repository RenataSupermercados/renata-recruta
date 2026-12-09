import "server-only";
import { supabaseServidor } from "@/lib/supabase/server";

/** Listas usadas no formulário de vaga. */
export async function opcoesVaga() {
  const db = await supabaseServidor();
  const [cargos, unidades, departamentos, usuarios] = await Promise.all([
    db.from("cargos").select("id, nome, departamento_id, descricao, atividades, escolaridade").eq("ativo", true).order("nome"),
    db.from("unidades").select("id, nome").eq("ativa", true).order("nome"),
    db.from("departamentos").select("id, nome").eq("ativo", true).order("nome"),
    db.from("usuarios").select("id, nome, papel").eq("ativo", true).order("nome"),
  ]);
  const us = usuarios.data ?? [];
  return {
    cargos: cargos.data ?? [],
    unidades: unidades.data ?? [],
    departamentos: departamentos.data ?? [],
    gestores: us.filter((u) => u.papel === "gestor" || u.papel === "rh" || u.papel === "admin"),
    recrutadores: us.filter((u) => u.papel === "rh" || u.papel === "admin"),
  };
}
