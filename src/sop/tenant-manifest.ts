/**
 * src/sop/tenant-manifest.ts
 * Tier 1 Pattern (Sierra + Decagon): Multi-Tenant Operating Procedures (AOPs).
 * Extends Salma & Yassine's strict catalog/refusal philosophy from Luxora itself
 * to EVERY SMB client using Lead Catcher or WhatsApp Receptionist.
 *
 * Rules enforced deterministically in code (not left to LLM guesswork):
 *   1. Prices are quoted ONLY from the tenant's verified catalog items.
 *   2. Discount/promo requests outside listed offers immediately trigger ESCALADE.
 *   3. Explicit tenant `refuses[]` boundaries are matched and cited verbatim.
 */

export interface TenantOfferItem {
  id: string;
  name: string;
  keywords: string[];
  priceMad: number;
  deliveryDays?: number;
  includes: string[];
  excludes: string[];
}

export interface TenantSOPManifest {
  tenantId: string;
  businessName: string;
  escalationContact: string;
  allowUnlistedDiscounts: boolean;
  offers: TenantOfferItem[];
  refuses: string[];
}

export type SOPDecision =
  | {
      action: "ANSWER_FROM_CATALOG";
      matchedOffer: TenantOfferItem;
      verifiedPriceText: string;
    }
  | {
      action: "CITE_REFUSAL";
      refusalRule: string;
    }
  | {
      action: "ESCALATE_TO_HUMAN";
      reason: "UNLISTED_PROMO_OR_BARGAINING" | "OFF_CATALOG_PRICE_QUERY";
      escalationContact: string;
    }
  | {
      action: "PROCEED_GENERAL_QUALIFICATION";
    };

const DISCOUNT_PATTERNS = [
  /(?:^|[^\p{L}\p{N}])(promo|remise|réduction|reduction|discount|solde|na9es|n9es|takhfid|تخفيض|برومو|نقص)(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|\s)b\s*\d+\s*(\$|dh|mad|درهم)/iu, // bargaining e.g. "bghitha b 300 dh"
];

const PRICE_QUERY_PATTERNS = [
  /(?:^|[^\p{L}\p{N}])(prix|price|tarif|combien|bch7al|bchhal|ch7al|taman|ثمن|بشحال|شحال)(?=$|[^\p{L}\p{N}])/iu,
];

export function evaluateTenantSOP(
  manifest: TenantSOPManifest,
  inboundMessage: string
): SOPDecision {
  const normalized = inboundMessage.toLowerCase().normalize("NFKC").trim();

  // 1. Check explicit refusal boundaries first (Yassine pattern — full Unicode support for AR/Darija/FR)
  for (const rule of manifest.refuses) {
    const tokens = rule
      .toLowerCase()
      .normalize("NFKC")
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 5);
    if (tokens.some((tok) => normalized.includes(tok))) {
      return {
        action: "CITE_REFUSAL",
        refusalRule: rule,
      };
    }
  }

  // 2. Block bargain / unlisted promo invention (Lead Catcher strict rule)
  if (!manifest.allowUnlistedDiscounts && DISCOUNT_PATTERNS.some((rx) => rx.test(inboundMessage))) {
    return {
      action: "ESCALATE_TO_HUMAN",
      reason: "UNLISTED_PROMO_OR_BARGAINING",
      escalationContact: manifest.escalationContact,
    };
  }

  // 3. Match against verified catalog items (Salma pattern)
  const matchedOffer = manifest.offers.find((offer) =>
    offer.keywords.some((kw) => normalized.includes(kw.toLowerCase()))
  );

  if (matchedOffer) {
    const daysNote =
      matchedOffer.deliveryDays !== undefined ? ` · الأجل: ${matchedOffer.deliveryDays} أيام` : "";
    return {
      action: "ANSWER_FROM_CATALOG",
      matchedOffer,
      verifiedPriceText: `${matchedOffer.name}: ${matchedOffer.priceMad} MAD${daysNote}`,
    };
  }

  // 4. If asking for a price of something not in the catalog, NEVER invent — escalate!
  if (PRICE_QUERY_PATTERNS.some((rx) => rx.test(inboundMessage))) {
    return {
      action: "ESCALATE_TO_HUMAN",
      reason: "OFF_CATALOG_PRICE_QUERY",
      escalationContact: manifest.escalationContact,
    };
  }

  return { action: "PROCEED_GENERAL_QUALIFICATION" };
}
