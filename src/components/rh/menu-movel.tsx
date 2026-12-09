"use client";

import { Menu, X } from "lucide-react";
import { useState } from "react";
import { Navegacao, type ItemNav } from "./navegacao";

export function MenuMovel({ itens }: { itens: ItemNav[] }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAberto(true)} className="rounded-lg p-2 text-white hover:bg-white/10 lg:hidden" aria-label="Abrir menu">
        <Menu className="size-5" />
      </button>
      {aberto && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/40" onClick={() => setAberto(false)} />
          <div className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-marinho-950 p-4">
            <button type="button" onClick={() => setAberto(false)} className="mb-4 rounded-lg p-2 text-white hover:bg-white/10" aria-label="Fechar menu">
              <X className="size-5" />
            </button>
            <Navegacao itens={itens} aoNavegar={() => setAberto(false)} />
          </div>
        </div>
      )}
    </>
  );
}
