"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Botao } from "@/components/ui/button";

export function CopiarLink({ link }: { link: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <input readOnly value={link} aria-label="Link de acompanhamento" className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700" onFocus={(e) => e.currentTarget.select()} />
      <Botao
        type="button"
        variante="secundario"
        onClick={async () => {
          await navigator.clipboard.writeText(link);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 2500);
        }}
      >
        {copiado ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
        {copiado ? "Copiado" : "Copiar link"}
      </Botao>
    </div>
  );
}
