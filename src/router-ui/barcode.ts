/* Barcode CODE128 (sous-ensemble B) — encodage déterministe, zéro dépendance.
   Le modèle ne calcule JAMAIS les barres lui-même : il écrit un bloc ```barcode
   (ou colle zinBarcode() dans un site) et ce code-ci produit des barres
   valides, checksum compris. Table des largeurs CODE128 (valeurs 0..106),
   vérifiée contre la bibliothèque de référence python-barcode (voir le test
   hors-ligne : motifs comparés barre par barre sur plusieurs chaînes). */

export const CODE128_PATTERNS: string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

const START_B = 104;
const STOP = 106;

/** Codes CODE128-B (start, données, checksum, stop) ou null si caractère hors ASCII 32..126. */
export function code128Codes(text: string): number[] | null {
  if (!text) return null;
  const values: number[] = [];
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code > 126) return null;
    values.push(code - 32);
  }
  let sum = START_B;
  values.forEach((v, i) => { sum += (i + 1) * v; });
  return [START_B, ...values, sum % 103, STOP];
}

/** Motif binaire complet (1 = barre) zones de silence incluses, ou null si invalide. */
export function code128Modules(text: string, quiet = 10): string | null {
  const codes = code128Codes(text);
  if (!codes) return null;
  let bits = "0".repeat(quiet);
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    let bar = true;
    for (const digit of pattern) {
      bits += (bar ? "1" : "0").repeat(Number(digit));
      bar = !bar;
    }
  }
  return bits + "0".repeat(quiet);
}

const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** SVG autonome du barcode (fond blanc, texte lisible en dessous). */
export function barcodeSvg(text: string, opts: { moduleWidth?: number; height?: number; displayValue?: boolean } = {}): string | null {
  const bits = code128Modules(text);
  if (!bits) return null;
  const mw = opts.moduleWidth ?? 2;
  const barHeight = opts.height ?? 64;
  const showText = opts.displayValue !== false;
  const width = bits.length * mw;
  const height = barHeight + (showText ? 22 : 6);
  let rects = "";
  let run = 0;
  for (let i = 0; i <= bits.length; i++) {
    if (bits[i] === "1") run++;
    else if (run) { rects += `<rect x="${(i - run) * mw}" y="4" width="${run * mw}" height="${barHeight}" fill="#000"/>`; run = 0; }
  }
  const label = showText ? `<text x="${width / 2}" y="${barHeight + 18}" font-family="ui-monospace,Menlo,Consolas,monospace" font-size="15" text-anchor="middle" fill="#000">${escapeXml(text)}</text>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Barcode ${escapeXml(text)}"><rect width="${width}" height="${height}" fill="#fff"/>${rects}${label}</svg>`;
}

/** Fonction vanilla JS à coller TELLE QUELLE dans un site généré (aucun CDN,
    marche hors-ligne) : zinBarcode(element, "PRODUCT-101") dessine le SVG
    CODE128 dans l'élément. Même table vérifiée que ci-dessus. */
export const BARCODE_JS_SNIPPET = `function zinBarcode(el, value, opts) {
  var P = "${CODE128_PATTERNS.join(",")}".split(",");
  var codes = [104], sum = 104, i, c;
  for (i = 0; i < value.length; i++) { c = value.charCodeAt(i); if (c < 32 || c > 126) { el.textContent = "Barcode: caractères non supportés"; return; } codes.push(c - 32); sum += (i + 1) * (c - 32); }
  codes.push(sum % 103, 106);
  var bits = "0000000000";
  codes.forEach(function (code) { var p = P[code], bar = true; for (var j = 0; j < p.length; j++) { var n = +p[j]; for (var k = 0; k < n; k++) bits += bar ? "1" : "0"; bar = !bar; } });
  bits += "0000000000";
  var mw = (opts && opts.moduleWidth) || 2, h = (opts && opts.height) || 64, W = bits.length * mw, show = !opts || opts.displayValue !== false;
  var rects = "", run = 0;
  for (i = 0; i <= bits.length; i++) { if (bits[i] === "1") run++; else if (run) { rects += '<rect x="' + (i - run) * mw + '" y="4" width="' + run * mw + '" height="' + h + '" fill="#000"/>'; run = 0; } }
  el.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + (h + (show ? 22 : 6)) + '" viewBox="0 0 ' + W + " " + (h + (show ? 22 : 6)) + '"><rect width="' + W + '" height="' + (h + (show ? 22 : 6)) + '" fill="#fff"/>' + rects + (show ? '<text x="' + W / 2 + '" y="' + (h + 18) + '" font-family="monospace" font-size="15" text-anchor="middle">' + value.replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</text>" : "") + "</svg>";
}`;
