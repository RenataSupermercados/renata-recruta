import type { Metadata } from "next";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { Marca } from "@/components/marca";
import { MenuMovel } from "@/components/rh/menu-movel";
import { Navegacao, type ItemNav } from "@/components/rh/navegacao";
import { exigirSessao } from "@/lib/auth/dal";
import { NOME_PAPEL, type Permissao } from "@/lib/auth/permissoes";
import { sair } from "../acoes-auth";

export const metadata: Metadata = { robots: { index: false } };

const MENU: (ItemNav & { permissao?: Permissao })[] = [
  { href: "/rh", rotulo: "Resumo do dia", icone: "LayoutDashboard", grupo: "Recrutamento" },
  { href: "/rh/vagas", rotulo: "Vagas", icone: "Briefcase", grupo: "Recrutamento", permissao: "vagas.ver" },
  { href: "/rh/candidatos", rotulo: "Candidatos", icone: "UserSearch", grupo: "Recrutamento", permissao: "candidatos.ver" },
  { href: "/rh/entrevistas", rotulo: "Entrevistas", icone: "CalendarDays", grupo: "Recrutamento", permissao: "candidatos.ver" },
  { href: "/rh/indicadores", rotulo: "Indicadores", icone: "BarChart3", grupo: "Recrutamento", permissao: "relatorios.ver" },
  { href: "/rh/configuracoes/unidades", rotulo: "Unidades", icone: "Building2", grupo: "Cadastros", permissao: "cadastros.gerenciar" },
  { href: "/rh/configuracoes/departamentos", rotulo: "Departamentos", icone: "Network", grupo: "Cadastros", permissao: "cadastros.gerenciar" },
  { href: "/rh/configuracoes/cargos", rotulo: "Cargos", icone: "Layers", grupo: "Cadastros", permissao: "cadastros.gerenciar" },
  { href: "/rh/configuracoes/etapas", rotulo: "Etapas do processo", icone: "ListChecks", grupo: "Cadastros", permissao: "cadastros.gerenciar" },
  { href: "/rh/configuracoes/usuarios", rotulo: "Usuários e permissões", icone: "Users", grupo: "Administração", permissao: "usuarios.gerenciar" },
  { href: "/rh/titulares", rotulo: "Pedidos LGPD", icone: "ShieldCheck", grupo: "Administração", permissao: "titulares.gerenciar" },
  { href: "/rh/auditoria", rotulo: "Auditoria", icone: "FileClock", grupo: "Administração", permissao: "auditoria.ver" },
  { href: "/rh/configuracoes/geral", rotulo: "Configurações", icone: "Settings", grupo: "Administração", permissao: "configuracoes.gerenciar" },
  { href: "/rh/configuracoes/mensagens", rotulo: "Listas e mensagens", icone: "MessageSquare", grupo: "Administração", permissao: "configuracoes.gerenciar" },
];

export default async function LayoutPainel({ children }: LayoutProps<"/rh">) {
  const sessao = await exigirSessao();
  const itens = MENU.filter((i) => !i.permissao || sessao.permissoes.has(i.permissao)).map((i) => ({ href: i.href, rotulo: i.rotulo, icone: i.icone, grupo: i.grupo }));

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 shrink-0 flex-col bg-marca-950 px-3 py-5 lg:flex">
        <Link href="/rh" className="mb-8 px-2">
          <Marca claro />
        </Link>
        <div className="flex-1 overflow-y-auto">
          <Navegacao itens={itens} />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 bg-marca-900 px-4 py-3 lg:bg-white lg:shadow-xs">
          <div className="flex items-center gap-2 lg:hidden">
            <MenuMovel itens={itens} />
            <Marca claro compacto />
          </div>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-3">
            <div className="text-right leading-tight">
              <p className="text-sm font-medium text-white lg:text-slate-900">{sessao.nome}</p>
              <p className="text-xs text-marca-200 lg:text-slate-500">{NOME_PAPEL[sessao.papel]}</p>
            </div>
            <form action={sair}>
              <button className="rounded-lg p-2 text-white hover:bg-white/10 lg:text-slate-600 lg:hover:bg-slate-100" aria-label="Sair" title="Sair">
                <LogOut className="size-4" />
              </button>
            </form>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
