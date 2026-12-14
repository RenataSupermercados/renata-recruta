import "server-only";

export type ResultadoExtracao = { ok: true; texto: string } | { ok: false; motivo: string };

const LIMITE_CARACTERES = 60_000;

/** Lê o texto de um currículo PDF ou DOCX. PDF escaneado (só imagem) volta sem texto. */
export async function extrairTextoCurriculo(bytes: Uint8Array, mime: string): Promise<ResultadoExtracao> {
  try {
    let texto = "";
    if (mime === "application/pdf") {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      texto = (await extractText(pdf, { mergePages: true })).text;
    } else if (mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
      const mammoth = await import("mammoth");
      texto = (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
    } else {
      return { ok: false, motivo: "Tipo de arquivo não suportado." };
    }
    texto = limparTexto(texto);
    if (texto.replace(/\s/g, "").length < 40) {
      return { ok: false, motivo: "O arquivo não tem texto legível (provavelmente é uma foto ou digitalização)." };
    }
    return { ok: true, texto: texto.slice(0, LIMITE_CARACTERES) };
  } catch (e) {
    console.error(JSON.stringify({ nivel: "erro", evento: "extracao_curriculo_falhou", erro: e instanceof Error ? e.message : String(e) }));
    return { ok: false, motivo: "Não foi possível ler o arquivo (pode estar corrompido ou protegido por senha)." };
  }
}

export function limparTexto(t: string): string {
  return t
    .replace(/\u0000/g, "")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
