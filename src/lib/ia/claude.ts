import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { INSTRUCOES_SISTEMA, montarPedido } from "./prompt";
import { ErroIA, respostaAnaliseSchema, type EntradaAnalise, type ProvedorIA, type RespostaAnalise } from "./tipos";

/** Adaptador da IA da Anthropic (Claude). Chave em ANTHROPIC_API_KEY; modelo em IA_MODELO. */
export class ProvedorClaude implements ProvedorIA {
  nome = "anthropic";
  modelo: string;
  private cliente: Anthropic;

  constructor(apiKey: string, modelo?: string) {
    this.modelo = modelo || "claude-opus-5-5";
    this.cliente = new Anthropic({ apiKey, timeout: 120_000, maxRetries: 2 });
  }

  async analisar(entrada: EntradaAnalise): Promise<RespostaAnalise> {
    const conteudo: Anthropic.Beta.BetaContentBlockParam[] = [];
    if (!entrada.curriculoTexto && entrada.curriculoPdfBase64) {
      conteudo.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: entrada.curriculoPdfBase64 } });
    }
    conteudo.push({ type: "text", text: montarPedido(entrada) });

    let resposta;
    try {
      resposta = await this.cliente.beta.messages.parse({
        model: this.modelo,
        max_tokens: 8000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: betaZodOutputFormat(respostaAnaliseSchema) },
        system: INSTRUCOES_SISTEMA,
        messages: [{ role: "user", content: conteudo }],
      });
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new ErroIA("A chave da IA é inválida. Confira ANTHROPIC_API_KEY na hospedagem.");
      if (e instanceof Anthropic.RateLimitError) throw new ErroIA("Limite de uso da IA atingido. Tente de novo em alguns minutos.");
      if (e instanceof Anthropic.APIError) throw new ErroIA(`A IA respondeu com erro (${e.status ?? "sem código"}). Tente de novo.`);
      throw new ErroIA("Não foi possível falar com a IA agora. Tente de novo.");
    }
    if (resposta.stop_reason === "refusal") throw new ErroIA("A IA não analisou este currículo. Faça a leitura manual.");
    if (resposta.stop_reason === "max_tokens" || !resposta.parsed_output) throw new ErroIA("A resposta da IA veio incompleta. Tente de novo.");
    return resposta.parsed_output;
  }
}
