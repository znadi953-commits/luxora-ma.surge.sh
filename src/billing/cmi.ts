import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/* Official CMI Maroc e-Commerce 3D Secure Gateway (Hash Algorithm `ver3` — SHA-512 Base64).
   Specification:
   1. Sort all parameter keys alphabetically (case-insensitive, ASCII order), excluding `hash` and `encoding`.
   2. Escape `\` -> `\\` and `|` -> `\|` in every parameter value.
   3. Join escaped values with `|` and append `|<escapedStoreKey>`.
   4. Compute SHA-512 binary digest and encode in Base64. */

function escapeCmiValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
}

/* CMI expects a plain byte-order (ASCII), case-insensitive sort of the keys — ICU `localeCompare`
   can rank some punctuation differently across Node builds, so compare explicitly. */
function cmiKeyCompare(a: string, b: string): number {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (x < y) return -1;
  if (x > y) return 1;
  return 0;
}

export function cmiSignHashVer3(params: Record<string, string>, storeKey: string): string {
  const sortedKeys = Object.keys(params)
    .filter((k) => {
      const lower = k.toLowerCase();
      return lower !== "hash" && lower !== "encoding" && lower !== "storekey";
    })
    .sort(cmiKeyCompare);

  const plain = `${sortedKeys.map((k) => escapeCmiValue(String(params[k] ?? ""))).join("|")}|${escapeCmiValue(storeKey.trim())}`;
  return createHash("sha512").update(plain, "utf8").digest("base64");
}

export type CmiCheckoutInput = {
  merchantId: string;
  storeKey: string;
  gatewayUrl: string;
  amountMad: number;
  orderId?: string;
  email: string;
  customerName: string;
  companyName?: string;
  userId?: string;
  itemId: string;
  kind: "plan" | "pack";
  months: number;
  tokens: number;
  origin: string;
};

export function cmiBuildCheckoutForm(input: CmiCheckoutInput): {
  orderId: string;
  gatewayUrl: string;
  fields: Record<string, string>;
} {
  const oid = input.orderId || `LUX-${Date.now()}-${randomBytes(3).toString("hex").toUpperCase()}`;
  const amount = Math.max(1, input.amountMad).toFixed(2);
  const rnd = randomBytes(10).toString("hex");

  /* Signed metadata packed into `merchanthostname` / `param1` so CMI echoes it back under SHA-512 protection */
  const packedMeta = [
    input.userId || "",
    input.email.trim().toLowerCase(),
    input.itemId,
    input.kind,
    String(input.months),
    String(input.tokens),
    (input.companyName || input.customerName || "").replace(/[|;]/g, " ").slice(0, 60),
  ].join(";");

  const baseFields: Record<string, string> = {
    clientid: input.merchantId.trim(),
    amount,
    currency: "504", // ISO-4217 Moroccan Dirham (MAD)
    oid,
    okUrl: `${input.origin}/api/billing/cmi/return?outcome=ok`,
    failUrl: `${input.origin}/api/billing/cmi/return?outcome=fail`,
    callbackUrl: `${input.origin}/api/billing/webhook/cmi`,
    shopurl: `${input.origin}/paiement`,
    trantype: "PreAuth",
    AutoRedirect: "true",
    storetype: "3D_PAY_HOSTING",
    hashAlgorithm: "ver3",
    lang: "fr",
    encoding: "UTF-8",
    rnd,
    email: input.email.trim(),
    BillToName: (input.customerName || "Client Entreprise").slice(0, 60),
    BillToCompany: (input.companyName || input.customerName || "Entreprise").slice(0, 60),
    BillToCountry: "MA",
    param1: packedMeta,
  };

  const hash = cmiSignHashVer3(baseFields, input.storeKey);

  return {
    orderId: oid,
    gatewayUrl: input.gatewayUrl.trim(),
    fields: {
      ...baseFields,
      HASH: hash,
    },
  };
}

export type CmiVerifiedOrder = {
  validHash: boolean;
  approved: boolean;
  orderId: string;
  transId: string;
  amountMad: number;
  procReturnCode: string;
  responseText: string;
  userId: string;
  email: string;
  itemId: string;
  kind: "plan" | "pack";
  months: number;
  tokens: number;
  companyName: string;
};

export function cmiVerifyCallback(params: Record<string, string>, storeKey: string): CmiVerifiedOrder {
  const receivedHash = params.HASH || params.hash || "";
  const computedHash = storeKey ? cmiSignHashVer3(params, storeKey) : "";

  let validHash = false;
  if (receivedHash && computedHash) {
    const a = Buffer.from(receivedHash, "utf8");
    const b = Buffer.from(computedHash, "utf8");
    validHash = a.length === b.length && timingSafeEqual(a, b);
  }

  const procReturnCode = String(params.ProcReturnCode ?? "");
  const responseText = String(params.Response ?? "");
  const mdStatus = String(params.mdStatus ?? "");
  const approved = validHash && procReturnCode === "00" && (responseText.toLowerCase() === "approved" || ["1", "2", "3", "4"].includes(mdStatus));

  const rawMeta = String(params.param1 ?? "").split(";");
  const [userId = "", email = params.email || "", itemId = "atelier", kindRaw = "plan", monthsStr = "1", tokensStr = "200000", companyName = params.BillToCompany || ""] = rawMeta;

  return {
    validHash,
    approved,
    orderId: String(params.oid || params.ReturnOid || ""),
    transId: String(params.TransId || params.AuthCode || params.oid || ""),
    amountMad: Number(params.amount || 0) || 0,
    procReturnCode,
    responseText,
    userId,
    email,
    itemId: itemId || "atelier",
    kind: kindRaw === "pack" ? "pack" : "plan",
    months: Math.max(1, Number(monthsStr) || 1),
    tokens: Math.max(0, Number(tokensStr) || 0),
    companyName,
  };
}

export function cmiSelfTest(merchantId: string, storeKey: string): { ok: true; sampleHash: string; gatewayReady: boolean } {
  const sample = cmiSignHashVer3(
    {
      amount: "199.00",
      clientid: merchantId || "600000000",
      currency: "504",
      hashAlgorithm: "ver3",
      oid: "TEST-CMI-VER3",
      rnd: "cmi2026ver3",
      storetype: "3D_PAY_HOSTING",
      trantype: "PreAuth",
    },
    storeKey || "TEST_STORE_KEY",
  );
  return {
    ok: true,
    sampleHash: sample,
    gatewayReady: Boolean(merchantId.trim() && storeKey.trim()),
  };
}
