# 04 / 06 — Le Laboratoire (vitrine + boutique de fichiers)

**Routes** : `/laboratoire` (vitrine + catalogue) · `/laboratoire/{slug}` (fiche produit) ·
`/laboratoire/confirmation` · `/laboratoire/telechargement/{token}`.
`/boutique` et `/boutique/{slug}` → **301** vers les routes ci-dessus (renommage run 9).

La page est d'abord une **vitrine** de ce qui se prépare, pilotée par `shop_page`. Les
**ressources gratuites** (`access = free`, `05` §13) apparaissent dès qu'elles sont
publiées ; les produits **payants** et l'achat seulement si `shop_enabled` est vrai.
Un produit est dit **disponible** s'il est gratuit, ou payant avec la vente ouverte.
**Sources** : `lab_families` + `products` (Directus) + Stripe (prix) via `/api/shop/products`
· **Rendu** : ISR (revalidation courte), le prix vient de Stripe.

> Logique d'achat, droits de téléchargement et conformité : `05-shop` (révision 2026-11-04).
> Ici : présentation et parcours.

## `/laboratoire`
1. **En-tête**, inchangé.
2. **Familles d'outils** : les cartes viennent de `lab_families` (icône, titre, texte,
   statut). Quand une famille a au moins un produit **disponible**, sa carte affiche un lien « Découvrir les outils (n) » vers
   `/laboratoire?famille={slug}#outils`. Sinon, la carte reste telle qu'aujourd'hui, avec
   son statut.
3. **Catalogue** (`#outils`, dès qu'un produit est disponible) : filtres par famille (« Tous » + une
   pastille par famille non vide), lisibles au clavier, reflétés dans l'URL
   (`?famille=`, `canonical` = `/laboratoire`). Grille de `ProductCard` : visuel, nom,
   `tagline`, **famille**, **format et poids** (« ZIP · 812 Ko »), prix (Stripe, « à partir
   de » le prix le plus bas des licences) ou pastille **« Gratuit »**, « Voir ».
   - États : **chargement** (squelette), **vide** (`empty_message`), **erreur** (message
     sobre).
4. Sections « En ce moment », manifeste, newsletter : inchangées.

## `/laboratoire/{slug}` — Fiche produit
1. **Galerie** : `images` (lightbox accessible).
2. **Infos** : `name`, `tagline`, famille, **édition**, `description`, **sommaire**
   (`table_of_contents`, repliable s'il est long), « Ce que contient l'outil »
   (`game_details` : pages, logiciel…), format et poids lus sur le fichier
   (CGV art. 2, révision du 2026-12-08).
3. **Achat** (révision du 2026-12-08, CGV v1.1) :
   - **Choix de la licence** : un groupe de boutons radio (`fieldset` + `legend`
     « Licence »), une option par licence proposée : nom, prix, qui est couvert en une
     ligne (« 1 personne, nommée à la commande » · « jusqu'à 10 personnes d'une même
     structure » · « toute la structure, usage interne »). La première proposée est
     sélectionnée.
   - **Sous le choix de licence**, un champ selon la licence (`05` §5), avec son `label`
     visible et l'erreur reliée par `aria-describedby` :
     - individuelle : « Utilisateur de la licence, si ce n'est pas vous (prénom et nom) »,
       facultatif ;
     - équipe, entreprise : « SIREN de votre structure (9 chiffres) », obligatoire,
       `inputmode="numeric"`, contrôlé à la saisie et par le serveur ; puis la ligne « La
       raison sociale vous sera demandée à l'étape suivante. »
     Changer de licence garde la saisie de l'autre champ en mémoire, mais seul le champ
     affiché est envoyé.
   - **Quatre cases non cochées par défaut** (`05` §9) : CGV, licence (texte selon la
     licence choisie), accès immédiat, puis recontact (facultative). Bouton **« Acheter et
     télécharger »** inactif tant que les trois obligatoires ne sont pas cochées
     (`aria-describedby` vers les cases ; message annoncé si l'on clique quand même).
     Changer de licence décoche la case licence.
   - Une ligne : « Paiement sécurisé par Stripe · facture envoyée par e-mail · code promo
     accepté à l'étape suivante. »
   - Une ligne : « Filiales, plusieurs structures ? [Demander un devis](/contact) ».
   - Plus de sélecteur de quantité.
   - **Ressource gratuite** (`access = free`) : à la place de tout ce bloc, « Gratuit » et
     le formulaire de `05` §13.2 (e-mail, prénom, « Vous êtes plutôt… », case Tentacules,
     case recontact), bouton **« Recevoir la ressource »**. À l'envoi : redirection vers la
     page de téléchargement. Erreurs affichées dans le formulaire, annoncées aux lecteurs
     d'écran.
4. **Mention** `TVA non applicable, art. 293 B du CGI` près du prix (produits payants
   seulement).
5. **Autres outils de la même famille** (optionnel, masqué si vide).

**Disposition** *(retour d'Éléonore, 2026-12-04)* : la `description` se lit **sous le
visuel**, colonne de gauche ; titre, prix, puis formulaire ou achat à droite. On lit donc
le résumé avant de saisir son e-mail. Sur mobile et dans l'ordre du document : titre et
prix, visuel, description, formulaire ou achat, « Ce que contient l'outil ».

**Visuels jamais rognés** *(retour du 2026-12-04 : le cadre 4:3 coupait le titre et le
poulpe de ses bandeaux LinkedIn)*. Le cadrage suit le ratio natif du fichier
(`utils/image-frame.ts`), sans réglage dans l'admin :
- **bandeau** (largeur ≥ 1,6 × hauteur, tous les formats LinkedIn) : pleine largeur, à son
  ratio, sur la carte comme sur la fiche ;
- **paysage ou carré** : entier dans le cadre 4:3 de la carte (fond clair), à son ratio sur
  la fiche ;
- **portrait** (couverture A4…) : entier sur fond clair ; sur la fiche, hauteur plafonnée
  pour ne pas repousser la description hors de l'écran.

## `/laboratoire/confirmation`
- Commande déjà enregistrée par le webhook → « Merci », récap (produit, licence) et bouton **« Télécharger »**
  (décompte partagé avec le mail, cf. `05` §6).
- Pas encore enregistrée → « Paiement reçu, votre lien de téléchargement arrive par
  e-mail », avec une nouvelle vérification après quelques secondes.
- Rappel : **un seul téléchargement**, relançable 15 minutes en cas d'échec (enregistrez le fichier ; télécharger ici utilise
  le lien du mail), 7 jours ; facture envoyée par Stripe.

## `/laboratoire/telechargement/{token}` (lien du mail)
- `noindex`, hors sitemap. Nom du produit, « un seul téléchargement » (relançable 15 minutes en cas d'échec), date limite, bouton
  « Télécharger » (POST). **Ouvrir la page ne consomme pas d'essai.**
- Lien expiré, déjà utilisé ou commande remboursée → message clair + lien vers `/contact`
  (« Éléonore vous renverra un lien »).

## Parcours
Carte de famille → catalogue filtré → fiche → licence + cases → **Stripe Checkout**
(code promo, facturation, raison sociale et SIREN selon la licence) → `/laboratoire/confirmation`
(téléchargement immédiat) + mail avec le lien (une fois, 7 jours) + facture Stripe.

## A11y / SEO
- `h1` = nom du produit. Données structurées `Product` (nom, image, prix, disponibilité).
- Galerie, filtres et case navigables au clavier ; `alt` sur les visuels.
- Pages de confirmation et de téléchargement en `noindex` et exclues du sitemap
  (`sitemap.exclude`).

## Critères d'acceptation
- Prix toujours issus de Stripe. Produit dépublié, inactif ou sans fichier → absent.
- Les cartes de famille ne mènent au catalogue que si la vente est ouverte et la famille non
  vide.
- Filtre par famille fonctionnel sans JavaScript (rendu serveur de `?famille=`).
- Achat impossible sans les trois cases obligatoires ; licence choisie au clavier ; mention 293 B
  présente.
- Le fichier se télécharge depuis la confirmation et depuis le mail ; la page de
  téléchargement ne décompte rien à l'affichage.
- États vide, chargement et erreur gérés. Lighthouse ≥ 95, WCAG 2.2 AA.
