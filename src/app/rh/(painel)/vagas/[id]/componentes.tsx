"use client";

import { Copy, Trash2 } from "lucide-react";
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
      <a href={url} target="_blank" rel="noopener" className="flex-1 truncate rounded-lg bg-slate-100 px-3 py-2 font-mono text-sm text-marca-800 hover:underline">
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

export function ExcluirVaga({ acao, titulo, totalCandidaturas }: { acao: () => Promise<EstadoAcao>; titulo: string; totalCandidaturas: number | null }) {
  const [confirmando, setConfirmando] = useState(false);
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  if (totalCandidaturas && totalCandidaturas > 0) {
    return (
      <p className="text-sm text-slate-600">
        Esta vaga tem {totalCandidaturas} {totalCandidaturas === 1 ? "candidatura" : "candidaturas"} e não pode ser excluída, porque os dados dos candidatos e o histórico precisam ser guardados. Para tirá-la do ar, escolha
        &quot;Cancelada&quot; ou &quot;Encerrada&quot; em Status da vaga.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {!confirmando ? (
        <>
          <p className="text-sm text-slate-600">Apaga a vaga de vez, com os critérios e o histórico dela. Use para vagas criadas por engano.</p>
          <Botao type="button" variante="secundario" className="border-rose-300 text-rose-700 hover:bg-rose-50" onClick={() => setConfirmando(true)}>
            <Trash2 className="size-4" /> Excluir vaga
          </Botao>
        </>
      ) : (
        <div className="space-y-3 rounded-lg border border-rose-200 bg-rose-50 p-3">
          <p className="text-sm font-medium text-rose-900">Tem certeza que deseja excluir a vaga &quot;{titulo}&quot;? Isso não pode ser desfeito.</p>
          <div className="flex flex-wrap gap-2">
            <Botao
              type="button"
              variante="perigo"
              disabled={pendente}
              onClick={() =>
                iniciar(async () => {
                  setErro(null);
                  const r = await acao();
                  if (!r.ok) {
                    setErro(r.mensagem ?? "Não foi possível excluir.");
                    setConfirmando(false);
                  }
                })
              }
            >
              {pendente ? "Excluindo…" : "Sim, excluir"}
            </Botao>
            <Botao type="button" variante="secundario" disabled={pendente} onClick={() => setConfirmando(false)}>
              Não, voltar
            </Botao>
          </div>
        </div>
      )}
    </div>
  );
}
