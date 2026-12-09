"use client";

import { useActionState } from "react";
import { Entrada } from "@/components/ui/campos";
import { BotaoEnviar } from "@/components/ui/enviar";
import { ESTADO_INICIAL } from "@/lib/estado-acao";
import { salvarEtapa } from "../acoes-gerais";

export function FormularioEtapa({ etapa }: { etapa: { id: string; nome: string; nome_publico: string } }) {
  const [estado, acao] = useActionState(salvarEtapa.bind(null, etapa.id), ESTADO_INICIAL);
  return (
    <form action={acao} className="grid items-center gap-3 md:grid-cols-[1fr_1fr_auto_6rem]">
      <Entrada name="nome" defaultValue={etapa.nome} aria-label="Nome interno" />
      <Entrada name="nome_publico" defaultValue={etapa.nome_publico} aria-label="Nome exibido ao candidato" />
      <BotaoEnviar variante="secundario" tamanho="sm">
        Salvar
      </BotaoEnviar>
      <span className={estado.ok ? "text-xs text-emerald-700" : "text-xs text-rose-600"} aria-live="polite">
        {estado.mensagem}
      </span>
    </form>
  );
}
