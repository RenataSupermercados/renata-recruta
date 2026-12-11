import Link from "next/link";
import { Marca } from "@/components/marca";

export default function LayoutPublico({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="border-t-4 border-destaque-500 bg-white shadow-xs">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <Link href="/" aria-label="Vagas do Renata Supermercados">
            <Marca contexto="publico" />
          </Link>
          <span className="hidden text-sm font-medium text-marca-700 sm:block">Venha trabalhar com a gente</span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-slate-500">
          <span>© {new Date().getFullYear()} Renata Supermercados</span>
          <nav className="flex gap-4">
            <Link href="/privacidade" className="hover:text-marca-800">
              Aviso de privacidade
            </Link>
            <Link href="/rh/entrar" className="hover:text-marca-800">
              Acesso do RH
            </Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
