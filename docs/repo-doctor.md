# Zin Repo Doctor — l'agent qui répare ce repo tout seul (presque)

> Demande du propriétaire (2026-12-07) : « un agent autonome capable d'attraper les problèmes de
> ton code, de les patcher sur GitHub, et de les tester lui-même. » Voici ce qui existe, ce qui ne
> existe pas, et toutes les limites — lisez-les avant de faire confiance à un robot qui push des branches.

## Ce que l'agent fait vraiment

| Action | Ce qui se passe | Ce qui ne se passe JAMAIS |
|---|---|---|
| `repo_doctor status` | Lit la santé du repo : branche par défaut, derniers commits, workflows CI présents, token prêt (jamais affiché) | rien d'autre |
| `repo_doctor read <path>` | Lit un fichier (code/docs/texte uniquement) pour que le modèle puisse l'inspecter | lire `.env`, workflows, clés |
| `repo_doctor patch …` | Crée une **branche**, commit, ouvre une **pull request** sur GitHub | merger sur `main`, modifier `.github/workflows` existants, push direct |

Le flux réel : Zin inspecte → Zin propose le patch complet → la branche `doctor/<ts>-<slug>` → la PR →
**GitHub CI teste** (tsc + suite envelope 13 cas + preflight) → **vous** relisez et vous mergez.
Le robot ne merge jamais. Pas aujourd'hui, pas dans un mois — pas par promesse, par construction :
l'outil n'a aucun chemin de code qui touche `main`.

## Sécurité (pourquoi le propriétaire peut dormir)

- **Admin-only** : `role === "admin"` vérifié côté serveur à chaque appel. Les autres comptes ne voient rien.
- **Allowlist chemins** : `.ts .tsx .js .mjs .json .md .css .html .yml …` — jamais `.env`, `.git`,
  `*.pem`, credentials.
- **Contenu refusé** : toute chaîne qui ressemble à une clé (`sk-…`, `AIza…`, `ghp_…`, `github_pat_…`,
  `xox…`, blocs PRIVATE KEY) bloque la PR entière.
- **≤ 8 fichiers, ≤ 80 KB chacun** — une PR doit rester lisible.
- **`.github/workflows` : création d'un workflow manquant uniquement** — jamais d'édition d'un existant.
  L'agent ne réécrit pas sa propre porte.
- **Tout atterrit dans `agent_audit`** : qui, quel outil, quels arguments masqués, refusé ou non, résultat.

## Limites honnêtes (à lire)

1. **Token requis** : `GITHUB_TOKEN` dans l'env (Vercel pour prod, `.env.local` en local). Sans token,
   l'outil le dit clairement et ne touche à rien. Le token local actuel n'a **pas le scope `workflow`** —
   GitHub refuse toute écriture sur `.github/workflows/` (push rejeté + API 404). La porte CI
   (`tsc + envelope + preflight` sur chaque PR) attend soit le scope `workflow` sur le token,
   soit un PAT dédié CI.
2. **Le test réel = la CI sur la PR**. Sans workflows sur `main`, "l'agent teste" n'existe pas encore —
   la PR ne montre pas de checks. Tant que le scope n'est pas là, la revue humaine EST le filet.
3. **L'analyse** vient du modèle — il peut se tromper. Chaque patch arrive en PR relisible, jamais en merge.
4. Le tool est dans le chat de prod mais **invisible et inutile pour les non-admins**.

## Comment armer la porte CI (2 minutes)

1. GitHub → Settings → Developer settings → Personal access tokens → cocher `repo` **et `workflow`**.
2. Vercel → Project → Settings → Environment Variables → `GITHUB_TOKEN=<token>` (Production) — ou
   relancez `scripts/push-github.sh` avec le nouveau token.
3. Committez `.github/workflows/ci.yml` (déjà présent dans le workspace) — une fois sur `main`,
   chaque PR doctor aura ses checks verts avant votre merge.

---

_Écrit par le tool `repo_doctor` lui-même (bot → PR → vous) : la preuve vivante du flux décrit ici._
