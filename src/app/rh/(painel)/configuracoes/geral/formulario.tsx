"use client";

import { CaixaSelecao, Campo, Entrada } from "@/components/ui/campos";
import { FormularioSimples } from "@/components/rh/formulario-simples";
import { salvarConfiguracoes } from "../acoes-gerais";

type Cfg = Record<string, { valor: unknown; descricao: string }>;

export function FormularioConfiguracoes({ cfg }: { cfg: Cfg }) {
  const v = (k: string) => String(cfg[k]?.valor ?? "");
  const d = (k: string) => cfg[k]?.descricao;
  return (
    <FormularioSimples acao={salvarConfiguracoes} rotuloEnviar="Salvar configurações">
      {() => (
        <div className="space-y-8">
          <section className="space-y-4">
            <h2 className="font-semibold text-marinho-950">Segurança</h2>
            <CaixaSelecao name="seguranca.mfa_obrigatorio" defaultChecked={cfg["seguranca.mfa_obrigatorio"]?.valor !== false} rotulo={d("seguranca.mfa_obrigatorio")} />
          </section>
          <section className="grid gap-4 md:grid-cols-2">
            <h2 className="font-semibold text-marinho-950 md:col-span-2">Currículos</h2>
            <Campo rotulo="Tamanho máximo do arquivo (MB)" nome="arquivos.tamanho_maximo_mb" ajuda="Entre 1 e 5 MB (limite do armazenamento).">
              <Entrada id="arquivos.tamanho_maximo_mb" name="arquivos.tamanho_maximo_mb" type="number" min={1} max={5} defaultValue={v("arquivos.tamanho_maximo_mb")} />
            </Campo>
            <Campo rotulo="Validade do link de acompanhamento (dias)" nome="candidatura.dias_link_acompanhamento">
              <Entrada id="candidatura.dias_link_acompanhamento" name="candidatura.dias_link_acompanhamento" type="number" min={30} max={730} defaultValue={v("candidatura.dias_link_acompanhamento")} />
            </Campo>
          </section>
          <section className="grid gap-4 md:grid-cols-2">
            <h2 className="font-semibold text-marinho-950 md:col-span-2">Privacidade e retenção (LGPD)</h2>
            <Campo rotulo="Retenção após encerrar a candidatura (meses)" nome="lgpd.retencao_meses_candidatura" ajuda={d("lgpd.retencao_meses_candidatura")}>
              <Entrada id="lgpd.retencao_meses_candidatura" name="lgpd.retencao_meses_candidatura" type="number" min={1} max={120} defaultValue={v("lgpd.retencao_meses_candidatura")} />
            </Campo>
            <Campo rotulo="Retenção no banco de talentos (meses)" nome="lgpd.retencao_meses_banco_talentos" ajuda={d("lgpd.retencao_meses_banco_talentos")}>
              <Entrada id="lgpd.retencao_meses_banco_talentos" name="lgpd.retencao_meses_banco_talentos" type="number" min={1} max={120} defaultValue={v("lgpd.retencao_meses_banco_talentos")} />
            </Campo>
            <Campo rotulo="Contato do encarregado de dados (DPO)" nome="lgpd.contato_encarregado" ajuda="Exibido no aviso de privacidade.">
              <Entrada id="lgpd.contato_encarregado" name="lgpd.contato_encarregado" defaultValue={v("lgpd.contato_encarregado")} />
            </Campo>
            <Campo rotulo="Versão do aviso de privacidade" nome="lgpd.aviso_versao" ajuda="Altere ao mudar o texto; cada candidatura registra a versão aceita.">
              <Entrada id="lgpd.aviso_versao" name="lgpd.aviso_versao" defaultValue={v("lgpd.aviso_versao")} />
            </Campo>
            <CaixaSelecao className="md:col-span-2" name="lgpd.aviso_validado_juridico" defaultChecked={cfg["lgpd.aviso_validado_juridico"]?.valor === true} rotulo={d("lgpd.aviso_validado_juridico")} />
          </section>
        </div>
      )}
    </FormularioSimples>
  );
}
