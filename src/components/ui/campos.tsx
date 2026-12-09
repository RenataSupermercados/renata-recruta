import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

const base =
  "w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-xs placeholder:text-slate-400 focus:border-marinho-500 focus:outline-none focus:ring-2 focus:ring-marinho-200 disabled:bg-slate-100 aria-[invalid=true]:border-rose-500";

export function Entrada({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(base, "h-10", className)} {...props} />;
}

export function AreaTexto({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(base, "min-h-24 py-2", className)} {...props} />;
}

export function Selecao({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(base, "h-10 pr-8", className)} {...props} />;
}

export function Rotulo({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("text-sm font-medium text-slate-700", className)} {...props} />;
}

/** Campo com rótulo, ajuda e mensagem de erro acessível. */
export function Campo({
  rotulo,
  nome,
  erros,
  ajuda,
  obrigatorio,
  className,
  children,
}: {
  rotulo: ReactNode;
  nome: string;
  erros?: string[];
  ajuda?: ReactNode;
  obrigatorio?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const temErro = Boolean(erros?.length);
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Rotulo htmlFor={nome}>
        {rotulo}
        {obrigatorio && (
          <span className="text-rose-600" aria-hidden>
            {" "}
            *
          </span>
        )}
      </Rotulo>
      {children}
      {ajuda && !temErro && <p className="text-xs text-slate-500">{ajuda}</p>}
      {temErro && (
        <p id={`${nome}-erro`} className="text-xs font-medium text-rose-600" role="alert">
          {erros![0]}
        </p>
      )}
    </div>
  );
}

export function CaixaSelecao({ rotulo, className, ...props }: ComponentProps<"input"> & { rotulo: ReactNode }) {
  return (
    <label className={cn("flex items-start gap-2 text-sm text-slate-700", className)}>
      <input type="checkbox" className="mt-0.5 size-4 rounded border-slate-300 accent-marinho-700" {...props} />
      <span>{rotulo}</span>
    </label>
  );
}
