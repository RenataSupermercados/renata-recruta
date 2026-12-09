export const MIME_PDF = "application/pdf";
export const MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export type ResultadoArquivo =
  | { ok: true; mime: typeof MIME_PDF | typeof MIME_DOCX; extensao: "pdf" | "docx" }
  | { ok: false; motivo: string };

function contem(buf: Uint8Array, texto: string): boolean {
  return Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength).includes(Buffer.from(texto, "latin1"));
}

/**
 * Valida o currículo pelo conteúdo real (assinatura binária), não pela extensão informada.
 * Aceita somente PDF e DOCX; recusa DOCX com macros e PDF com conteúdo ativo.
 * A verificação antivírus (ClamAV) acontece depois, de forma assíncrona, antes da leitura pela IA.
 */
export function validarCurriculo(buf: Uint8Array, nomeArquivo: string, tamanhoMaximoBytes: number): ResultadoArquivo {
  if (buf.byteLength === 0) return { ok: false, motivo: "O arquivo está vazio." };
  if (buf.byteLength > tamanhoMaximoBytes) {
    const mb = Math.round(tamanhoMaximoBytes / 1024 / 1024);
    return { ok: false, motivo: `O arquivo ultrapassa o limite de ${mb} MB.` };
  }
  const ext = nomeArquivo.toLowerCase().split(".").pop();
  const cabecalho = Buffer.from(buf.subarray(0, 8)).toString("latin1");

  if (cabecalho.startsWith("%PDF-")) {
    if (ext !== "pdf") return { ok: false, motivo: "A extensão do arquivo não corresponde ao conteúdo (PDF)." };
    for (const marcador of ["/JavaScript", "/JS ", "/JS(", "/Launch", "/EmbeddedFile", "/RichMedia"]) {
      if (contem(buf, marcador)) {
        return { ok: false, motivo: "O PDF contém conteúdo ativo não permitido. Gere o PDF novamente ou envie em DOCX." };
      }
    }
    return { ok: true, mime: MIME_PDF, extensao: "pdf" };
  }

  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    if (ext !== "docx") return { ok: false, motivo: "Envie o currículo em PDF ou DOCX." };
    if (!contem(buf, "word/document.xml") || !contem(buf, "[Content_Types].xml")) {
      return { ok: false, motivo: "O arquivo DOCX está corrompido ou não é um documento do Word." };
    }
    if (contem(buf, "vbaProject.bin") || contem(buf, "macroEnabled")) {
      return { ok: false, motivo: "Documentos com macros não são aceitos." };
    }
    return { ok: true, mime: MIME_DOCX, extensao: "docx" };
  }

  return { ok: false, motivo: "Formato não aceito. Envie o currículo em PDF ou DOCX." };
}
