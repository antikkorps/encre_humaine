# 05 — Boutique du Laboratoire (Stripe, fichiers numériques)

> Dépend de `00`, `01`, `02`, `03`. Parcours et écrans : `06-boutique`.
> **Révision du 2026-11-04** (décisions prises avec Éléonore) : la boutique vend des
> **fichiers à télécharger**, pas des jeux physiques. Le physique viendra plus tard (§10).
> **Stripe au maximum**, Checkout hébergé, achat invité, **achat direct d'un produit à
> la fois** (option A : pas de panier au lancement).
> **Révision du 2026-12-04** (accord d'Éléonore) : le Laboratoire propose aussi des
> **ressources gratuites** contre un formulaire. Elles sont livrées **avant** la vente
> (lot 1), sans Stripe : voir §13.

---

## 1. Ce qu'on vend

- **Un produit = un fichier** : soit un ZIP (PDF + Excel + PowerPoint), soit un PDF seul,
  d'environ 800 Ko.
- **5 produits au lancement**, une quinzaine à terme.
- **Même prix** pour les particuliers et les organisations. Une licence pour plusieurs
  équipes ou structures se traite **sur devis**, hors du site (lien vers `/contact`).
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
- Lien produit : `products.stripe_product_id` (Directus) ↔ Product + **un seul** Price
  actif (Stripe). Toujours **pas de table `products`** chez nous (invariant).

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
     - access=paid  → seulement si shop_enabled est vrai ET le prix est actif dans Stripe
4. Cache court (60 s) ; ISR côté pages
```
Sortie : `{ id, slug, name, tagline, images, family: { slug, title }, file: { format, size },
access, priceId?, unitAmount?, currency? }` (les trois derniers absents pour un gratuit).
**Jamais de prix en dur.** Tant que Stripe n'est pas configuré, la liste des gratuits doit
répondre quand même (aucune clé Stripe requise pour le lot 1).

---

## 5. Achat — `POST /api/shop/checkout`

Corps : `{ priceId, withdrawalWaiver: true }` (valibot, `packages/shared`). Le serveur
revalide `priceId` contre le catalogue et **refuse si la renonciation n'est pas cochée**.

```ts
stripe.checkout.sessions.create({
  mode: "payment",
  line_items: [{ price: PRICE_ID, quantity: 1 }],
  locale: "fr",
  customer_creation: "if_required",
  allow_promotion_codes: true,                 // codes promo Éléonore
  billing_address_collection: "required",      // facture : nom + adresse
  tax_id_collection: { enabled: true },        // « J'achète pour une organisation » : raison sociale + n° TVA
  automatic_tax: { enabled: VAT_ENABLED },     // false en phase 1
  invoice_creation: {
    enabled: true,
    invoice_data: {
      footer: "TVA non applicable, art. 293 B du CGI",   // tant que !VAT_ENABLED
      metadata: { product_slug },
    },
  },
  custom_text: { submit: { message: "TVA non applicable, art. 293 B du CGI" } },
  metadata: { product_slug, withdrawal_waiver_at: ISO_DATE },
  success_url: `${BASE}/laboratoire/confirmation?session_id={CHECKOUT_SESSION_ID}`,
  cancel_url: `${BASE}/laboratoire/${slug}`,
})
```

- **Plus d'adresse de livraison ni de frais de port** : `STRIPE_SHIPPING_RATE_FR` devient
  optionnel (gardé pour la phase physique).
- **Mention 293 B sur la facture** (`invoice_data.footer`), pas seulement sur l'écran de
  paiement.
- `tax_id_collection` : à valider en mode test avec un achat invité (comportement de
  Stripe sans client créé à l'avance). Repli : `customer_creation: "always"`.

---

## 6. Droits de téléchargement

### Table `download_grants` (schéma `app`, nouvelle migration)
| Colonne | Type | Rôle |
|---|---|---|
| `id` | uuid v7 | PK |
| `order_id` | uuid → `orders.id` | commande d'origine |
| `stripe_product_id` | text | produit acheté (le fichier est résolu **au téléchargement** : une version corrigée par Éléonore profite aux acheteurs) |
| `token_hash` | text unique | **sha-256 du jeton**, jamais le jeton en clair (même règle que la newsletter) |
| `max_downloads` | int, défaut **3** | |
| `download_count` | int, défaut 0 | |
| `expires_at` | timestamptz | création + **7 jours** |
| `created_at`, `updated_at` | timestamptz | |

`orders` reçoit `withdrawal_waiver_at` (timestamptz, nullable) : preuve de la renonciation,
copiée depuis les métadonnées de la session.

### Création (webhook `checkout.session.completed`)
- Dans **la même transaction** que l'insertion de la commande, et **seulement si la
  commande vient d'être créée** (rejeu Stripe = ni nouveau droit, ni nouveau mail).
- Le jeton (32 octets aléatoires, base64url) n'existe en clair qu'en mémoire, le temps
  d'écrire le mail.

### Téléchargement
- **`GET /laboratoire/telechargement/{token}`** : page `noindex`, `Referrer-Policy:
  no-referrer`. Elle affiche le produit, les téléchargements restants, la date
  d'expiration et un bouton. **Afficher cette page ne consomme rien** : les scanners de
  liens des messageries ne grillent pas le lien.
- **`POST /api/shop/download/{token}`** (le bouton, un formulaire) :
  1. Rate-limit.
  2. `UPDATE download_grants SET download_count = download_count + 1 WHERE token_hash = $1
     AND download_count < max_downloads AND expires_at > now()` + commande `paid` →
     `RETURNING`. Atomique : deux clics simultanés ne dépassent pas 3.
  3. Rien de mis à jour → `410` avec un message clair (« lien expiré ou épuisé ») et le
     lien de contact.
  4. Lecture du fichier dans Directus avec le compte serveur, **transmise en flux**
     (`Content-Disposition: attachment; filename="<slug>.<ext>"`). L'URL Directus n'est
     jamais montrée.
  5. Si la lecture échoue après l'incrément → décrément (le client ne perd pas un essai).
  6. Premier téléchargement réussi → `orders.fulfillment_status = delivered`,
     `fulfilled_at = now()` (signal pour Éléonore).
- **Page de confirmation** (`/laboratoire/confirmation?session_id=…`) : si la commande
  existe déjà, elle propose le même bouton, authentifié par `session_id` et décompté sur le
  **même** compteur. Sinon : « votre lien arrive par e-mail ». Le client a son fichier tout
  de suite, même si le mail tarde.
- **Remboursement** (`charge.refunded`) : les droits de la commande deviennent inutilisables
  (le contrôle `paid` du point 2 suffit).
- **Renvoyer un lien** (mail perdu, lien épuisé) : script serveur (`make prod-download-reissue
  ORDER=…`) qui crée un nouveau droit et renvoie le mail. Phase 1, Franck le lance à la
  demande d'Éléonore.

---

## 7. Emails (Resend)

- **Client** : récap, bouton de téléchargement, « 3 téléchargements, 7 jours », rappel de
  la renonciation au droit de rétractation (confirmation sur support durable). La facture
  part **de Stripe** (réglage du Dashboard : emails de reçu et de facture activés).
- **Éléonore** : nouvelle vente (produit, montant, code promo éventuel, acheteur,
  organisation et n° TVA s'il y en a). Plus d'adresse à expédier.
- Toujours une seule fois par commande (idempotence, `03` §1).

---

## 8. Flag TVA (inchangé)

`VAT_ENABLED` : `automatic_tax` activé, mention 293 B retirée de l'écran **et du pied de
facture**, `orders.vat_applied` / `amount_vat` renseignés par le webhook. **Aucune
migration** (ADR #4).

---

## 9. Conformité

- **Droit de rétractation (contenu numérique)** : le client **y renonce expressément**
  pour accéder tout de suite au fichier (art. L221-28 13° du Code de la consommation).
  - Case **à cocher sur la fiche produit**, distincte et non pré-cochée : « Je demande
    l'accès immédiat au fichier et je renonce à mon droit de rétractation. » Le bouton
    d'achat reste inactif tant qu'elle n'est pas cochée, et le serveur revérifie.
  - Horodatage conservé (`orders.withdrawal_waiver_at`), rappel dans le mail client.
- **CGV produits, volet numérique** (texte fourni par Éléonore, `10-legal`) : licence
  d'usage (un particulier ou une seule structure), interdiction de revente ou de
  diffusion, renonciation, modalités de téléchargement (3 fois, 7 jours), support,
  licence étendue sur devis.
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

1. **Éléonore** : compte Stripe **activé en mode réel** (identité, SIRET, RIB).
2. Modèle de facture Stripe : nom, adresse, SIRET d'Éléonore, préfixe de numérotation.
3. Emails Stripe de reçu et de facture activés.
4. Endpoint webhook **live** déclaré et secret en place dans `infra/env/.env` de la prod.
5. Les 5 produits créés (un prix chacun) ; **Franck crée le premier avec Éléonore**,
   elle fait les suivants. Leur `stripe_product_id` est collé dans l'admin.
6. Fichiers déposés dans le dossier « Produits », familles rattachées.
7. CGV volet numérique en ligne, puis `show_cgv` et `shop_enabled` activés.
8. **À vérifier** avec Indy ou un comptable : mentions de facture B2B exigées par la
   réforme de la facturation électronique (SIREN du client notamment) et date
   d'application pour une micro-entreprise.
9. Sauvegarde du bucket R2 des assets (fichiers vendus) : vérifier qu'elle existe.
10. Achat réel à 1 € avec un code promo, téléchargement, remboursement : tout vérifié.

---

## 12. Critères d'acceptation

1. Aucun prix en dur ; tout vient de Stripe.
2. Produit dépublié, inactif dans Stripe ou **sans fichier** → absent du catalogue et non
   achetable.
3. Checkout en français, **sans adresse de livraison ni port**, codes promo acceptés,
   adresse de facturation demandée, achat « pour une organisation » possible.
4. Mention 293 B à l'écran de paiement **et** sur la facture Stripe ; `vat_applied=false`.
5. Achat impossible sans la case de renonciation (vérifié côté serveur).
6. Commande **et** droit de téléchargement créés par le webhook, une seule fois (test de
   rejeu Vitest).
7. Le jeton en clair n'est jamais stocké ; afficher la page de téléchargement ne décompte
   rien.
8. 3 téléchargements maximum (test de concurrence), refus après 7 jours, refus après
   remboursement, essai rendu si la lecture du fichier échoue.
9. Un ZIP ou un PDF du dossier « Produits » n'est **pas** accessible par `/assets/{id}`
   sans authentification (test).
10. Emails client et Éléonore envoyés une seule fois par commande.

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
