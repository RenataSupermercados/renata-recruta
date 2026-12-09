import Link from "next/link";
import { Marca } from "@/components/marca";

export default function LayoutPublico({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="bg-marinho-900">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <Link href="/" aria-label="Vagas do Supermercado Renata">
            <Marca claro />
          </Link>
          <span className="hidden text-sm text-marinho-100 sm:block">Trabalhe no Supermercado Renata</span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-slate-500">
          <span>© {new Date().getFullYear()} Supermercado Renata</span>
          <nav className="flex gap-4">
            <Link href="/privacidade" className="hover:text-marinho-800">
              Aviso de privacidade
            </Link>
            <Link href="/rh/entrar" className="hover:text-marinho-800">
              Acesso do RH
            </Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
