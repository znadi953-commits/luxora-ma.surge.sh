/* M8 — Emplacement provider vidéo PAYANT (HiDream-O / HiHarness).
   État honnête : NON branché. Il le sera quand le propriétaire ouvrira son
   compte HiHarness et posera HIDREAM_API_KEY. Tant que la clé est absente,
   la chaîne vidéo gratuite (LTX/Wan/CogVideoX/LTX-2 sur ZeroGPU) reste la
   seule source, et ce module ne fait que calculer la marge cible.
   Porte M8 : marge brute >= 40 % sur le prix de revente, sinon on ne vend pas. */

export type PaidVideoConfig = {
  provider: "hidream-o";
  configured: boolean;
  missing: string[];
};

export function paidVideoReadiness(env: NodeJS.ProcessEnv = process.env): PaidVideoConfig {
  const configured = Boolean(env.HIDREAM_API_KEY);
  return { provider: "hidream-o", configured, missing: configured ? [] : ["Compte HiHarness du propriétaire", "HIDREAM_API_KEY dans Vercel", "Prix fournisseur confirmé en compte (estimation publique ~5,80 $/min, à vérifier)"] };
}

/** Marge sur un clip revendu : prix client MAD vs coût fournisseur estimé USD. */
export function clipMargin(opts: { priceMad: number; seconds: number; usdPerMinute: number; madPerUsd: number }) {
  const costMad = (opts.seconds / 60) * opts.usdPerMinute * opts.madPerUsd;
  const margin = opts.priceMad > 0 ? (opts.priceMad - costMad) / opts.priceMad : 0;
  return {
    costMad: Math.round(costMad * 100) / 100,
    marginPct: Math.round(margin * 1000) / 10,
    viable: margin >= 0.4,
    note: "Estimation : le prix fournisseur doit être confirmé dans le compte HiHarness avant toute vente (M8).",
  };
}
