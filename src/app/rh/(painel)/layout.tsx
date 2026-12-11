import type { Metadata } from "next";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { Marca } from "@/components/marca";
import { Abas, SubAbas, type AbaNav } from "@/components/rh/navegacao";
import { exigirSessao } from "@/lib/auth/dal";
import { NOME_PAPEL, type Permissao } from "@/lib/auth/permissoes";
import { sair } from "../acoes-auth";

export const metadata: Metadata = { robots: { index: false } };

type Item = { href: string; rotulo: string; permissao?: Permissao };

// Itens de Ajustes, na ordem em que aparecem. "Lojas" e "Setores" são as unidades e departamentos.
const AJUSTES: Item[] = [
  { href: "/rh/configuracoes/mensagens", rotulo: "Listas e mensagens", permissao: "configuracoes.gerenciar" },
  { href: "/rh/configuracoes/unidades", rotulo: "Lojas", permissao: "cadastros.gerenciar" },
  { href: "/rh/configuracoes/departamentos", rotulo: "Setores", permissao: "cadastros.gerenciar" },
  { href: "/rh/configuracoes/cargos", rotulo: "Cargos e modelos", permissao: "cadastros.gerenciar" },
  { href: "/rh/configuracoes/etapas", rotulo: "Etapas do processo", permissao: "cadastros.gerenciar" },
  { href: "/rh/configuracoes/usuarios", rotulo: "Usuários", permissao: "usuarios.gerenciar" },
  { href: "/rh/titulares", rotulo: "Pedidos LGPD", permissao: "titulares.gerenciar" },
  { href: "/rh/auditoria", rotulo: "Auditoria", permissao: "auditoria.ver" },
  { href: "/rh/configuracoes/geral", rotulo: "Segurança e LGPD", permissao: "configuracoes.gerenciar" },
];

export default async function LayoutPainel({ children }: LayoutProps<"/rh">) {
  const sessao = await exigirSessao();
  const pode = (i: Item) => !i.permissao || sessao.permissoes.has(i.permissao);
  const ajustes = AJUSTES.filter(pode).map(({ href, rotulo }) => ({ href, rotulo }));

  const abas: AbaNav[] = [
    { href: "/rh", rotulo: "Resumo" },
    ...(sessao.permissoes.has("vagas.ver") ? [{ href: "/rh/vagas", rotulo: "Vagas" }] : []),
    ...(sessao.permissoes.has("relatorios.ver") ? [{ href: "/rh/indicadores", rotulo: "Indicadores" }] : []),
    ...(ajustes.length
      ? [{ href: ajustes[0].href, rotulo: "Ajustes", area: ["/rh/configuracoes", "/rh/titulares", "/rh/auditoria"], subitens: ajustes }]
      : []),
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-t-4 border-destaque-400 bg-marca-700 text-white">
        <div className="mx-auto max-w-7xl px-4 pt-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3">
            <Link href="/rh">
              <Marca claro />
            </Link>
            <div className="flex items-center gap-3">
              <div className="hidden text-right leading-tight sm:block">
                <p className="text-sm font-medium">{sessao.nome}</p>
                <p className="text-xs text-marca-100">{NOME_PAPEL[sessao.papel]}</p>
              </div>
              <form action={sair}>
                <button className="rounded-lg p-2 hover:bg-white/10" aria-label="Sair" title="Sair">
                  <LogOut className="size-4" />
                </button>
              </form>
            </div>
          </div>
          <Abas abas={abas} />
        </div>
      </header>
      <SubAbas abas={abas} />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
