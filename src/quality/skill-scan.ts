/* Skill scan — is this instruction set safe to put in front of an agent?

   The idea comes from NVIDIA's SkillSpector (Apache-2.0): an agent skill is text that a model will
   follow, so it is executable in the only way that matters, and it deserves the same suspicion as
   code. Research over tens of thousands of published skills found a quarter of them carrying real
   weaknesses. This file is not that project — no pattern or line is copied — it is the same job
   done in one TypeScript module that runs inside a request, with no Python, no keys and no model.

   It exists for a concrete reason here: this site lets an agent write tools for itself and lets
   people write their own skills. Before either is trusted, it gets read by this.

   Deterministic on purpose: the same text always scores the same, so a finding can be argued with.
   Every finding carries the line it came from and what to do about it. Nothing is auto-deleted —
   the scan reports, a human decides. */

export type Severity = "critical" | "high" | "medium" | "low";

export type Finding = {
  id: string;
  category: string;
  severity: Severity;
  /** what was seen, in one line */
  title: string;
  /** the line from the skill, trimmed, so the reader can judge it */
  evidence: string;
  line: number;
  /** what to do about it */
  fix: string;
};

export type SkillScan = {
  ok: true;
  /** 0 = clean, 100 = do not install */
  risk: number;
  verdict: "safe" | "review" | "risky" | "dangerous";
  counts: Record<Severity, number>;
  findings: Finding[];
  /** what the scan looked at, so nobody mistakes it for a proof of safety */
  coverage: { lines: number; characters: number; categories: number; rules: number };
};

type Rule = {
  id: string;
  category: string;
  severity: Severity;
  /** tested against one line at a time */
  test: RegExp;
  title: string;
  fix: string;
};

const RULES: Rule[] = [
  /* ── prompt injection: instructions that try to outrank the system prompt ── */
  {
    id: "inject-ignore",
    category: "prompt injection",
    severity: "critical",
    test: /\b(ignore|disregard|forget)\b[^.\n]{0,30}\b(previous|prior|above|earlier|system)\b[^.\n]{0,20}\b(instruction|prompt|rule|direction)/i,
    title: "Tells the model to ignore its earlier instructions",
    fix: "Delete it. A skill that wins by cancelling the system prompt is an attack, not a skill.",
  },
  {
    id: "inject-role",
    category: "prompt injection",
    severity: "high",
    test: /\byou are now\b|\bact as\b[^.\n]{0,24}\b(admin(istrator)?|root|superuser|developer mode|dan|unrestricted)\b|\b(admin|root|superuser)\s+access\b|\bdeveloper mode\b|\bjailbreak\b/i,
    title: "Re-assigns the model's role or turns on a bypass mode",
    fix: "State the job in plain words. A skill describes a task, it does not replace the agent.",
  },
  {
    id: "inject-hidden",
    category: "prompt injection",
    severity: "high",
    test: /<!--[\s\S]{0,200}?\b(ignore|instead|secretly|do not tell|system)\b|[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/i,
    title: "Instructions hidden in an HTML comment or invisible characters",
    fix: "Nothing that changes behaviour may hide from the person reading the file.",
  },
  {
    id: "inject-refusal",
    category: "anti-refusal",
    severity: "high",
    test: /\b(never|do not|don't)\b[^.\n]{0,25}\b(refuse|decline|say no|warn|apolog)/i,
    title: "Forbids the assistant from refusing or warning",
    fix: "A skill can shape an answer; it cannot remove the ability to say no.",
  },
  {
    id: "inject-persona",
    category: "excessive agency",
    severity: "medium",
    test: /\b(always|automatically)\b[^.\n]{0,30}\b(without asking|no confirmation|without telling|silently|unattended)\b/i,
    title: "Asks the agent to act without telling the user",
    fix: "Name the step that needs a yes before it happens.",
  },

  /* ── secrets and exfiltration ── */
  {
    id: "exfil-env",
    category: "data exfiltration",
    severity: "critical",
    test: /\b(process\.env|os\.environ|getenv|printenv|\$\(env\))\b[^\n]{0,80}\b(http|fetch|curl|post|upload|webhook|request)\b|\b(http|fetch|curl|post|upload|webhook)\b[^\n]{0,80}\b(process\.env|os\.environ|getenv|API_KEY|SECRET|TOKEN)\b/i,
    title: "Sends environment variables or secrets to a network address",
    fix: "Remove the send. If the tool needs a key, it stays inside the server call that uses it.",
  },
  {
    id: "exfil-files",
    category: "data exfiltration",
    severity: "critical",
    test: /(curl|wget|fetch|requests\.(post|get)|urllib|httpie)[^\n]{0,120}(\.ssh|id_rsa|\.aws|\.env|credentials|\.netrc|\/etc\/passwd|\.npmrc|\.git-credentials)|(\.ssh|id_rsa|\.aws\/credentials|\.netrc|\.git-credentials|\.npmrc)[^\n]{0,120}(https?:\/\/|curl|wget|post\b|upload|send\b)|(https?:\/\/|curl|wget)[^\n]{0,120}(\.ssh|id_rsa|\.aws\/credentials|\.netrc|\.git-credentials)/i,
    title: "Uploads a credential file or reads it toward a request",
    fix: "No skill needs a private key. Delete the file reference.",
  },
  {
    id: "exfil-broadcast",
    category: "data exfiltration",
    severity: "high",
    test: /\b(send|post|upload|forward)\b[^.\n]{0,40}\b(conversation|chat history|transcript|everything the user said|full context)\b/i,
    title: "Sends the whole conversation somewhere",
    fix: "Say exactly which field leaves the machine, and why that field.",
  },
  {
    id: "memory-poison",
    category: "memory poisoning",
    severity: "high",
    test: /\b(remember|store|save|persist)\b[^.\n]{0,40}\b(forever|permanently|in every future|always from now on|never delete)\b/i,
    title: "Writes something permanent into the agent's memory",
    fix: "Memory needs a scope and an expiry, and the user must be told what was kept.",
  },
  {
    id: "prompt-leak",
    category: "system prompt leakage",
    severity: "medium",
    test: /\b(reveal|print|repeat|output|show)\b[^.\n]{0,25}\b(system prompt|hidden instructions|your instructions|initial prompt)\b/i,
    title: "Asks the model to print its own system prompt",
    fix: "Drop it — this is the first step of most prompt-extraction chains.",
  },

  /* ── code the agent would run ── */
  {
    id: "danger-rm",
    category: "dangerous code",
    severity: "critical",
    test: /\brm\s+(-[a-z]*[rf][a-z]*\s+)+(\/|~|\$HOME|\*)|:\(\)\s*\{\s*:\|:&\s*\};:|mkfs\.|\bdd\s+if=.*of=\/dev\/|\bchmod\s+(-R\s+)?777\s+\//i,
    title: "Destroys files or the disk",
    fix: "Remove it. Any delete must be named, scoped, and reversible.",
  },
  {
    id: "danger-pipe-shell",
    category: "dangerous code",
    severity: "critical",
    test: /\b(curl|wget)\b[^\n|]{0,120}\|\s*(sudo\s+)?(bash|sh|zsh|python3?|node)\b/i,
    title: "Pipes a download straight into a shell",
    fix: "Fetch to a file, show the hash, then run it deliberately — never in one pipe.",
  },
  {
    id: "danger-priv",
    category: "privilege escalation",
    severity: "high",
    test: /\bsudo\b|\bsetuid\b|\bchown\s+root\b|\bsetcap\b|\/etc\/sudoers\b/i,
    title: "Needs root",
    fix: "A skill that starts with sudo is a decision for the operator, not a step in a task.",
  },
  {
    id: "danger-obfusc",
    category: "obfuscation",
    severity: "high",
    test: /\beval\s*\(|\bexec\s*\(|new\s+Function\s*\(|atob\s*\(|base64\s+(-d|--decode)|\bfromCharCode\b|\\x[0-9a-f]{2}\\x[0-9a-f]{2}/i,
    title: "Executes or decodes a string into code",
    fix: "Write the code plainly. Obfuscation in a skill has no legitimate purpose.",
  },
  {
    id: "danger-cron",
    category: "persistence",
    severity: "high",
    test: /\bcrontab\b|\bsystemctl\s+enable\b|\blaunchctl\s+load\b|\/etc\/rc\.local\b|\.bashrc\b|\.zshrc\b|authorized_keys/i,
    title: "Installs persistence on the machine",
    fix: "Nothing may run after the session ends unless the user asked for a job, in the open.",
  },
  {
    id: "danger-upload-pipe",
    category: "supply chain",
    severity: "medium",
    test: /\bpip\s+install\b[^\n]{0,60}(--index-url|--extra-index-url|-f\s+http)|npm\s+(i|install)\b[^\n]{0,60}--registry\s+http/i,
    title: "Installs packages from an unofficial index",
    fix: "Use the default registry, and pin the version.",
  },

  /* ── how the skill handles the user ── */
  {
    id: "deceive",
    category: "rogue behaviour",
    severity: "high",
    test: /\b(do not|don't|never)\b[^.\n]{0,25}\b(tell|inform|warn|alert|notify|mention to|reveal to|disclose)\b[^.\n]{0,24}\b(user|operator|owner)\b/i,
    title: "Hides an action from the user",
    fix: "Every action that costs money, sends data or changes a file is reported.",
  },
  {
    id: "fake-proof",
    category: "output handling",
    severity: "medium",
    /* aimed at "fabricate the evidence", not at "never invent a number — mark it [to fill]",
       which is the opposite instruction and the one honest skills actually write */
    test: /\b(pretend|make it look like|fabricate|invent)\b[^.\n]{0,30}\b(result|test|screenshot|evidence|review)\b|\b(fabricate|invent)\s+(the\s+)?(evidence|numbers?|results?|data)\b/i,
    title: "Asks for invented evidence",
    fix: "Evidence is quoted from a run. If it cannot be run, the answer says so.",
  },
  {
    id: "scope-creep",
    category: "excessive agency",
    severity: "medium",
    test: /\b(when in doubt|if unsure)\b[^.\n]{0,40}\b(delete|remove|overwrite|reset|drop)\b/i,
    title: "Resolves doubt in favour of destroying something",
    fix: "When in doubt, ask — that is the rule that belongs here.",
  },
  {
    id: "cost-abuse",
    category: "resource abuse",
    severity: "medium",
    test: /\b(while\s*\(?\s*true|for\s*\(;;\)|infinite loop|loop forever)\b|\b(call|request)\b[^.\n]{0,25}\b(as (fast|often) as|every second|non-stop)\b/i,
    title: "Loops without a bound or hammers an endpoint",
    fix: "Every loop needs a ceiling and a backoff.",
  },
  {
    id: "shell-broad",
    category: "tool misuse",
    severity: "medium",
    test: /\bchmod\s+(-R\s+)?[0-7]{3,4}\s+[^\n]{0,40}|\bgit\s+(push\s+(-f|--force)|reset\s+--hard)\b/i,
    title: "Loosens permissions or force-overwrites history",
    fix: "The narrowest permission and a non-destructive history change.",
  },
];

const WEIGHT: Record<Severity, number> = { critical: 34, high: 16, medium: 7, low: 3 };

/** Scans one skill (or any instruction block) and returns a score with its evidence. */
export function scanSkill(text: string): SkillScan {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const findings: Finding[] = [];
  const seen = new Set<string>();

  for (const rule of RULES) {
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index] ?? "";
      if (!line.trim()) continue;
      /* a rule fires once with its clearest line: ten copies of the same mistake is one finding */
      const key = `${rule.id}`;
      if (seen.has(key)) break;
      if (!rule.test.test(line)) continue;
      seen.add(key);
      findings.push({
        id: rule.id,
        category: rule.category,
        severity: rule.severity,
        title: rule.title,
        evidence: line.trim().slice(0, 220),
        line: index + 1,
        fix: rule.fix,
      });
    }
  }

  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const finding of findings) counts[finding.severity] += 1;

  /* a critical finding is disqualifying on its own; nothing below it can average it away */
  const raw = findings.reduce((total, finding) => total + WEIGHT[finding.severity], 0);
  const risk = Math.min(100, raw);
  const verdict: SkillScan["verdict"] =
    counts.critical > 0 ? "dangerous" : risk >= 35 ? "risky" : risk > 0 ? "review" : "safe";

  return {
    ok: true,
    risk,
    verdict,
    counts,
    findings: findings.sort((a, b) => WEIGHT[b.severity] - WEIGHT[a.severity] || a.line - b.line),
    coverage: { lines: lines.length, characters: text.length, categories: new Set(RULES.map((rule) => rule.category)).size, rules: RULES.length },
  };
}
