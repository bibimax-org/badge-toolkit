# badge-toolkit

Création de badges ronds (face visible de 32 mm, découpe à 44 mm) et de planches A4 à imprimer.
Tout tient dans `badges.html` : ni installation ni serveur, les images restent dans le navigateur.

- **En ligne** (réseau interne) : <https://badge.k3s.bibimax.fr>
- **En local** : ouvrir `badges.html` dans Chrome, Edge ou Firefox (Linux ou Windows).

## Utilisation

1. Ouvrir, déposer ou coller une image, la placer et la zoomer.
2. Choisir la couleur de fond, au besoin avec la couronne unie de 32 à 44 mm.
3. Enregistrer le PNG (2079 px, 44 mm à 1200 ppp) : il s'ajoute à la planche.
4. Choisir les badges et le nombre d'exemplaires, puis créer le PDF. L'imprimer à 100 %.

## Développement

Le code de l'application est au début de `badges.html`. La bibliothèque jsPDF 4.2.1 (MIT), minifiée, est à la fin.

## Déploiement

Pousser sur `main` suffit : un webhook prévient ArgoCD, qui lit ce dépôt (chart Helm : `Chart.yaml`, `templates/`) et met à jour
<https://badge.k3s.bibimax.fr> en quelques minutes, sans redémarrage. Pour revenir en arrière : `git revert`, puis push.

Le serveur nginx, l'adresse et le placement sur `k3s2` sont dans `bibimax-org/bibimax-k3s-cluster`
(`apps/badges`, `infrastructure/badges-app.yaml`).
