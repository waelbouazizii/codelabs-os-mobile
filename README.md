# Systèmes d'exploitation mobiles - IAM1 - codelabs

Site des codelabs, publié avec GitHub Pages (branche `main`, dossier `/docs`), sur le même modèle que `rn-codelabs`.

## Contenu

- `docs/` : le site publié (index, sessions 00 à 04, mini-projet) et `docs/fichiers/` (codes à télécharger : `periodique.c`, `mange-memoire.c`, `iam-pilote/`).
- `content/` : les sources Markdown des pages. On modifie ici, puis on régénère.
- `templates/` : le squelette repris de `rn-codelabs` (navigation, quiz, thème clair et sombre).
- `tools/build.py` : génère `docs/` à partir de `content/` (nécessite `pandoc`).

Les corrigés, le DS et l'examen final ne sont pas dans ce dépôt.

## Régénérer le site

```bash
python3 tools/build.py
```

## Publier

1. Pousser le dépôt sur GitHub.
2. Settings > Pages > Source : "Deploy from a branch", branche `main`, dossier `/docs`.

## Simulations interactives

`docs/assets/sims.js` et `docs/assets/sims.css` (sans bibliothèque externe) ajoutent dix simulations aux parties Concepts. Pour en placer une dans une page, écrivez dans le Markdown :

```html
<div class="sim" data-sim="sched"></div>
```

Noms disponibles : `boot`, `stack` (S01), `cores`, `sched`, `inversion`, `latency` (S02), `vmem`, `pressure` (S03), `syscall`, `access` (S04). Les animations respectent le réglage « réduire les animations » du système.
