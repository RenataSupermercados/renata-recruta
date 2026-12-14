"use client";

import { useFormulario } from "@/components/ui/use-formulario";
import { MensagemAcao } from "@/components/ui/mensagem-acao";
import { BotaoEnviar } from "@/components/ui/enviar";
import type { EstadoAcao } from "@/lib/estado-acao";

type Dia = { dia: string; horarios: { id: string; hora: string }[] };

export function FormularioEscolha({ acao, dias, trocar }: { acao: (e: EstadoAcao, fd: FormData) => Promise<EstadoAcao>; dias: Dia[]; trocar: boolean }) {
  const { estado, aoEnviar, pendente } = useFormulario(acao);
  return (
    <form onSubmit={aoEnviar} className="space-y-5" noValidate>
      <MensagemAcao estado={estado} />
      {dias.map((d) => (
        <fieldset key={d.dia}>
          <legend className="mb-2 font-medium first-letter:uppercase text-marca-950">{d.dia}</legend>
          <div className="flex flex-wrap gap-2">
            {d.horarios.map((h) => (
              <label key={h.id} className="cursor-pointer">
                <input type="radio" name="horario_id" value={h.id} className="peer sr-only" required />
                <span className="inline-flex h-11 min-w-20 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-base text-slate-800 peer-checked:border-marca-700 peer-checked:bg-marca-700 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-marca-400">
                  {h.hora}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <BotaoEnviar pendente={pendente} tamanho="lg" className="w-full sm:w-auto" textoEnviando="Confirmando…">
        {trocar ? "Trocar para este horário" : "Confirmar horário"}
      </BotaoEnviar>
    </form>
  );
}
