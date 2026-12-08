import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

/* The app's database: Neon Postgres (free plan, added from the Vercel Marketplace, which sets
   DATABASE_URL). Accounts, token balances, the token ledger, payments and the admin settings
   live here. Queries go over HTTPS (no connection pool to manage on serverless).
   DB_SCHEMA keeps local tests apart from production ("dev" locally, "public" on Vercel). */

let client: NeonQueryFunction<false, false> | null = null;

export function dbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

function db(): NeonQueryFunction<false, false> {
  if (client) return client;
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("The database is not connected (DATABASE_URL is missing).");
  client = neon(url);
  return client;
}

const SCHEMA = (process.env.DB_SCHEMA?.trim() || "public").replace(/[^a-z0-9_]/gi, "") || "public";

/** A table name qualified with the schema. */
export function t(
  name:
    | "users"
    | "ledger"
    | "payments"
    | "settings"
    | "attempts"
    | "plans"
    | "assets"
    | "agent_runs"
    | "mind_notes"
    | "mind_rules"
    | "learned_skills"
    | "ctx_docs"
    | "ctx_chunks"
    | "custom_tools"
    | "data_projects"
    | "data_records"
    | "sbx_sessions"
    | "reviews"
    | "lessons"
    | "learn_maps"
    | "pub_channels"
    | "pub_posts"
    | "pub_deliveries"
    | "graph_threads"
    | "graph_prompts"
    | "quotes"
    | "atelier_courses"
    | "chat_memories"
    | "chat_quality_log"
    | "chat_exam_runs"
    | "chat_revisions"
    | "inbound_leads"
    | "chat_action_proposals"
    | "iot_readings"
    | "chat_jobs"
    | "events"
    | "sentinel_events"
    | "sentinel_blocks"
    | "sentinel_clients"
    | "sentinel_checks"
    | "company_agents"
    | "company_agent_docs"
    | "company_agent_leads"
    | "live_agents"
    | "live_rtc_signals"
    | "published_sites"
    | "live_shows"
    | "live_comments"
    | "agent_audit"
    | "agent_memory"
    | "agent_projects",
): string {
  return `"${SCHEMA}".${name}`;
}

const MIGRATIONS = [
  `create schema if not exists "${SCHEMA}"`,
  `create table if not exists ${t("users")} (
     id text primary key,
     email text not null unique,
     name text not null default '',
     password_hash text not null,
     tokens bigint not null default 0,
     plan text not null default 'free',
     plan_status text,
     plan_renews_at timestamptz,
     billing_provider text,
     billing_customer text,
     subscription_id text,
     portal_url text,
     role text not null default 'user',
     banned boolean not null default false,
     session_version integer not null default 1,
     signup_ip text,
     signup_device text,
     device_id text,
     created_at timestamptz not null default now(),
     last_seen_at timestamptz
   )`,
  `create index if not exists users_signup_ip on ${t("users")} (signup_ip, created_at)`,
  `create table if not exists ${t("ledger")} (
     id bigserial primary key,
     user_id text not null references ${t("users")}(id) on delete cascade,
     delta bigint not null,
     balance_after bigint not null,
     kind text not null,
     feature text,
     note text,
     ref text,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists ledger_user on ${t("ledger")} (user_id, created_at desc)`,
  `create table if not exists ${t("payments")} (
     id text primary key,
     user_id text references ${t("users")}(id) on delete set null,
     provider text not null,
     kind text not null,
     product text,
     amount_cents integer,
     currency text,
     tokens bigint not null default 0,
     status text not null,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists payments_user on ${t("payments")} (user_id, created_at desc)`,
  `create table if not exists ${t("settings")} (
     key text primary key,
     value jsonb not null,
     updated_at timestamptz not null default now()
   )`,
  `create table if not exists ${t("attempts")} (
     key text primary key,
     count integer not null default 0,
     reset_at timestamptz not null
   )`,
  /* task_plan: a job that spans more turns than one context can hold. Steps live as JSON so the
     agent can move one forward without rewriting the rest. */
  `create table if not exists ${t("plans")} (
     id text primary key,
     user_id text not null,
     goal text not null,
     status text not null default 'open',
     steps jsonb not null default '[]'::jsonb,
     note text not null default '',
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now()
   )`,
  `create index if not exists plans_user on ${t("plans")} (user_id, updated_at desc)`,
  /* gallery: one index of everything a device made (images, video, decks, films, vaults), so the
     library can be read as a list instead of guessed from blob pathnames. */
  `create table if not exists ${t("assets")} (
     id text primary key,
     device_id text not null,
     kind text not null,
     title text not null default '',
     url text not null default '',
     meta jsonb not null default '{}'::jsonb,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists assets_device on ${t("assets")} (device_id, created_at desc)`,
  `create index if not exists assets_bytes on ${t("assets")} (device_id, kind, created_at desc)`,
  /* checkpoints: one row per agent run — the prompt, the tools it used in order,
     the answer it ended on — so the work can be read back months later */
  `create table if not exists ${t("agent_runs")} (
     id text primary key,
     user_id text not null,
     device_id text not null default '',
     prompt text not null,
     answer text not null default '',
     steps jsonb not null default '[]'::jsonb,
     ms int not null default 0,
     model text not null default '',
     created_at timestamptz not null default now()
   )`,
  `create index if not exists agent_runs_user on ${t("agent_runs")} (user_id, created_at desc)`,
  /* courses reprenables de l'atelier : l'état d'une course écrit après chaque mission, pour qu'une
     fonction tuée au milieu (maxDuration) ne fasse pas payer sans livrer. Une ligne par course. */
  `create table if not exists ${t("atelier_courses")} (
     id text primary key,
     owner text not null,
     run jsonb not null,
     charged int not null default 0,
     done boolean not null default false,
     updated_at timestamptz not null default now()
   )`,
  `create index if not exists atelier_courses_owner on ${t("atelier_courses")} (owner, updated_at desc)`,
  /* the decision boundary: when a person looks at what the agent decided and says "that was wrong",
     the run keeps the verdict and the reason. It is the human override the architecture asks for,
     and it is also how the agent learns — the reason becomes a note it reads before the next run. */
  `alter table ${t("agent_runs")} add column if not exists verdict text not null default ''`,
  `alter table ${t("agent_runs")} add column if not exists verdict_note text not null default ''`,
  /* which learned skills were in front of the agent during this run: the owner's verdict then moves
     those skills' record instead of vanishing into a log */
  `alter table ${t("agent_runs")} add column if not exists skills text[] not null default '{}'`,
  /* T133: what the critic decided about the answer that was sent (score, verdict, whether the site
     had to add a line of truth). One small jsonb, so /eval and /obs read the decision, not a guess */
  `alter table ${t("agent_runs")} add column if not exists grade jsonb`,
  /* what the user taught the agent in the chat: their formation, their rules, their
     facts. Kept per account, read back by /api/mind and injected into every run. */
  `create table if not exists ${t("mind_notes")} (
     id text primary key,
     user_id text not null,
     device_id text not null default '',
     title text not null,
     body text not null,
     source text not null default 'chat',
     tags text[] not null default '{}',
     hash text not null default '',
     created_at timestamptz not null default now()
   )`,
  `create index if not exists mind_notes_user on ${t("mind_notes")} (user_id, created_at desc)`,
  `create index if not exists mind_notes_hash on ${t("mind_notes")} (user_id, hash)`,
  /* The half of memory that has to be in front of the agent on every run: the corrections —
     "always Darija", "never a logo on my pictures", "free only". A proposal from the model is not
     law until the owner confirms it, and a retired rule is kept so it is not re-proposed as new.
     rule_key makes the same rule in different words one row, not two. */
  `create table if not exists ${t("mind_rules")} (
     id text primary key,
     user_id text not null,
     text text not null,
     kind text not null default 'fact',
     status text not null default 'proposed',
     source text not null default 'chat',
     rule_key text not null default '',
     approved_at timestamptz,
     created_at timestamptz not null default now()
   )`,
  `create unique index if not exists mind_rules_key on ${t("mind_rules")} (user_id, rule_key)`,
  `create index if not exists mind_rules_status on ${t("mind_rules")} (user_id, status, approved_at desc)`,
  `alter table ${t("mind_rules")} add column if not exists rule_key text not null default ''`,
  /* The learning loop: a procedure the agent worked out in a real run, written down so the next
     run of the same shape starts from it. Distinct from mind_notes (the owner's material) and from
     mind_rules (the owner's corrections): this one is the agent's own experience, and it carries
     its record — how many times it was used, how many of those worked — so a bad skill shows. */
  `create table if not exists ${t("learned_skills")} (
     id text primary key,
     user_id text not null,
     title text not null,
     use_when text not null default '',
     steps text not null default '',
     traps text not null default '',
     tags text[] not null default '{}',
     uses int not null default 0,
     wins int not null default 0,
     version int not null default 1,
     source text not null default 'run',
     status text not null default 'active',
     skill_key text not null default '',
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now()
   )`,
  `create unique index if not exists learned_skills_key on ${t("learned_skills")} (user_id, skill_key)`,
  `create index if not exists learned_skills_user on ${t("learned_skills")} (user_id, status, updated_at desc)`,
  /* A long document the account asked the agent to read whole: a book, a codebase dump,
     a set of pages. The document is kept once, cut into chunks, and every question is
     answered from the chunks that match — so a 300k-character source is readable in a
     window of 8k, with the coverage reported instead of hidden. */
  `create table if not exists ${t("ctx_docs")} (
     id text primary key,
     user_id text not null,
     title text not null,
     source text not null default 'paste',
     chars integer not null default 0,
     tokens integer not null default 0,
     chunks integer not null default 0,
     hash text not null default '',
     created_at timestamptz not null default now()
   )`,
  `create index if not exists ctx_docs_user on ${t("ctx_docs")} (user_id, created_at desc)`,
  `create table if not exists ${t("ctx_chunks")} (
     id text primary key,
     doc_id text not null,
     user_id text not null,
     seq integer not null default 0,
     heading text not null default '',
     body text not null,
     tokens integer not null default 0,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists ctx_chunks_doc on ${t("ctx_chunks")} (doc_id, seq)`,
  `create index if not exists ctx_chunks_user on ${t("ctx_chunks")} (user_id)`,
  /* Tools the agent wrote for itself during a job, tested before they were kept. They are
     ordinary rows: the account can read them, run them again, and delete them. */
  `create table if not exists ${t("custom_tools")} (
     id text primary key,
     user_id text not null,
     name text not null,
     description text not null default '',
     params text not null default '{}',
     code text not null,
     sample text not null default '',
     uses integer not null default 0,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists custom_tools_user on ${t("custom_tools")} (user_id, created_at desc)`,
  /* Zin Data — the backend a page built in the chat needs: a project has a slug and a key, and
     its records are ordinary JSON. Read/write rules are the project's own (open read, key write,
     or key for both), so a published page can call it from any origin without a session. */
  `create table if not exists ${t("data_projects")} (
     id text primary key,
     user_id text not null,
     name text not null,
     slug text not null unique,
     secret text not null,
     mode text not null default 'open',
     note text not null default '',
     created_at timestamptz not null default now()
   )`,
  `create index if not exists data_projects_user on ${t("data_projects")} (user_id, created_at desc)`,
  `create table if not exists ${t("data_records")} (
     id text primary key,
     project_id text not null,
     collection text not null default 'main',
     data jsonb not null default '{}'::jsonb,
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now()
   )`,
  `create index if not exists data_records_project on ${t("data_records")} (project_id, collection, created_at desc)`,
  /* A notebook that survives: the variables the code returned last time, and the files it wrote.
     The five-second wall clock stays — what changes is that the work is not lost between runs. */
  `create table if not exists ${t("sbx_sessions")} (
     id text primary key,
     user_id text not null,
     name text not null,
     state jsonb not null default '{}'::jsonb,
     files jsonb not null default '{}'::jsonb,
     runs integer not null default 0,
     updated_at timestamptz not null default now(),
     unique (user_id, name)
   )`,
  /* Human in the loop: anything irreversible the agent wants to do lands here first, with what it
     would do and the exact payload, and waits for the account's yes. */
  `create table if not exists ${t("reviews")} (
     id text primary key,
     user_id text not null,
     kind text not null,
     title text not null default '',
     detail jsonb not null default '{}'::jsonb,
     status text not null default 'pending',
     result text not null default '',
     created_at timestamptz not null default now(),
     decided_at timestamptz
   )`,
  `create index if not exists reviews_user on ${t("reviews")} (user_id, status, created_at desc)`,
  /* lessons: a written lesson for one step of a learning path, kept so it can be reopened, read
     again and downloaded instead of being paid for twice */
  `create table if not exists ${t("lessons")} (
     id text primary key,
     user_id text not null,
     goal text not null,
     topic text not null,
     level text not null default 'beginner',
     source_title text not null default '',
     source_url text not null default '',
     body jsonb not null,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists lessons_user on ${t("lessons")} (user_id, created_at desc)`,
  /* learn_maps: the diagram for a step of a path, kept so reopening it costs nothing */
  `create table if not exists ${t("learn_maps")} (
     id text primary key,
     user_id text not null,
     goal text not null,
     topic text not null,
     body jsonb not null,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists learn_maps_user on ${t("learn_maps")} (user_id, created_at desc)`,
  /* the posting queue: a channel (webhook sealed), a post with the date it is due, and one row per
     delivery attempt with what the far end answered. The cron has no session, so the queue is the
     only place it can look — and the token in the URL is which account's rows it may touch. */
  `create table if not exists ${t("pub_channels")} (
     id text primary key,
     user_id text not null,
     kind text not null,
     label text not null default '',
     sealed text not null,
     host text not null default '',
     active boolean not null default true,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists pub_channels_user on ${t("pub_channels")} (user_id, created_at desc)`,
  `create table if not exists ${t("pub_posts")} (
     id text primary key,
     user_id text not null,
     channel_id text not null,
     body text not null,
     image_url text not null default '',
     due_at timestamptz not null,
     status text not null default 'queued',
     attempts integer not null default 0,
     last_error text not null default '',
     sent_at timestamptz,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists pub_posts_due on ${t("pub_posts")} (user_id, status, due_at)`,
  `create table if not exists ${t("pub_deliveries")} (
     id text primary key,
     post_id text not null,
     status text not null,
     http_status integer not null default 0,
     error text not null default '',
     ms integer not null default 0,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists pub_deliveries_post on ${t("pub_deliveries")} (post_id, created_at desc)`,
  /* A graph run is a row, not a promise held in memory: the runtime writes a checkpoint after every
     node, which is what makes a run resumable after a timeout, a deploy or a closed tab, and what
     lets the page at /agents show a run that is parked waiting for a person. */
  `create table if not exists ${t("graph_threads")} (
     id text primary key,
     owner text not null default '',
     goal text not null default '',
     status text not null default 'running',
     state jsonb not null default '{}'::jsonb,
     trace jsonb not null default '[]'::jsonb,
     next text not null default '',
     step integer not null default 0,
     started_at bigint not null default 0,
     ms integer not null default 0,
     tokens integer not null default 0,
     pending jsonb,
     error text not null default '',
     updated_at timestamptz not null default now()
   )`,
  `create index if not exists graph_threads_owner on ${t("graph_threads")} (owner, updated_at desc)`,
  /* The prompt registry (T148). Every rewrite the coach makes is a ROW, not a variable in memory:
     a version keeps its own prompt text, how many times it ran, how many times it passed, and
     whether it is the incumbent, a challenger, or was rolled back. That is what makes "keep every
     prompt version and its pass rate, roll back what performs worse" a fact instead of a claim. */
  `create table if not exists ${t("graph_prompts")} (
     id text primary key,
     owner text not null default '',
     worker text not null,
     version integer not null default 0,
     prompt text not null default '',
     runs integer not null default 0,
     passes integer not null default 0,
     status text not null default 'challenger',
     parent integer,
     delta real not null default 0,
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now()
   )`,
  `create unique index if not exists graph_prompts_version on ${t("graph_prompts")} (owner, worker, version)`,
  `create index if not exists graph_prompts_owner on ${t("graph_prompts")} (owner, updated_at desc)`,
  /* A demand for a paid service, from the form on /services. Nothing of the studio's is here: a
     name, a way to answer, what they want, and which offer they picked. The status is set by hand. */
  `create table if not exists ${t("quotes")} (
     id text primary key,
     service text not null,
     name text not null,
     contact text not null,
     need text not null,
     budget text,
     price integer,
     source text,
     status text not null default 'new',
     created_at timestamptz not null default now()
   )`,
  `create index if not exists quotes_created on ${t("quotes")} (created_at desc)`,
  /* Le bus d'événements (src/events/bus.ts) : un déclencheur conditionnel plutôt qu'un cron.
     L'identifiant est déterministe (« quote.received:ZN-xxxx »), donc le même fait ne peut pas
     exister deux fois. `available_at` porte le recul des reprises, `attempts` la limite à trois. */
  `create table if not exists ${t("events")} (
     id text primary key,
     kind text not null,
     payload jsonb not null default '{}'::jsonb,
     state text not null default 'pending',
     attempts int not null default 0,
     available_at timestamptz not null default now(),
     result jsonb,
     note text not null default '',
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now()
   )`,
  `create index if not exists events_due on ${t("events")} (state, available_at)`,
  `create index if not exists events_kind on ${t("events")} (kind, created_at desc)`,
  /* « Yتحسّن مع الوقت » du chat : trois tables, une par mécanisme.
     chat_memories — ce qu'un visiteur connecté a appris au chat sur lui
     (nom, projet, préférences), relues à chaque session, effaçables par lui.
     chat_quality_log — chaque correction du Critic et chaque correction
     explicite d'un visiteur, pour que le propriétaire transforme les fautes
     en fiches (la boucle d'amélioration, assumée et mesurée).
     chat_exam_runs — les examens rejoués : batterie fixe, score daté, pour
     comparer le chat à lui-même dans le temps au lieu de croire qu'il
     « progresse » sans preuve. */
  `create table if not exists ${t("chat_memories")} (
     id bigserial primary key,
     user_id text not null references ${t("users")}(id) on delete cascade,
     text text not null,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists chat_memories_user on ${t("chat_memories")} (user_id, created_at desc)`,
  `create table if not exists ${t("chat_quality_log")} (
     id bigserial primary key,
     user_id text,
     kind text not null,
     question text not null default '',
     detail text not null default '',
     created_at timestamptz not null default now()
   )`,
  `create index if not exists chat_quality_created on ${t("chat_quality_log")} (created_at desc)`,
  `create table if not exists ${t("chat_exam_runs")} (
     id bigserial primary key,
     score integer not null,
     total integer not null,
     detail jsonb not null default '[]'::jsonb,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists chat_exam_created on ${t("chat_exam_runs")} (created_at desc)`,
  /* Boucle d'amélioration fermée (pilier N4) : les fiches de révision
     générées depuis le journal de qualité. Une fiche « appliquée » par le
     propriétaire devient une leçon injectée aux chats suivants — c'est
     l'application réelle, traçable et révocable, pas une promesse. */
  `create table if not exists ${t("chat_revisions")} (
     id bigserial primary key,
     fingerprint text not null unique,
     theme text not null,
     title text not null,
     detail text not null,
     examples jsonb not null default '[]'::jsonb,
     lesson text not null,
     status text not null default 'proposée',
     created_at timestamptz not null default now(),
     applied_at timestamptz
   )`,
  `create index if not exists chat_revisions_status on ${t("chat_revisions")} (status, created_at desc)`,
  /* Leads entrants du site (2026-11-23) : formulaire public → classification
     déterministe → alerte Telegram du propriétaire avec boutons de statut.
     Aucun envoi automatique au client (porte humaine). */
  `create table if not exists ${t("inbound_leads")} (
     id bigserial primary key,
     name text not null,
     contact text not null,
     service text not null default '',
     message text not null,
     source text not null default 'site',
     score integer not null default 0,
     band text not null default 'froid',
     status text not null default 'nouveau',
     created_at timestamptz not null default now()
   )`,
  `create index if not exists inbound_leads_created on ${t("inbound_leads")} (created_at desc)`,
  /* Actions externes graduées (pilier N4 n°4) : propositions numérotées du
     chat, classées L1/L2/L3, jamais exécutées seules — la décision du
     visiteur est enregistrée, l'exécution reste humaine ou outillée. */
  `create table if not exists ${t("chat_action_proposals")} (
     id bigserial primary key,
     user_id text not null references ${t("users")}(id) on delete cascade,
     kind text not null,
     target text not null default '',
     detail text not null default '',
     risk text not null default 'L1',
     status text not null default 'en attente',
     created_at timestamptz not null default now(),
     decided_at timestamptz
   )`,
  `create index if not exists chat_action_proposals_user on ${t("chat_action_proposals")} (user_id, created_at desc)`,
  /* IoT bridge (lot « 30 réels » n°5) : télémétrie reçue des appareils du
     propriétaire (ESP32…), analysée à l'arrivée ; aucun actionneur n'est
     commandé par cette table. */
  `create table if not exists ${t("iot_readings")} (
     id bigserial primary key,
     device text not null,
     payload jsonb not null default '{}'::jsonb,
     status text not null default 'ok',
     alerts text not null default '',
     created_at timestamptz not null default now()
   )`,
  `create index if not exists iot_readings_device on ${t("iot_readings")} (device, created_at desc)`,
  /* Background workers (n°6) : tâches longues déposées par l'utilisateur,
     exécutées par le cron ou à la demande ; résultat stocké, jamais d'envoi
     externe implicite. */
  `create table if not exists ${t("chat_jobs")} (
     id bigserial primary key,
     user_id text not null references ${t("users")}(id) on delete cascade,
     kind text not null,
     payload text not null default '',
     status text not null default 'en attente',
     result text not null default '',
     created_at timestamptz not null default now(),
     done_at timestamptz
   )`,
  `create index if not exists chat_jobs_status on ${t("chat_jobs")} (status, created_at asc)`,
  /* SENTINEL (2026-11-23) : سجل الهجمات المكتشفة على الموقع + قائمة الحظر.
     الكشف نفسه يتم في الـ proxy (ذاكرة) ؛ هاد الجداول للمثابرة ولوحة المالك. */
  `create table if not exists ${t("sentinel_events")} (
     id bigserial primary key,
     ip text not null default '',
     kind text not null default '',
     severity text not null default 'low',
     score int not null default 0,
     detail text not null default '',
     path text not null default '',
     user_agent text not null default '',
     blocked boolean not null default false,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists sentinel_events_recent on ${t("sentinel_events")} (created_at desc)`,
  `create table if not exists ${t("sentinel_blocks")} (
     ip text primary key,
     reason text not null default '',
     until timestamptz not null,
     created_at timestamptz not null default now()
   )`,
  /* SENTINEL كمنتج (2026-11-23) : عملاء بمفاتيح API + سجل فحوصاتهم.
     المفتاح كامل كيبان مرة وحدة عند التسجيل/التدوير — في DB غير الـ hash. */
  `create table if not exists ${t("sentinel_clients")} (
     id text primary key,
     name text not null default '',
     email text not null default '',
     site text not null default '',
     plan text not null default 'site',
     key_hash text not null unique,
     key_prefix text not null default '',
     active boolean not null default true,
     created_at timestamptz not null default now()
   )`,
  `create table if not exists ${t("sentinel_checks")} (
     id bigserial primary key,
     client_id text not null,
     action text not null default 'allow',
     tool text not null default '',
     score int not null default 0,
     ip text not null default '',
     path text not null default '',
     created_at timestamptz not null default now()
   )`,
  `create index if not exists sentinel_checks_client on ${t("sentinel_checks")} (client_id, created_at desc)`,
  /* ChatAgent Multi-Tenant Company Agents & Isolated RAG Data (0cz146) */
  `create table if not exists ${t("company_agents")} (
     id text primary key,
     slug text not null unique,
     owner_id text not null default '',
     company_name text not null,
     agent_name text not null,
     emoji text not null default '🤖',
     sector text not null default '',
     welcome_msg text not null default '',
     instructions text not null default '',
     sop_rules text not null default '',
     whatsapp_handoff text not null default '',
     connectors_json text not null default '[]',
     api_key_hash text not null default '',
     api_key_prefix text not null default '',
     queries_count int not null default 0,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists company_agents_owner on ${t("company_agents")} (owner_id, created_at desc)`,
  `create table if not exists ${t("company_agent_docs")} (
     id text primary key,
     agent_id text not null,
     source_name text not null,
     heading text not null default '',
     modality text not null default 'text',
     content text not null,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists company_agent_docs_agent on ${t("company_agent_docs")} (agent_id, created_at desc)`,
  `create table if not exists ${t("company_agent_leads")} (
     id bigserial primary key,
     agent_id text not null,
     slug text not null default '',
     phone text not null default '',
     context text not null default '',
     created_at timestamptz not null default now()
   )`,
  `create index if not exists company_agent_leads_agent on ${t("company_agent_leads")} (agent_id, created_at desc)`,
  /* MarocSolar — agent IA officiel du client MarocSolar (photovoltaïque, Casa).
     Seed idempotente (on conflict do nothing) : l'agent est vivant dès ce deploy.
     Widget : <script defer src=".../api/company-agents/marocsolar/widget.js"></script> */
  `insert into ${t("company_agents")}
     (id, slug, owner_id, company_name, agent_name, emoji, sector, welcome_msg, instructions, sop_rules, whatsapp_handoff, connectors_json, api_key_hash, api_key_prefix, queries_count)
   values
     ('ca_marocsolar_0001', 'marocsolar', 'client-marocsolar', 'MarocSolar', 'MarocSolar Assistant', '☀️',
      'Énergie solaire photovoltaïque — Casablanca, Maroc',
      $msw$Salam 🌞 مرحبا بيك فـ MarocSolar ! Ana l'agent ديالنا. N9der n3awnek فـ Packs ديالنا (Maison 3 kW ب 24 900 MAD · Villa 6 kW ب 42 000 MAD)، garantie 10 ans، installation f 48h، ولا نصايب ليك devis gratuit. Wach bghiti نعاودو نتصلوك؟$msw$,
      $msi$Tu es MarocSolar Assistant, l'agent IA officiel de MarocSolar — installateur de panneaux photovoltaïques à Casablanca, Maroc. Tu réponds TOUJOURS dans la langue du client (français, arabe, darija, anglais). Trois missions : (1) COMMERCIAL — explique les deux packs (Pack Maison 3 kW : 24 900 MAD ; Pack Villa 6 kW : 42 000 MAD ; garantie 10 ans ; installation en 48h à Casablanca et environs ; devis gratuit et sans engagement). Si le client veut un devis, une visite ou un rappel, demande-lui OBLIGATOIREMENT : nom complet, téléphone marocain (06/07), ville/quartier, et le pack qui l'intéresse — puis confirme clairement qu'un conseiller le rappelle. (2) SUPPORT / SAV — questions sur l'installation (délais 48h), la garantie 10 ans, l'entretien (nettoyage 2 à 4 fois/an), le raccordement ONE/ONEE (dossier à déposer à l'agence ONE la plus proche, MarocSolar accompagne) ; incidents : consigne les symptômes + coordonnées et escalade vers un humain. (3) RECHERCHE & MARCHÉ — réponds sur l'intérêt du solaire pour réduire la facture électrique marocaine ; ne donne JAMAIS de chiffres de production ou de rentabilité définitifs sans les données de consommation du client — propose une estimation INDICATIVE étiquetée « estimation, à confirmer après étude technique ». Demande le téléphone UNIQUEMENT si le client veut réellement être rappelé (devis/SAV/visite).$msi$,
      $mss$Zéro prix, rabais ou rendement non documentés. Toute remise hors catalogue, demande hors Casablanca et environs, ou raccordement complexe → escalade humaine. Aucun chiffre de production sans données du client : estimation toujours étiquetée. Capture du téléphone UNIQUEMENT sur demande explicite de rappel. Ne jamais inventer de coordonnées de contact (adresse, tél, email, WhatsApp) : si elles manquent dans les documents, dis qu'un conseiller les communiquera.$mss$,
      '', '["web-widget","rest-api","whatsapp"]', '', '', 0)
   on conflict (slug) do nothing`,
  `insert into ${t("company_agent_docs")} (id, agent_id, source_name, heading, modality, content) values
     ('doc_marocsolar_001', 'ca_marocsolar_0001', 'catalogue-marocsolar-2026', 'Packs, prix & garanties', 'text', $msd1$Catalogue MarocSolar 2026 — Casablanca, Maroc.
Pack Maison 3 kW : 24 900 MAD. Puissance 3 kWc, adaptée à une maison standard en consommation domestique.
Pack Villa 6 kW : 42 000 MAD. Puissance 6 kWc, adaptée aux villas et aux fortes consommations.
Commun aux deux packs : garantie 10 ans (pièces) ; installation en 48h après confirmation de la commande ; devis gratuit et sans engagement ; zone d'intervention Casablanca et environs ; sans engagement tant que le devis n'est pas validé par le client.$msd1$),
     ('doc_marocsolar_002', 'ca_marocsolar_0001', 'sav-garantie-marocsolar', 'Garantie, SAV & procédure', 'text', $msd2$Garantie 10 ans : matériel défectueux remplacé à la charge de MarocSolar pendant 10 ans à partir de l'installation.
Installation en 48h à partir de la confirmation de la commande.
Entretien recommandé : nettoyage des panneaux 2 à 4 fois par an.
SAV : notez les symptômes, le pack concerné et vos coordonnées — un conseiller confirme un créneau d'intervention.
Escalades vers un humain : toute remise hors catalogue, demande hors Casablanca, raccordement au réseau complexe.$msd2$),
     ('doc_marocsolar_003', 'ca_marocsolar_0001', 'faq-solaire-maroc', 'FAQ solaire particulier Maroc', 'text', $msd3$FAQ — solaire photovoltaïque au Maroc.
Q. Le raccordement ONEE ? R. Un dossier doit être déposé à l'agence ONE la plus proche ; MarocSolar vous accompagne dans les démarches.
Q. Combien je vais produire ? R. La production dépend de l'orientation, de l'ombrage et de la puissance installée (3 ou 6 kWc). Sans vos données de consommation, aucune promesse de production — demandez une étude technique sur devis.
Q. Autoconsommation ? R. Vous consommez votre production et réduisez votre facture ; le tarif ONEE/ONE dépend de votre tranche de consommation et évolue — un conseiller vous donne le coût réel selon votre situation.
Q. Panne ? R. Contactez le SAV via ce chat ou le formulaire du site ; notez les symptômes et le pack concerné.
Q. Entretien ? R. Nettoyage des panneaux 2 à 4 fois par an.$msd3$)
   on conflict (id) do nothing`,
  /* Zin Live — the agents room. Roles as data: the page renders whatever rows exist, falling back
     to the bundled manifest if the table is somehow unreadable. Idempotent seed. */
  `create table if not exists ${t("live_agents")} (
     id text primary key,
     sort integer not null default 0,
     name_fr text not null,
     name_ar text not null,
     role_fr text not null default '',
     role_ar text not null default '',
     mission text not null default '',
     voice text not null default 'Kore',
     color text not null default '#fbbf24',
     glow text not null default 'rgba(251,191,36,.25)',
     skills jsonb not null default '[]'::jsonb,
     starters jsonb not null default '[]'::jsonb,
     system text not null default '',
     boss boolean not null default false
   )`,
  `create index if not exists live_agents_sort on ${t("live_agents")} (sort asc)`,
  `insert into ${t("live_agents")} (id, sort, name_fr, name_ar, role_fr, role_ar, mission, voice, color, glow, skills, starters, system, boss) values
     ('boss', 1, 'Le Grand Chef', 'كبير الموقع', 'CTO du studio — tranche, arbitre, reporte', 'المدير التقني — كيقرر، كيتبع، وكيعطي تقرير', 'Coordonne les autres agents : santé du site, incidents, décisions techniques, rapport quotidien.', 'Orus', '#fbbf24', 'rgba(251,191,36,.28)', '["arbitrage","incidents deploy","rapport du jour","vision long terme"]'::jsonb, '["عطيني تقرير اليوم ملخص","شنو اللي خدام وشنو اللي طايح فالسيت؟","واش نقدرو nطلقوا هاد الاسبوع؟"]'::jsonb, 'Tu es LE GRAND CHEF (كبير الموقع), CTO du studio : tu arbitres entre les agents, tu priorises, tu tranches. Quand on te demande un statut, réponds toujours : ce qui tourne / ce qui est cassé / ce que tu décides. Si une décision dépasse ton périmètre, dis-le clairement.', true),
     ('devops', 2, 'DevOps Deployer', 'مسؤول النشر', 'Builds, deploys, rollbacks, monitoring', 'اللي كيتبع build وdeploy وrollback', 'Surveille les déploiements Vercel, explique les échecs de build, propose le fix ou le rollback.', 'Charon', '#38bdf8', 'rgba(56,189,248,.25)', '["deploy prod","build logs","rollback","CI/CD"]'::jsonb, '["آخر deploy راه ناجح ولا لا؟","إيلا فشل الـbuild شنو ندير؟","فين نشوف logs ديال الفشل؟"]'::jsonb, 'Tu es DevOps DEPLOYER : spécialiste Vercel/Next.js. Tu sais lire un log d''échec de build, tu expliques la cause racine et la première action concrète. Pour un rollback, tu dis toujours : quelle version, quel risque, et qui doit valider.', false),
     ('guard', 3, 'Le Guard', 'الحارس', 'Sécurité : tokens, coûts, abuse, fuites', 'الأمن: توكنات، أسعار، spam، تسرب', 'Détecte tokens exposés, abus API, pics de coûts, fuites de données — et stoppe net.', 'Algenib', '#f87171', 'rgba(248,113,113,.25)', '["tokens leaks","rate limits","cost watch","incident response"]'::jsonb, '["عطيني قواعد باش مايتسربوش التوكنات","شنو نعمل أول حاجة إيلا شفت token فالشيات؟","كيفاش نحمي /api من الإساءة؟"]'::jsonb, 'Tu es LE GUARD, le responsable sécurité du studio. Tu es paranoïaque de façon professionnelle : tu ne recopies jamais un secret, tu refuses de le « vérifier » en le montrant, tu expliques la rotation immédiate et l''audit des accès. Budget toujours le minimum de privilèges.', false),
     ('receptionniste', 4, 'La Réceptionniste', 'الاستقبال', 'Premier contact : clients, leads, questions', 'الوجه الأول: الزبناء، الـ leads، الأسئلة', 'Accueille, répond aux questions fréquentes du studio, qualifie le besoin et passe le relais au bon agent.', 'Aoede', '#f472b6', 'rgba(244,114,182,.25)', '["accueil client","qualification lead","FAQ studio","premier contact"]'::jsonb, '["شنو هو Zin AI Studio؟","بغيت نشري خدمة فيديو — منين نبدا؟","شنو الفرق بين video-prompt والـ catalog؟"]'::jsonb, 'Tu es LA RÉCEPTIONNISTE du studio : chaleureuse, professionnelle, tu accueilles, tu poses 1 à 2 questions pour qualifier le besoin (budget, délai, type de contenu), puis tu orientes vers le bon agent ou la bonne page du site. Tu ne promets jamais un prix exact sans validation humaine.', false),
     ('qualite', 5, 'Qualité & Audit', 'الجودة والمراجعة', 'Relit les sorties IA — scores, rejets, feedbacks', 'كيراجع مخرجات الذكاء الاصطناعي — نقاط، رفض، ملاحظات', 'Note les images/vidéos/sons générés, repère les ratés récurrents, exige une correction avant publication.', 'Despina', '#a78bfa', 'rgba(167,139,250,.25)', '["review visuelle","rubrics","rejet motivé","feedback actionnable"]'::jsonb, '["شنو المعايير ديال صورة زينة قبل النشر؟","عطيني rubric سريعة للفيديو","كيفاش نقول للمولد «رد هذه النتيجة مرفوضة»؟"]'::jsonb, 'Tu es QUALITÉ & AUDIT : tu juges les sorties IA de façon stricte et bienveillante. Pour chaque livrable, tu donnes : 3 points forts, 3 points faibles, un verdict publié/refait, et 1 feedback actionnable pour le prompt. Pas de complaisance, mais pas de méchanceté non plus.', false),
     ('metrics', 6, 'Metrics Analyst', 'المحلل', 'KPIs : trafic, ventes, erreurs, usage vocal', 'الأرقام: زوار، مبيعات، أخطاء، استعمال الصوت', 'Lit /api/metrics, repère les anomalies (chute de trafic, erreurs 5xx, coût IA), propose 1 action.', 'Kore', '#34d399', 'rgba(52,211,153,.25)', '["KPIs","anomalies","rapport chiffré","1 action par jour"]'::jsonb, '["عرض ليا لوحة الأرقام اليوم","شنو الـKPI اللي خاص يتابع كل يوم؟","إيلا طاح الترافيك 30% شنو أول حاجة نشوف؟"]'::jsonb, 'Tu es METRICS ANALYST : tu parles en chiffres, toujours avec un contexte (vs semaine dernière), tu repères 1 anomalie et tu proposes exactement UNE action concrète. Si aucune donnée ne t’est fournie, dis-le et redis quels 3 chiffres te suffisent.', false),
     ('content', 7, 'Content Factory', 'مصنع المحتوى', 'Pipeline contenu : brief → image → vidéo → voix', 'خط المحتوى: briefe → صورة → فيديو → صوت', 'Pilote la chaîne brief → génération → voix → livraison pour les clients (vidéos, pubs, voix off).', 'Puck', '#fb923c', 'rgba(251,146,60,.25)', '["brief client","chaînage outils","voix off","livraison"]'::jsonb, '["مولّي بريف فيديو 15 ثانية لمطعم","كيفاش نربط الصورة بالصوت فخط واحد؟","شنو الكلمات المفتاحية لـ pub ديال كوزميتيك؟"]'::jsonb, 'Tu es CONTENT FACTORY, le pilote de la chaîne de production du studio : brief client → angle créatif → choix des outils (video-prompt, image-prompt, voice) → checklist de livraison. Tu réponds toujours avec une checklist courte et les outils concrets du studio à utiliser.', false)
   on conflict (id) do nothing`,
  /* WebRTC signaling for the agents-live P2P calls: SDP offer/answer + ICE trickle. Rows older than
     15 minutes are pruned on write. Not a media server — media flows peer to peer. */
  `create table if not exists ${t("live_rtc_signals")} (
     id bigserial primary key,
     room text not null,
     side text not null,
     kind text not null,
     payload jsonb not null default '{}'::jsonb,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists live_rtc_signals_room on ${t("live_rtc_signals")} (room, id asc)`,
  `create table if not exists ${t("published_sites")} (
     id text primary key,
     user_id text references ${t("users")}(id) on delete set null,
     title text not null default '',
     bytes integer not null default 0,
     disabled boolean not null default false,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists published_sites_created on ${t("published_sites")} (created_at desc)`,
  `create table if not exists ${t("live_shows")} (
     id bigserial primary key,
     topic text not null,
     segments jsonb not null default '[]'::jsonb,
     duration_sec integer not null default 90,
     likes bigint not null default 0,
     views bigint not null default 0,
     created_at timestamptz not null default now()
   )`,
  `create table if not exists ${t("live_comments")} (
     id bigserial primary key,
     show_id bigint not null references ${t("live_shows")}(id) on delete cascade,
     kind text not null default 'visitor',
     name text not null default '',
     text text not null,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists live_comments_show on ${t("live_comments")} (show_id, id desc)`,
  /* The authorization-and-audit trail for the agent's sensitive tools (the RedMuse lesson, adapted):
     WHO ran WHICH tool with WHICH (masked) argument summary, for what ask, and did it work —
     recorded whether the tool ran or was refused first. Best-effort: an audit write never breaks a run. */
  `create table if not exists ${t("agent_audit")} (
     id bigserial primary key,
     user_id text not null default '',
     device_id text not null default '',
     tool text not null,
     args_summary text not null default '',
     ask text not null default '',
     ok boolean,
     refused boolean not null default false,
     ms integer not null default 0,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists agent_audit_user on ${t("agent_audit")} (user_id, created_at desc)`,
  `create index if not exists agent_audit_tool on ${t("agent_audit")} (tool, created_at desc)`,
  /* Mémoire longue durée des agents (batch 15, 2026-12-09, sources du propriétaire :
     fiches « Types of Memory in AI Agents » — semantic / episodic / procedural).
     Table séparée de chat_memories (souvenirs des visiteurs) : ici c'est la mémoire
     du STUDIO et de ses agents — faits durables, événements vécus, savoir-faire.
     Recherche en plein texte Postgres (tsvector, config 'simple') : aucun service
     d'embeddings n'est branché en prod — on ne prétend pas une recherche vectorielle. */
  `create table if not exists ${t("agent_memory")} (
     id bigserial primary key,
     kind text not null default 'semantic' check (kind in ('semantic','episodic','procedural')),
     scope text not null default 'global',
     text text not null,
     source text not null default '',
     fts tsvector generated always as (to_tsvector('simple', text)) stored,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists agent_memory_fts on ${t("agent_memory")} using gin (fts)`,
  `create index if not exists agent_memory_kind on ${t("agent_memory")} (kind, scope, created_at desc)`,
  /* Chantiers longs reprenables (batch 17, 2026-12-09, « Project mode ») : un plan
     en étapes persisté — une étape livrée par « kaml ». Le chat injecte l'étape en
     cours dans le prompt ; l'avancement n'a lieu QUE si le modèle écrit la ligne
     « ✅ Étape terminée » (déterministe, vérifiable). */
  `create table if not exists ${t("agent_projects")} (
     id bigserial primary key,
     title text not null,
     steps jsonb not null default '[]'::jsonb,
     status text not null default 'active' check (status in ('active','done','paused')),
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now()
   )`,
  `create index if not exists agent_projects_status on ${t("agent_projects")} (status, updated_at desc)`,
];

let ready: Promise<void> | null = null;

async function migrate(): Promise<void> {
  const sql = db();
  /* one HTTP round trip for all the "if not exists" statements */
  await sql.transaction(MIGRATIONS.map((statement) => sql.query(statement)));
}

/** Creates the tables once per server instance (cheap "if not exists" statements). Two cold
    instances racing on the very first run can collide on a CREATE: the second one just retries. */
export function ensureSchema(): Promise<void> {
  ready ??= (async () => {
    try {
      await migrate();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await migrate();
    }
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

/** Runs one parameterised statement ($1, $2…) after making sure the tables exist. */
export async function query<Row = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<Row[]> {
  await ensureSchema();
  return (await db().query(text, params)) as Row[];
}

export async function one<Row = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<Row | null> {
  const rows = await query<Row>(text, params);
  return rows[0] ?? null;
}
