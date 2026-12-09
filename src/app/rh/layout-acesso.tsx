import type { ReactNode } from "react";
import { Marca } from "@/components/marca";

export function LayoutAcesso({ titulo, descricao, children }: { titulo: string; descricao?: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-gradient-to-br from-marinho-900 to-marinho-950 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Marca claro />
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-xl sm:p-8">
          <h1 className="text-xl font-semibold text-marinho-950">{titulo}</h1>
          {descricao && <p className="mt-1 text-sm text-slate-600">{descricao}</p>}
          <div className="mt-6">{children}</div>
        </div>
        <p className="text-center text-xs text-marinho-200">Acesso restrito à equipe do Supermercado Renata. Todas as ações são registradas.</p>
      </div>
    </div>
  );
}
