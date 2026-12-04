import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

import { DEFAULT_PRICING, normalizePricing, type Pricing } from "@/billing/catalog";

import { one, query, t } from ".";

/* Admin settings kept in the database: prices/plans (plain) and the payment provider keys
   (encrypted with AES-256-GCM, key derived from AUTH_SECRET). Cached for a few seconds per
   server instance. */

function cipherKey(): Buffer {
  const secret = process.env.AUTH_SECRET?.trim() || process.env.ROUTER_SECRET?.trim() || "";
  if (!secret) throw new Error("AUTH_SECRET is not set.");
  return createHash("sha256").update(`zin-settings:${secret}`).digest();
}

function seal(value: unknown): { sealed: string } {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cipherKey(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return { sealed: Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64") };
}

function unseal<T>(stored: unknown): T | null {
  if (!stored || typeof stored !== "object" || typeof (stored as { sealed?: unknown }).sealed !== "string") return null;
  try {
    const raw = Buffer.from((stored as { sealed: string }).sealed, "base64");
    const decipher = createDecipheriv("aes-256-gcm", cipherKey(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8")) as T;
  } catch {
    return null;
  }
}

const cache = new Map<string, { at: number; value: unknown }>();
const TTL = 15_000;

async function readSetting(key: string): Promise<unknown> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const row = await one<{ value: unknown }>(`select value from ${t("settings")} where key = $1`, [key]);
  cache.set(key, { at: Date.now(), value: row?.value ?? null });
  return row?.value ?? null;
}

async function writeSetting(key: string, value: unknown): Promise<void> {
  await query(
    `insert into ${t("settings")} (key, value, updated_at) values ($1, $2::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [key, JSON.stringify(value)],
  );
  cache.delete(key);
}

/* ----- Prices ----- */

export async function getPricing(): Promise<Pricing> {
  try {
    return normalizePricing(await readSetting("pricing"));
  } catch {
    return DEFAULT_PRICING;
  }
}

export async function savePricing(pricing: unknown): Promise<Pricing> {
  const clean = normalizePricing(pricing);
  await writeSetting("pricing", clean);
  return clean;
}

/* ----- Payment providers ----- */

export type BillingProviderId = "stripe" | "cmi" | "lemonsqueezy" | "paddle";

export type StripeBillingConfig = {
  secretKey: string;
  publishableKey: string;
  webhookSecret: string;
  currency: "mad" | "eur" | "usd";
  liveMode: boolean;
};

export type CmiBillingConfig = {
  merchantId: string;
  storeKey: string;
  gatewayUrl: string;
  shopUrl: string;
  liveMode: boolean;
};

export type BillingConfig = {
  active: BillingProviderId | "both" | "none";
  stripe: StripeBillingConfig;
  cmi: CmiBillingConfig;
  lemonsqueezy: {
    apiKey: string;
    storeId: string;
    webhookSecret: string;
    /** Product variant id for each pack/plan id (e.g. { tokens_7000: "123", pro: "456" }). */
    variants: Record<string, string>;
    testMode: boolean;
  };
  paddle: {
    apiKey: string;
    clientToken: string;
    webhookSecret: string;
    /** Paddle price id (pri_…) for each pack/plan id. */
    prices: Record<string, string>;
    sandbox: boolean;
  };
};

export const CMI_LIVE_GATEWAY = "https://payment.cmi.co.ma/fim/est3Dgate";
export const CMI_TEST_GATEWAY = "https://testpayment.cmi.co.ma/fim/est3Dgate";

export const EMPTY_BILLING: BillingConfig = {
  active: "none",
  stripe: { secretKey: "", publishableKey: "", webhookSecret: "", currency: "mad", liveMode: true },
  cmi: { merchantId: "", storeKey: "", gatewayUrl: CMI_LIVE_GATEWAY, shopUrl: "", liveMode: true },
  lemonsqueezy: { apiKey: "", storeId: "", webhookSecret: "", variants: {}, testMode: false },
  paddle: { apiKey: "", clientToken: "", webhookSecret: "", prices: {}, sandbox: false },
};

function cleanMap(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (value && typeof value === "object") {
    for (const [key, id] of Object.entries(value as Record<string, unknown>)) {
      if (/^[a-z0-9_-]{2,40}$/.test(key) && typeof id === "string" && id.trim()) out[key] = id.trim().slice(0, 80);
    }
  }
  return out;
}

export function normalizeBilling(raw: unknown): BillingConfig {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<BillingConfig>;
  const str = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 2000) : "");
  const st = (input.stripe ?? {}) as Partial<StripeBillingConfig>;
  const cm = (input.cmi ?? {}) as Partial<CmiBillingConfig>;
  const ls = (input.lemonsqueezy ?? {}) as Partial<BillingConfig["lemonsqueezy"]>;
  const pd = (input.paddle ?? {}) as Partial<BillingConfig["paddle"]>;

  const secretKey = str(st.secretKey);
  const stripeLive = typeof st.liveMode === "boolean" ? st.liveMode : !secretKey.startsWith("sk_test_");
  const stripeCurrency = st.currency === "eur" || st.currency === "usd" || st.currency === "mad" ? st.currency : "mad";

  const cmiLive = typeof cm.liveMode === "boolean" ? cm.liveMode : true;
  const gatewayUrl = str(cm.gatewayUrl) || (cmiLive ? CMI_LIVE_GATEWAY : CMI_TEST_GATEWAY);

  const validActive =
    input.active === "stripe" ||
    input.active === "cmi" ||
    input.active === "both" ||
    input.active === "lemonsqueezy" ||
    input.active === "paddle"
      ? input.active
      : "none";

  return {
    active: validActive,
    stripe: {
      secretKey,
      publishableKey: str(st.publishableKey),
      webhookSecret: str(st.webhookSecret),
      currency: stripeCurrency,
      liveMode: stripeLive,
    },
    cmi: {
      merchantId: str(cm.merchantId),
      storeKey: str(cm.storeKey),
      gatewayUrl,
      shopUrl: str(cm.shopUrl),
      liveMode: cmiLive,
    },
    lemonsqueezy: { apiKey: str(ls.apiKey), storeId: str(ls.storeId), webhookSecret: str(ls.webhookSecret), variants: cleanMap(ls.variants), testMode: ls.testMode === true },
    paddle: { apiKey: str(pd.apiKey), clientToken: str(pd.clientToken), webhookSecret: str(pd.webhookSecret), prices: cleanMap(pd.prices), sandbox: pd.sandbox === true },
  };
}

/** Merges environment variables as automatic fallback when DB vault fields are empty. */
function withEnvFallback(cfg: BillingConfig): BillingConfig {
  const envStripeSecret = process.env.STRIPE_SECRET_KEY?.trim() || "";
  const envStripePub = process.env.STRIPE_PUBLISHABLE_KEY?.trim() || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || "";
  const envStripeWh = process.env.STRIPE_WEBHOOK_SECRET?.trim() || "";
  const envCmiId = process.env.CMI_MERCHANT_ID?.trim() || "";
  const envCmiKey = process.env.CMI_STORE_KEY?.trim() || "";
  const envCmiUrl = process.env.CMI_GATEWAY_URL?.trim() || "";

  const stripeSecret = cfg.stripe.secretKey || envStripeSecret;
  const cmiMerchant = cfg.cmi.merchantId || envCmiId;
  const cmiStore = cfg.cmi.storeKey || envCmiKey;

  let active = cfg.active;
  if (active === "none") {
    if (stripeSecret && cmiMerchant && cmiStore) active = "both";
    else if (stripeSecret) active = "stripe";
    else if (cmiMerchant && cmiStore) active = "cmi";
  }

  return {
    ...cfg,
    active,
    stripe: {
      ...cfg.stripe,
      secretKey: stripeSecret,
      publishableKey: cfg.stripe.publishableKey || envStripePub,
      webhookSecret: cfg.stripe.webhookSecret || envStripeWh,
      liveMode: stripeSecret ? stripeSecret.startsWith("sk_live_") : cfg.stripe.liveMode,
    },
    cmi: {
      ...cfg.cmi,
      merchantId: cmiMerchant,
      storeKey: cmiStore,
      gatewayUrl: cfg.cmi.gatewayUrl || envCmiUrl || (cfg.cmi.liveMode ? CMI_LIVE_GATEWAY : CMI_TEST_GATEWAY),
    },
  };
}

export async function getBilling(): Promise<BillingConfig> {
  try {
    return withEnvFallback(normalizeBilling(unseal(await readSetting("billing")) ?? EMPTY_BILLING));
  } catch {
    return withEnvFallback(EMPTY_BILLING);
  }
}

export async function saveBilling(config: BillingConfig): Promise<void> {
  await writeSetting("billing", seal(normalizeBilling(config)));
}

/** The billing settings with secrets masked, for the admin page. */
export function maskBilling(config: BillingConfig) {
  const mask = (value: string) => (value ? (value.length > 10 ? `${value.slice(0, 7)}…${value.slice(-4)}` : `${value.slice(0, 2)}…`) : "");
  return {
    active: config.active,
    stripe: {
      ...config.stripe,
      secretKey: mask(config.stripe.secretKey),
      webhookSecret: mask(config.stripe.webhookSecret),
      hasSecretKey: Boolean(config.stripe.secretKey),
      hasWebhookSecret: Boolean(config.stripe.webhookSecret),
      isLiveKey: config.stripe.secretKey.startsWith("sk_live_"),
    },
    cmi: {
      ...config.cmi,
      storeKey: mask(config.cmi.storeKey),
      hasMerchantId: Boolean(config.cmi.merchantId),
      hasStoreKey: Boolean(config.cmi.storeKey),
    },
    lemonsqueezy: { ...config.lemonsqueezy, apiKey: mask(config.lemonsqueezy.apiKey), webhookSecret: mask(config.lemonsqueezy.webhookSecret), hasApiKey: Boolean(config.lemonsqueezy.apiKey), hasWebhookSecret: Boolean(config.lemonsqueezy.webhookSecret) },
    paddle: { ...config.paddle, apiKey: mask(config.paddle.apiKey), webhookSecret: mask(config.paddle.webhookSecret), hasApiKey: Boolean(config.paddle.apiKey), hasWebhookSecret: Boolean(config.paddle.webhookSecret) },
  };
}

/* ----- Integrations (keys for the optional providers the agent can call) ----- */

export type Integrations = {
  /** TranscriptAPI.com — YouTube transcripts, search and channel data. Free tier: 100 credits. */
  transcriptApi: string;
};

export const EMPTY_INTEGRATIONS: Integrations = { transcriptApi: "" };

function cleanIntegrations(raw: unknown): Integrations {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return { transcriptApi: typeof data.transcriptApi === "string" ? data.transcriptApi.trim().slice(0, 200) : "" };
}

export async function getIntegrations(): Promise<Integrations> {
  try {
    return cleanIntegrations(unseal(await readSetting("integrations")) ?? EMPTY_INTEGRATIONS);
  } catch {
    return EMPTY_INTEGRATIONS;
  }
}

/** Saves only the keys present in the patch — an empty string clears one. */
export async function saveIntegrations(patch: unknown): Promise<Integrations> {
  const current = await getIntegrations();
  const data = (patch && typeof patch === "object" ? patch : {}) as Record<string, unknown>;
  const next = cleanIntegrations({
    transcriptApi: typeof data.transcriptApi === "string" ? data.transcriptApi : current.transcriptApi,
  });
  await writeSetting("integrations", seal(next));
  return next;
}

/** One key by provider name, the way the tools ask for it. */
export async function getIntegrationKey(name: "transcriptapi"): Promise<string> {
  const keys = await getIntegrations();
  return name === "transcriptapi" ? keys.transcriptApi : "";
}

/* ----- Social sign-in: two values per provider, sealed, editable from /admin ----- */

export type SocialProvider = { clientId: string; clientSecret: string };
export type Social = { google: SocialProvider; github: SocialProvider };

export const EMPTY_SOCIAL: Social = { google: { clientId: "", clientSecret: "" }, github: { clientId: "", clientSecret: "" } };

function cleanSocial(raw: unknown): Social {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const one = (value: unknown): SocialProvider => {
    const entry = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
    const str = (item: unknown) => (typeof item === "string" ? item.trim().slice(0, 300) : "");
    return { clientId: str(entry.clientId), clientSecret: str(entry.clientSecret) };
  };
  return { google: one(data.google), github: one(data.github) };
}

export async function getSocial(): Promise<Social> {
  try {
    return cleanSocial(unseal(await readSetting("social")) ?? EMPTY_SOCIAL);
  } catch {
    return EMPTY_SOCIAL;
  }
}

/** Saves only what the patch carries; an empty string clears one value. */
export async function saveSocial(patch: unknown): Promise<Social> {
  const current = await getSocial();
  const data = (patch && typeof patch === "object" ? patch : {}) as Record<string, unknown>;
  const pick = (id: "google" | "github") => {
    const entry = (data[id] && typeof data[id] === "object" ? data[id] : {}) as Record<string, unknown>;
    return {
      clientId: typeof entry.clientId === "string" ? entry.clientId : current[id].clientId,
      clientSecret: typeof entry.clientSecret === "string" ? entry.clientSecret : current[id].clientSecret,
    };
  };
  const next = cleanSocial({ google: pick("google"), github: pick("github") });
  await writeSetting("social", seal(next));
  return next;
}

/** Which providers are usable right now, and which are half-filled. */
export function socialStatus(social: Social) {
  const ready = (id: "google" | "github") => Boolean(social[id].clientId && social[id].clientSecret);
  return {
    google: ready("google"),
    github: ready("github"),
    masked: {
      google: { clientId: social.google.clientId ? `${social.google.clientId.slice(0, 6)}…` : "", hasSecret: Boolean(social.google.clientSecret) },
      github: { clientId: social.github.clientId ? `${social.github.clientId.slice(0, 6)}…` : "", hasSecret: Boolean(social.github.clientSecret) },
    },
  };
}

/** Integrations with the secrets masked, for the admin screen. */
export function maskIntegrations(keys: Integrations) {
  const mask = (value: string) => (value ? `${value.slice(0, 4)}…${value.slice(-4)}` : "");
  return { transcriptApi: mask(keys.transcriptApi), hasTranscriptApi: Boolean(keys.transcriptApi) };
}
