# badge-toolkit

Création de badges ronds (face visible de 32 mm, découpe à 44 mm) et de planches A4 à imprimer.
Tout tient dans `badges.html` : ni installation ni serveur, les images restent dans le navigateur.

- **En ligne** (réseau interne) : <https://badge.k3s.bibimax.fr>
- **En local** : ouvrir `badges.html` dans Chrome, Edge ou Firefox (Linux ou Windows).

## Utilisation

1. Ouvrir, déposer ou coller une image, la placer et la zoomer.
2. Choisir la couleur de fond, au besoin avec la couronne unie de 32 à 44 mm.
3. Enregistrer le PNG (2079 px, 44 mm à 1200 ppp) : il s'ajoute à la planche.
4. Choisir les badges, le nombre d'exemplaires et la disposition (15, 20 ou 24 par feuille), puis créer le PDF.
5. L'imprimer à 100 % et mesurer la réglette de la marge gauche : elle doit faire 100 mm.

## Développement

Le code de l'application est au début de `badges.html`. La bibliothèque jsPDF 4.2.1 (MIT), minifiée, est à la fin.

### Tests

```bash
npm ci && npx playwright install --only-shell chromium firefox   # une fois
npm test                                                         # Chrome et Firefox, environ 30 s
```

Ils ouvrent la vraie page et mesurent les PNG et les PDF produits. GitHub Actions les lance à chaque push sur
`main` et sur chaque PR. Ils ne bloquent pas la mise en ligne d'un push direct : passer par une PR pour un
changement risqué.

## Déploiement

Pousser sur `main` suffit : un webhook prévient ArgoCD, qui lit ce dépôt (chart Helm : `Chart.yaml`, `templates/`) et met à jour
<https://badge.k3s.bibimax.fr> en quelques minutes, sans redémarrage. Pour revenir en arrière : `git revert`, puis push.

Le serveur nginx, l'adresse et le placement sur `k3s2` sont dans `bibimax-org/bibimax-k3s-cluster`
(`apps/badges`, `infrastructure/badges-app.yaml`).
