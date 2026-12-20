import { describe, expect, it } from "vitest";
import { pdfFileName } from "@/components/sim/exportPdf";

describe("nome do arquivo PDF", () => {
  it("usa o nome digitado e termina em .pdf", () => {
    expect(pdfFileName("Sala do João")).toBe("Sala do João.pdf");
    expect(pdfFileName("quarto.PDF")).toBe("quarto.pdf");
  });
  it("tira caracteres que não podem estar em nome de arquivo", () => {
    expect(pdfFileName('casa/1: "teste"?')).toBe("casa 1 teste.pdf");
  });
  it("usa um nome padrão quando fica vazio", () => {
    expect(pdfFileName("   ")).toBe("projeto-eletrico.pdf");
  });
});
