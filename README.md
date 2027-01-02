# Badge Toolkit : créer et imprimer des badges ronds et des pins pour presse à badges

**[Utiliser l'application en ligne](https://bibimax-org.github.io/badge-toolkit/)** : gratuit, sans compte ni installation.

Badge Toolkit est un logiciel gratuit et libre pour **créer des badges personnalisés** (badges à épingle, pins ronds, *buttons*)
et **imprimer les planches A4** à découper pour une **machine à badges**. On place sa photo ou son logo dans le cercle,
on ajoute un texte, et on obtient un PDF à la bonne taille, prêt à imprimer.

- **Tailles de badge** : 25, 32, 37, 44, 56, 58 et 75 mm, avec un diamètre de découpe réglable.
- **Image** : placer, zoomer, tourner, retoucher (pinceau, gomme, baguette magique, luminosité, couleurs).
- **Texte** : droit ou en arc de cercle, déplaçable à la souris, avec 12 polices intégrées.
- **Impression** : planche PDF A4, tailles mélangées sur la même feuille pour économiser le papier, ou PNG à 1200 ppp.
- **Tablette** : pincer pour zoomer, stylet, et envoi du PDF par mail avec le menu de partage de l'appareil.
- **Vie privée** : les images restent dans le navigateur, rien n'est envoyé.
- **Hors connexion** : tout tient dans un fichier, `badges.html`, à télécharger et à ouvrir dans Chrome, Edge ou Firefox
  (Linux ou Windows).

## Pour quelle machine à badges ?

Pour les presses à badges manuelles qui assemblent une coque en métal, un papier rond imprimé et un film transparent :
par exemple une presse VEVOR 32 mm et 58 mm avec son coupe-cercle, ou un modèle équivalent d'une autre marque.

Le papier est plus large que le badge, car son bord se replie derrière. Diamètres de découpe proposés au départ :

| Badge fini | 25 mm | 32 mm | 37 mm | 44 mm | 56 mm | 58 mm | 75 mm |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Papier à découper** | 35 mm | 44 mm | 48 mm | 54 mm | 66,5 mm | 70 mm | 86 mm |

Ce diamètre varie d'une presse à l'autre : mesurer un papier fourni avec la machine, et corriger la valeur dans
l'application si besoin. Ce projet n'est lié à aucun fabricant.

## In English

Badge Toolkit is a free, open source **button maker** and **pin-back badge design tool** that runs in the browser. Place a
picture, add straight or curved text, then print a true-to-size A4 PDF sheet for your button press or badge machine
(25, 32, 37, 44, 56, 58 and 75 mm). It works offline and your images never leave your computer. The interface is in French.

## Comment créer et imprimer un badge

1. Choisir la taille du badge et vérifier la découpe : c'est le diamètre de l'emporte-pièce, qui varie d'une presse à
   l'autre. Ouvrir, déposer ou coller une image, la placer, la zoomer et la tourner. Ajouter du texte au besoin, droit ou en arc, et le faire glisser où il faut ;
   un texte sur fond uni suffit, sans image.
2. Choisir la couleur de fond et le contenu de la couronne, entre la face visible et la découpe : l'image, la couleur unie, ou les bords
   de l'image étirés vers l'extérieur.
   Au besoin, retoucher l'image (pinceau, gomme, baguette magique, luminosité, contraste, saturation) : l'originale
   est conservée. Vérifier la face visible avec « Badge fini ».
3. Enregistrer le PNG (taille de la découpe, à 1200 ppp) : il s'ajoute à la planche.
4. Choisir les badges, le nombre d'exemplaires et l'espace entre les badges, puis créer le PDF. Les badges sont
   en rangées droites, ou en quinconce si cela économise une feuille.
   Cliquer sur un badge de la planche le rouvre dans l'éditeur pour le modifier.
5. L'imprimer à 100 % et mesurer la réglette de la marge gauche : elle doit faire 100 mm.

Le travail (planche, badges modifiables, éditeur) est enregistré automatiquement dans le navigateur, sur cet
ordinateur seulement. Le site en ligne et le fichier local ont chacun leur propre enregistrement.
Pour changer d'ordinateur ou garder une copie : « Enregistrer la planche… » crée un fichier `.badges` (images
comprises), que « Ouvrir une planche… » relit ailleurs.

## Développement

Le code de l'application est au début de `badges.html`. La bibliothèque jsPDF 4.2.1 (MIT), minifiée,
et les polices sont à la fin. Le fichier doit rester sous 1 Mio, limite du ConfigMap qui le livre au site interne.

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

### Référencement

Google lit le `<head>` de `badges.html` : titre, description, `canonical`, balise de validation de la Search
Console (`google-site-verification`, à garder sinon la propriété est perdue) et données structurées JSON-LD
(`WebApplication`). `pages.yml` publie aussi `partage.png`, l'image des aperçus de partage (1200 × 630), et
`sitemap.xml`, déclaré à la main dans la Search Console : une page de projet GitHub Pages n'a pas accès au
`robots.txt` de la racine du domaine.

## Licence

[MIT](LICENSE). La bibliothèque jsPDF, incluse dans `badges.html`, garde ses propres mentions de licence.
Les polices intégrées ont les leurs : [LICENSES-POLICES.txt](LICENSES-POLICES.txt).
