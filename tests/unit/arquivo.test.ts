import { describe, expect, it } from "vitest";
import { validarCurriculo } from "@/lib/arquivo";

const MB = 1024 * 1024;
const bytes = (s: string) => new Uint8Array(Buffer.from(s, "latin1"));
const pdf = bytes("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
const docx = bytes("PK\u0003\u0004....[Content_Types].xml....word/document.xml....");

describe("validarCurriculo", () => {
  it("aceita PDF real", () => expect(validarCurriculo(pdf, "cv.pdf", 5 * MB)).toMatchObject({ ok: true, extensao: "pdf" }));
  it("aceita DOCX real", () => expect(validarCurriculo(docx, "cv.docx", 5 * MB)).toMatchObject({ ok: true, extensao: "docx" }));
  it("recusa extensão trocada", () => expect(validarCurriculo(pdf, "cv.docx", 5 * MB).ok).toBe(false));
  it("recusa executável renomeado", () => expect(validarCurriculo(bytes("MZ\x90\x00..."), "cv.pdf", 5 * MB).ok).toBe(false));
  it("recusa PDF com JavaScript", () => expect(validarCurriculo(bytes("%PDF-1.7 /OpenAction << /S /JavaScript /JS (app.alert(1)) >>"), "cv.pdf", 5 * MB).ok).toBe(false));
  it("recusa DOCX com macro", () => expect(validarCurriculo(bytes("PK\u0003\u0004[Content_Types].xml word/document.xml word/vbaProject.bin"), "cv.docx", 5 * MB).ok).toBe(false));
  it("recusa ZIP que não é Word", () => expect(validarCurriculo(bytes("PK\u0003\u0004qualquer.txt"), "cv.docx", 5 * MB).ok).toBe(false));
  it("recusa arquivo acima do limite", () => expect(validarCurriculo(new Uint8Array(6 * MB).fill(37), "cv.pdf", 5 * MB).ok).toBe(false));
  it("recusa arquivo vazio", () => expect(validarCurriculo(new Uint8Array(0), "cv.pdf", 5 * MB).ok).toBe(false));
});
