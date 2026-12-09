import { cva, type VariantProps } from "class-variance-authority";
import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const estiloBotao = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap",
  {
    variants: {
      variante: {
        primario: "bg-marinho-800 text-white hover:bg-marinho-700 shadow-sm",
        secundario: "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50",
        fantasma: "text-slate-700 hover:bg-slate-100",
        perigo: "bg-rose-600 text-white hover:bg-rose-700",
        destaque: "bg-destaque-500 text-marinho-950 hover:bg-destaque-600 hover:text-white",
      },
      tamanho: {
        sm: "h-8 px-3",
        md: "h-10 px-4",
        lg: "h-12 px-6 text-base",
      },
    },
    defaultVariants: { variante: "primario", tamanho: "md" },
  },
);

type Variantes = VariantProps<typeof estiloBotao>;

export function Botao({ className, variante, tamanho, ...props }: ComponentProps<"button"> & Variantes) {
  return <button className={cn(estiloBotao({ variante, tamanho }), className)} {...props} />;
}

export function BotaoLink({ className, variante, tamanho, ...props }: ComponentProps<typeof Link> & Variantes) {
  return <Link className={cn(estiloBotao({ variante, tamanho }), className)} {...props} />;
}
