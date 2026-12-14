# aylabs-tierlists

Tier lists annuelles des produits testés sur AyLabs (vidéo « tier list » de fin d'année).
Outil local, sans dépendance : il lit les fiches de `../aylabs/src/content/products`.

```bash
node server.mjs   # http://localhost:5190
```

## Classement

- Deux onglets, **Domotique** et **Homelab** : chaque produit est rangé dans l'un ou l'autre.
- Glisser-déposer entre les lignes, la réserve (groupée par année, filtrable par catégorie) et les écartés.
- Clic sur un produit : sa fiche sur aylabs.fr. ✕ : l'écarter (pas abordé dans la vidéo), ↺ pour le reprendre.
- Clic sur le nom d'une ligne pour le renommer ; au survol de l'étiquette : couleur, monter, descendre, supprimer.
- Le travail en cours est enregistré dans `state.json` (ignoré par Git).

## Historique

**Exporter le JSON** télécharge `MM-AAAA.json` (ex. `12-2026.json`). Le déposer à la main dans
[`history/`](https://github.com/AymericLeFeyer/aylabs-tierlists/upload/main/history) sur GitHub.
Le serveur fait un `git pull` au démarrage et sur « Mettre à jour » dans l'onglet Historique.

Chaque export est autonome (titre, image, lien de chaque produit recopiés) : il reste lisible même si
une fiche change ou disparaît. L'onglet Historique affiche chaque année et un tableau d'évolution des
produits classés au moins deux fois.

`history/12-2025.json` a été reconstitué depuis la capture de la vidéo 2025 ; les produits sans fiche
sur le site n'y ont ni image ni lien.
