"use client";

import { useFormulario } from "@/components/ui/use-formulario";
import { useEffect, useRef, type ReactNode } from "react";
import { MensagemAcao } from "@/components/ui/mensagem-acao";
import { BotaoEnviar } from "@/components/ui/enviar";
import type { EstadoAcao } from "@/lib/estado-acao";

/**
 * Formulário genérico do painel: mostra a mensagem da ação e entrega os erros por campo
 * para os filhos via render prop. Limpa o formulário após criar um novo registro.
 */
export function FormularioSimples({
  acao,
  rotuloEnviar = "Salvar",
  limparAoCriar = false,
  children,
}: {
  acao: (e: EstadoAcao, fd: FormData) => Promise<EstadoAcao>;
  rotuloEnviar?: string;
  limparAoCriar?: boolean;
  children: (erros: Record<string, string[]>) => ReactNode;
}) {
  const { estado, aoEnviar, pendente } = useFormulario(acao);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado.ok && limparAoCriar) ref.current?.reset();
  }, [estado, limparAoCriar]);
  return (
    <form ref={ref} onSubmit={aoEnviar} className="space-y-4" noValidate>
      <MensagemAcao estado={estado} />
      {children(estado.erros ?? {})}
      <div className="flex justify-end">
        <BotaoEnviar pendente={pendente}>{rotuloEnviar}</BotaoEnviar>
      </div>
    </form>
  );
}
