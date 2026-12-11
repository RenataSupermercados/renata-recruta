import { cn } from "@/lib/cn";

/**
 * Identidade do Renata Supermercados (logotipos oficiais em public/marca/).
 * - Fundo claro: logotipo completo "Renata Supermercados" + subtítulo.
 * - Fundo escuro (`claro`): símbolo redondo "R" + nome em branco.
 */
export const NOME_EMPRESA = "Renata Supermercados";
export const SUBTITULOS = { publico: "Trabalhe Conosco", rh: "Recrutamento e Seleção" } as const;

type Props = { claro?: boolean; compacto?: boolean; contexto?: keyof typeof SUBTITULOS; className?: string };

export function Marca({ claro = false, compacto = false, contexto = "rh", className }: Props) {
  if (!claro) {
    return (
      <span className={cn("inline-flex items-center gap-3", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element -- logotipo estático, já otimizado */}
        <img src="/marca/renata-supermercados.png" alt={NOME_EMPRESA} width={1069} height={334} className={cn("w-auto", compacto ? "h-8" : "h-11")} />
        {!compacto && (
          <span className="border-l-2 border-destaque-500 pl-3 text-sm font-semibold leading-tight text-marca-700">{SUBTITULOS[contexto]}</span>
        )}
      </span>
    );
  }
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- logotipo estático, já otimizado */}
      <img src="/marca/renata-simbolo.png" alt={compacto ? NOME_EMPRESA : ""} width={256} height={256} className="size-10 rounded-full bg-white" />
      {!compacto && (
        <span className="leading-tight">
          <span className="block text-[15px] font-bold tracking-wide text-white">{NOME_EMPRESA}</span>
          <span className="block text-[12px] font-medium text-marca-100">{SUBTITULOS[contexto]}</span>
        </span>
      )}
    </span>
  );
}
