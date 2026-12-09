"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Aviso } from "@/components/ui/basicos";
import { Botao } from "@/components/ui/button";
import { AreaTexto, Entrada, Selecao } from "@/components/ui/campos";
import type { EstadoAcao } from "@/lib/estado-acao";
import { somaPesos, TIPOS_CRITERIO, type TipoCriterio } from "@/lib/validacao/vaga";
import { cn } from "@/lib/cn";

export type Criterio = {
  nome: string;
  tipo: TipoCriterio;
  peso: number;
  descricao: string | null;
  justificativa_legal: string | null;
};

const EXEMPLO: Criterio[] = [
  { nome: "Experiência na função", tipo: "experiencia", peso: 30, descricao: null, justificativa_legal: null },
  { nome: "Conhecimentos técnicos", tipo: "competencia_tecnica", peso: 25, descricao: null, justificativa_legal: null },
  { nome: "Escolaridade", tipo: "obrigatorio", peso: 15, descricao: null, justificativa_legal: null },
  { nome: "Experiência no segmento (varejo/supermercado)", tipo: "experiencia", peso: 15, descricao: null, justificativa_legal: null },
  { nome: "Requisitos específicos da vaga", tipo: "desejavel", peso: 15, descricao: null, justificativa_legal: null },
];

export function EditorCriterios({
  iniciais,
  salvar,
  somenteLeitura = false,
  exigir100 = false,
}: {
  iniciais: Criterio[];
  salvar: (json: string) => Promise<EstadoAcao>;
  somenteLeitura?: boolean;
  /** Vaga publicada: o servidor recusa soma diferente de 100. */
  exigir100?: boolean;
}) {
  const [lista, setLista] = useState<Criterio[]>(iniciais);
  const [estado, setEstado] = useState<EstadoAcao | null>(null);
  const [pendente, iniciar] = useTransition();
  const soma = somaPesos(lista);
  const alterado = JSON.stringify(lista) !== JSON.stringify(iniciais);

  const atualizar = (i: number, parcial: Partial<Criterio>) =>
    setLista((l) =>
      l.map((c, j) => {
        if (j !== i) return c;
        const novo = { ...c, ...parcial };
        if (novo.tipo === "eliminatorio") novo.peso = 0;
        return novo;
      }),
    );
  const mover = (i: number, d: -1 | 1) =>
    setLista((l) => {
      const n = [...l];
      const j = i + d;
      if (j < 0 || j >= n.length) return l;
      [n[i], n[j]] = [n[j]!, n[i]!];
      return n;
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Critérios usados na triagem desta vaga. Os pesos dos critérios pontuáveis devem somar <strong>100</strong>.
          Critérios eliminatórios não pontuam: apenas sinalizam ao RH, que sempre decide.
        </p>
        <span
          className={cn(
            "rounded-full px-3 py-1 text-sm font-semibold",
            soma === 100 ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800",
          )}
          aria-live="polite"
        >
          Total: {soma}/100
        </span>
      </div>

      {lista.length === 0 && (
        <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
          Nenhum critério configurado.
          {!somenteLeitura && (
            <Botao type="button" variante="secundario" tamanho="sm" className="ml-3" onClick={() => setLista(EXEMPLO)}>
              Começar com o modelo sugerido
            </Botao>
          )}
        </div>
      )}

      <ol className="space-y-3">
        {lista.map((c, i) => (
          <li key={i} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <Entrada aria-label="Nome do critério" value={c.nome} disabled={somenteLeitura} placeholder="Ex.: Experiência com operação de caixa" onChange={(e) => atualizar(i, { nome: e.target.value })} />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Selecao aria-label="Tipo" className="w-auto min-w-52 flex-1" value={c.tipo} disabled={somenteLeitura} onChange={(e) => atualizar(i, { tipo: e.target.value as TipoCriterio })}>
                {Object.entries(TIPOS_CRITERIO).map(([v, r]) => (
                  <option key={v} value={v}>
                    {r}
                  </option>
                ))}
              </Selecao>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                Peso
                <Entrada
                  aria-label="Peso"
                  className="w-20"
                  type="number"
                  min={0}
                  max={100}
                  value={c.peso}
                  disabled={somenteLeitura || c.tipo === "eliminatorio"}
                  onChange={(e) => atualizar(i, { peso: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                />
              </label>
              {!somenteLeitura && (
                <div className="ml-auto flex gap-1">
                  <Botao type="button" variante="fantasma" tamanho="sm" aria-label="Mover para cima" onClick={() => mover(i, -1)}>
                    <ArrowUp className="size-4" />
                  </Botao>
                  <Botao type="button" variante="fantasma" tamanho="sm" aria-label="Mover para baixo" onClick={() => mover(i, 1)}>
                    <ArrowDown className="size-4" />
                  </Botao>
                  <Botao type="button" variante="fantasma" tamanho="sm" aria-label="Remover critério" onClick={() => setLista((l) => l.filter((_, j) => j !== i))}>
                    <Trash2 className="size-4 text-rose-600" />
                  </Botao>
                </div>
              )}
            </div>
            <AreaTexto
              aria-label="Como avaliar"
              className="mt-2 min-h-14"
              rows={2}
              disabled={somenteLeitura}
              placeholder="Como avaliar este critério (orienta o RH e a análise de IA). Ex.: considerar experiência como operador de caixa ou atendente com uso de PDV."
              value={c.descricao ?? ""}
              onChange={(e) => atualizar(i, { descricao: e.target.value })}
            />
            {c.tipo === "eliminatorio" && (
              <AreaTexto
                aria-label="Justificativa legal"
                className="mt-2 min-h-14 border-amber-300"
                rows={2}
                disabled={somenteLeitura}
                placeholder="Justificativa legal obrigatória (ex.: CNH categoria D exigida por lei para motorista de caminhão)."
                value={c.justificativa_legal ?? ""}
                onChange={(e) => atualizar(i, { justificativa_legal: e.target.value })}
              />
            )}
          </li>
        ))}
      </ol>

      {!somenteLeitura && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Botao type="button" variante="secundario" onClick={() => setLista((l) => [...l, { nome: "", tipo: "obrigatorio", peso: 0, descricao: null, justificativa_legal: null }])}>
            <Plus className="size-4" /> Adicionar critério
          </Botao>
          <Botao
            type="button"
            disabled={pendente || !alterado || (exigir100 && soma !== 100)}
            onClick={() =>
              iniciar(async () => {
                const r = await salvar(JSON.stringify(lista));
                setEstado(r);
              })
            }
          >
            {pendente ? "Salvando…" : "Salvar critérios"}
          </Botao>
        </div>
      )}
      {exigir100 && soma !== 100 && !somenteLeitura && (
        <Aviso tipo="atencao">Vaga publicada: ajuste os pesos para somarem 100 antes de salvar.</Aviso>
      )}
      {estado?.mensagem && <Aviso tipo={estado.ok ? "sucesso" : "erro"}>{estado.mensagem}</Aviso>}
    </div>
  );
}
