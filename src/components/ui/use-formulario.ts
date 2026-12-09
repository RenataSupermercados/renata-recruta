"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { ESTADO_INICIAL, type EstadoAcao } from "@/lib/estado-acao";

/**
 * Envia o formulário para a Server Action SEM o reset automático do React 19.
 * Assim, se o servidor recusar algum campo, nada do que a pessoa digitou (nem o arquivo anexado) se perde.
 */
export function useFormulario(acao: (e: EstadoAcao, fd: FormData) => Promise<EstadoAcao>) {
  const [estado, despachar, pendente] = useActionState(acao, ESTADO_INICIAL);
  const aoEnviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    startTransition(() => despachar(fd));
  };
  return { estado, aoEnviar, pendente };
}
