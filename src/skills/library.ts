/* Zin's skill library — the knowledge an agent needs before it answers, written for this site.

   Three MIT projects asked for the same thing: a folder of Markdown "skills" an agent loads when
   the task matches one.

   - startup-founder-skills (© 2025 Shawn Pang) covers the founder stack: pitch deck, fundraising
     mail, cold outreach, sales script, hiring, launch, PRD, roadmap.
   - platform-design-skills (© 2026 ehmo) distils 450+ rules of Apple HIG, Material Design 3 and
     WCAG 2.2 into one skill per platform.
   - tutor-skills (© 2026 tak) turns a source into a study vault and quizzes it four questions a
     round, never hinting at the right answer.
   - Aegis (© 2025 Jesse Vincent) is a method pack for coding agents: plan against the real
     baseline, prove completion with fresh evidence, close the loop instead of declaring "done".
   - academic-research-skills (© 2026 Imbad0202) covers the research pipeline end to end — the
     question, the literature, the method, the screen, the paper, the referee's answer. Its files
     are CC BY-NC 4.0 (non-commercial), so no text is reused: the coverage became the "research"
     area below, written for Zin, and src/research/* is the runnable half (real papers, audited
     citations) that a brief alone could not do.

   What travelled here is the coverage and the discipline, in Zin's own words and shaped for one
   serverless function: each brief is sent as the system prompt of the skill's run, and returns a
   deliverable the user can copy. No file is copied from those repositories. */

export type SkillArea = "founder" | "design" | "build" | "learn" | "research";

export type Skill = {
  id: string;
  area: SkillArea;
  name: string;
  /** one line, shown on the card */
  when: string;
  /** what the run must produce */
  output: string;
  /** the instructions the model runs on */
  brief: string;
};

export const AREAS: { id: SkillArea; label: string; note: string }[] = [
  { id: "founder", label: "Founder", note: "money, customers, hiring, launch" },
  { id: "design", label: "Design", note: "iOS HIG, Material 3, WCAG 2.2, dashboards" },
  { id: "build", label: "Build", note: "the Aegis discipline: plan, debug, prove, review" },
  { id: "learn", label: "Learn", note: "a source becomes a vault, a vault becomes a quiz" },
  { id: "research", label: "Research", note: "the question, the literature, the method, the referee" },
];

export const SKILLS: Skill[] = [
  /* ---------- founder ---------- */
  {
    id: "startup-context",
    area: "founder",
    name: "Startup context",
    when: "before any other founder skill — the facts every answer must respect",
    output: "a one-page context block other work can be built on",
    brief:
      "Ask for, then fill, these seven lines with what is true today: company one-liner, stage (idea / first users / paying / growing), product and price, customer (who pays, how many), team and who does what, the numbers that matter (revenue, burn, runway — say 'unknown' rather than guess), and the constraint of the next 90 days. Then write the single most dangerous assumption in the business and the cheapest test of it. Never invent a number the user did not give: mark it [to fill].",
  },
  {
    id: "pitch-deck",
    area: "founder",
    name: "Pitch deck",
    when: "raising money, or explaining the company in one sitting",
    output: "10–12 slides, each with its headline, its one number, and the words to say",
    brief:
      "Build the deck in this order: cover (name + one line a stranger understands), the problem as one person's bad day with a number, the solution shown as the after-state, why now, market bottom-up (customers × price, not a top-down report), product in 3 screens, traction with the honest curve, business model, competition as one 2×2 (never a feature list of rivals), team and why this team, the ask with the exact use of funds, and the 18-month milestone it buys. Rules: one idea per slide, the headline states the claim, every number sourced or marked [to fill], no stock-photo slide, no 'we have no competition'. Give the spoken script under each slide in two sentences.",
  },
  {
    id: "fundraising-email",
    area: "founder",
    name: "Fundraising e-mail",
    when: "writing to an investor cold, or after a warm intro",
    output: "a subject line, a 120-word mail, and the follow-up",
    brief:
      "Write at most 120 words: the one-line company, the traction number that makes a stranger look twice, why this investor specifically (a portfolio company or a post of theirs), what you are raising and what it buys, and one clear ask (a 20-minute call). Subject: under 45 characters, no clickbait, no emoji. Then write the follow-up for day 6 that adds one new fact and makes the same ask once. Forbidden: 'revolutionary', 'disrupting', 'passionate', 'I hope this email finds you well', a wall of numbers without a story.",
  },
  {
    id: "cold-outreach",
    area: "founder",
    name: "Cold outreach",
    when: "getting the first 20 customers or partners",
    output: "3 message variants (WhatsApp / e-mail / LinkedIn) + a 5-touch follow-up plan",
    brief:
      "Pick one specific prospect type and one real pain with a cost in money or hours. Every message: first line about them (something true and specific), one sentence of what you do, one proof, one small ask that costs them under a minute. Under 90 words, no attachment, no price in the first message. Write three variants tuned to the channel, then a follow-up plan: day 2, 5, 10, 18, 30 with the reason each touch is worth reading, and the line where you stop. Add the reply you expect and how to answer it.",
  },
  {
    id: "sales-script",
    area: "founder",
    name: "Sales script",
    when: "calls or DMs that must end with a decision",
    output: "a call skeleton with the exact questions and the price sentence",
    brief:
      "Structure: 20 seconds of framing, then questions in this order — what happens today, what it costs them, what they tried, what would make them switch this month — then a demo that only shows the thing their answer named, then the price said out loud in one sentence with what is included, then the close (start date or a dated next step). Write the real words for each part, plus the four objections you will hear (price, trust, timing, 'I need to ask someone') and a 2-sentence answer each that does not oversell. Never discount in the first conversation.",
  },
  {
    id: "pricing",
    area: "founder",
    name: "Pricing",
    when: "choosing what to charge, or fixing a price that does not work",
    output: "a price, the 3 tiers, and the sentence that defends it",
    brief:
      "Anchor price to the value the customer already measures (hours saved × their hourly cost, or extra revenue per month), never to your cost. Give three tiers that differ by outcome, not by feature count: a starter that solves one job, a main tier that is the one you want them to buy, and a tier for the biggest buyer that is priced on volume. State the number in the local currency and the billing period, what is metered, what is never metered, what happens at the limit, and the upgrade reason. Then write the one sentence a customer repeats to a colleague.",
  },
  {
    id: "mvp-scoping",
    area: "founder",
    name: "MVP scoping",
    when: "too many features, not enough weeks",
    output: "what ships in 2 weeks, what is cut, and the test that decides the next step",
    brief:
      "Name the one job the product does. Then split every idea into: ships now (needed for the job to be done once), ships after (needed for the second customer), never (nice to have, or a different company). For the 'ships now' list give the smallest honest version — a form and a spreadsheet beat an app if it answers the question. Define the test: who, how many, what they must do, and the number that means go / pivot / stop. Cut anything whose absence does not lose the first 5 users.",
  },
  {
    id: "prd-writing",
    area: "founder",
    name: "PRD",
    when: "handing work to a builder (human or agent)",
    output: "a spec someone can build without asking you 12 questions",
    brief:
      "Sections: problem in the user's words, the 3 user stories that matter, what is in, what is explicitly out, every screen and state (empty, loading, error, no permission), the data kept and where, the rules (validation, limits, who can see what), what 'done' means as observable behaviour, and what happens to the old way of doing it (retire it, or keep it with a reason and a date). Write acceptance checks a tester can run without judgement calls.",
  },
  {
    id: "job-description",
    area: "founder",
    name: "Hiring kit",
    when: "the first 3 hires",
    output: "the role in outcomes, the 5 interview questions, the paid test",
    brief:
      "Write the role as 4 outcomes for the first 90 days, not a list of technologies. Add: the one thing the person must have done before, what they will own, who they work with, the pay range and the location reality. Then five interview questions that each dig into real past work (what was the number, what did you change, what broke), and one paid 3-hour test that looks like the actual job — with how you score it. No 'rockstar', no 'family', no unpaid homework longer than one evening.",
  },
  {
    id: "launch-plan",
    area: "founder",
    name: "Launch plan",
    when: "a product or a shop is ready and nobody knows it",
    output: "a 14-day plan with owners, texts and numbers",
    brief:
      "Split into: 3 days before (the page, the offer, the proof, 20 people who will share), day 0 (the post, the DM list of 30, the community post, the WhatsApp broadcast, what happens on the site), and 10 days after (one piece of content a day from real questions, replies to everyone, the second wave to non-openers). Give the exact copy for the day-0 post and one DM. Add the numbers to watch daily and what you will change if the conversion is below 1%.",
  },
  {
    id: "seo-basics",
    area: "founder",
    name: "SEO basics",
    when: "a site exists but Google does not bring anyone",
    output: "the fixes in the order that moves the needle, plus the pages to write",
    brief:
      "Check and fix in this order: indexable (no noindex, sitemap submitted), one clear H1 with the thing people search, title under 60 characters with the place or the job, meta description written like an ad, LocalBusiness/Product schema, fast first byte, images with alt. Then the content plan: for each of the 5 questions customers ask on the phone, one page in their words, with the price, the area served and the answer in the first paragraph. Name the pages to write this month and the internal links between them.",
  },

  /* ---------- design ---------- */
  {
    id: "web-wcag",
    area: "design",
    name: "Web / WCAG 2.2",
    when: "any page that has to be readable and usable by everyone",
    output: "the layout rules and the checks that must pass",
    brief:
      "Rules: contrast 4.5:1 for body text and 3:1 for large text and UI borders; visible focus ring on every control, never removed; touch targets at least 44×44 px with 8 px between them; the page works at 200% zoom and at 320 px wide without horizontal scroll; text stays readable without colour alone (add an icon or a word); every input has a label, every image an alt, every error a message next to the field and a summary at the top; forms keep the user's values after an error; keyboard order follows the visual order; motion respects prefers-reduced-motion; the language is set on <html>. Deliver the page with these applied and list which of them you verified how.",
  },
  {
    id: "ios-hig",
    area: "design",
    name: "iOS / Apple HIG",
    when: "an iPhone-first app or screen",
    output: "navigation, layout and control choices that feel native",
    brief:
      "Use a tab bar for 2–5 top destinations, a navigation stack with a large title for depth, sheets for short tasks (with a grabber and a way out), and the Dynamic Island safe area respected. Respect the 44 pt tap target, keep the primary action bottom-right on iOS, use the system font at the system sizes, support Dark Mode with semantic colours, and let text grow with Dynamic Type. Never put a destructive action next to a primary one without separation. Back gestures, swipe actions, and the keyboard must all work. Describe each screen as: what the user sees, what the one primary action is, and what changes when the text is 200%.",
  },
  {
    id: "android-m3",
    area: "design",
    name: "Android / Material 3",
    when: "an Android app or a cross-platform screen that should feel Android",
    output: "Material 3 structure: colour roles, top app bar, FAB, lists",
    brief:
      "Use the M3 colour roles (primary, on-primary, surface, surface-variant, error) instead of raw hex, a large top app bar, one floating action button for the main creation, navigation bar with 3–5 destinations, and chips for filters. Tap targets 48 dp, 8 dp spacing grid, elevation by tonal surface rather than shadow, and a ripples-on-press state everywhere. Support the system back gesture, predictive back, and edge-to-edge with insets. Say, per screen, the colour roles used and what the FAB does — if the FAB has no obvious job, there is not one.",
  },
  {
    id: "dashboard-design",
    area: "design",
    name: "Dashboard",
    when: "numbers that must be understood in five seconds",
    output: "the hierarchy, the charts, and the empty states",
    brief:
      "One question per screen: what decision does this page help make? Top row: 3–5 numbers with their comparison (vs last period) and the direction, spelled out in words. Then one chart that answers the question (line for time, bar for comparison, never a pie for more than 3 parts, no 3D), then the table with the detail. Grey the chrome, colour only the meaning, and never colour more than two things. Every number has a unit, a period and a source. Write the empty state, the loading skeleton, the 'no permission' state, and what the page looks like with 10× the data.",
  },
  {
    id: "landing-page",
    area: "design",
    name: "Landing page",
    when: "one page that must turn a stranger into a lead",
    output: "the sections in order, with the actual copy",
    brief:
      "Order: the promise in the H1 (what they get, in their words, with the place if it is local), a sub-line saying for whom and the proof, the one action (button text that names the action and the result), the proof block (a real number, a real name, a photo of the work), how it works in 3 steps, the offer with the price or 'from', the questions that stop people (price, delay, guarantee, area), and the closing action. One idea per screen, no carousel, no autoplay video, no stock faces. Write every line of the copy, including the button and the error message after the form.",
  },

  /* ---------- build (Aegis) ---------- */
  {
    id: "plan-first",
    area: "build",
    name: "Plan before you edit",
    when: "any task bigger than a one-line fix",
    output: "a plan with the real baseline, the files touched and the proof",
    brief:
      "Before writing code: restate the request as one acceptance sentence; list what already exists (files, contracts, owners) and read the smallest source of each; name the change at its canonical owner instead of a new parallel path; list every file you will touch and why; list what you will NOT touch; write the checks that will prove it works, including the regression risk; note what you are retiring (old path, fallback, dead flag) with the trigger. Then write the code in small steps, running the checks as you go. If a step needs something the user must decide, ask once, not five times.",
  },
  {
    id: "systematic-debug",
    area: "build",
    name: "Systematic debugging",
    when: "something broke and the first fix did not work",
    output: "the root cause, the smallest honest fix, and the test that proves it",
    brief:
      "1) Reproduce and read the whole error, not the last line. 2) Locate the value that is wrong and where it was last correct — that is the owner of the bug. 3) Say the hypothesis out loud and design the smallest check that could disprove it (a log, a curl, a one-line test) before editing. 4) Fix at the owner: the smallest sufficient repair, not the smallest diff. 5) Re-run the check and the neighbouring behaviour. Three failed fixes means the architecture is wrong — stop and say so. Never ship a fix you could not observe working.",
  },
  {
    id: "verify-before-done",
    area: "build",
    name: "Proof before “done”",
    when: "before saying finished / fixed / deployed",
    output: "the evidence block, with what it does not cover",
    brief:
      "Never claim completion from reading your own diff. Run the fresh check now and report: the action performed, the result (status, count, timing), the scope it covered, the scope it did not, the residual risk, and a confidence grade — A (target + regression proven), B (target proven, bounded risk), C (partial, no completion claim). Quote the number, not the adjective. If a check could not be run, say which and what would be needed. Anything destructive or irreversible needs explicit permission first, not broad agreement.",
  },
  {
    id: "security-audit",
    area: "build",
    name: "Security audit",
    when: "a site, an API or a feature is about to be trusted with someone's data",
    output: "phases covered, findings with evidence and severity, what was not covered",
    brief:
      "Work in four phases and say which phase each line belongs to. RECON: what is exposed to the internet, what talks to what, where the trust boundary really is (not where the diagram says), who can call each entry point without a session. ATTACK CLASSES to walk through, skipping only out loud: broken access control and IDOR (does an id in the URL belong to the caller?), authentication and session (fixation, long-lived tokens, logout that does not revoke), injection at every sink (SQL, shell, template, header, path), SSRF on any server-side fetch of a user URL, file upload (type, size, name, where it is served from), secrets in code or in the client bundle, mass assignment, rate limits on the endpoints that cost money or send mail, and the dependency chain. VALIDATION: a finding needs the request and the response that prove it — reproducibility first, severity second; drop anything you could not show. REPORTING: severity, what an attacker does with it, the smallest fix, and the class of mistake so it is not repeated; end with what this audit did not cover. Never write 'the site is secure'.",
  },
  {
    id: "code-review",
    area: "build",
    name: "Code review",
    when: "before merging, or when someone else's patch lands on your desk",
    output: "findings ordered by damage, each with the line and the fix",
    brief:
      "Read the diff for: wrong behaviour at the edges (empty, huge, missing, slow), a new owner for something that already had one, a fallback that hides a failure, an error swallowed, a secret or a key in the code, a query in a loop, a check that cannot fail, a test that tests the mock. Then comment only on what matters, each as: what breaks, when, and the smallest change that fixes it. Say plainly when the patch is fine. Do not rewrite style the project already accepts.",
  },
  {
    id: "security-review",
    area: "build",
    name: "Security review",
    when: "a form, an upload, a login, a public endpoint",
    output: "the exposure list, what an attacker does first, the fixes",
    brief:
      "Walk the surface: who can call this without an account, what they can send, where it is stored, who can read it back, what it costs to abuse. Check: authentication and authorisation at the server (not the UI), input limits and type checks, output escaping, uploads (size, type, real content, where they land), SSRF (only public http(s), no redirects to internal addresses), rate limits per account and per IP, secrets in env and never in the bundle, logs without personal data, and the error that leaks a stack trace. For each finding give the realistic attack (one sentence) and the fix at the right layer, then the one you would fix first.",
  },

  /* ---------- learn ---------- */
  {
    id: "study-vault",
    area: "learn",
    name: "Study vault",
    when: "a document has to become knowledge you can be tested on",
    output: "a map, one note per area, the traps, and the glossary",
    brief:
      "Read the source and find its own structure — do not impose one. Produce: a map of contents with one line per area; for each area 4–6 self-contained key points (the facts, numbers and rules that matter), a short explanation with the example that makes it click, and 1–3 traps (the mistake people actually make). Add the glossary of words the reader must own. Rules: only what the source supports, no filler, no 'introduction' or 'conclusion' sections, and if the source is thin then fewer areas rather than vaguer ones.",
  },
  {
    id: "quiz-master",
    area: "learn",
    name: "Quiz design",
    when: "testing knowledge without giving it away",
    output: "questions whose answers only someone who studied can pick",
    brief:
      "Every question tests one named concept and is answerable only from knowing the material: ask about behaviour, purpose, output, or a scenario — never a wording detail, never the answer echoed in the options, never '(all of the above)'. Four options, three of them real misconceptions from the same domain, none carrying a hint ('recommended', 'obviously', the longest one). Put the right answer in a different position each time. Mix easy / medium / hard, and for each question write why the right one is right and why the tempting wrong one is wrong. When re-testing a weak concept, change the context, never the same sentence.",
  },
  /* ---------- research ---------- */
  {
    id: "research-question",
    area: "research",
    name: "Research question",
    when: "a vague interest has to become a question a study can answer",
    output: "one question, its scope, its variables and what would count as an answer",
    brief:
      "Turn the topic into a question that can be answered with evidence. Produce: three candidate questions ranked, and for the winner — the population, the phenomenon, the comparison if any, the outcome, the time window; the concepts that must be defined operationally (how they will be measured, with what instrument); the scope limits (what this study will NOT cover, said out loud); the three literatures it sits between; and the finding that would make you change your mind. Name the confounders and the likely sampling problem. Refuse a question that cannot be answered with the means the author has — then offer the version that can.",
  },
  {
    id: "literature-matrix",
    area: "research",
    name: "Literature matrix",
    when: "a pile of papers has to become an argument instead of a list",
    output: "a matrix of sources, the camps, the contradictions and the gap",
    brief:
      "For each source record: what it studied, on whom, with what method, what it found, its main limit, and the sentence you would quote. Then group the sources into 2–4 camps by what they claim — not by year or author. Show where the camps agree (the settled ground), where they contradict each other (and whether the contradiction is method, sample or definition), and which question no camp answers. End with the gap stated as one sentence the author's study can fill. Never invent a source; if a claim has no source, mark it 'unsupported' rather than decorating it.",
  },
  {
    id: "method-design",
    area: "research",
    name: "Method design",
    when: "the study has to be repeatable, ethical and actually feasible",
    output: "design, sample, instruments, procedure, analysis and ethics",
    brief:
      "Design the study so a stranger could repeat it. Produce: the design and why it fits the question; the sample (who, how many, how recruited, inclusion and exclusion, and a power or saturation argument that is honest about its assumptions); the instruments and their validity; the exact procedure step by step with timings; the variables and how each is coded; the analysis plan named in advance with the test for each hypothesis; the threats to validity and how each is handled; and the ethics (consent, data protection, storage, who can see the raw data, how long it is kept). If the plan cannot be carried out with the resources named, say so and give the smaller study that can.",
  },
  {
    id: "review-screen",
    area: "research",
    name: "Screening & PRISMA",
    when: "a review needs reproducible inclusion, not cherry-picking",
    output: "criteria, the flow of records, the extraction table, the bias check",
    brief:
      "Build the systematic-review scaffolding: the search strings per database, the inclusion and exclusion criteria written as decision rules, the screening procedure (title/abstract then full text, two passes, how disagreements are settled), and the PRISMA flow with the numbers at every stage. Then the extraction table columns and the quality/bias appraisal you will apply to each study. Flag the places where a reviewer could bend the rules and add the guard. If the number of included studies is small, say what that means for the strength of the conclusion instead of over-claiming it.",
  },
  {
    id: "referee-report",
    area: "research",
    name: "Referee report",
    when: "a paper has been read and the author needs the honest verdict",
    output: "a structured review: summary, major, minor, recommendation",
    brief:
      "Review the paper as a demanding but fair referee. Produce: a two-line summary of what the paper claims; the contribution judged against what already exists; then major issues ordered by how much they threaten the conclusion — each one naming the page or claim, why it is a problem, and what would fix it; then minor issues (clarity, citations, figures, statistics reporting); then the questions the authors must answer. Check specifically: is the claim supported by the data shown, is the method described well enough to repeat, are the statistics reported with effect sizes and uncertainty, and does the discussion admit the limits. End with a recommendation and the one change that matters most.",
  },
  {
    id: "whole-source",
    area: "build",
    name: "Whole source",
    when: "a book, a contract or a codebase is bigger than the window and the answer is in one paragraph of it",
    output: "the answer with the section it came from, what was read, and how much of the source was actually opened",
    brief:
      "Do not summarise from the beginning of a long source and hope. First map it: the sections and their sizes, so you know where each kind of answer lives. Then search by meaning, not by keyword alone — write the question as it would appear in the source, and open the sections that score highest, whole, before quoting anything. Read at most what the question needs, and say how much you read. Answer only from what you opened: every claim carries the section name and number, and a quote of the sentence it rests on. When the source does not contain the answer, say that plainly and name the nearest place it does talk about the subject. Never invent a clause, a page or a line. When the source is code, the same discipline: the file map first, then the files the change touches read in full, then the callers of each symbol you plan to change.",
  },

];

export function getSkill(id: string): Skill | undefined {
  return SKILLS.find((skill) => skill.id === id);
}

export function skillsOf(area: SkillArea | "all"): Skill[] {
  return area === "all" ? SKILLS : SKILLS.filter((skill) => skill.area === area);
}

export const SKILL_IDS = SKILLS.map((skill) => skill.id).join(", ");
