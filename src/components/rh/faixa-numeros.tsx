import "server-only";
import Link from "next/link";
import { cn } from "@/lib/cn";
import type { Sessao } from "@/lib/auth/dal";
import { diasUteisDaVaga, STATUS_EM_ANDAMENTO } from "@/lib/dias-uteis";
import { supabaseServidor } from "@/lib/supabase/server";
import { diasAtrasISO, hojeSP } from "@/lib/texto";

type Numero = { valor: number; rotulo: string; href?: string; alerta?: boolean };

/** Faixa de números do topo do painel: só contagens reais do banco. */
export async function FaixaNumeros({ sessao }: { sessao: Sessao }) {
  const db = await supabaseServidor();
  const veVagas = sessao.permissoes.has("vagas.ver");
  const veCand = sessao.permissoes.has("candidatos.ver");
  const hoje = hojeSP();

  const [andamento, pendentes, recebidas7, meta] = await Promise.all([
    veVagas
      ? db.from("vagas").select("status, data_abertura, data_aprovacao, data_fechamento").in("status", [...STATUS_EM_ANDAMENTO]).limit(1000)
      : null,
    veVagas ? db.from("vagas").select("id", { count: "exact", head: true }).in("status", ["rascunho", "aguardando_aprovacao"]) : null,
    veCand ? db.from("candidaturas").select("id", { count: "exact", head: true }).gte("recebida_em", diasAtrasISO(7)) : null,
    db.rpc("config_int", { p_chave: "vagas.meta_dias_uteis", p_padrao: 10 }),
  ]);
  const limite = typeof meta.data === "number" ? meta.data : 10;
  const numeros: Numero[] = [];
  if (andamento) {
    const vagas = andamento.data ?? [];
    const acima = vagas.filter((v) => {
      const c = diasUteisDaVaga(v, hoje);
      return c && !c.fechada && c.dias > limite;
    }).length;
    numeros.push({ valor: vagas.length, rotulo: "vagas abertas", href: "/rh/vagas?status=aberta" });
    numeros.push({ valor: acima, rotulo: `vagas acima da meta de ${limite} dias úteis`, href: "/rh/vagas", alerta: acima > 0 });
  }
  if (pendentes) numeros.push({ valor: pendentes.count ?? 0, rotulo: "em rascunho ou aguardando aprovação", href: "/rh/vagas?status=rascunho" });
  if (recebidas7) numeros.push({ valor: recebidas7.count ?? 0, rotulo: "currículos nos últimos 7 dias" });
  if (!numeros.length) return null;

  return (
    <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
      {numeros.map((n) => {
        const conteudo = (
          <div
            className={cn(
              "h-full rounded-xl border bg-white px-4 py-3 shadow-xs transition",
              n.alerta ? "border-destaque-400 bg-rose-50" : "border-slate-200",
              n.href && "hover:border-marca-300",
            )}
          >
            <b className={cn("block text-3xl font-extrabold tabular-nums", n.alerta ? "text-destaque-600" : "text-marca-950")}>{n.valor}</b>
            <span className="text-sm text-slate-600">{n.rotulo}</span>
          </div>
        );
        return n.href ? (
          <Link key={n.rotulo} href={n.href}>
            {conteudo}
          </Link>
        ) : (
          <div key={n.rotulo}>{conteudo}</div>
        );
      })}
    </div>
  );
}
