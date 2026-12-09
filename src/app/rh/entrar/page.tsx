import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { lerSessao } from "@/lib/auth/dal";
import { LayoutAcesso } from "../layout-acesso";
import { FormularioEntrar } from "./formulario";

export const metadata: Metadata = { title: "Entrar", robots: { index: false } };

export default async function Entrar({ searchParams }: PageProps<"/rh/entrar">) {
  const r = await lerSessao();
  if (r.status === "ok") redirect("/rh");
  const sp = await searchParams;
  return (
    <LayoutAcesso titulo="Acesso do RH" descricao="Entre com seu e-mail corporativo.">
      <FormularioEntrar erroLink={sp.erro === "link"} />
    </LayoutAcesso>
  );
}
