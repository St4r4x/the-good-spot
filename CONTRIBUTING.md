# Contribuer

## Cycle d'une feature

1. **Brainstorm** : clarifier le besoin avant de coder (approches, trade-offs,
   design validé avec les parties concernées).
2. **Isolation** : travailler sur une branche dédiée, idéalement dans un
   worktree git séparé (`git worktree add ../the-good-spot-<topic> -b
   feature/<topic>`) pour ne jamais mélanger deux features en cours dans le
   même checkout.
3. **Implémentation** en TDD : test qui échoue → code minimal qui le fait
   passer → refactor.
4. **Tests** : `deno task test` (fonction) et `npm run test` (frontend) doivent
   passer avant de proposer la PR (voir [Lancer les tests](#lancer-les-tests)).
5. **Simplification** : relire le diff, retirer toute abstraction ou
   complexité non justifiée par le besoin réel.
6. **Revue de sécurité** : relire le diff pour les vulnérabilités courantes
   (injection, secrets exposés, entrées non validées) — en particulier tout
   ce qui touche `supabase/functions/api` (clé Geoapify, clé secrète de la base,
   adresses des gens : jamais dans une réponse ni dans les journaux) ou les
   entrées utilisateur (adresses, query params).
7. **Documentation et changelog, avant d'ouvrir la PR** : mettre à jour
   `README.md` si le comportement ou l'API change, et ajouter l'entrée
   directement dans une nouvelle section `## [X.Y.Z] - YYYY-MM-DD` de
   `CHANGELOG.md` (pas sous `## [Unreleased]`) — la version est décidée dans
   cette même branche, pour éviter une PR de rattrapage après le merge.

   Règle de bump semver (prendre la plus haute qui s'applique) :
   - **major** : casse la forme d'une requête/réponse `/zone`,
     `/housing` ou `/pois` existante, ou supprime un comportement documenté.
   - **minor** : nouvelle capacité utilisateur (endpoint, paramètre, contrôle
     UI) ou nouvel outillage/process interne (job CI, suite de tests, skill)
     — additif, rien d'existant ne casse.
   - **patch** : correction de bug, bump de dépendance, correction de
     formulation doc/process, refactor sans changement de comportement.

8. **Pull request** vers `main` — la CI (`.github/workflows/ci.yml`) doit
   être verte avant merge : jobs `secrets` (scan gitleaks, aucun secret
   commité), `backend`, `frontend`.
9. **Mise en ligne** : appliquer les migrations et déployer la fonction avant le
   merge (voir [README](README.md#mettre-en-ligne)) ; l'application se publie
   toute seule après. La fonction doit donc rester compatible avec l'application
   déjà en ligne.
10. **Release** : après merge, tag semver (`vX.Y.Z`, la même version que celle
   déjà présente dans `CHANGELOG.md`) et GitHub Release reprenant ce contenu.

Si tu utilises Claude Code, le skill `.claude/skills/new-feature/SKILL.md`
automatise ce cycle de bout en bout.

## Lancer les tests

### Fonction Supabase

```bash
cd supabase/functions/api
deno task check   # format, lint, types
deno task test
deno audit --level=high
```

### Frontend

```bash
cd frontend
npm ci
npx tsc --noEmit
npm run lint
npm run test
npm run build
npm audit --audit-level=high
```

## Conventions

- Commits en anglais, mode impératif (`add X`, pas `added X`).
- Préfixe conventional commits : `feat|fix|docs|chore|refactor|test|ci|style`.
- Branches : `feature/<topic>` → `main`.
- Ne jamais committer `.env` ou une clé API en dur.
