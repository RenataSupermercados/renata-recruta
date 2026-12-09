"use client";

import { useActionState, useEffect, useState } from "react";
import { Aviso } from "@/components/ui/basicos";
import { Campo, Entrada } from "@/components/ui/campos";
import { BotaoEnviar } from "@/components/ui/enviar";
import { ESTADO_INICIAL } from "@/lib/estado-acao";
import { iniciarCadastroMfa, verificarMfa } from "../acoes-auth";

function CampoCodigo() {
  return (
    <Campo rotulo="Código do aplicativo" nome="codigo">
      <Entrada id="codigo" name="codigo" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required className="text-center text-lg tracking-[0.5em]" />
    </Campo>
  );
}

export function VerificacaoMfa({ fatorId }: { fatorId: string }) {
  const [estado, acao] = useActionState(verificarMfa, ESTADO_INICIAL);
  return (
    <form action={acao} className="space-y-4">
      {estado.mensagem && <Aviso tipo="erro">{estado.mensagem}</Aviso>}
      <input type="hidden" name="fator_id" value={fatorId} />
      <CampoCodigo />
      <BotaoEnviar className="w-full" textoEnviando="Verificando…">
        Verificar
      </BotaoEnviar>
    </form>
  );
}

export function CadastroMfa() {
  const [estado, acao] = useActionState(verificarMfa, ESTADO_INICIAL);
  const [cadastro, setCadastro] = useState<Awaited<ReturnType<typeof iniciarCadastroMfa>> | null>(null);

  useEffect(() => {
    iniciarCadastroMfa().then(setCadastro);
  }, []);

  if (!cadastro) return <p className="text-sm text-slate-500">Preparando…</p>;
  if (!cadastro.ok) return <Aviso tipo="erro">{cadastro.mensagem}</Aviso>;

  return (
    <form action={acao} className="space-y-4">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
        <li>Instale um aplicativo autenticador (Google Authenticator, Microsoft Authenticator ou similar).</li>
        <li>Leia o QR Code abaixo com o aplicativo.</li>
        <li>Digite o código de 6 números que aparecer.</li>
      </ol>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cadastro.qr} alt="QR Code para o aplicativo autenticador" className="mx-auto size-48" />
      <p className="break-all text-center text-xs text-slate-500">
        Sem câmera? Digite a chave: <code className="font-mono">{cadastro.segredo}</code>
      </p>
      {estado.mensagem && <Aviso tipo="erro">{estado.mensagem}</Aviso>}
      <input type="hidden" name="fator_id" value={cadastro.fatorId} />
      <CampoCodigo />
      <BotaoEnviar className="w-full" textoEnviando="Verificando…">
        Ativar e entrar
      </BotaoEnviar>
    </form>
  );
}
