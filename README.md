# aylabs-tierlists

Tier lists annuelles des produits testés sur AyLabs (vidéo « tier list » de fin d'année).
Outil local au design [Vibe Design](https://github.com/AymericLeFeyer/vibe-design) (React 19, Tailwind 4),
servi par `server.mjs` (Node sans dépendance) qui lit les fiches de `../aylabs/src/content/products`.

```bash
npm install
npm start          # construit dist/ puis sert l'app et l'API sur http://localhost:5190
```

Développement : `node server.mjs` d'un côté (API), `npm run dev` de l'autre (Vite sur 5191, `/api` relayé).
L'ancienne version sans framework reste servie sur `/v1/` (dossier `legacy/`), pour comparer.

## Déploiement

Stack Dockhand `aylabs-tierlists` (`docker-compose.yml`, port 3260), image publiée sur GHCR par
`.github/workflows/release.yml` à chaque push sur `main`. Mise en prod : `~/.claude/bin/ship .`
Exposée par Pangolin sur https://aylabs.tierlist.lefeyer.fr, réservée au VPN, sans authentification.

En conteneur, le serveur n'a ni le dépôt aylabs voisin ni `.git` : il lit les fiches sur GitHub
(`AymericLeFeyer/aylabs`, dépôt public) et l'historique sur ce dépôt-ci, avec un cache de 5 minutes
(« Relire les fiches » et « git pull » le forcent). Le classement en cours est dans le volume
`aylabs-tierlists-data` (`/app/data/state.json`). `GITHUB_TOKEN` (facultatif) lève la limite de
60 appels/heure de l'API GitHub.

## Tier list

- Une seule tier list, **Domotique**, aux lignes fixes S, A, B, C, D.
- Glisser-déposer entre les lignes, la réserve (groupée par année, filtrable par catégorie) et les écartés.
- Clic sur un produit : sa fiche sur aylabs.fr. ✕ : l'écarter (pas abordé dans la vidéo), ↺ pour le reprendre.
  Pour écarter d'un coup (ex. tout le Homelab) : filtrer puis « Écarter les N ».
- Icône historique à côté de l'année : produit déjà classé dans une tier list des années précédentes. Le classement
  reste caché (pas de spoil) tant que la pastille **Historique** de l'en-tête n'est pas activée ; il s'affiche alors
  à la place de l'icône, dans la couleur de sa ligne.
- Le travail en cours est enregistré dans `state.json` (`DATA_DIR`), ignoré par Git.

## Historique

**Exporter le JSON** télécharge `MM-AAAA.json` (ex. `12-2026.json`). Le déposer à la main dans
[`history/`](https://github.com/AymericLeFeyer/aylabs-tierlists/upload/main/history) sur GitHub.
Le serveur fait un `git pull` au démarrage et sur « Mettre à jour » dans l'onglet Historique.

Chaque export est autonome (titre, image, lien de chaque produit recopiés) : il reste lisible même si
une fiche change ou disparaît. L'onglet Historique affiche chaque année et un tableau d'évolution des
produits classés au moins deux fois.

`history/12-2025.json` a été reconstitué depuis la capture et la fiche de la vidéo 2025. Onze produits
n'avaient pas de fiche sur le site : leurs fiches ont été préparées pour le Content Studio, et l'export
pointe déjà vers les slugs que le Studio leur donnera (déduits du titre).
