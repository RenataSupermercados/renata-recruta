"use client";

import { AreaTexto, Campo, Entrada } from "@/components/ui/campos";
import { FormularioSimples } from "@/components/rh/formulario-simples";
import { salvarListasMensagens } from "../acoes-gerais";

const MENSAGENS = [
  ["whatsapp.msg_testes", "Envio dos testes"],
  ["whatsapp.msg_convite_entrevista", "Link para escolher o horário da entrevista"],
  ["whatsapp.msg_entrevista", "Confirmação de entrevista"],
  ["whatsapp.msg_aprovacao", "Aprovação"],
  ["whatsapp.msg_retorno", "Retorno negativo"],
] as const;

export function FormularioListas({ cfg }: { cfg: Record<string, unknown> }) {
  const texto = (k: string) => (Array.isArray(cfg[k]) ? (cfg[k] as string[]).join("\n") : String(cfg[k] ?? ""));
  return (
    <FormularioSimples acao={salvarListasMensagens} rotuloEnviar="Salvar ajustes">
      {(e) => (
        <div className="space-y-8">
          <section className="grid gap-4 md:grid-cols-2">
            <h2 className="font-semibold text-marca-950 md:col-span-2">Vagas</h2>
            <Campo rotulo="Motivos da vaga (um por linha)" nome="vagas.motivos" erros={e["vagas.motivos"]}>
              <AreaTexto id="vagas.motivos" name="vagas.motivos" rows={6} defaultValue={texto("vagas.motivos")} />
            </Campo>
            <Campo rotulo="Meta de fechamento (dias úteis)" nome="vagas.meta_dias_uteis" erros={e["vagas.meta_dias_uteis"]} ajuda="Contados da aprovação da vaga até a proposta aceita. Vagas acima da meta ficam em vermelho.">
              <Entrada id="vagas.meta_dias_uteis" name="vagas.meta_dias_uteis" type="number" min={1} max={90} defaultValue={texto("vagas.meta_dias_uteis")} className="max-w-32" />
            </Campo>
          </section>

          <section className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <h2 className="font-semibold text-marca-950">Testes comportamentais</h2>
              <p className="text-sm text-slate-500">Links das versões online. Vão na mensagem de WhatsApp depois da triagem.</p>
            </div>
            <Campo rotulo="Link do teste Ned Herrmann" nome="testes.link_herrmann" erros={e["testes.link_herrmann"]}>
              <Entrada id="testes.link_herrmann" name="testes.link_herrmann" type="url" placeholder="https://…" defaultValue={texto("testes.link_herrmann")} />
            </Campo>
            <Campo rotulo="Link do teste VECA" nome="testes.link_veca" erros={e["testes.link_veca"]}>
              <Entrada id="testes.link_veca" name="testes.link_veca" type="url" placeholder="https://…" defaultValue={texto("testes.link_veca")} />
            </Campo>
          </section>

          <section className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <h2 className="font-semibold text-marca-950">Entrevistas</h2>
              <p className="text-sm text-slate-500">Usados quando a agenda de entrevistas entrar (Fase 3) e no texto das mensagens.</p>
            </div>
            <Campo rotulo="Janelas de horário (uma por linha)" nome="entrevista.janelas" erros={e["entrevista.janelas"]} ajuda="Formato 08:30-11:30.">
              <AreaTexto id="entrevista.janelas" name="entrevista.janelas" rows={3} defaultValue={texto("entrevista.janelas")} />
            </Campo>
            <div className="space-y-4">
              <Campo rotulo="Duração de cada entrevista (minutos)" nome="entrevista.duracao_min" erros={e["entrevista.duracao_min"]}>
                <Entrada id="entrevista.duracao_min" name="entrevista.duracao_min" type="number" min={10} max={240} step={5} defaultValue={texto("entrevista.duracao_min")} className="max-w-32" />
              </Campo>
              <Campo rotulo="Endereço da entrevista" nome="entrevista.endereco" erros={e["entrevista.endereco"]}>
                <Entrada id="entrevista.endereco" name="entrevista.endereco" defaultValue={texto("entrevista.endereco")} />
              </Campo>
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="font-semibold text-marca-950">Mensagens de WhatsApp</h2>
              <p className="text-sm text-slate-500">
                Use {"{nome}"}, {"{cargo}"}, {"{data}"}, {"{hora}"}, {"{endereco}"}, {"{herrmann}"}, {"{veca}"}, {"{integracao}"} e {"{link}"} (link para o candidato escolher o horário): o sistema troca pelos
                dados do candidato e da vaga. Os botões que abrem o WhatsApp com a mensagem pronta ficam na ficha do candidato, em Candidatos.
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {MENSAGENS.map(([k, rotulo]) => (
                <Campo key={k} rotulo={rotulo} nome={k} erros={e[k]}>
                  <AreaTexto id={k} name={k} rows={7} defaultValue={texto(k)} />
                </Campo>
              ))}
            </div>
          </section>
        </div>
      )}
    </FormularioSimples>
  );
}
