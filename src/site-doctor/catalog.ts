/* Site Doctor — audit & protection, prix monde entier (2026-11).
 *
 * Freemium global : Free Scan 0 $ (grade A→F) + Growth 19 $/mois + Scale 49 $/mois.
 * Fix 29 $ one-shot pour celui qui veut le rapport + les configs sans abo.
 * Tout chiffre vient de ce fichier — ajouter un pack = éditer ici.
 */

export type PackId = "scan" | "protection" | "premium";

export type Pack = {
  id: PackId;
  name: string;
  setup: string;
  monthly: string;
  highlight?: boolean;
  audit: boolean;
  fixes: boolean;
  monitoring: string;
  support: string;
  note?: string;
};

export const PACKS: readonly Pack[] = [
  {
    id: "scan",
    name: "Free Scan",
    setup: "0 $",
    monthly: "—",
    audit: true,
    fixes: false,
    monitoring: "Non",
    support: "Non",
    note: "Grade A→F + preuves ligne-à-ligne — gratuit pour le monde entier",
  },
  {
    id: "protection",
    name: "Growth",
    setup: "0 $",
    monthly: "19 $ / mois",
    highlight: true,
    audit: true,
    fixes: true,
    monitoring: "Oui (hebdo + alerte)",
    support: "Email",
    note: "Scan illimité + fixes Nginx/Apache/Cloudflare",
  },
  {
    id: "premium",
    name: "Scale",
    setup: "0 $",
    monthly: "49 $ / mois",
    audit: true,
    fixes: true,
    monitoring: "Oui + alertes instant",
    support: "Prioritaire",
    note: "Monitoring quotidien + fix prioritaire",
  },
] as const;

export const FIX_PRICE = "29 $"; // one-shot fix sans abo

export function formatPackPrice(p: Pack): string {
  return p.monthly === "—" ? p.setup : `${p.setup} + ${p.monthly}`;
}

export const AUDIT_GROUPS: readonly {
  id: string;
  title: string;
  items: string[];
  icon: string;
}[] = [
  {
    id: "transport",
    title: "HTTPS / SSL",
    icon: "shield",
    items: ["Certificat valide ?", "Expiration proche ?", "TLS obsolète (1.0/1.1)", "HTTP → HTTPS redirigé"],
  },
  {
    id: "headers",
    title: "Security headers",
    icon: "lock",
    items: ["CSP", "HSTS (preload?)", "X-Frame-Options", "X-Content-Type-Options", "Referrer-Policy"],
  },
  {
    id: "cookies",
    title: "Cookies",
    icon: "cookie",
    items: ["Secure", "HttpOnly", "SameSite (Lax/Strict)"],
  },
  {
    id: "cms",
    title: "CMS & plugins",
    icon: "puzzle",
    items: ["Version WordPress / YouCan", "Plugins périmés", "CVE connues"],
  },
  {
    id: "exposure",
    title: "Fichiers exposés",
    icon: "file",
    items: [".env", ".git/HEAD", "backup.zip", "wp-config.bak", "phpinfo.php", ".DS_Store"],
  },
  {
    id: "login",
    title: "Login & admin",
    icon: "key",
    items: ["/wp-admin exposé", "Rate limiting", "2FA actif ?", "Tentatives sans CAPTCHA"],
  },
  {
    id: "dns",
    title: "DNS / e-mail",
    icon: "mail",
    items: ["SPF", "DKIM (sélecteurs)", "DMARC (p=?) — anti-usurpation"],
  },
  {
    id: "reputation",
    title: "Blacklists / malware",
    icon: "alert",
    items: ["Google Safe Browsing", "VirusTotal (reputation)"],
  },
] as const;

export const CODE_AUDIT: readonly string[] = [
  "Secrets dans le code (.env commité, clés AWS/Stripe)",
  "Dépendances périmées — npm audit / pip-audit",
  "Formulaires sans validation / CSRF",
  "CORS trop ouvert",
] as const;

export const PROTECTION_DELIVERABLES: readonly string[] = [
  "Headers Nginx / Apache / Cloudflare prêts à coller",
  ".htaccess sécurisé",
  "Config plugin WordPress (durcissement)",
  "Checklist : backups auto, 2FA, WAF Cloudflare gratuit, MAJ auto",
] as const;

export const MONITORING_ITEMS: readonly string[] = [
  "Certificat proche d'expiration",
  "Nouveau plugin avec faille CVE",
  "Site entré en blacklist",
  "Header modifié / supprimé",
] as const;

export const ARCH_STEPS: readonly { n: string; name: string; note: string }[] = [
  { n: "01", name: "URL", note: "Votre domaine (ou repo si audit code)" },
  { n: "02", name: "Scanner", note: "Outils ouverts : SSL Labs, Mozilla Observatory, WPScan (safe), nuclei (safe), VirusTotal — ce sont eux qui ouvrent, pas l'agent" },
  { n: "03", name: "LLM analyse", note: "Claude/Gemini lit les sorties brutes, trie par gravité, explique le risque en clair" },
  { n: "04", name: "Rapport + fixes", note: "Critique/Haute/Moyenne/Basse + config prête à coller" },
  { n: "05", name: "Monitoring n8n", note: "Re-scan hebdo/mensuel, alerte si changement" },
] as const;

export const GUARD_RAILS: readonly { title: string; rule: string; why: string }[] = [
  {
    title: "1 — Uniquement vos sites",
    rule: "Active scan (nuclei, port scan, brute force) uniquement sur un site dont vous êtes propriétaire ou avec autorisation écrite.",
    why: "Sans autorisation = illégal au Maroc et ailleurs. Vérification de propriété exigée : fichier posé sur le site ou DNS TXT (comme Search Console). Audit passif (headers, SSL, DNS) reste autorisé sur tout site public.",
  },
  {
    title: "2 — Jamais « 100% sécurisé »",
    rule: "On ne promet jamais une protection totale. Promesse : on réduit beaucoup le risque et on vous prévient avant que ça s'aggrave.",
    why: "Tout expert honnête sait qu'aucun système n'est à 100%. Cette phrase vous protège juridiquement si un incident survient malgré les fixes.",
  },
] as const;

export const TOOL_LINEAGE: readonly { ours: string; ref: string; note: string }[] = [
  { ours: "securityAudit()", ref: "SSL Labs / securityheaders.com", note: "On ouvre headers, cookies, TLS, expositions nous-mêmes (preuves ligne à ligne)" },
  { ours: "diagnostic/run.ts", ref: "Mozilla Observatory", note: "Lecture 6 requêtes max, sans cookies, sans écriture" },
  { ours: "—", ref: "WPScan / nuclei (safe)", note: "Référencés comme prochaine étape avec preuve de propriété — pas exécutés sans autorisation" },
  { ours: "routeChatComplete", ref: "Claude analyse", note: "Résume en Darija/FR, ne génère jamais un finding hors liste" },
] as const;
