# Gap analysis — ce que Rework « AI Agent Blueprints » montre que le studio n'a pas (encore)
(2026-12-09, sources du propriétaire : la bibliothèque Rework consultée en direct + @ai_spare « 50 Project Ideas » + 32 skills vidéo Claude d'Akshay Gupta. Évaluation honnête, sans survente.)

## Déjà en place (vérifié dans le code/prod)
- Pipeline agent modulaire (Router→Planner→Supervisor→Worker/Critic) ; graph 8 nœuds ; 60+ outils (build_website, memory, project, data_api…).
- Mémoire : chat_memories (visiteurs) + agent_memory (studio, tsvector) + agent_projects (chantiers longs) + « kaml 3la khdma » (resume).
- Guardrails : Input/Output Scan, Approval node, script-guard, preflight, audit log.
- Sites/Apps complets : batch 11→17 (photos/vidéo réelles, facts non inventés, PWA, /p/<id>, replay engine).
- 150+ prompts builtin (📚) dont families Lancement/Projets ML ; knowledge library TF-IDF.

## Manquants réels (par ordre de valeur)
1. **Observabilité multi-tenant** (style Langfuse/trace de coût PAR COMPTE) — actuellement : audit log par user + console router ; pas de dashboard coûts. Candidat : page /admin « Observabilité » légère sur agent_audit existant.
2. **Red team / evals continues** — preflight est une gate de build, pas un benchmark qualité ; les fiches « exam » sont rejouées à la main. Candidat : cron d'exam hebdomadaire (chat_exam_runs existe) + score visible dans /admin.
3. **Reflection LLM** — le Critic est déterministe ; pas de boucle « fork→self-critique→fix » LLM (coûte tokens) — à offrir en option « qualité max » par requête, jamais par défaut.
4. **CRM hygiene réel** — Rework le met partout ; le studio n'a PAS d'accès CRM. Vérité client : « connectez votre CRM (Odoo/HubSpot) via n8n, ou exportez CSV » — jamais « c'est fait ».
5. **Paiements réels** — page proforma uniquement (décision propriétaire) ; Rework « invoice/collections/cash-flow » ne sont PAS exécutables ici → conseil + modèles, pas exécution.
6. **Vector RAG** — bullheaded TF-IDF ;pgvector attend une clé d'embeddings en prod ; ne pas vendre « semantic search ».
7. **Multi-agent parallel collab** — un agent à la fois ; la « swarm » Zin Live = 4 agents voice, pas parallélisation de tâches ; ok pour la démo, pas pour le travail de fond.
8. **Compliance** — aucune certification (SOC2/ISO/CNDP formelle) ; AI Act Art.50 = transparence UI seulement.
9. **n8n/Make native** — pas de connecteur natif côté serveur ; les blueprints « build with n8n/Make » se livrent comme GUIDES (knowledge) ou exports JSON prêts à importer — c'est LIVRABLE chez le client sans rien héberger ici.
10. **Support voice 24/7** — Zin Live existe (live), mais pas de ligne RNAA pour clients finaux ; à positionner « premium » seulement après stabilisation.

## Idées @ai_spare directement récupérables pour la roadmap
#33 stripe-samples/accept-a-payment (page CB des sites) · #45 altcha (anti-spam formulaires) · #24 page-change tracker (lead engine) · #29 uptime-kuma (monitor studio) · #27 microservices-demo (lecture pour HyperStack) · #16 nextjs-saas-starter + #34 medusajs (offres client e-commerce) · #1 gpt4-pdf-chatbot (= déjà fait, ici) · #5 gpt-researcher (= déjà fait, ici) · #2 qodo-ai PR-agent (≈ repo_doctor).

## 32 skills vidéo Claude (Akshay Gupta)
Référence de style pour Zin Réalisateur (camera moves / layers / cut / finish / check) — PAS une dépendance ; les volets « find/cut » (moments mémorables, shorts) rejoignent la roadmap split-long-to-shorts ; aucune n'est codée en prod aujourd'hui.
