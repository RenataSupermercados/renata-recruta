import type { Metadata } from "next";
import { connection } from "next/server";
import { Cartao } from "@/components/ui/basicos";
import { supabaseServico } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Aviso de privacidade" };

export default async function Privacidade() {
  await connection();
  const { data } = await supabaseServico()
    .from("configuracoes")
    .select("chave, valor")
    .in("chave", ["lgpd.retencao_meses_candidatura", "lgpd.retencao_meses_banco_talentos", "lgpd.contato_encarregado", "lgpd.aviso_versao"]);
  const cfg = Object.fromEntries((data ?? []).map((c) => [c.chave, c.valor]));
  const contato = String(cfg["lgpd.contato_encarregado"] ?? "").trim();

  return (
    <Cartao className="prose-sm mx-auto max-w-3xl space-y-5 p-6 text-slate-700 sm:p-10">
      <h1 className="text-2xl font-bold text-marinho-950">Aviso de privacidade — Processos seletivos</h1>
      <p className="text-xs text-slate-500">Versão {String(cfg["lgpd.aviso_versao"] ?? "")}</p>

      <section className="space-y-2">
        <h2 className="font-semibold text-marinho-900">Quem trata seus dados</h2>
        <p>O Supermercado Renata é o controlador dos dados enviados nesta página, usados pela equipe de Recursos Humanos.</p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-marinho-900">Quais dados e para quê</h2>
        <p>
          Nome, contato, cidade, escolaridade, experiências, disponibilidade e o currículo enviado, usados apenas para
          avaliar sua candidatura, entrar em contato, agendar entrevistas e conduzir o processo seletivo. A base legal é a
          realização de procedimentos preliminares relacionados a contrato a pedido do titular (LGPD, art. 7º, V).
        </p>
        <p>
          Não pedimos dados sensíveis (como origem racial, religião, saúde, opinião política) nem idade, estado civil ou foto.
          Se seu currículo trouxer esse tipo de informação, ela não será usada na avaliação.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-marinho-900">Apoio de inteligência artificial</h2>
        <p>
          Usamos ferramentas de inteligência artificial para organizar as informações do currículo e compará-las com os
          requisitos da vaga. Essa análise é só um apoio: nenhuma candidatura é aprovada ou reprovada automaticamente, e a
          decisão é sempre tomada por uma pessoa da equipe de RH. Você pode pedir a revisão de decisões e informações sobre os
          critérios usados.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-marinho-900">Por quanto tempo</h2>
        <p>
          Os dados ficam guardados durante o processo seletivo e por até {String(cfg["lgpd.retencao_meses_candidatura"] ?? 12)} meses
          após o encerramento. Se você autorizar o banco de talentos, guardamos por até {String(cfg["lgpd.retencao_meses_banco_talentos"] ?? 24)} meses
          para outras vagas, e você pode retirar essa autorização a qualquer momento. Depois desses prazos, os dados são
          excluídos ou anonimizados.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-marinho-900">Com quem compartilhamos</h2>
        <p>
          Apenas com fornecedores que operam esta plataforma em nosso nome (hospedagem, armazenamento, envio de mensagens e
          processamento de currículos), sob contrato e com medidas de segurança. Não vendemos seus dados.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-marinho-900">Seus direitos</h2>
        <p>
          Você pode pedir confirmação, acesso, correção, informações sobre o tratamento, retirada de autorização e exclusão dos
          dados pelo link de acompanhamento recebido após a candidatura
          {contato ? <>, ou pelo contato do encarregado de dados: <strong>{contato}</strong></> : null}.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-marinho-900">Segurança</h2>
        <p>
          Os currículos ficam em armazenamento privado, com acesso restrito por perfil, conexão criptografada e registro de quem
          consultou cada informação.
        </p>
      </section>
    </Cartao>
  );
}
