import { cn } from "@/lib/cn";

/** Assinatura visual provisória: substituir pelo logotipo oficial do Supermercado Renata quando enviado. */
export function Marca({ claro = false, compacto = false, className }: { claro?: boolean; compacto?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "grid size-9 place-items-center rounded-lg text-lg font-bold",
          claro ? "bg-white text-marinho-900" : "bg-marinho-900 text-white",
        )}
        aria-hidden
      >
        R
      </span>
      {!compacto && (
        <span className="leading-tight">
          <span className={cn("block text-[15px] font-bold tracking-wide", claro ? "text-white" : "text-marinho-950")}>
            RENATA RECRUTA
          </span>
          <span className={cn("block text-[11px]", claro ? "text-marinho-200" : "text-slate-500")}>
            Gestão Inteligente de Talentos
          </span>
        </span>
      )}
    </span>
  );
}
