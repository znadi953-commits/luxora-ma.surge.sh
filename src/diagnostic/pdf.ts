/* Un PDF, écrit à la main — pour une raison simple : le rapport doit sortir du site sans dépendre
 * d'un service tiers, d'un navigateur headless ou d'un paquet de 40 Mo. Ce fichier écrit les objets
 * PDF minimaux (catalogue, pages, deux polices standard, un flux de texte par page) et rien de plus.
 *
 * Ce qu'il sait faire : des titres, du texte, des puces, des blocs de code, des sauts de page.
 * Ce qu'il ne sait pas faire : l'arabe. Helvetica encodée en WinAnsi n'a pas ces glyphes, donc le PDF
 * est produit en français ou en anglais et la page le dit, au lieu de sortir des carrés.
 */

type Kind = "title" | "h2" | "body" | "bullet" | "code" | "rule";

export type PdfLine = { kind: Kind; text: string };

const W = 595.28;
const H = 841.89;
const M = 46;
const MAXW = W - M * 2;

const SIZE: Record<Kind, { size: number; lead: number; font: "F1" | "F2" | "F3"; gap: number }> = {
  title: { size: 19, lead: 24, font: "F2", gap: 10 },
  h2: { size: 12.5, lead: 17, font: "F2", gap: 12 },
  body: { size: 9.8, lead: 14, font: "F1", gap: 4 },
  bullet: { size: 9.8, lead: 13.5, font: "F1", gap: 2 },
  code: { size: 8.6, lead: 11.5, font: "F3", gap: 6 },
  rule: { size: 1, lead: 10, font: "F1", gap: 6 },
};

/** largeur approximative : suffisant pour couper proprement, et ça ne coûte rien */
function width(text: string, size: number, mono: boolean): number {
  return text.length * size * (mono ? 0.6 : 0.5);
}

function wrap(text: string, size: number, mono: boolean, max: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (width(next, size, mono) > max && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

/** WinAnsi vaut Latin-1 pour tout ce que le français demande ; le reste devient « ? ». */
function encode(text: string): string {
  let out = "";
  for (const char of text) {
    const code = char.codePointAt(0) ?? 63;
    if (char === "(" || char === ")" || char === "\\") out += `\\${char}`;
    else if (code >= 32 && code <= 255) out += char;
    else if (char === "\u2019") out += "'";
    else if (char === "\u2014" || char === "\u2013") out += "-";
    else if (char === "\u00a0") out += " ";
    else if (char === "\u2026") out += "...";
    else if (code < 32) out += " ";
    else out += "?";
  }
  return out;
}

function latin1(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i) & 0xff;
  return bytes;
}

export function buildPdf(lines: PdfLine[]): Uint8Array {
  /* ── pagination ─────────────────────────────────────────────────────── */
  const pages: string[] = [];
  let stream = "";
  let y = H - M - 26;

  const newPage = () => {
    if (stream) pages.push(stream);
    stream = "";
    y = H - M - 26;
  };

  for (const line of lines) {
    const spec = SIZE[line.kind];
    if (line.kind === "rule") {
      if (y < M + 30) newPage();
      stream += `0.8 w 0.72 0.72 0.72 RG ${M} ${y + 4} m ${W - M} ${y + 4} l S\n`;
      y -= spec.gap;
      continue;
    }
    const mono = spec.font === "F3";
    const chunks = wrap(line.text, spec.size, mono, MAXW - (line.kind === "bullet" ? 12 : 0));
    for (const chunk of chunks) {
      if (y < M + 24) newPage();
      const x = M + (line.kind === "bullet" ? 10 : 0);
      const grey = line.kind === "code" ? "0.18 0.18 0.18 rg" : "0 0 0 rg";
      stream += `${grey} BT /${spec.font} ${spec.size} Tf 1 0 0 1 ${x} ${y} Tm (${encode(chunk)}) Tj ET\n`;
      y -= spec.lead;
    }
    y -= spec.gap;
  }
  pages.push(stream);

  /* ── les objets ─────────────────────────────────────────────────────── */
  const objects: string[] = [];
  const kids = pages.map((_, index) => `${5 + index * 2} 0 R`).join(" ");
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  objects[5 + pages.length * 2] = "<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>";

  pages.forEach((content, index) => {
    const pageId = 5 + index * 2;
    const contentId = pageId + 1;
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W.toFixed(2)} ${H.toFixed(2)}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 ${5 + pages.length * 2} 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${latin1(content).length} >>\nstream\n${content}endstream`;
  });

  /* ── assemblage + table des références ──────────────────────────────── */
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let id = 1; id < objects.length + 1; id += 1) {
    const object = objects[id];
    if (!object) continue;
    offsets[id] = body.length;
    body += `${id} 0 obj\n${object}\nendobj\n`;
  }
  const startxref = body.length;
  const count = objects.length;
  body += `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let id = 1; id < count; id += 1) {
    body += `${String(offsets[id] ?? 0).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${startxref}\n%%EOF\n`;

  return latin1(body);
}
