"use client";

import { Copy } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Aviso } from "@/components/ui/basicos";
import { Botao } from "@/components/ui/button";
import { AreaTexto, Campo, Selecao } from "@/components/ui/campos";
import { BotaoEnviar } from "@/components/ui/enviar";
import { ESTADO_INICIAL, type EstadoAcao } from "@/lib/estado-acao";
import { STATUS_EXIGE_MOTIVO, STATUS_VAGA, TRANSICOES, type StatusVaga } from "@/lib/validacao/vaga";

export function AlterarStatus({ statusAtual, acao, podeAprovar }: { statusAtual: StatusVaga; acao: (e: EstadoAcao, fd: FormData) => Promise<EstadoAcao>; podeAprovar: boolean }) {
  const [estado, enviar] = useActionState(acao, ESTADO_INICIAL);
  const opcoes = TRANSICOES[statusAtual].filter((s) => podeAprovar || !(s === "aberta" && ["rascunho", "aguardando_aprovacao"].includes(statusAtual)));
  const [escolhido, setEscolhido] = useState<StatusVaga | "">("");
  if (opcoes.length === 0) return <p className="text-sm text-slate-600">Vaga finalizada: o status não pode mais ser alterado.</p>;
  return (
    <form action={enviar} className="space-y-3">
      {estado.mensagem && <Aviso tipo={estado.ok ? "sucesso" : "erro"}>{estado.mensagem}</Aviso>}
      <Campo rotulo="Novo status" nome="status">
        <Selecao id="status" name="status" value={escolhido} onChange={(e) => setEscolhido(e.target.value as StatusVaga)} required>
          <option value="" disabled>
            Selecione
          </option>
          {opcoes.map((s) => (
            <option key={s} value={s}>
              {s === "aberta" && ["rascunho", "aguardando_aprovacao"].includes(statusAtual) ? "Publicar (Aberta)" : STATUS_VAGA[s]}
            </option>
          ))}
        </Selecao>
      </Campo>
      {escolhido && (
        <Campo rotulo={STATUS_EXIGE_MOTIVO.includes(escolhido) ? "Motivo (obrigatório)" : "Observação (opcional)"} nome="motivo">
          <AreaTexto id="motivo" name="motivo" rows={2} maxLength={500} required={STATUS_EXIGE_MOTIVO.includes(escolhido)} />
        </Campo>
      )}
      <BotaoEnviar variante="secundario" disabled={!escolhido}>
        Confirmar mudança
      </BotaoEnviar>
    </form>
  );
}

export function LinkPublico({ url }: { url: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <a href={url} target="_blank" rel="noopener" className="flex-1 truncate rounded-lg bg-slate-100 px-3 py-2 font-mono text-sm text-marinho-800 hover:underline">
        {url}
      </a>
      <Botao
        type="button"
        variante="secundario"
        tamanho="sm"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 2000);
        }}
      >
        <Copy className="size-4" /> {copiado ? "Copiado" : "Copiar"}
      </Botao>
    </div>
  );
}

export function BotaoDuplicar({ acao }: { acao: () => Promise<EstadoAcao> }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <>
      <Botao
        type="button"
        variante="secundario"
        disabled={pendente}
        onClick={() =>
          iniciar(async () => {
            const r = await acao();
            if (!r.ok) setErro(r.mensagem ?? "Falha ao duplicar.");
          })
        }
      >
        {pendente ? "Duplicando…" : "Duplicar vaga"}
      </Botao>
      {erro && <span className="text-sm text-rose-600">{erro}</span>}
    </>
  );
}
