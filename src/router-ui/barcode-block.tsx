"use client";

import { useMemo, useState } from "react";
import { barcodeSvg } from "./barcode";

/* Bloc ```barcode du chat : la première ligne est la valeur (PRODUCT-101,
   HELLO123…), les lignes « clé: valeur » optionnelles règlent height / width /
   displayValue. Les barres sont calculées par barcode.ts (CODE128-B +
   checksum) — jamais dessinées par le modèle. Téléchargement SVG et PNG. */
export function BarcodeBlock({ code, closed }: { code: string; closed: boolean }) {
  const [note, setNote] = useState("");
  const parsed = useMemo(() => {
    const lines = code.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const value = lines.find((l) => !/^[a-z]+\s*:/i.test(l)) ?? "";
    const opt = (name: string) => lines.find((l) => new RegExp(`^${name}\\s*:`, "i").test(l))?.replace(/^[^:]*:\s*/i, "");
    const height = Number(opt("height")) || undefined;
    const moduleWidth = Number(opt("width")) || undefined;
    const displayValue = opt("displayValue") !== "false";
    return { value, svg: value ? barcodeSvg(value, { height, moduleWidth, displayValue }) : null };
  }, [code]);

  if (!closed && !parsed.value) return <p className="rt-faint">🏷️ Barcode en préparation…</p>;
  if (!parsed.svg) {
    return (
      <div className="rt-barcode rt-barcode--error">
        <b>🏷️ Barcode impossible</b>
        <p>La valeur « {parsed.value || "—"} » contient des caractères hors ASCII imprimable (CODE128-B : lettres, chiffres et signes courants). Reformule la valeur, ex. PRODUCT-101.</p>
      </div>
    );
  }

  const download = (kind: "svg" | "png") => {
    if (kind === "svg") {
      const url = URL.createObjectURL(new Blob([parsed.svg!], { type: "image/svg+xml" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: `barcode-${parsed.value}.svg` });
      a.click(); URL.revokeObjectURL(url);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width * 3; canvas.height = img.height * 3;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = Object.assign(document.createElement("a"), { href: url, download: `barcode-${parsed.value}.png` });
        a.click(); URL.revokeObjectURL(url);
      }, "image/png");
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(parsed.svg!);
  };

  return (
    <div className="rt-barcode">
      <div className="rt-barcode-head">
        <b>🏷️ Barcode CODE128</b>
        <span className="rt-faint">{parsed.value}</span>
        <span className="rt-preview-spacer" />
        <button type="button" className="rt-btn rt-btn--sm" onClick={() => download("svg")}>⬇ SVG</button>
        <button type="button" className="rt-btn rt-btn--sm" onClick={() => download("png")}>⬇ PNG</button>
        <button type="button" className="rt-btn rt-btn--sm" onClick={() => {
          navigator.clipboard?.writeText(parsed.value).then(() => setNote("Valeur copiée ✔")).catch(() => undefined);
        }}>Copier la valeur</button>
      </div>
      <div className="rt-barcode-body" dangerouslySetInnerHTML={{ __html: parsed.svg }} />
      <p className="rt-faint">Barres calculées par l'application (CODE128-B, checksum inclus) — prêtes à imprimer ou à coller sur une étiquette produit. {note}</p>
    </div>
  );
}
