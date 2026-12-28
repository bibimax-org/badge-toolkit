# badge-toolkit

**[Utiliser l'application en ligne](https://bibimax-org.github.io/badge-toolkit/)**

Création de badges ronds (face visible de 32 mm, découpe à 44 mm) et de planches A4 à imprimer.
Tout tient dans `badges.html` : ni installation ni serveur, les images restent dans le navigateur.

Pour l'utiliser sans connexion, télécharger `badges.html` et l'ouvrir dans Chrome, Edge ou Firefox (Linux ou Windows).

## Utilisation

1. Ouvrir, déposer ou coller une image, la placer, la zoomer et la tourner. Ajouter du texte au besoin, droit ou en arc ;
   un texte sur fond uni suffit, sans image.
2. Choisir la couleur de fond et le contenu de la couronne de 32 à 44 mm : l'image, la couleur unie, ou les bords
   de l'image étirés vers l'extérieur.
   Au besoin, retoucher l'image (pinceau, gomme, baguette magique, luminosité, contraste, saturation) : l'originale
   est conservée. Vérifier la face visible avec « Badge fini ».
3. Enregistrer le PNG (2079 px, 44 mm à 1200 ppp) : il s'ajoute à la planche.
4. Choisir les badges, le nombre d'exemplaires et la disposition (15, 20 ou 24 par feuille), puis créer le PDF.
   Cliquer sur un badge de la planche le rouvre dans l'éditeur pour le modifier.
5. L'imprimer à 100 % et mesurer la réglette de la marge gauche : elle doit faire 100 mm.

Le travail (planche, badges modifiables, éditeur) est enregistré automatiquement dans le navigateur, sur cet
ordinateur seulement. Le site en ligne et le fichier local ont chacun leur propre enregistrement.
Pour changer d'ordinateur ou garder une copie : « Enregistrer la planche… » crée un fichier `.badges` (images
comprises), que « Ouvrir une planche… » relit ailleurs.

## Développement

Le code de l'application est au début de `badges.html`. La bibliothèque jsPDF 4.2.1 (MIT), minifiée, est à la fin.

### Tests

```bash
npm ci && npx playwright install --only-shell chromium firefox   # une fois
npm test                                                         # Chrome et Firefox, environ 2 min
```

Ils ouvrent la vraie page et mesurent les PNG et les PDF produits. GitHub Actions les lance une fois par version
de la PR vers `main` ; pour les lancer sans PR : `gh workflow run Tests --ref dev`.

## Déploiement

`main` est ce qui est en ligne ; le travail se fait sur `dev` (branche par défaut).

1. Une fois par clone : `git config core.hooksPath .githooks` (refuse les push directs sur `main`).
2. Pousser sur `dev` : rien n'est mis en ligne.
3. Ouvrir la PR : `gh pr create --base main --head dev`. Les tests tournent, puis à chaque nouveau push.
4. Tests au vert : `gh pr merge --merge`. Pas de squash ni de suppression de `dev`, sinon les deux branches divergent.

GitHub protège `main` : il faut passer par une PR, et la fusion est bloquée tant que les tests ne sont pas au vert.

À la fusion, `.github/workflows/pages.yml` publie la page sur GitHub Pages. Pour le site interne, un webhook prévient ArgoCD, qui lit `main` (chart Helm : `Chart.yaml`, `templates/`) et met à jour
le site en quelques minutes, sans redémarrage. Pour revenir en arrière : `git revert -m 1`
du commit de fusion sur `dev`, puis PR.

Le serveur nginx et l'adresse sont décrits dans le dépôt du cluster, privé.

## Licence

[MIT](LICENSE). La bibliothèque jsPDF, incluse dans `badges.html`, garde ses propres mentions de licence.
