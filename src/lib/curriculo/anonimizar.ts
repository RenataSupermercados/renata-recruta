/**
 * Minimização de dados (LGPD, art. 6º, III): antes de enviar o texto do currículo à IA,
 * retira contato, documentos, endereço eletrônico e o nome do candidato.
 * A IA não precisa desses dados para comparar experiência e requisitos.
 */
export function anonimizarCurriculo(texto: string, nomeCompleto?: string | null): string {
  let t = texto
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[e-mail]")
    .replace(/https?:\/\/\S+|www\.\S+/gi, "[link]")
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[CPF]")
    .replace(/\b\d{2}\.?\d{3}\.?\d{3}-?[\dxX]\b/g, "[documento]")
    .replace(/\b\d{5}-?\d{3}\b/g, "[CEP]")
    .replace(/(\+?55\s?)?\(?\b\d{2}\)?\s?9?\s?\d{4}[\s.-]?\d{4}\b/g, "[telefone]");
  for (const parte of partesDoNome(nomeCompleto)) {
    t = t.replace(new RegExp(`\\b${escapar(parte)}\\b`, "gi"), "[nome]");
  }
  return t.replace(/(\[nome\]\s*){2,}/g, "[nome] ");
}

function partesDoNome(nome?: string | null): string[] {
  const ignorar = new Set(["da", "de", "do", "das", "dos", "e"]);
  return (nome ?? "")
    .split(/\s+/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 3 && !ignorar.has(p.toLowerCase()));
}

function escapar(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
