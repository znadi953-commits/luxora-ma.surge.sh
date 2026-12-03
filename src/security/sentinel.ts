/* SENTINEL — الوكيل الدفاعي ديال Luxora Studio (2026-11-23، طلب المالك).
 *
 * دفاعي فقط : يكتشف محاولات الاختراق على الموقع، يسجل الأدلة، ينبه المالك
 * (Telegram عبر /api/sentinel/report)، ويحظر الـ IP المهاجم بعد تجاوز عتبة
 * واضحة. لا يهاجم أحدًا، لا يرد على المهاجم، وأي فكّ حظر يبقى بيد المالك
 * من لوحة /sentinel.
 *
 * هاد الملف نقي (بلا DB وبلا شبكة) باش يخدم في الـ proxy : التحليل + ذاكرة
 * الحالة (globalThis، لكل instance). المثابرة في sentinel_events تتم في
 * جهة الخادم (sentinel-store.ts) عبر مسار التقرير الداخلي. */

import { identifyTool } from "./tool-signatures";

export type ThreatKind = "sqli" | "xss" | "traversal" | "cmd" | "probe" | "scanner" | "bruteforce" | "honeypot";

export type Threat = {
  kind: ThreatKind;
  severity: "high" | "medium" | "low";
  score: number;
  detail: string;
};

/* مسارات مصيدة : حتى عميل شرعي ما عندو ما يدير بها. لمسها = نية سيئة شبه مؤكدة. */
export const HONEYPOT_PATHS = [
  "/.env", "/.env.local", "/.env.production", "/.git/config", "/.git/head",
  "/wp-admin", "/wp-login.php", "/xmlrpc.php", "/phpmyadmin", "/pma",
  "/admin_backup", "/backup.zip", "/db.sql", "/config.php.bak",
  "/api/honeypot", "/.aws/credentials", "/server-status",
];

export function isHoneypot(pathname: string): boolean {
  const p = pathname.toLowerCase();
  return HONEYPOT_PATHS.some((h) => p === h || p.startsWith(h + "/"));
}

const RULES: { kind: ThreatKind; severity: Threat["severity"]; score: number; re: RegExp; detail: string }[] = [
  { kind: "sqli", severity: "high", score: 8, re: /(\bunion\b[\s\S]{0,40}\bselect\b|\bselect\b[\s\S]{0,40}\bfrom\b|'\s*or\s*'?\d+'?\s*=\s*'?\d+|'\s*or\s+1\s*=\s*1|sleep\s*\(|benchmark\s*\(|information_schema)/i, detail: "SQL injection pattern" },
  { kind: "xss", severity: "high", score: 8, re: /(<script[\s>]|javascript\s*:|on\w+\s*=\s*["']|<\s*img[^>]+onerror|document\.cookie)/i, detail: "XSS payload pattern" },
  { kind: "cmd", severity: "high", score: 8, re: /(;\s*(cat|curl|wget|bash|sh|nc|id|whoami)\b|\|\s*(cat|curl|wget|bash|sh)\b|`[^`]{1,60}`|\$\((cat|curl|wget|id|whoami))/i, detail: "Command injection pattern" },
  { kind: "traversal", severity: "high", score: 7, re: /(\.\.[/\\]|\.\.%2f|%2e%2e[/\\%]|etc[/\\]passwd|windows[/\\]win\.ini|boot\.ini)/i, detail: "Path traversal pattern" },
  { kind: "probe", severity: "medium", score: 4, re: /(\.env(\.|$)|\.git[/\\]|\.aws[/\\]|phpinfo|eval-stdin|vendor[/\\]phpunit|\.sql(\?|$)|\.bak(\?|$)|id_rsa|\.pem(\?|$))/i, detail: "Sensitive file probe" },
  { kind: "scanner", severity: "medium", score: 5, re: /(sqlmap|nikto|nmap|masscan|zgrab|nuclei|hydra|gobuster|dirbuster|wfuzz|acunetix|nessus|openvas|crawlergo|python-requests\/|go-http-client\/1\.1$)/i, detail: "Known scanner user-agent" },
];

export type RequestInfo = { method: string; pathname: string; search: string; userAgent: string };

/** يحلل طلبًا واحدًا ويعيد كل التهديدات المكتشفة فيه (قد تكون فارغة). */
export function analyzeRequest(info: RequestInfo): Threat[] {
  const found: Threat[] = [];
  let hay = `${info.pathname}${info.search}`;
  try { hay = decodeURIComponent(hay); } catch { /* ترميز مكسور — نحلل الخام */ }
  const ua = info.userAgent || "";

  if (isHoneypot(info.pathname)) {
    found.push({ kind: "honeypot", severity: "high", score: 10, detail: `Honeypot touched: ${info.pathname}` });
  }
  for (const rule of RULES) {
    const target = rule.kind === "scanner" ? ua : hay;
    if (rule.re.test(target)) found.push({ kind: rule.kind, severity: rule.severity, score: rule.score, detail: rule.detail });
  }
  /* بصمة أداة معروفة بالاسم (sqlmap, WPScan, Nuclei...) — باش التنبيه
     يسمي الأداة، والتقرير يقدر يتقارن مع قواعد WAF عمومية. */
  const tool = identifyTool(ua, hay);
  if (tool && !found.some((f) => f.detail.includes(tool.tool))) {
    found.push({
      kind: tool.category === "bruteforce" ? "bruteforce" : "scanner",
      severity: tool.category === "c2" || tool.category === "exploitation" ? "high" : "medium",
      score: tool.category === "c2" ? 10 : 6,
      detail: `Tool fingerprint: ${tool.tool} — ${tool.marker ?? tool.category}`,
    });
  }
  return found;
}

/* ---------------- حالة الذاكرة : تجميع النقاط والحظر المؤقت ---------------- */

type IpState = { score: number; hits: number; firstAt: number; lastAt: number; blockedUntil: number; loginHits: number[] };

const g = globalThis as unknown as { __sentinel?: Map<string, IpState> };
function store(): Map<string, IpState> {
  g.__sentinel ??= new Map();
  return g.__sentinel;
}

export const BLOCK_THRESHOLD = 12;      /* مجموع نقاط يفعّل الحظر */
export const BLOCK_MS = 60 * 60 * 1000; /* ساعة */
const WINDOW_MS = 30 * 60 * 1000;       /* نافذة تجميع النقاط */
const LOGIN_WINDOW_MS = 10 * 60 * 1000; /* brute force : 10 محاولات / 10 دقائق */
export const LOGIN_MAX = 10;

function stateFor(ip: string, now: number): IpState {
  const m = store();
  let s = m.get(ip);
  if (!s || now - s.firstAt > WINDOW_MS) {
    s = { score: 0, hits: 0, firstAt: now, lastAt: now, blockedUntil: 0, loginHits: [] };
    m.set(ip, s);
  }
  return s;
}

export function isBlocked(ip: string, now = Date.now()): boolean {
  const s = store().get(ip);
  return Boolean(s && s.blockedUntil > now);
}

/** يسجل تهديدات طلب ويعيد القرار : محظور أم لا، والنقاط المتراكمة. */
export function recordThreats(ip: string, threats: Threat[], now = Date.now()): { blocked: boolean; total: number } {
  if (!ip || threats.length === 0) return { blocked: isBlocked(ip, now), total: 0 };
  const s = stateFor(ip, now);
  s.score += threats.reduce((a, t) => a + t.score, 0);
  s.hits += threats.length;
  s.lastAt = now;
  if (s.score >= BLOCK_THRESHOLD && s.blockedUntil <= now) s.blockedUntil = now + BLOCK_MS;
  return { blocked: s.blockedUntil > now, total: s.score };
}

/** يتتبع محاولات تسجيل الدخول (brute force). يعيد true إذا تجاوز الحد. */
export function recordLoginAttempt(ip: string, now = Date.now()): boolean {
  if (!ip) return false;
  const s = stateFor(ip, now);
  s.loginHits = s.loginHits.filter((t) => now - t < LOGIN_WINDOW_MS);
  s.loginHits.push(now);
  if (s.loginHits.length >= LOGIN_MAX) {
    s.blockedUntil = now + BLOCK_MS;
    return true;
  }
  return false;
}

export function clientIpFrom(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for") ?? "";
  return (fwd.split(",")[0] || headers.get("x-real-ip") || "").trim().slice(0, 64);
}
