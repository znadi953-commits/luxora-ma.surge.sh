/* Ready-made tools, one click away.
 *
 * The honest way to show what this page is: do not explain it, put a working tool in the account.
 * Each entry here is a real tool in the same format the agent writes — name, description, params,
 * code and a sample — and it goes through the same door (`/api/tools` → `makeTool`), so it is
 * tested and stored exactly like the agent's own. Nothing is special-cased.
 *
 * They are chosen for a Moroccan client demo: a quote with TVA, a shelf price, a payment split,
 * and an ICE checker for invoices. The numbers are the point.
 */

export type DemoTool = {
  name: string;
  label: string;
  description: string;
  params: Record<string, string>;
  code: string;
  sample: Record<string, unknown>;
  shows: string;
};

export const DEMO_TOOLS: DemoTool[] = [
  {
    name: "devis_ttc",
    label: "Devis with TVA",
    description: "Builds a quote from a price before tax: applies the discount, the TVA rate and the delivery, and returns the total in DH.",
    params: { ht: "price before tax in DH", tva: "TVA rate in % (Morocco: 20)", remise: "discount in %", livraison: "delivery in DH" },
    code: [
      "const ht = Number(args.ht);",
      "const tva = Number(args.tva || 20) / 100;",
      "const remise = Number(args.remise || 0) / 100;",
      "const livraison = Number(args.livraison || 0);",
      "const net = Math.round(ht * (1 - remise) * 100) / 100;",
      "const taxe = Math.round(net * tva * 100) / 100;",
      "const total = Math.round((net + taxe + livraison) * 100) / 100;",
      "return {",
      "  ht,",
      "  remise_dh: Math.round((ht - net) * 100) / 100,",
      "  net,",
      "  tva: taxe,",
      "  livraison,",
      "  total,",
      '  affichage: `${total.toFixed(2)} DH`,',
      "};",
    ].join("\n"),
    sample: { ht: 1200, tva: 20, remise: 10, livraison: 40 },
    shows: "1200 DH − 10 % + TVA 20 % + 40 DH livraison",
  },
  {
    name: "prix_rayon",
    label: "Shelf price",
    description: "Turns a cost into a shelf price for a shop: applies the discount ladder on the quantity bought, then rounds to the nearest 5 DH.",
    params: { prix: "unit price in DH", palier: "how many units the client takes" },
    code: [
      "const prix = Number(args.prix);",
      "const palier = Number(args.palier || 0);",
      "const remise = palier >= 100 ? 15 : palier >= 50 ? 10 : palier >= 20 ? 5 : 0;",
      "const apres = prix * (1 - remise / 100);",
      "const rayon = Math.round(apres / 5) * 5;",
      "return {",
      "  prix,",
      "  palier,",
      "  remise_pct: remise,",
      "  prix_calcule: Math.round(apres * 100) / 100,",
      "  prix_rayon: rayon,",
      '  affichage: `${rayon} DH` + (remise ? ` (−${remise} %)` : ""),',
      "};",
    ].join("\n"),
    sample: { prix: 87, palier: 60 },
    shows: "87 DH × 60 units",
  },
  {
    name: "paiement_3x",
    label: "Split a payment",
    description: "Splits a total into equal payments without losing a centime: the last one takes the remainder, and the sum always equals the total.",
    params: { total: "amount in DH", n: "how many payments" },
    code: [
      "const total = Number(args.total);",
      "const n = Math.max(1, Math.floor(Number(args.n || 3)));",
      "const base = Math.floor((total / n) * 100) / 100;",
      "const parts = Array.from({ length: n }, (_, i) =>",
      "  i === n - 1 ? Math.round((total - base * (n - 1)) * 100) / 100 : base,",
      ");",
      "const somme = Math.round(parts.reduce((a, b) => a + b, 0) * 100) / 100;",
      "return { total, n, parts, somme, ok: somme === Math.round(total * 100) / 100 };",
    ].join("\n"),
    sample: { total: 1000, n: 3 },
    shows: "1000 DH in 3",
  },
  {
    name: "check_ice",
    label: "Check an ICE",
    description: "Checks a Moroccan ICE from an invoice: exactly 15 digits, spaces and dashes ignored, and says what is wrong when it is wrong.",
    params: { ice: "the ICE as written on the paper" },
    code: [
      "const raw = String(args.ice || \"\").replace(/[\\s-]/g, \"\");",
      "const ok = /^\\d{15}$/.test(raw);",
      "const reason = ok",
      '  ? "ICE s7i7: 15 ra9m"',
      '  : raw.length !== 15',
      '    ? `khass ykon 15 ra9m, hada fih ${raw.length}`',
      '    : "il contient une lettre, il faut des chiffres";',
      "return { ice: raw, valide: ok, longueur: raw.length, message: reason };",
    ].join("\n"),
    sample: { ice: "00 1234 5670 00012" },
    shows: "an ICE copied from a paper",
  },
];
