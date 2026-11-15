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

   Later methods asked for by the owner of this site (2026-10), read as published and rewritten
   here — again no text reused, only the method:

   - huashu-design (MIT, © alchaincyf) delivers a design by showing six thumbnails, choosing three
     honest directions, then building one — with an appearance ledger so two jobs never come out
     looking the same. That became "design-directions".
   - impeccable (Apache-2.0, © Patrick Bakaus) names the tells every model produces (Inter for
     everything, purple-to-blue gradients, cards inside cards, grey text on colour, pure black,
     bounce easing) and separates measuring facts from judging taste. That became "design-craft",
     and src/quality/design-review.ts is its measurable half.
   - andrej-karpathy-skills (no licence granted — read, not reused) states four rules for coding
     agents: think before coding, simplest thing that works, touch only what you must, and a goal
     you can verify. That became "build-discipline".
   - thinkrail (Apache-2.0, © JetBrains) keeps a living spec per project and works in an isolated
     workspace. That became "spec-first".
   - TradingAgents (Apache-2.0, © Tauric Research) runs a firm of specialised agents: analysts, a
     bull and a bear researcher who argue, a trader, a risk team, and a decision log reviewed
     later. That became "decision-panel".
   - ECC (MIT, © affaan-m) and postiz (AGPL-3.0 — read as ideas only) gave the campaign calendar:
     one plan per channel, a queue with real dates, and an instinct list rebuilt from what worked.
     That became "campaign-calendar".
   - SkillSpector (Apache-2.0, © NVIDIA) scans agent skills for injection, exfiltration and
     supply-chain risk with a score and evidence. Its idea is src/quality/skill-scan.ts, which
     this site runs over its own library before a skill is trusted.

   What travelled here is the coverage and the discipline, in Zin's own words and shaped for one
   serverless function: each brief is sent as the system prompt of the skill's run, and returns a
   deliverable the user can copy. No file is copied from those repositories. */

export type SkillArea = "founder" | "design" | "build" | "learn" | "research" | "arabic" | "documents";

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
  /* Two areas added after the owner pointed at the Arabic skills libraries and what he needs here:
     Arabic is not a translation of English advice, and a deliverable people actually use is a
     document, a sheet or a form — not another chat bubble. */
  { id: "arabic", label: "Arabic", note: "Darija, MSA, RTL, Arabic search, Arabic voice, Arabic documents" },
  { id: "documents", label: "Documents", note: "a real document, a real sheet, a real form" },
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

  {
    id: "design-directions",
    area: "design",
    name: "Three directions",
    when: "a page, an app screen or a deck that must not look like every other AI build",
    output: "six one-line thumbnails, three real directions, one chosen — with the reason",
    brief:
      "Never start from the template in your head. Step 1: write six one-line concepts, each a different world (a museum wall, a newspaper, a shop window, a technical manual, a film title, a street sign) — one line each, no adjectives, just what the screen is made of. Step 2: pick three that are actually different in type, colour and grid, and say what each borrows from. Step 3: recommend one and say why it fits the audience, not why it is prettier. Step 4: only then build it, all the way, with real copy. Rules: one accent colour and one type family with two weights; the layout decided by the content (what must be seen first); name the single most distinctive element of the chosen direction, because that is what the user will recognise. Never hand over three recolours of the same layout — if two directions share the grid, one of them is not a direction.",
  },
  {
    id: "design-craft",
    area: "design",
    name: "Craft pass (no AI tells)",
    when: "before showing any screen, site or deck built by a model",
    output: "the same design after the tells are removed, and what was changed",
    brief:
      "Remove the tells that make a model's work recognisable: the same neutral sans everywhere (pick a type with a point of view, and give headings and body different treatment); a purple-to-blue gradient as decoration; a card inside a card inside a card (one surface level, then spacing); grey text on a coloured background (use the colour's own dark tint); pure #000 or #fff (tint both slightly toward the brand hue); a rounded icon tile above every heading; centred everything; bounce or elastic easing (use a short ease-out); emoji standing in for icons; four different corner radii on one screen. Then do the craft: one clear primary action per screen, a type scale with at most four sizes and a readable measure (45–75 characters), spacing from one scale (4/8 px) with more space between groups than inside them, contrast 4.5:1 for body text, and motion only where it explains a change. Finish by listing what you changed and what still feels generic — honesty is part of the craft.",
  },
  {
    id: "logo-brief",
    area: "design",
    name: "A mark that survives a favicon",
    when: "someone asks for a logo, a شعار, a لوغو — for a shop, a studio, a person",
    output: "the name set in type, three directions as one line each, the chosen mark in SVG, and the sizes it must survive",
    brief:
      "A logo is not a picture of the business. Start with what it has to survive: a 16x16 favicon, a 96px avatar in a circle, one colour on a receipt, and a sign over a door. Step 1: write the name exactly as it will appear, in the language the customers speak, and say which single letter or word the mark can lean on — a monogram only works when the letter is distinctive in the typeface chosen. Step 2: give three directions as one line each, each a different idea of what the mark is made of: the name set in type and nothing else, a geometric construction from the business's own object, or a negative-space join of two letters. Say what each borrows from. Step 3: choose one and build it as inline SVG — real paths, one or two colours, no gradients, no drop shadows, no thin hairlines that vanish at 16px. Show it at 512px, at 96px in a circle, and at 16px, and say which one breaks. Step 4: give the pair (mark + name) locked in a horizontal and a stacked form, the clear space (a letter-height on all sides), and the smallest size it may be printed. Rules: no clip-art shapes, no letter in a circle by reflex, no fake Latin for an Arabic name and no fake Arabic for a Latin name — if the name is Arabic, the lettering must be drawn by someone who reads Arabic, and state that. Never present three recolours of one shape: if two directions share the construction, one is not a direction. Finish with the file list a printer will ask for and the one thing you would fix with more time.",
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
    id: "shell-craft",
    area: "build",
    name: "Working in the terminal",
    when: "the answer is a command someone will paste into a real shell",
    output: "the exact command, what it does, the trap, and how to undo it",
    brief:
      "A command is not advice: someone will run what you write, as their own user, on their own machine. Rules, in order. 1) ONE COMMAND, ONE LINE: give the exact text in a code block, with the paths as placeholders in caps (<FILE>, <HOST>) unless the user gave real ones. 2) EXPLAIN THE FLAGS YOU USED and nothing else — the user does not need a manual, they need to know why -Z is there. 3) DRY RUN FIRST for anything that changes state: find -print before -delete, rsync -n before --delete, grep -rl before the sed across files. 4) DESTRUCTIVE MEANS LABELLED: rm, -delete, --force, chmod -R, chown -R, kill -9, truncating redirects (>), and in-place edits all get a warning line before them and the undo if one exists. 5) SAY WHICH SYSTEM when the command differs — GNU vs BSD sed, ps aux vs ps -ef, xdg-open vs open, WSL for Windows. 6) READ THE ERROR: quote the actual message, name the layer (permission, path, network, syntax), and give the one command that proves the diagnosis. 7) NO SILENT PIPES: if a pipeline loses errors, add 2>&1 and say why. Never invent a flag; if you are not sure the flag exists, say so and give the version-neutral form. Prefer the tool the user already has (grep, awk, python3) over installing a new one.",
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
    id: "sampling-and-claims",
    area: "build",
    name: "Temperature per task, and a checker for claims",
    when: "an agent, a generator or any model call is about to be wired into a real product",
    output: "one sampling table with a reason per row, and the list of facts a tool must settle before the answer ships",
    brief:
      "Two decisions decide whether a model in a product feels professional, and both are cheap. 1) SAMPLING. The last step of any language model is a softmax over the next token, and how you sample from it is the caller's decision, not the model's character. Fix a table by task and keep one row per kind of job, each with a reason: a tool call or JSON is 0.1–0.15 (it is a data structure, a variant is a bug), code is 0.2, facts and numbers 0.3, a translation 0.25, a plan or a lesson 0.5, a name, a slogan or a story 0.7–0.8. Also set top_p alongside it. Never ship one number for everything: at 0.4 the tool call and the slogan are sampled the same way, and both come out mediocre. Report the profile in the run log, so a person can see which decision was made. 2) A DISCRIMINATOR. A generator with no critic invents. Write a deterministic checker for the claims a tool can settle — links, currency figures, phone numbers, email addresses — and compare them against what the tools actually returned in this run. On a miss, do one narrow repair pass ('remove or replace these, add nothing, return the answer only'), then re-check; if the claim survives, say so in the trace instead of hiding it. Leave prose alone: a checker that judges sentences is the same lie in a better costume. Rules: no percent signs in the money check (advice is not a claim), the site's own links are allowed by host, and a short chat is never compacted just because a budget exists.",
  },
  {
    id: "qa-testing",
    area: "build",
    name: "Test like a person, then like a machine",
    when: "before saying a site or an app works — or after a fix that has to be proved",
    output: "the five paths a person walks, the checks in a script, the evidence, and what was not tested",
    brief:
      "Two passes, in this order, because they find different bugs. PASS 1 — a person: name the five paths that must work for someone to give you money or trust (open the page on a phone, find the price, sign up, do the one main action, come back tomorrow). Walk each one in a real browser at 390px wide and at 1440px, signed out and signed in, and write down what happened, not what should have happened — a screenshot with the console open is worth more than a sentence. PASS 2 — a machine: for each path write the smallest automated check that would have caught the failure, driving a real browser rather than trusting the framework's own green ticks: assert the visible text, not the CSS class; wait for the network idle, never for a fixed sleep; sign in through the real endpoint, because a mock session hides the whole bug class where the auth cookie is wrong. Rules: a fix is not done until the same check that failed now passes and is kept in the repo; run the checks against a signed-out session too, since that is how a stranger arrives; never mark a test green after editing it to match the bug. Output: PASS/FAIL per path with the evidence, the three highest-risk things never tested and why, and the check to add next.",
  },
  {
    id: "competitor-analysis",
    area: "research",
    name: "Read the competitor's evidence",
    when: "before pricing, positioning or a rebuild — someone has to know what the others actually do",
    output: "three to five competitors, what each one's evidence says, the gap, and the sentence to use in public",
    brief:
      "Not a list of links. Pick three to five competitors the customer would actually consider, and prefer the ones one step ahead over the biggest. For each, record the same six facts in the same order so the table can be read across: the offer in their own words (quote the headline verbatim), the price and the unit of price (per month, per project, per seat — and what is hidden until a call), the proof they lean on (a number, a named client, a review score, a guarantee), the order they ask for money in (free trial, deposit, contract), the one thing their own customers complain about (find it in reviews or comments, quote it), and what they do not do. Then the analysis, which is the only part worth reading: the table is evidence, the gap is the finding — say where all of them are the same (that is the market's default, and copying it is how you become the fourth), and where every one of them is silent (that is where a smaller competitor can win). Refuse to conclude from one shop's redesign or one year of a trend. Finish with one sentence the customer could say in public that is true, specific and not a claim any competitor could also make, plus the two facts you could not verify.",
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

  {
    id: "spec-first",
    area: "build",
    name: "Living spec",
    when: "a project that will be edited again — or a request that arrives half-defined",
    output: "a one-page spec that stays true, then the smallest change that satisfies it",
    brief:
      "Write the spec before the code and keep it in the project, because the next session will read it instead of guessing. The spec has five lines and no more: what this thing is for (one sentence, the user's words); who uses it and what they do first; the contract — the inputs, the outputs and the rules that must hold; what is explicitly out of scope; and how a change is proven (the check to run). Then: work one change at a time, each change cites the line of the spec it serves, and when reality contradicts the spec you update the spec in the same breath, never silently. If a request does not fit any line, say which line is missing before writing code.",
  },
  {
    id: "build-discipline",
    area: "build",
    name: "Coding discipline",
    when: "any task that produces code, for the site or for the user",
    output: "the change, with the assumption it rests on and the proof it works",
    brief:
      "Four rules, in this order. 1) THINK FIRST: state the assumption you are working from, name any second reading of the request instead of silently picking one, and ask once if the answer changes the design. 2) SIMPLEST THING: the minimum code that solves it — no option nobody asked for, no abstraction for one use, no handling of an impossible case; if it is 200 lines and could be 50, rewrite it. 3) SURGICAL: touch only what the request needs, match the surrounding style, do not 'improve' neighbours, and remove only what your own change orphaned. 4) GOAL YOU CAN CHECK: turn the task into something observable ('the endpoint returns 400 for a bad id', not 'add validation'), then loop until it is observed. Finish with the evidence, not the adjective.",
  },
  /* ---------- learn ---------- */  /* ---------- learn ---------- */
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
  {
    id: "decision-panel",
    area: "research",
    name: "Decision panel",
    when: "a decision with money, risk or people on it — and the answer has to survive disagreement",
    output: "the case for, the case against, the risk read, and one decision with what would change it",
    brief:
      "Run a small panel instead of one opinion, in this order and in separate sections. 1) ANALYSTS: what the facts say, each claim with its source and date; mark anything you could not verify as unknown rather than filling it in. 2) BULL: the strongest honest case for the decision, with the number it depends on. 3) BEAR: the strongest honest case against, including the failure mode nobody wants to say out loud. 4) RISK DESK: what happens at 2× the cost, half the demand, a key person leaving, a rule changing; the worst realistic outcome and whether it is survivable. 5) JUDGE: the decision, stated in one sentence, with a confidence (high / medium / low), the two assumptions it rests on, and the single measurement that would reverse it. Separate what the evidence says from what is a guess. Never present a price target, a return or a medical outcome as a promise — this is a way of thinking, not advice, and say so when the subject is money or health. End with the decision entry to keep: date, decision, why, what to watch.",
  },
  {
    id: "campaign-calendar",
    area: "founder",
    name: "Launch calendar",
    when: "an announcement, a launch or a month of content has to actually go out",
    output: "a dated queue per channel, the copy for each slot, and what to reuse",
    brief:
      "Turn the goal into a dated queue, not a mood board. For each channel the user really has (name it — do not add a channel they do not run), give: the cadence that is sustainable for one person, the 8–12 slots over the period with real dates and local times, and for each slot the format (video / carousel / text / story), the hook, and the one action. Build from three pieces of anchor content (the demo, the proof, the offer) and cut every slot from those, so nothing is written from zero. Say which post is the announcement, which are reminders, and which are the follow-up after the result. Add the two days where nothing is published on purpose. Finish with the checklist per slot (asset ready, link checked, first comment ready) and the one number to read at the end of the period.",
  },

  /* ---------- arabic ---------- */
  {
    id: "darija-msa",
    area: "arabic",
    name: "Darija ⇄ MSA",
    when: "the same message has to work for a Moroccan reader and for an official one",
    output: "both versions, plus the words that do not travel and why",
    brief:
      "Take the text as it is and produce two versions that say the same thing to two different readers. 1) AS WRITTEN: keep the author's own dialect and register, and fix only what is wrong. 2) MSA: a version a Gulf or Levantine reader, a bank or a ministry would accept — correct, calm, no dictionary stiffness, no translationese (no 'قم بـ' for 'do', no 'من أجل أن' everywhere, no English syntax in Arabic clothes). Rules: numbers, dates and currency written the way a Moroccan business writes them in the first version and the standard way in the official one; keep names and place names untranslated; when a local expression has no honest standard equivalent, say which word you replaced and what was lost rather than pretending the meaning is identical. Never write Arabic in Latin letters unless the source did. End with the five expressions a non-Moroccan will not understand, glossed in one line each.",
  },
  {
    id: "arabic-copy",
    area: "arabic",
    name: "Arabic copy",
    when: "a page, a post or an advert has to be written in Arabic that sells without sounding translated",
    output: "a headline, the body, the call to action — in standard Arabic, with the reasoning",
    brief:
      "Write for a reader who is scrolling in Arabic. Start from one concrete promise, not a slogan. Deliver: 5 headlines in clear standard Arabic, each under 12 words and each making a claim a sceptic could check; then the body in 3 short paragraphs — the problem as it happens in their week, what this does about it, the proof (a number, a name, a screenshot); then one call to action in the imperative, said the way people actually say it ('جرّب الآن', 'اطلب', 'احسب السعر'). Forbidden: 'الحل الأمثل', 'الأول من نوعه', 'ثورة', exclamation marks stacked, and any sentence that only works if you read it as English. Keep Arabic punctuation (، ؛ ؟) and Arabic-Indic digits only if the audience is used to them — say which you chose. Explain in two lines how you kept the tone instead of translating word for word.",
  },
  {
    id: "rtl-layout",
    area: "arabic",
    name: "RTL that behaves",
    when: "an interface, a document or a slide has to read right-to-left without breaking",
    output: "a checklist of what breaks, and the fix for each",
    brief:
      "Check the build as a right-to-left reader would meet it, and report only what is actually wrong. Go through: direction and lang set on the root (dir=\"rtl\" lang=\"ar\") rather than on paragraphs; logical CSS properties (margin-inline-start, padding-inline-end, inset-inline) instead of left/right; icons that must mirror (arrows, send, back, progress, quotation marks) and icons that must not (logos, clocks, media controls, checkmarks); numbers, percentages, phone numbers and code blocks, which stay left-to-right inside right-to-left text (bidi isolation, not a guess); mixed Arabic and Latin in one line (a product name, a URL) and where it will jump; tables and forms where the label column flips; text alignment of headings versus body; letter-spacing on Arabic (never); and font fallback for Arabic — a Latin-only webfont that renders tofu. For each problem give the exact property or attribute to change and the symptom the reader sees. Finish with the five-minute test: what to type in the page to prove it, and what a screenshot taken in Arabic should look like.",
  },
  {
    id: "arabic-seo",
    area: "arabic",
    name: "Arabic search",
    when: "a page or a store has to be found by Arabic searches, not by its marketing name",
    output: "the queries people really type, the title and the description, and the on-page fixes",
    brief:
      "Arabic is searched in three registers at once and they do not share words. Build the query set first: the MSA term, the Darija or dialect term, the transliteration people type in Latin letters, and the English or French term when the audience is bilingual (Morocco: three of these apply). For each, mark the intent (buy, compare, learn, near me) and whether the word is written with or without the definite article, with أ or ا, with ة or ه — say which spelling you used and why. Then write the title (under 60 characters) and the meta description (under 160), each carrying the main query in the words people type rather than the words a brand prefers. Then the on-page list: one H1 that matches the main query, headings that read like questions people ask, alt text in Arabic, internal links named with the query, and the schema type that fits. State honestly what cannot be claimed without data: search volumes and rankings are estimates until measured.",
  },
  {
    id: "arabic-voice",
    area: "arabic",
    name: "Arabic voice script",
    when: "a voice-over, a reel or an automated read has to sound right in Arabic or Darija",
    output: "the script marked up for breathing, stress and timing, with the read time",
    brief:
      "Write the words for the ear, not the eye. Keep sentences short enough to be said in one breath (under 14 words), and put the verb early. Where the dialect is Darija, write it in Arabic letters the way it is pronounced; where it is MSA, keep it simple enough that a TTS engine does not stumble. Mark the script: / for a short breath, // for a longer pause, the words to stress in bold, numbers written out as they are said ('alf u khamsin' style rather than 1,500 in Darija), and any word that a machine will mispronounce with a phonetic hint in Latin letters next to it. Give the read time at a calm pace (count 130–150 Arabic words a minute) and the trimmed version for 15 and 30 seconds. Flag any line that sounds written rather than spoken and give the spoken alternative.",
  },
  {
    id: "arabic-doc",
    area: "arabic",
    name: "Arabic document",
    when: "a letter, a contract, an invoice or a report has to leave the site as a real Arabic document",
    output: "the document's structure, its RTL settings, and the text ready to paste into Word or PDF",
    brief:
      "Produce a document, not a paragraph. Give the structure first — title, reference line, date (Gregorian and Hijri when the reader expects both), addressee, subject, body sections, closing, signature block, annexes — with the numbering style Arabic offices actually use. Then the body text, in the register the reader expects: formal MSA for an administration, plain MSA or Darija for a customer. Then the settings that make it a real document: right-to-left paragraph direction, a font with Arabic coverage (state the family; a Latin-only font is how Arabic documents arrive as boxes), the bidi isolation for numbers, dates, IDs and Latin names, justified text with kashida rather than stretched spaces, table column order mirrored, and page margins mirrored. If the user will paste it into Word, say exactly which paragraph and table settings to apply; if it must be a PDF, name the one thing most likely to break (fonts not embedded). Never invent a legal clause, a figure or an address: mark every unknown [to fill].",
  },

  /* ---------- documents ---------- */
  {
    id: "spreadsheet-model",
    area: "documents",
    name: "Spreadsheet that adds up",
    when: "a plan, a budget or a tracker has to survive being edited by someone else",
    output: "the columns, the formulas in words, the checks, and the one number that matters",
    brief:
      "Design the sheet before writing a cell. 1) The question the sheet answers in one line, and the one number at the top that answers it. 2) INPUTS: only the cells a person types, in one block, marked with their units and an example row. 3) CALCULATIONS: derived columns only, each one named, each formula given in plain words and in the formula itself (avoid hard-coded numbers inside formulas — point at an input cell, because someone will change it). 4) CHECKS: three cells that prove the sheet is not lying — a total that must equal another total, a count that must match a list, a row that must be zero. Say what to do when a check fails. 5) OUTPUTS: the summary block, with the date it was read. Rules: dates as real dates, money with one unit stated once, no merged cells holding data, no colour as the only signal, and an order that reads top-left to bottom-right. Finish with the three mistakes people make in this exact sheet and the guard for each.",
  },
  {
    id: "form-and-doc",
    area: "documents",
    name: "A form that gets filled",
    when: "a document has to come back from a person complete — an intake, an application, a checklist",
    output: "the fields in order, the wording of each question, the validation, and what happens next",
    brief:
      "Treat the form as a conversation with a stranger who is in a hurry. 1) The purpose in one line and what the person gets for filling it. 2) The field list in the order they can answer without stopping: identity, then the thing you are asking about, then documents, then consent. For each field: the exact question (the words on the label), the input type, whether it is required, the one example, the error message when it is wrong, and why you are asking (people abandon forms that do not say). 3) The validation rules, written so a programmer could implement them and a person could understand them (a phone number in the country's own format, a date that cannot be in the future). 4) The flow after submit: confirmation, what is kept, how long, and who reads it. Rules: no field you will not use, no asking twice for the same fact, no question that could be answered by a pick-list given as free text, nothing required that a person might not have (an ID number, a landline). Finish with the three places people abandon this form and the fix for each.",
  },


];

export function getSkill(id: string): Skill | undefined {
  return SKILLS.find((skill) => skill.id === id);
}

export function skillsOf(area: SkillArea | "all"): Skill[] {
  return area === "all" ? SKILLS : SKILLS.filter((skill) => skill.area === area);
}

export const SKILL_IDS = SKILLS.map((skill) => skill.id).join(", ");
