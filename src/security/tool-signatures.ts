/* قاعدة معرفة أدوات الاختراق — بصمات معروفة علنًا (User-Agent، مسارات فحص،
 * علامات حمولة). SENTINEL كيعرف الأداة من البصمة ديالها باش يسمي الهجوم
 * بسميتو في التنبيه، ماشي غير « هجوم ». دفاعي فقط : المعرفة للكشف والحظر
 * والإبطاء والخداع — أبدًا للهجوم المضاد (غير قانوني).
 *
 * المصادر : وثائق الأدوات نفسها (مشاريع مفتوحة) وقوائم بصمات WAF عمومية.
 * القائمة كتكبر مع الوقت — هادي نواة قوية ماشي موسوعة كاملة. */

export type ToolSignature = {
  tool: string;
  category: "scanner" | "exploitation" | "bruteforce" | "recon" | "c2" | "fuzzer";
  ua?: RegExp;        /* بصمة في User-Agent */
  path?: RegExp;      /* مسارات فحص مميزة للأداة/الفئة */
  marker?: string;    /* وصف قصير للبصمة */
};

export const TOOL_SIGNATURES: ToolSignature[] = [
  // --- ماسحات وفحص (recon/scanners) ---
  { tool: "sqlmap", category: "exploitation", ua: /sqlmap/i, marker: "UA sqlmap + حمولات حقن مرقمة" },
  { tool: "Nikto", category: "scanner", ua: /nikto/i, marker: "فحص ملفات/مسارات معروفة بآلاف" },
  { tool: "Nmap NSE", category: "recon", ua: /nmap/i, marker: "UA Nmap Scripting Engine" },
  { tool: "masscan/ZGrab", category: "recon", ua: /(masscan|zgrab)/i, marker: "مسح منافذ/بانرات بسرعة عالية" },
  { tool: "Nuclei", category: "scanner", ua: /nuclei/i, marker: "قوالب فحص CVE جاهزة" },
  { tool: "WPScan", category: "scanner", ua: /wpscan/i, marker: "فحص ووردبريس: plugins/themes/users" },
  { tool: "joomscan", category: "scanner", ua: /joomscan/i, marker: "فحص Joomla" },
  { tool: "WhatWeb", category: "recon", ua: /whatweb/i, marker: "بصمة تقنيات الموقع" },
  { tool: "httpx/subfinder", category: "recon", ua: /(httpx|subfinder)/i, marker: "اكتشاف نطاقات فرعية وفحص HTTP" },
  { tool: "Acunetix", category: "scanner", ua: /acunetix/i, marker: "ماسح تجاري — UA + ملف تحقق" },
  { tool: "Nessus/OpenVAS", category: "scanner", ua: /(nessus|openvas|greenbone)/i, marker: "ماسحات ثغرات مؤسساتية" },
  { tool: "Arachni/Skipfish", category: "scanner", ua: /(arachni|skipfish)/i, marker: "ماسحات ويب مفتوحة" },
  { tool: "ZAP/Burp (آلي)", category: "scanner", ua: /(owasp zap|burpsuite|paros)/i, marker: "فحص آلي عبر بروكسي اختراق" },
  // --- تخمين واختراق حسابات ---
  { tool: "Hydra/Medusa", category: "bruteforce", ua: /(hydra|medusa|ncrack)/i, marker: "تخمين متوازي لكلمات السر" },
  { tool: "Hashcat/John (offline)", category: "bruteforce", marker: "لا بصمة شبكية — يُكتشف أثره بتسريب الهاشات، لا بالطلبات" },
  // --- فازرز واكتشاف محتوى ---
  { tool: "gobuster/dirb/ffuf", category: "fuzzer", ua: /(gobuster|dirbuster|dirb|wfuzz|ffuf|feroxbuster)/i, marker: "قاموس مسارات بسرعة عالية + 404 كثيرة" },
  { tool: "Commix", category: "exploitation", ua: /commix/i, marker: "استغلال حقن أوامر آلي" },
  { tool: "Dalfox/XSStrike", category: "exploitation", ua: /(dalfox|xsstrike)/i, marker: "فحص واستغلال XSS" },
  { tool: "tplmap", category: "exploitation", ua: /tplmap/i, marker: "حقن قوالب SSTI" },
  // --- مسارات فحص مميزة (بلا UA واضح) ---
  { tool: "WordPress probes", category: "scanner", path: /(wp-admin|wp-login\.php|xmlrpc\.php|wp-json\/wp\/v2\/users|wp-content\/uploads\/.*\.php)/i, marker: "مسارات ووردبريس حتى على مواقع ليست ووردبريس" },
  { tool: "Env/config hunters", category: "recon", path: /(\.env|\.git\/|aws.*credentials|actuator\/env|server-status|\.svn\/|composer\.(json|lock)$|package(-lock)?\.json$)/i, marker: "صيد أسرار وملفات إعدادات" },
  { tool: "PHP exploit probes", category: "exploitation", path: /(phpunit.*eval-stdin|think\\app|_ignition|vendor\/.*\.php\?|index\.php\?s=|phpinfo)/i, marker: "ثغرات PHP معروفة (PHPUnit/Ignition/ThinkPHP)" },
  { tool: "Shell/upload hunters", category: "exploitation", path: /(shell|cmd|backdoor|wso|alfa|upload.*\.php$|\.php\?.*(cmd|exec|command))/i, marker: "بحث عن webshell أو رفع ملفات" },
  { tool: "SSRF/cloud metadata", category: "exploitation", path: /(169\.254\.169\.254|metadata\.google|latest\/meta-data)/i, marker: "محاولة سرقة مفاتيح سحابية عبر SSRF" },
  { tool: "Log4Shell (CVE-2021-44228)", category: "exploitation", ua: /jndi:(ldap|rmi|dns)/i, marker: "حمولة ${jndi:} في الهيدرز" },
  { tool: "Spring4Shell / actuator", category: "exploitation", path: /(actuator\/(heapdump|jolokia|gateway)|class\.module\.classLoader)/i, marker: "فحص Spring Boot actuator" },
  // --- بنى تحكم وسيطرة (مؤشرات اختراق، لا أدوات شرعية) ---
  { tool: "Cobalt Strike (IoC)", category: "c2", path: /(\/submit\.php\?.*id=|\/pixel|\/cafe\/|checksum8|__cfduid.*\/[a-z0-9]{4}\/?$)/i, marker: "أنماط beacon معروفة علنًا — مؤشر اختراق يستدعي تحقيقًا فوريًا" },
  { tool: "Generic botnet scanners", category: "recon", ua: /(libwww-perl|masscan|python-requests\/2\.(1|2)\d$|go-http-client\/1\.1$|curl\/7\.[123]\d\.\d$)/i, marker: "مكتبات HTTP خام بلا متصفح — غالبًا بوتات فحص" },
];

/** كيرجع سمية الأداة المرجحة من البصمات، أو null. */
export function identifyTool(userAgent: string, pathname: string): ToolSignature | null {
  const ua = userAgent || "";
  for (const sig of TOOL_SIGNATURES) {
    if (sig.ua && sig.ua.test(ua)) return sig;
    if (sig.path && sig.path.test(pathname)) return sig;
  }
  return null;
}
