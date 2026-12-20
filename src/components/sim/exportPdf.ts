import { WORLD_H, WORLD_W } from "@/sim/model";

/** Nome de arquivo seguro: sem caracteres proibidos e sempre terminando em .pdf. */
export function pdfFileName(name: string): string {
  const clean = name
    .replace(/\.pdf$/i, "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return `${clean || "projeto-eletrico"}.pdf`;
}

/** Transforma o desenho do cômodo (SVG na tela) em uma imagem, sempre mostrando o cômodo inteiro. */
async function roomImage(svg: SVGSVGElement): Promise<string> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(WORLD_W));
  clone.setAttribute("height", String(WORLD_H));
  clone.setAttribute("viewBox", `0 0 ${WORLD_W} ${WORLD_H}`);
  clone.removeAttribute("class");
  clone.setAttribute("style", "font-family: Arial, Helvetica, sans-serif");
  // O zoom e a posição da tela não valem para a imagem salva.
  for (const child of Array.from(clone.children)) {
    if (child.tagName.toLowerCase() === "g") child.removeAttribute("transform");
  }
  // A imagem não carrega as folhas de estilo da página: o tracejado da corrente vai direto no traço.
  clone.querySelectorAll(".wire-flow").forEach((el) => el.setAttribute("stroke-dasharray", "7 21"));
  const xml = new XMLSerializer().serializeToString(clone).replace(/var\(--font-mono\)/g, "monospace");

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Não foi possível gerar a imagem do projeto."));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  });
  const canvas = document.createElement("canvas");
  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível gerar a imagem do projeto.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.drawImage(img, 0, 0, WORLD_W, WORLD_H);
  return canvas.toDataURL("image/jpeg", 0.92);
}

export interface PdfInfo {
  /** Nome do projeto: vira o nome do arquivo e aparece no rodapé. */
  project: string;
  /** Nome de quem fez, no rodapé. */
  author: string;
  /** Ex.: "Rede 127 V / 220 V · 60 Hz". */
  network: string;
}

export async function saveProjectPdf(svg: SVGSVGElement, info: PdfInfo): Promise<string> {
  const [{ jsPDF }, image] = await Promise.all([import("jspdf"), roomImage(svg)]);
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const file = pdfFileName(info.project);
  const title = file.replace(/\.pdf$/, "");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(30, 30, 30);
  doc.text("Simulador de Instalações Elétricas", margin, margin + 5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(90, 90, 90);
  doc.text(info.network, pageW - margin, margin + 5, { align: "right" });

  const top = margin + 10;
  const footerH = 14;
  const maxW = pageW - margin * 2;
  const maxH = pageH - top - footerH - margin;
  const k = Math.min(maxW / WORLD_W, maxH / WORLD_H);
  const w = WORLD_W * k;
  const h = WORLD_H * k;
  const x = (pageW - w) / 2;
  doc.addImage(image, "JPEG", x, top, w, h);
  doc.setDrawColor(120, 120, 120);
  doc.setLineWidth(0.3);
  doc.rect(x, top, w, h);

  // Rodapé
  const lineY = pageH - margin - footerH + 3;
  doc.line(margin, lineY, pageW - margin, lineY);
  doc.setTextColor(30, 30, 30);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text(`Projeto: ${title}`, margin, lineY + 6, { maxWidth: maxW * 0.6 });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  const author = info.author.trim();
  if (author) doc.text(`Nome: ${author}`, margin, lineY + 11.5, { maxWidth: maxW * 0.6 });
  doc.setTextColor(90, 90, 90);
  doc.setFontSize(10);
  doc.text(new Date().toLocaleDateString("pt-BR"), pageW - margin, lineY + 6, { align: "right" });
  doc.text(file, pageW - margin, lineY + 11.5, { align: "right" });

  doc.save(file);
  return file;
}
