# Frontend

Next.js 16 / React 19 / TypeScript / Tailwind v4 / shadcn/ui (preset `base-nova`),
exporté en fichiers statiques (`npm run build` → `out/`). Installation et mise en
ligne : [README](../README.md) à la racine.

- `app/` : les pages (accueil, connexion, onboarding, carte) et le manifeste de
  l'application installée. Pas de code serveur : il n'y a pas de serveur derrière.
- `components/isochrone-app.tsx` : état global de la carte (lieux de travail, zone
  commune, logements testés).
- `components/map/` : Leaflet (couches, marqueurs, lignes de transport).
- `lib/api.ts` : appels à la fonction Supabase (`../supabase/functions/api`).
- `lib/geo.ts` : calculs géométriques (Turf.js).
- `lib/site.ts` : adresse du site. Un fichier de `public/` s'écrit `asset("/fichier")`,
  car le site en ligne est dans un sous-dossier ; `next/link` s'en charge seul.

Voir `../PRODUCT.md` et `../DESIGN.md` avant toute évolution visuelle.
