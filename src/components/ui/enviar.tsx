"use client";

import { Loader2 } from "lucide-react";
import { useFormStatus } from "react-dom";
import type { ComponentProps } from "react";
import { Botao } from "./button";

/** Botão de envio que se desabilita enquanto a ação está em andamento (evita envio duplo). */
export function BotaoEnviar({
  children,
  textoEnviando = "Salvando…",
  pendente,
  ...props
}: ComponentProps<typeof Botao> & { textoEnviando?: string; pendente?: boolean }) {
  const status = useFormStatus();
  const pending = pendente ?? status.pending;
  return (
    <Botao type="submit" disabled={pending || props.disabled} aria-busy={pending} {...props}>
      {pending ? (
        <>
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {textoEnviando}
        </>
      ) : (
        children
      )}
    </Botao>
  );
}
