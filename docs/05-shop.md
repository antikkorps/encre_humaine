# 05 — Boutique du Laboratoire (Stripe, fichiers numériques)

> Dépend de `00`, `01`, `02`, `03`. Parcours et écrans : `06-boutique`.
> **Révision du 2026-11-04** (décisions prises avec Éléonore) : la boutique vend des
> **fichiers à télécharger**, pas des jeux physiques. Le physique viendra plus tard (§10).
> **Stripe au maximum**, Checkout hébergé, achat invité, **achat direct d'un produit à
> la fois** (option A : pas de panier au lancement).
> **Révision du 2026-12-04** (accord d'Éléonore) : le Laboratoire propose aussi des
> **ressources gratuites** contre un formulaire. Elles sont livrées **avant** la vente
> (lot 1), sans Stripe : voir §13.
> **Révision du 2026-12-08** (CGV numériques v1.1 d'Éléonore, en vigueur le 08/12/2026) :
> **trois licences** au choix, donc trois prix par produit ; **cases à cocher** avant
> l'achat (CGV et accès immédiat) ; mail de confirmation conforme à l'article 3 des CGV,
> **CGV jointes en PDF**. Réponses d'Éléonore le même jour : **un seul téléchargement**
> (7 jours), texte du mail modifiable dans l'admin, filiales sur devis, une case
> « licence » et une case « recontact » en plus, SIREN et utilisateur saisis sur la fiche
> pour figurer sur la facture (§5, §14).

---

## 1. Ce qu'on vend

- **Un produit = un fichier** : soit un ZIP (PDF + Excel + PowerPoint), soit un PDF seul,
  d'environ 800 Ko.
- **5 produits au lancement**, une quinzaine à terme.
- **Trois licences** (CGV art. 7.2), chacune avec son prix, les mêmes pour les particuliers
  et les organisations :

  | Licence | Clé | Qui est couvert | Demandé à l'achat |
  |---|---|---|---|
  | Individuelle | `individuelle` | une personne, nommée à la commande (par défaut, l'acheteur) | sur la fiche : nom de l'utilisateur s'il n'est pas l'acheteur (facultatif) |
  | Équipe | `equipe` | jusqu'à 10 membres d'une même entité juridique | sur la fiche : SIREN (obligatoire) ; chez Stripe : raison sociale (obligatoire) |
  | Entreprise | `entreprise` | tous les membres de l'entité, usage interne | sur la fiche : SIREN (obligatoire) ; chez Stripe : raison sociale (obligatoire) |

  Un produit peut ne proposer qu'une partie des licences : seules celles qui ont un prix
  actif dans Stripe s'affichent. **Filiales et sociétés liées : sur devis** (lien vers
  `/contact`), aucun champ à l'achat (décision du 2026-12-08).
- **Passer à une licence supérieure** (CGV art. 7.5, payer la différence) : **hors du
  site**. Éléonore encaisse la différence depuis Stripe (lien de paiement ou facture).
- **Un produit appartient à une seule famille**, c'est-à-dire une carte du Laboratoire (§3).
- **Codes promo** : oui, créés par Éléonore dans le Dashboard Stripe.
- Pas de marquage nominatif des PDF.

---

## 2. Répartition des responsabilités

| Concern | Géré par |
|---------|----------|
| Prix, codes promo, paiement, 3DS, **facture** | **Stripe** |
| Contenu éditorial du produit, **fichier à vendre**, famille | **Directus** (`products`, `lab_families`) |
| Commande, droits de téléchargement, emails | **Nous** (webhook → `orders` + `download_grants` + Resend) |
| Comptabilité | **Indy**, via la synchronisation bancaire des virements Stripe |
| TVA | **Aucune** en franchise en base (flag pour plus tard, §8) |

- **Indy n'est pas connecté directement à Stripe** : il voit les virements Stripe groupés
  arriver sur la banque. **La facture est émise par Stripe**, une par vente. Éléonore ne
  crée **aucune** facture de vente dans Indy (sinon, doublon).
- Lien produit : `products.stripe_product_id` (Directus) ↔ Product + **un Price actif par
  licence** (Stripe). Chaque Price porte la métadonnée **`licence`** = `individuelle` |
  `equipe` | `entreprise`. Un Price actif sans métadonnée valide, ou deux Prices actifs pour
  la même licence, est **ignoré et journalisé** : on n'affiche jamais un prix dont on ne
  sait pas ce qu'il couvre. Toujours **pas de table `products`** chez nous (invariant).

---

## 3. Contenu (Directus)

### `lab_families` (nouvelle collection, remplace le répéteur `shop_page.catalog_items`)
Les cartes « Ce que vous trouverez bientôt » de `/laboratoire` deviennent une collection.
Il le faut : un répéteur est du JSON pur, un produit ne peut pas s'y relier.
- `icon` (même liste que les hubs), `title`, `slug`, `body`, `availability` (libellé
  libre, ex. « En cours de conception » ; `status` est pris par la publication), `sort`,
  statut de publication.
- Le script **`lab:setup`** (`packages/directus`, aperçu par défaut, `-- --apply` pour
  écrire) recopie les `catalog_items` existants en `lab_families` et rend
  `products.stripe_product_id` facultatif. Le répéteur est **conservé comme repli** : tant
  que la collection est vide, le site affiche les anciennes cartes.

### `products` (champs ajoutés ou revus)
- `family` → M2O `lab_families`. Recommandée : sans elle l'outil s'affiche quand même,
  mais aucune carte du Laboratoire n'y mène.
- `access` → liste `paid` (« Payant », défaut) | `free` (« Gratuit »). **Explicite** : un
  identifiant Stripe oublié ne doit jamais rendre gratuit un produit payant. `paid` exige
  `stripe_product_id` ; `free` l'ignore (§13).
- `download_file` → fichier Directus rangé dans le dossier **« Produits »** (ZIP ou PDF).
  Jamais une image : il ne doit pas être lisible par le rôle Public.
- `game_details` est gardé, renommé à l'écran « Ce que contient l'outil »
  (label + valeur, ex. « Format » / « PDF + Excel + PowerPoint »).
- Le **format et le poids** affichés (« ZIP · 812 Ko ») sont **lus sur le fichier**
  (`type`, `filesize`) et jamais saisis à la main.
- Le sélecteur de quantité disparaît (un fichier s'achète une fois).
- **Description avant achat** (CGV art. 2), champs ajoutés :
  - `edition` (texte court, ex. « Décembre 2026 ») : l'édition vendue. Recopiée dans la
    commande, car la licence porte sur l'édition achetée (CGV art. 7.1 et 9).
  - `table_of_contents` (texte long) : le sommaire détaillé, affiché sur la fiche.
  - Le nombre de pages et le logiciel nécessaire (« Excel ou équivalent ») vont dans
    « Ce que contient l'outil » (`game_details`), sans nouveau champ.
  - Pour un produit **payant**, `edition` est **obligatoire pour être vendu** : sans elle,
    le produit n'est pas achetable (comme sans fichier).

### `shop_page` (champs ajoutés)
- `cgv_pdf` : le PDF des CGV en vigueur, rangé dans le dossier « Produits » (jamais
  public). Joint au mail de confirmation (support durable, CGV art. 3).
- `cgv_version` (texte, ex. « 1.1 ») : recopiée dans chaque commande.
- **Sans `cgv_pdf` ou sans `cgv_version`, aucun produit payant n'est achetable**, même
  avec `shop_enabled` coché : on ne vend pas sans pouvoir prouver quelles CGV ont été
  acceptées.
- `paid_mail_subject`, `paid_mail_body` : objet et texte du mail de confirmation, avec les
  repères `{prénom}`, `{document}` et `{licence}`. Vides → texte par défaut du code (§7).
  Les mentions obligatoires ne sont **pas** dans ces champs : le code les ajoute toujours.

### Accès au fichier
- Le rôle **Public** de Directus ne lit que `directus_files` de type `image/*` (correctif du
  403) : un ZIP ou un PDF n'a **aucune URL publique**.
- Le **compte serveur** (token lecture seule, jamais envoyé au navigateur) lit déjà tous
  les fichiers, images comprises : c'est lui qui va chercher le fichier à remettre.
  Aucun droit à ajouter.
- `/api/shop/products` n'expose **jamais** l'id du fichier : seulement le format et le poids.
- Stockage : R2 (`STORAGE_LOCATIONS: r2`), comme les images. À vérifier pendant
  l'implémentation : le bucket des assets est-il couvert par une sauvegarde ? (§11)

---

## 4. Catalogue — `GET /api/shop/products`

```
1. Récupérer les products Directus published (éditorial + stripe_product_id + family + métadonnées du fichier)
2. Récupérer les prices actifs Stripe correspondants
3. Merger ; n'exposer que les produits publiés ET dotés d'un download_file ET :
     - access=free  → toujours exposés, même si shop_enabled est faux, sans appel à Stripe
     - access=paid  → seulement si shop_enabled est vrai, cgv_pdf et cgv_version renseignés,
                      edition renseignée, ET au moins un prix de licence valide actif dans Stripe
4. Cache court (60 s) ; ISR côté pages
```
Sortie : `{ id, slug, name, tagline, images, family: { slug, title }, file: { format, size },
access, edition?, prices? }` où `prices` = `[{ priceId, licence, unitAmount, currency }]`,
triés individuelle → équipe → entreprise (absent pour un gratuit). La carte du catalogue
affiche « à partir de » le plus petit prix.
**Jamais de prix en dur.** Tant que Stripe n'est pas configuré, la liste des gratuits doit
répondre quand même (aucune clé Stripe requise pour le lot 1).

---

## 5. Achat — `POST /api/shop/checkout`

Corps : `{ priceId, licenseeName?, siren?, cgvAccepted: true, licenceAck: true,
withdrawalWaiver: true, contactOk: boolean }` (valibot, `packages/shared`). Le serveur
revalide `priceId` contre le catalogue (le prix doit être une licence valide d'un produit
achetable, §4), en déduit la **licence**, puis refuse (`400`, message dans le formulaire) :
- si l'une des trois cases obligatoires n'est pas cochée ;
- licence équipe ou entreprise : si `siren` manque ou n'est pas un SIREN valide
  (9 chiffres, espaces tolérés et retirés, **clé de Luhn**) ;
- licence individuelle : `licenseeName` facultatif (prénom et nom, 120 caractères max.,
  vide = l'acheteur) ; `siren` ignoré.

L'heure d'acceptation est celle du serveur, au moment de cet appel (on ne se fie pas à
l'horloge du navigateur).

**SIREN et utilisateur sont saisis sur notre fiche produit, pas sur la page Stripe**
(décision du 2026-12-08) : connus **avant** la création de la session, ils s'écrivent sur
la **facture Stripe** à côté de la licence. Saisis sur la page Stripe, ils n'y figureraient
pas (Stripe crée la facture avant que nous puissions les relire). Bonus : un SIREN faux
est refusé avant le paiement.

```ts
stripe.checkout.sessions.create({
  mode: "payment",
  line_items: [{ price: PRICE_ID, quantity: 1 }],
  locale: "fr",
  customer_creation: "if_required",
  allow_promotion_codes: true,                 // codes promo Éléonore (non cumulables, CGV art. 4)
  billing_address_collection: "required",      // facture : nom + adresse
  tax_id_collection: { enabled: true },        // n° TVA intracommunautaire, facultatif
  name_collection: {                           // raison sociale (CGV art. 5 et 7.2), client de la facture
    business: { enabled: true, optional: false },   // OMIS pour l'individuelle : Stripe refuse
  },                                                 // `optional` quand `enabled` vaut false
  automatic_tax: { enabled: VAT_ENABLED },     // false en phase 1
  invoice_creation: {
    enabled: true,
    invoice_data: {
      footer: "TVA non applicable, art. 293 B du CGI",   // tant que !VAT_ENABLED
      custom_fields: INVOICE_FIELDS,           // voir ci-dessous (4 au plus, Stripe)
      metadata: { product_slug, licence },
    },
  },
  custom_text: { submit: { message: "TVA non applicable, art. 293 B du CGI" } },
  metadata: {
    product_slug, licence, edition, licensee_name, licensee_siren,
    cgv_version, cgv_accepted_at: ISO_DATE, licence_ack_at: ISO_DATE,
    withdrawal_waiver_at: ISO_DATE, contact_ok: "true" | "false",
  },
  success_url: `${BASE}/laboratoire/confirmation?session_id={CHECKOUT_SESSION_ID}`,
  cancel_url: `${BASE}/laboratoire/${slug}`,
})
```

`INVOICE_FIELDS` (lignes ajoutées à la facture ; nom ≤ 40, valeur ≤ 140 caractères) :
- toujours : `Licence` = « Individuelle (1 utilisateur) » | « Équipe (10 utilisateurs
  max.) » | « Entreprise (usage interne) », et `Édition` = `edition` du produit ;
- individuelle : `Utilisateur` = `licenseeName` s'il est renseigné (sinon rien : c'est
  l'acheteur, déjà sur la facture) ;
- équipe, entreprise : `SIREN` = le SIREN saisi, formaté « 123 456 789 ».

La raison sociale reste demandée par Stripe (`name_collection.business`) : c'est le client
facturé, elle apparaît en tête de facture ; la demander deux fois serait inutile.

- **Plus d'adresse de livraison ni de frais de port** : `STRIPE_SHIPPING_RATE_FR` devient
  optionnel (gardé pour la phase physique).
- **Mention 293 B sur la facture** (`invoice_data.footer`), pas seulement sur l'écran de
  paiement. Licence, édition, SIREN ou utilisateur figurent sur la facture
  (`invoice_data.custom_fields`), raison sociale et n° de TVA en tête. Le SIREN du client
  est aussi l'une des mentions attendues par la réforme de la facturation électronique
  (§11, point 8).
- Le webhook recopie `licensee_name` et `licensee_siren` depuis les métadonnées, et la
  raison sociale depuis `customer_details.business_name`.
- **À valider en mode test** pendant l'implémentation : `tax_id_collection` et
  `name_collection` avec un achat invité (repli : `customer_creation: "always"`) ; place
  de la raison sociale et des lignes ajoutées sur le PDF de la facture.

---

## 6. Droits de téléchargement

### Table `download_grants` (schéma `app`, nouvelle migration)
| Colonne | Type | Rôle |
|---|---|---|
| `id` | uuid v7 | PK |
| `order_id` | uuid → `orders.id` | commande d'origine |
| `stripe_product_id` | text | produit acheté (le fichier est résolu **au téléchargement** : une version corrigée par Éléonore profite aux acheteurs) |
| `token_hash` | text unique | **sha-256 du jeton**, jamais le jeton en clair (même règle que la newsletter) |
| `max_downloads` | int, défaut **1** | **un seul téléchargement** (décision d'Éléonore, 2026-12-08) ; colonne gardée pour un renvoi ou un changement de règle |
| `download_count` | int, défaut 0 | |
| `first_downloaded_at` | timestamptz, nullable | début des **15 minutes de grâce** (migration 0011, décision du 2026-12-09) ; remis à `NULL` si l'essai est rendu |
| `expires_at` | timestamptz | création + **7 jours** |
| `created_at`, `updated_at` | timestamptz | |

### Colonnes ajoutées à `orders` (même migration)
Preuve de la commande, conservée **10 ans** avec la commande (CGV art. 3 et 12), copiée
depuis les métadonnées et les champs de la session :

| Colonne | Type | Rôle |
|---|---|---|
| `licence` | enum `licence` (`individuelle` \| `equipe` \| `entreprise`), nullable | licence achetée ; `NULL` pour une commande d'avant la vente de fichiers |
| `licensee_name` | text, nullable | utilisateur nommé (licence individuelle ; `NULL` = l'acheteur) |
| `licensee_org` | text, nullable | raison sociale (équipe, entreprise) |
| `licensee_siren` | text, nullable | SIREN saisi sur la fiche et contrôlé (équipe, entreprise), 9 chiffres sans espace |
| `edition` | text, nullable | édition achetée |
| `cgv_version` | text, nullable | version des CGV acceptées |
| `cgv_accepted_at` | timestamptz, nullable | case « J'ai lu et j'accepte les CGV… » |
| `licence_ack_at` | timestamptz, nullable | case « J'ai bien compris que ma licence… » |
| `withdrawal_waiver_at` | timestamptz, nullable | case « Je demande l'accès immédiat… » |
| `contact_ok` | boolean, défaut `false` | case facultative « recontact » |
| `promotion_code` | text, nullable | code promo utilisé, pour le mail d'Éléonore |

Nullable pour les anciennes lignes ; pour une commande de fichier, le webhook les
renseigne toujours (test Vitest).

### Création (webhook `checkout.session.completed`, ou `checkout.session.async_payment_succeeded`)
- Session **réglée** = `payment_status` `paid` **ou `no_payment_required`** (total à 0 avec
  un code promo à 100 % : c'est une vente, avec lien et mails). `unpaid` (paiement
  différé) : rien tant que `async_payment_succeeded` n'est pas arrivé (revue du 2026-12-09).
- Après un renvoi de lien, une commande a plusieurs droits : la page de confirmation
  utilise le **plus récent**.
- Dans **la même transaction** que l'insertion de la commande, et **seulement si la
  commande vient d'être créée** (rejeu Stripe = ni nouveau droit, ni nouveau mail).
- Le jeton (32 octets aléatoires, base64url) n'existe en clair qu'en mémoire, le temps
  d'écrire le mail.

### Téléchargement
- **`GET /laboratoire/telechargement/{token}`** : page `noindex`, `Referrer-Policy:
  no-referrer`. Elle affiche le produit, la date d'expiration, l'avertissement « Un seul
  téléchargement : enregistrez le fichier sur votre ordinateur » et un bouton. Lien déjà
  utilisé → « Ce fichier a déjà été téléchargé le {date} » et le lien de contact. **Afficher cette page ne consomme rien** : les scanners de
  liens des messageries ne grillent pas le lien.
- **`POST /api/lab/download/{token}`** (le bouton, un formulaire ; même adresse que le
  gratuit : l'API cherche d'abord une ressource gratuite, puis un achat) :
  1. Rate-limit.
  2. `UPDATE download_grants SET download_count = download_count + 1, first_downloaded_at
     = coalesce(first_downloaded_at, now()) WHERE id = $1 AND (download_count <
     max_downloads OR first_downloaded_at > now() - 15 min) AND expires_at > now()` +
     commande `paid` → `RETURNING`. Atomique.
  3. Rien de mis à jour → redirection vers la page (`?erreur=used`), qui dit « déjà
     téléchargé le {date} » ou « lien expiré » avec le lien de contact (formulaire natif :
     une erreur brute s'afficherait telle quelle).
  4. Lecture du fichier dans Directus avec le compte serveur, **transmise en flux**
     (`Content-Disposition: attachment; filename="<slug>.<ext>"`). L'URL Directus n'est
     jamais montrée.
  5. Si la lecture échoue après l'incrément, ou si la connexion se ferme avant que la
     réponse soit terminée → décrément (et `first_downloaded_at` remis à `NULL` s'il
     retombe à zéro).
  5 bis. **15 minutes de grâce** *(décision du 2026-12-09)* : le serveur ne sait pas ce
     que le navigateur a réellement reçu. Un fichier de ~800 Ko tient dans les tampons
     réseau (TCP, Caddy) : la réponse est « terminée » côté Nitro alors que le client
     peut encore couper (essai réel : 65 Ko reçus sur 630 Ko, compté comme livré). Le
     point 5 ne couvre donc que les pannes du CMS et les coupures précoces. Pour qu'un
     téléchargement raté ne coûte pas l'achat, le lien se relance pendant 15 minutes
     après le **premier** téléchargement, puis il est grillé.
  6. Premier téléchargement réussi → `orders.fulfillment_status = delivered`,
     `fulfilled_at = now()` (signal pour Éléonore).
- **Page de confirmation** (`/laboratoire/confirmation?session_id=…`, données par
  `GET /api/shop/order?session_id=…`, bouton `POST /api/shop/download?session_id=…`) : si la commande
  existe déjà, elle propose le même bouton, authentifié par `session_id` et décompté sur le
  **même** compteur : télécharger depuis la confirmation **utilise** le lien du mail (dit
  sur la page et dans le mail). Sinon : « votre lien arrive par e-mail ». Le client a son
  fichier tout de suite, même si le mail tarde.
- **Remboursement** (`charge.refunded`) : les droits de la commande deviennent inutilisables
  (le contrôle `paid` du point 2 suffit).
- **Renvoyer un lien** (mail perdu, lien utilisé, fichier perdu ; CGV art. 6 : « qui lui
  renvoie un lien ») : `make prod-download-reissue ORDER=<id>` (l'identifiant est en bas
  du mail « Nouvelle vente »). Nouveau droit (un téléchargement, 7 jours) et même mail
  d'achat renvoyé ; l'ancien droit reste tel quel. Commande payée uniquement. Phase 1,
  Franck le lance à la demande d'Éléonore.
  - Mécanisme : `POST /api/internal/download-reissue` `{ orderId }`, appelé **depuis le
    conteneur web** (`docker compose exec web node -e "fetch('http://127.0.0.1:3000/…')"`).
    Pas d'authentification publique sur le site : l'endpoint n'accepte que la boucle
    locale (adresse de socket `127.0.0.1` / `::1`) et répond 404 sinon ; Caddy répond
    aussi 404 sur `/api/internal/*`. Vérifié sur le serveur de production : appel local
    accepté, appel par l'adresse réseau refusé (404, rien créé). En `nuxt dev`, le proxy
    interne masque l'adresse : l'endpoint y refuse tout.

---

## 7. Emails (Resend)

Aperçu soumis à Éléonore le 2026-12-08 (page « Mails d'achat, aperçu »).

### Client : confirmation sur support durable (CGV art. 3)
- **Objet** : `paid_mail_subject`, défaut « Votre commande : {document} ».
- **Texte d'accueil** : `paid_mail_body`, défaut « Bonjour {prénom}, Merci pour votre
  achat. Voici **{document}**, à télécharger avec le bouton ci-dessous. » Même rendu que le
  mail gratuit (`**gras**`, `[texte](/lien)`, tout échappé). `{prénom}` = premier mot du
  nom de facturation.
- **Blocs ajoutés par le code, toujours, dans cet ordre** (non modifiables dans l'admin) :
  1. Date et heure de la commande (fuseau Europe/Paris).
  2. Récapitulatif : produit, édition, licence, prix, code promo s'il y en a, total payé ;
     « TVA non applicable, art. 293 B du CGI » tant que `!VAT_ENABLED`.
  3. Bouton **« Télécharger mon fichier »** (vers la page de téléchargement) et la règle
     du lien : « Ce lien permet **un seul téléchargement**, jusqu'au {date}. Enregistrez
     le fichier sur votre ordinateur. Si le téléchargement échoue, vous pouvez le relancer
     pendant 15 minutes. Si vous l'avez déjà téléchargé depuis la page de confirmation,
     ce lien est utilisé. »
  4. Ce que couvre la licence, en une phrase : individuelle → nom de l'utilisateur ;
     équipe → « jusqu'à 10 personnes de {raison sociale} (SIREN …) » ; entreprise →
     « les membres de {raison sociale} ». Renvoi à l'article 7 des CGV.
  5. « Votre facture vous parvient dans un mail séparé, envoyé par Stripe. »
  6. **Les phrases cochées, mot pour mot** (les trois obligatoires, et la case recontact
     si elle l'est), avec leur heure.
  7. « Les conditions générales de vente (version {cgv_version}) applicables à votre
     commande sont jointes à ce mail. »
  8. « Un souci pour télécharger ? Répondez simplement à ce mail. »
  9. Signature commune (`EMAIL_SIGNATURE`).
- **Pièce jointe** : le PDF `shop_page.cgv_pdf`, lu par le compte serveur, nommé
  `CGV-L-Encre-Humaine-v{version}.pdf`. Lu **au moment de l'envoi** : la version jointe est
  celle de `cgv_version` recopiée dans la commande, à condition que l'admin n'ait pas
  changé de PDF entre-temps (fenêtre de quelques secondes, acceptée).
  PDF illisible au moment de l'envoi : le mail part quand même, sans pièce jointe, et la
  phrase 7 renvoie vers la page `/cgv` (erreur journalisée : renvoyer par
  `prod-download-reissue`).
- `reply_to` = adresse de contact d'Éléonore. Envoyé en HTML + texte.
- Les phrases des cases et les définitions des licences sont **dans le code**
  (`packages/shared`), pas dans l'admin : ce sont des textes contractuels qui ne changent
  qu'avec une nouvelle version des CGV, donc avec nous.

### Éléonore : nouvelle vente
- Objet : « Nouvelle vente : {montant}, {document} ».
- Produit, édition, licence, montant et code promo, acheteur (nom, e-mail), raison
  sociale et SIREN, utilisateur nommé,
  version des CGV et heure des cases, **« Accepte d'être recontacté·e : oui / non »**
  (les commandes ne sont pas dans l'admin : ce mail est sa seule trace côté site).
  `reply_to` = l'acheteur.

### Les deux
- Toujours une seule fois par commande (idempotence, `03` §1). Les deux envois sont
  **indépendants** : l'alerte d'Éléonore part même si le mail de l'acheteur échoue.
- Nom de produit, raison sociale, code promo… : sans `*` ni crochets (pas de gras ni de
  lien injectable), parenthèses gardées ; le prénom, lui, est nettoyé comme au §13.6. Le mail actuel prévu pour
  les colis (« Nous revenons vers vous pour l'expédition ») est **remplacé**.
- Un échec d'envoi n'annule rien : la commande et le droit restent, l'erreur est
  journalisée, le client a son bouton sur la page de confirmation ; renvoi par
  `prod-download-reissue` (§6).

---

## 8. Flag TVA (inchangé)

`VAT_ENABLED` : `automatic_tax` activé, mention 293 B retirée de l'écran **et du pied de
facture**, `orders.vat_applied` / `amount_vat` renseignés par le webhook. **Aucune
migration** (ADR #4).

---

## 9. Conformité

- **Droit de rétractation (contenu numérique)** : le client **y renonce expressément**
  pour accéder tout de suite au fichier (art. L221-28 13° du Code de la consommation).
  - **Quatre cases sur la fiche produit**, distinctes et non pré-cochées (demande
    d'Éléonore du 2026-12-08), dans cet ordre :
    1. *Obligatoire* — « J'ai lu et j'accepte les CGV et la licence d'utilisation
       (article 7) » (« CGV » et « article 7 » mènent à `/cgv`, nouvel onglet) ;
    2. *Obligatoire* — case **licence**, texte selon la licence choisie (validé par
       Éléonore le 2026-12-08) :
       - individuelle : « J'ai bien compris que ma licence individuelle est réservée à une
         seule personne et ne peut être ni partagée, ni transmise. »
       - équipe : « J'ai bien compris que ma licence équipe couvre au plus 10 personnes de
         ma structure, pour un usage interne. »
       - entreprise : « J'ai bien compris que ma licence entreprise couvre les membres de
         ma structure, pour un usage interne, hors filiales. »
    3. *Obligatoire* — « Je demande l'accès immédiat au Support et je reconnais que je
       perds mon droit de rétractation dès le début du téléchargement » ;
    4. *Facultative* — « J'accepte qu'Éléonore me recontacte au sujet de cet achat »
       (même formule que les ressources gratuites).
  - Le bouton d'achat reste inactif tant que les trois cases obligatoires ne sont pas
    cochées, et le serveur revérifie. Changer de licence décoche la case 2.
  - Horodatages et version des CGV conservés dans `orders` (§6), phrases rappelées dans le
    mail client (§7).
  - Les clients professionnels n'ont pas de droit de rétractation (CGV art. 10.3) : les
    mêmes cases s'appliquent à tous, sans distinction.
- **CGV produits, volet numérique** : version 1.1 du 08/12/2026 fournie par Éléonore
  (`10-legal`). Trois licences (art. 7), renonciation (art. 10), lien actif 7 jours
  (art. 6), médiation de la consommation : Médiation Consommation Développement (art. 13).
- Remboursements : depuis le Dashboard Stripe, à l'appréciation d'Éléonore.
- Pas de compte client, pas de données de paiement chez nous.

---

## 10. Plus tard : produits physiques

Les colonnes `orders.shipping`, `amount_shipping`, `tracking_number` et la variable
`STRIPE_SHIPPING_RATE_FR` restent en place. Le jour venu : champ `kind` (`digital` |
`physical`) sur `products` ; adresse et port uniquement pour un produit physique ;
rétractation de 14 jours sans renonciation. **Hors périmètre** aujourd'hui.

Également reportés : panier et remise de 5 % dès 3 produits (avec Stripe, une remise
automatique et un code promo ne se cumulent pas) ou packs. À trancher quand le catalogue
dépassera une dizaine de produits.

---

## 11. Avant l'ouverture (checklist hors code)

0. Endpoint webhook Stripe abonné à `checkout.session.completed`,
   `checkout.session.async_payment_succeeded` et `charge.refunded`.
1. **Éléonore** : compte Stripe **activé en mode réel** (identité, SIRET, RIB).
   Médiateur de la consommation : **fait** (2026-12-08).
2. Modèle de facture Stripe : nom, adresse, SIRET d'Éléonore, préfixe de numérotation.
3. Emails Stripe de reçu et de facture activés.
4. Endpoint webhook **live** déclaré et secret en place dans `infra/env/.env` de la prod.
5. Les 5 produits créés, **un prix par licence proposée**, chacun avec la métadonnée
   `licence` ; **Franck crée le premier avec Éléonore**,
   elle fait les suivants. Leur `stripe_product_id` est collé dans l'admin.
6. Fichiers déposés dans le dossier « Produits », familles rattachées.
7. CGV volet numérique en ligne (`legal_documents`), son PDF et sa version dans
   `shop_page`, puis `show_cgv` et `shop_enabled` activés. Corrections **faites par
   Éléonore** le 2026-12-08 (déposer le PDF à jour et son numéro de version) : « panier » à retirer et **liste des cases** à
   mettre à jour (art. 3 : quatre cases, dont la case licence et la case recontact
   facultative), « **un seul téléchargement** » à ajouter (art. 6). Médiation (art. 13)
   réservée à la licence individuelle : **gardée telle quelle** (choix d'Éléonore du
   2026-12-08, les professionnels relevant de sa RC Pro) ; cohérent avec le site, où
   équipe et entreprise exigent un SIREN.
8. **À vérifier** avec Indy ou un comptable : mentions de facture B2B exigées par la
   réforme de la facturation électronique (SIREN du client notamment) et date
   d'application pour une micro-entreprise.
9. Sauvegarde du bucket R2 des assets (fichiers vendus) : vérifier qu'elle existe.
10. Achat réel à 1 € avec un code promo, téléchargement, remboursement : tout vérifié.

---

## 12. Critères d'acceptation

1. Aucun prix en dur ; tout vient de Stripe.
2. Produit dépublié, inactif dans Stripe, **sans fichier**, **sans édition**, ou boutique
   sans PDF ni version des CGV → absent du catalogue et non achetable.
3. Checkout en français, **sans adresse de livraison ni port**, codes promo acceptés,
   adresse de facturation demandée, achat « pour une organisation » possible.
4. Mention 293 B à l'écran de paiement **et** sur la facture Stripe ; `vat_applied=false`.
5. Achat impossible sans **les trois cases obligatoires** (vérifié côté serveur) ; la case
   recontact est facultative et enregistrée.
5 bis. Seuls les prix portant une métadonnée `licence` valide sont proposés ; la licence
   est déduite du prix côté serveur, jamais reçue du navigateur.
5 ter. Licence équipe ou entreprise : SIREN obligatoire et valide (clé de Luhn) sur la
   fiche, raison sociale obligatoire sur la page de paiement ; licence individuelle : nom
   de l'utilisateur facultatif. Licence, édition et SIREN ou utilisateur figurent sur la
   facture Stripe.
6. Commande **et** droit de téléchargement créés par le webhook, une seule fois (test de
   rejeu Vitest).
7. Le jeton en clair n'est jamais stocké ; afficher la page de téléchargement ne décompte
   rien.
8. **Un seul téléchargement**, relançable 15 minutes après le premier (comptées depuis
   le premier), refus après 7 jours, refus après remboursement, essai rendu si la lecture
   du fichier échoue ou si la réponse est fermée avant la fin.
9. Un ZIP ou un PDF du dossier « Produits » n'est **pas** accessible par `/assets/{id}`
   sans authentification (test).
10. Emails client et Éléonore envoyés une seule fois par commande.
11. Le mail client contient la date et l'heure, le produit, l'édition, le prix, la
    licence, les phrases cochées mot pour mot, et le PDF des CGV en pièce jointe
    (test sur le rendu du mail).
12. `orders` conserve licence, édition, version des CGV, heures des trois cases et
    recontact pour
    toute commande de fichier (test du webhook).

---

## 13. Ressources gratuites (lot 1, livré avant la vente)

> Accord d'Éléonore du 2026-12-04. Trois documents au lancement, annoncés dans ses posts
> de décembre : Checklist « Réussir ses entretiens annuels » (Modèles & supports), « La
> GEPP en une page » (Guides & méthodes), Trame « Préparer son année RH 2027 » (Carnets de
> travail).

### 13.1 Principe
- Une ressource gratuite est un `products` avec `access = free` : même fiche, même dossier
  « Produits », même famille, même page `/laboratoire/{slug}`. **Aucun appel à Stripe.**
- Elle est visible et téléchargeable **même si `shop_enabled` est faux**.
- Sur la fiche, le prix devient « Gratuit » et le bloc d'achat devient un formulaire.
- La collection `resources` de `/ressources` (champ `requires_email`, jamais branché)
  n'est **pas** utilisée ici : un seul endroit pour les fichiers à télécharger, le Labo.

### 13.2 Formulaire
| Champ | Règle |
|---|---|
| E-mail | obligatoire |
| Prénom | facultatif |
| « Vous êtes plutôt… » | facultatif, 3 choix fermés : dirigeant·e ou RH / manager / en transition |
| Case « Je m'inscris aux Tentacules » | non cochée par défaut |
| Case « J'accepte qu'Éléonore me recontacte au sujet de cette ressource » | non cochée par défaut (validée le 2026-12-04) |

Sous le formulaire : mention RGPD (finalité, durée, lien vers la politique de
confidentialité). Turnstile + rate-limit, comme le contact.

### 13.3 Table `resource_downloads` (schéma `app`, nouvelle migration)
| Colonne | Type | Rôle |
|---|---|---|
| `id` | uuid v7 | PK |
| `email` | text, nullable | `NULL` une fois la ligne anonymisée |
| `first_name` | text, nullable | |
| `profile` | enum `download_profile` (`leader_hr` \| `manager` \| `transition`), nullable | |
| `product_slug`, `product_name` | text | instantané : la liste reste lisible si la fiche est renommée ou retirée |
| `newsletter_opt_in` | boolean | case Tentacules cochée |
| `contact_ok` | boolean | case « recontact » cochée |
| `token_hash` | text unique | sha-256 du jeton, jamais le jeton en clair |
| `expires_at` | timestamptz | création + **30 jours** |
| `download_count` | int, défaut 0 | simple compteur, **pas de plafond** |
| `email_sent` | boolean | le mail est-il parti ? |
| `source_page` | text, nullable | |
| `anonymized_at` | timestamptz, nullable | posé quand e-mail et prénom ont été effacés |
| `created_at`, `updated_at` | timestamptz | |

Pas d'adresse IP (même choix que `contact_leads`). Une ligne **par demande** : la même
personne peut télécharger plusieurs ressources.

### 13.4 Demande : `POST /api/lab/free-download`
Corps : `{ slug, email, firstName?, profile?, newsletter, contactOk, turnstileToken }`
(valibot, `packages/shared`).
```
1. Valider + Turnstile + rate-limit
2. Revalider le produit : publié, access=free, download_file présent → sinon 404
3. Générer le jeton (32 octets, base64url) ; insérer resource_downloads avec son hash
4. Si newsletter=true : même traitement que /api/newsletter/subscribe (§3.1 de `03`),
   SANS son mail : le lien de confirmation part dans le mail du téléchargement.
   Déjà abonné·e confirmé·e → rien à faire, pas de bouton de confirmation.
5. Envoyer le mail (§13.6). Un échec d'envoi ne bloque pas : email_sent=false, journalisé.
6. 200 { downloadUrl: "/laboratoire/telechargement/{token}" } → le site y redirige
```
**Anti-inondation** : si la même ressource a été demandée pour la même adresse il y a
moins de 10 minutes, la demande est enregistrée et la page s'ouvre, mais **aucun nouveau
mail** ne part (même garde que les diagnostics) ; seuls les mails réellement partis
comptent, pour qu'on puisse redemander après une panne d'envoi. L'inscription aux
Tentacules voyage avec le mail : sans mail, la page de téléchargement renvoie vers le
formulaire d'inscription. L'e-mail est mis en minuscules. Honeypot : faux succès.
La logique d'inscription (étape 4) est **factorisée** avec la route newsletter, pas copiée.

### 13.5 Téléchargement
- **`GET /laboratoire/telechargement/{token}`** : la même page que pour un achat (§6),
  `noindex`, hors sitemap. Nom de la ressource, date limite, bouton. Afficher la page ne
  compte rien. Si la case Tentacules a été cochée : rappel « confirmez votre inscription
  depuis le mail ».
- **`GET /api/lab/download/{token}`** : ce que la page affiche (nom, date limite, format
  et poids, case Tentacules). Ni l'e-mail ni l'identifiant du fichier. Expiré → `410`.
- **`POST /api/lab/download/{token}`** : jeton valide et non expiré → incrément de
  `download_count`, lecture du fichier par le compte serveur, transmission en flux
  (`Content-Disposition: attachment`). Expiré, inconnu, ressource retirée ou fichier
  illisible → **redirection vers la page de téléchargement**, qui l'explique et renvoie au
  Laboratoire (le bouton est un formulaire natif : une erreur brute s'afficherait telle
  quelle).
- La lecture du fichier et sa transmission en flux forment **une fonction partagée** avec
  le téléchargement payant du lot 2.
- Un lien transféré à un tiers fonctionne : accepté par Éléonore pour du gratuit.

### 13.6 Mail (Resend)
- **Un seul mail** : bouton « Télécharger » (vers la page) et, si la case Tentacules est
  cochée et l'inscription pas encore confirmée, bouton « Confirmer mon inscription aux
  Tentacules ».
- **Objet et texte éditables** dans `shop_page` : `free_mail_subject`, `free_mail_body`.
  Repères : `{prénom}` et `{document}`. Prénom vide → « Bonjour {prénom}, » devient
  « Bonjour, » (le repère et l'espace qui le précède disparaissent). `**gras**` et
  `[texte](/lien)` acceptés, comme ailleurs : Éléonore peut y glisser une invitation à
  prendre rendez-vous, ce qui est permis puisque c'est le mail demandé.
- Un texte par défaut est livré (bootstrap) ; Éléonore écrit le sien dans l'admin.
- **Signature** « Eléonore - L'Encre Humaine », ajoutée par le code en bas du mail (après
  les boutons) : la même sur tous les mails envoyés aux visiteurs (ressource gratuite,
  diagnostic, confirmation de la lettre, confirmation de commande). Elle ne se saisit pas
  dans `free_mail_body`.
- Pas de mail à Éléonore à chaque téléchargement : elle consulte la liste.

### 13.7 Admin
- Collection **lecture seule** « Téléchargements » dans Directus, sur la table
  `resource_downloads` (même montage que les messages du formulaire de contact) : date,
  e-mail, prénom, profil, ressource, Tentacules, recontact. Seule l'empreinte du jeton
  existe en base ; elle ne permet pas de reconstituer le lien.
- Événements Umami : `lab-download-request` (formulaire envoyé) et `lab-download` (clic
  sur « Télécharger »), propriété `slug`.

### 13.7 bis Mise en production (ordre)
1. Déployer (les migrations `0007` et `0008` créent la table et les droits de lecture).
2. `bootstrap` (collection `lab_families`, champs des produits, liste « Téléchargements »).
3. `reconcile`, puis `lab:setup` en aperçu, puis `lab:setup -- --apply`.
4. `prod-cms-recreate` si l'admin ne voit pas la nouvelle table (cache de schéma).
5. Éléonore crée ses fiches (Gratuit, famille, fichier, visuel) et les publie.

### 13.8 RGPD
- **Finalité** : envoyer la ressource. L'e-mail ne sert **à rien d'autre** sans case cochée.
- Tentacules : double opt-in inchangé. Recontact : uniquement les lignes `contact_ok`.
- **Conservation** : 12 mois, puis anonymisation (e-mail et prénom effacés ; ressource,
  profil et date gardés pour les statistiques). Les lignes `contact_ok` suivent la règle
  des contacts (3 ans). Tâche planifiée quotidienne `lab:anonymize`.
- Éléonore peut **supprimer** une ligne depuis l'admin (demande d'effacement).
- Politique de confidentialité : une ligne sur ces téléchargements (`10-legal`).

### 13.9 Critères d'acceptation du lot 1
1. Une ressource `free` publiée avec fichier est visible et téléchargeable avec
   `shop_enabled = false` et **sans aucune clé Stripe**.
2. Un produit `paid` reste invisible tant que la vente n'est pas ouverte.
3. Demande refusée pour un produit `paid`, dépublié ou sans fichier (test).
4. Le jeton en clair n'est jamais stocké ; la page de téléchargement ne compte rien à
   l'affichage ; refus après 30 jours.
5. Le fichier n'est pas accessible par `/assets/{id}` sans authentification (test).
6. Case Tentacules : `pending` créé, un seul mail, deux boutons ; déjà confirmé·e → pas de
   bouton de confirmation ; case non cochée → aucune ligne dans `newsletter_subscribers`.
7. « Bonjour {prénom}, » rendu correctement avec et sans prénom (test).
8. Un échec de Resend n'empêche pas le téléchargement sur la page.
9. La liste « Téléchargements » est visible et non modifiable dans l'admin.

---

*Suivant : `06-security.md`.*

---

## 14. Décisions du 2026-12-08

Plus aucune question ouverte. Tranché : un seul téléchargement (7 jours) ; texte du mail
modifiable dans l'admin ; filiales sur devis ; texte de l'aperçu validé ; case licence
(texte validé) et case recontact ajoutées ; SIREN et utilisateur saisis sur la fiche
produit pour figurer sur la facture ; médiation des CGV gardée telle quelle ; CGV
corrigées par Éléonore.

**2026-12-09** : le décrément sur coupure ne protège pas l'acheteur (le serveur ne voit
pas ce que le navigateur reçoit, cf. §6 point 5 bis) → **15 minutes de grâce** après le
premier téléchargement (choix de Franck). À ajouter par Éléonore à l'art. 6 des CGV :
« En cas d'échec, le téléchargement peut être relancé pendant 15 minutes. »
