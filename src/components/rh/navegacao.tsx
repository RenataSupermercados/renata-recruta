"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export type ItemNav = { href: string; rotulo: string };
export type AbaNav = ItemNav & { area?: string[]; subitens?: ItemNav[] };

function ativo(caminho: string, href: string) {
  return href === "/rh"
    ? caminho === "/rh"
    : caminho === href || caminho.startsWith(`${href}/`);
}

/** Abas do topo (estilo pasta: a aba ativa "encaixa" no conteúdo) e, em Ajustes, a linha de subitens. */
export function Abas({ abas }: { abas: AbaNav[] }) {
  const caminho = usePathname();
  const abaAtiva = abas.find((a) =>
    (a.area ?? [a.href]).some((h) => ativo(caminho, h)),
  );
  return (
    <nav
      className="-mb-px mt-3 flex gap-1 overflow-x-auto"
      aria-label="Menu do painel"
    >
      {abas.map((a) => {
        const on = a === abaAtiva;
        return (
          <Link
            key={a.href}
            href={a.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "flex-none rounded-t-lg px-4 py-2.5 text-sm font-semibold transition-colors",
              on
                ? "bg-slate-50 text-marca-950"
                : "text-white/85 hover:bg-white/10 hover:text-white",
            )}
          >
            {a.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}

/** Em Ajustes: linha com os subitens (Geral, Lojas, Cargos...). */
export function SubAbas({ abas }: { abas: AbaNav[] }) {
  const caminho = usePathname();
  const abaAtiva = abas.find((a) =>
    (a.area ?? [a.href]).some((h) => ativo(caminho, h)),
  );
  return (
    <>
      {abaAtiva?.subitens && abaAtiva.subitens.length > 1 && (
        <div className="border-b border-slate-200 bg-slate-50">
          <nav
            className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 py-3 sm:px-6 lg:px-8"
            aria-label="Ajustes"
          >
            {abaAtiva.subitens.map((s) => {
              const on = ativo(caminho, s.href);
              return (
                <Link
                  key={s.href}
                  href={s.href}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "flex-none rounded-full border px-3 py-1 text-sm font-medium",
                    on
                      ? "border-marca-700 bg-marca-700 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:border-marca-400",
                  )}
                >
                  {s.rotulo}
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </>
  );
}
