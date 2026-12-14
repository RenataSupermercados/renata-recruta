"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  Briefcase,
  Building2,
  FileClock,
  LayoutDashboard,
  MessageSquare,
  Layers,
  ListChecks,
  Network,
  Settings,
  ShieldCheck,
  Users,
  UserSearch,
} from "lucide-react";
import { cn } from "@/lib/cn";

const ICONES = { BarChart3, CalendarDays, MessageSquare, UserSearch, LayoutDashboard, Briefcase, Building2, Network, Layers, Users, Settings, ShieldCheck, FileClock, ListChecks };
export type ItemNav = { href: string; rotulo: string; icone: keyof typeof ICONES; grupo: string };

export function Navegacao({ itens, aoNavegar }: { itens: ItemNav[]; aoNavegar?: () => void }) {
  const caminho = usePathname();
  const grupos = [...new Set(itens.map((i) => i.grupo))];
  return (
    <nav className="space-y-6" aria-label="Menu do painel">
      {grupos.map((g) => (
        <div key={g}>
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-marca-300">{g}</p>
          <ul className="space-y-0.5">
            {itens
              .filter((i) => i.grupo === g)
              .map((i) => {
                const Icone = ICONES[i.icone];
                const ativo = i.href === "/rh" ? caminho === "/rh" : caminho.startsWith(i.href);
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      onClick={aoNavegar}
                      aria-current={ativo ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                        ativo ? "bg-white/10 font-medium text-white" : "text-marca-100 hover:bg-white/5 hover:text-white",
                      )}
                    >
                      <Icone className="size-4" aria-hidden />
                      {i.rotulo}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
