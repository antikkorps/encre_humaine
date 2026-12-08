// Modèle de contenu Directus — traduction fidèle de docs/02-content-model.md.
// Source d'intention (diffable en review). Le moteur bootstrap.ts l'applique ;
// le snapshot YAML en est l'artefact reproductible. DRY : un concept = une ligne.
import * as f from "./fields.ts";
import { ICON_CHOICES, ICON_SUBFIELD } from "./icons.ts";
import { diagnosticSingletons } from "./schema-diagnostics.ts";

export type CollectionDef = {
  collection: string;
  singleton?: boolean;
  icon?: string;
  note?: string;
  color?: string;
  /**
   * Nom affiché dans le menu de l'admin. Sans lui, Directus dérive le nom de la
   * clé technique (« Products », « Resources »), ce qui ne dit rien à l'éditrice.
   * Appliqué à la création par `bootstrap`, rattrapé ensuite par `reconcile`.
   */
  label?: { name: string; singular: string; plural: string };
  /**
   * Comment un élément s'affiche quand on le choisit depuis une autre collection
   * (liste déroulante d'une relation). Sans gabarit, Directus montre l'identifiant
   * technique. Appliqué à la création par `bootstrap`, rattrapé par `reconcile`.
   */
  displayTemplate?: string;
  /** Champs hors clé primaire (la pk uuid `id` est injectée par le bootstrap). */
  fields: f.Spec[];
};

// Choix réutilisables
const AUDIENCE = [
  { text: "Organisation", value: "organisation" },
  { text: "Particulier", value: "particulier" },
];
const AUDIENCE_BOTH = [...AUDIENCE, { text: "Les deux", value: "both" }];
/**
 * Périmètres de FAQ. **Le libellé nomme la ou les PAGES d'affichage**, pas un thème :
 * c'est la seule façon pour l'éditrice de savoir où sortira sa question sans lire le
 * code (retour Éléonore 2026-08-06 — « je ne sais pas comment modifier la FAQ de
 * /particuliers »). Une non-évidence que les libellés doivent porter :
 *  - `general` ne sort **que** sur les 5 pages d'offre (ni hubs, ni contact).
 * Les valeurs stockées ne changent jamais (contenu existant préservé) ; seuls les
 * libellés évoluent. Consommé par le bootstrap ET par `reconcile.ts` (source unique).
 *
 * ⚠️ `b2c` désigne l'**offre Clarifier son projet**, pas le hub. Ce périmètre était
 * partagé entre les deux jusqu'au 2026-08-14 ; Éléonore a tranché que ses questions
 * étaient justes pour l'offre, et a demandé une FAQ propre à chaque hub. La valeur
 * est restée `b2c` pour que ses 5 questions publiées ne bougent pas de page — la
 * renommer aurait exigé une migration de données sur la prod pour un gain purement
 * cosmétique. Le hub, lui, a désormais `b2c_hub` (symétrique de `org`).
 */
export const FAQ_SCOPE = [
  { text: "Page d'accueil", value: "home" },
  { text: "Page /contact", value: "contact" },
  { text: "Page /organisations", value: "org" },
  { text: "Page /particuliers", value: "b2c_hub" },
  { text: "Offre Audit RH", value: "audit" },
  { text: "Offre Carte des Talents", value: "competences" },
  { text: "Offre De l'Expert au Manager", value: "managers" },
  { text: "Offre Clarifier son projet", value: "b2c" },
  { text: "Offre Se (re)positionner", value: "booster" },
  { text: "Toutes les offres (transverse)", value: "general" },
];
/**
 * Offres où un contenu réutilisable peut être épinglé (2e menu déroulant, retour
 * Éléonore 2026-08-18 : « particulier / organisation, puis aussi sur l'offre 1, 2
 * ou 3 »). Les valeurs sont les **slugs d'offre** : aucune table de correspondance
 * à tenir, la page d'offre se reconnaît directement. Partagé par `testimonials`
 * et par `case_studies` (run 16) — une seule liste à maintenir.
 *
 * ⚠️ La règle du « aucune case cochée » n'est PAS la même des deux côtés, parce
 * que le défaut utile n'est pas le même : un témoignage sans case sort sur toutes
 * les offres de son public, un cas concret sans case reste sur l'accueil (il
 * raconte une mission précise, il n'a pas à s'inviter sur les 5 offres).
 */
export const OFFER_SCOPE = [
  { text: "Offre Audit RH (organisations)", value: "audit-rh" },
  { text: "Offre Carte des Talents (organisations)", value: "carte-des-talents" },
  { text: "Offre De l'Expert au Manager (organisations)", value: "de-l-expert-au-manager" },
  { text: "Offre Clarifier son projet (particuliers)", value: "clarifier-son-projet" },
  { text: "Offre Se (re)positionner (particuliers)", value: "se-repositionner" },
];
/** Satisfaction globale — 5 en tête (le cas courant), vide = aucune étoile affichée. */
const RATING_CHOICES = [
  { text: "★★★★★ — 5/5", value: 5 },
  { text: "★★★★☆ — 4/5", value: 4 },
  { text: "★★★☆☆ — 3/5", value: 3 },
  { text: "★★☆☆☆ — 2/5", value: 2 },
  { text: "★☆☆☆☆ — 1/5", value: 1 },
];
const ARTICLE_GROUP = [
  { text: "Organisations", value: "organisations" },
  { text: "Particuliers", value: "particuliers" },
  { text: "Terrain", value: "terrain" },
];

/**
 * Note portée par les champs d'un bloc retiré d'une page : le champ survit (le
 * bootstrap ne supprime rien, et le texte d'Éléonore ne doit pas disparaître),
 * mais il ne doit plus se présenter comme éditable dans le formulaire.
 */
const OBSOLETE_OBSERVE =
  "Bloc « Ce que j'observe » retiré de la page le 2026-09-11. Texte conservé ici, plus affiché sur le site.";

/** Tail commun « contenu publiable » : statut + tri + audit. */
/** Un outil du Laboratoire est payant (Stripe) ou gratuit (formulaire) — docs/05-shop.md §13. */
const PRODUCT_ACCESS: f.Choice[] = [
  { text: "Payant", value: "paid" },
  { text: "Gratuit", value: "free" },
];

const publishable = (): f.Spec[] => [f.status(), f.sort(), ...f.auditFields()];

// ── Singletons (pages structurelles typées) ──────────────────────────────────

const singletons: CollectionDef[] = [
  {
    collection: "site_settings",
    singleton: true,
    icon: "settings",
    note: "Identité, contacts, infos légales, SEO par défaut + ouverture du site",
    fields: [
      // — Ouverture du site (en tête : c'est l'interrupteur du jour J) —
      f.divider("launch_divider", "Ouverture du site"),
      f.bool("site_open", false, {
        note: "Coché = le site est ouvert au public. Décoché = seule la page « bientôt disponible » s'affiche (vous, connectée à l'admin, voyez le vrai site). Prise en compte en moins d'une minute.",
      }),
      f.bool("show_cgv", false, {
        half: true,
        note: "Coché = les CGV s'affichent (lien en pied de page + page /cgv). À cocher le jour où la vente en ligne ouvre.",
      }),
      f.divider("identity_divider", "Identité & contacts"),
      f.input("brand_name", { note: "L'Encre Humaine" }),
      f.input("tagline"),
      f.input("contact_email"),
      f.input("linkedin_url"),
      // Fiche autrice (E-E-A-T) : en haut de l'accueil et en signature des ressources.
      f.input("author_name", { half: true, note: "Nom affiché en signature" }),
      f.input("author_title", { half: true, note: "Fonction (ex. Consultante RH)" }),
      f.imageFile("author_photo", { note: "Portrait rond de la signature (carré de préférence)" }),
      f.input("booking_url", {
        note: "Lien de réservation PAR DÉFAUT (Cal.com…) : menu, pied de page, À propos",
      }),
      f.input("booking_url_org", {
        half: true,
        note: "Lien de réservation des ORGANISATIONS (ex. RDV 30 min). Vide = lien par défaut",
      }),
      f.input("booking_url_b2c", {
        half: true,
        note: "Lien de réservation des PARTICULIERS (ex. séance découverte). Vide = lien par défaut",
      }),
      f.input("location_label", { note: "Bouches-du-Rhône · France entière" }),
      f.repeater("social_links", [{ field: "platform" }, { field: "url" }], {
        note: "Réseaux sociaux",
      }),
      f.divider("legal_divider", "Infos légales (footer + mentions)"),
      f.input("legal_name"),
      f.input("legal_status", { note: "Ex. micro-entreprise, EI…" }),
      f.input("siret"),
      f.textarea("legal_address"),
      f.input("vat_mention", { note: "Préremplie : TVA non applicable, art. 293 B du CGI" }),
      f.textarea("host_info", { note: "Hébergeur (nom, adresse)" }),
      f.divider("seo_defaults_divider", "SEO par défaut"),
      f.imageFile("default_og_image"),
      f.textarea("default_meta_description"),
    ],
  },
  {
    collection: "home_page",
    singleton: true,
    icon: "home",
    fields: [
      // — Hero (nommage CTA agnostique : principal = RDV, secondaire = ancre offres) —
      f.input("hero_eyebrow", {
        note: "Pastille au-dessus du titre (positionnement). Ex. « Conseil RH pour dirigeants de PME et ETI »",
      }),
      f.input("hero_title"),
      f.textarea("hero_subtitle"),
      f.textarea("hero_signature", {
        note: "Phrase signature (italique, sous le sous-titre du hero). Ex. « Une organisation avance mieux lorsque… »",
      }),
      f.tags("hero_tagline", { note: "Domaines (ex. Audit RH • GEPP • Management)" }),
      f.input("hero_cta_primary_label", { half: true, note: "CTA principal → /contact (RDV)" }),
      f.input("hero_cta_secondary_label", {
        half: true,
        note: "CTA secondaire → section offres (#offres)",
      }),
      f.tags("hero_proofs", { note: "Micro-preuves ✓ sous le hero" }),
      f.repeater("stats", [{ field: "value" }, { field: "label" }], {
        note: "Ligne de crédibilité (ex. « 10+ » / « ans »)",
      }),
      // — Problème : vous vous reconnaissez ? —
      f.divider("recognition_divider", "Vous vous reconnaissez ?"),
      f.input("recognition_title"),
      f.textarea("recognition_subtitle"),
      f.repeater(
        "recognition_items",
        [ICON_SUBFIELD, { field: "text", interface: "input-multiline" }],
        { note: "Problématiques (5–6, une par entrée) — icône éditable par item" },
      ),
      f.textarea("recognition_conclusion"),
      // — Promesse / Offre : ce que je vous aide à construire (ancre #offres) —
      f.divider("build_divider", "Promesse / Offre (#offres)"),
      f.input("build_eyebrow", { note: "Défaut : « Ce que je vous aide à construire »" }),
      f.input("build_title"),
      // Les blocs sont NUMÉROTÉS à l'affichage (1, 2, 3) plutôt qu'illustrés :
      // ce n'est pas une suite logique, mais le chiffre dit d'un coup d'œil qu'il
      // y a trois offres (retour Éléonore, audit du 2026-09-08). L'icône disparaît
      // donc du répéteur, et chaque bloc renvoie vers sa page d'offre.
      f.repeater(
        "build_blocks",
        [
          { field: "title", name: "Titre" },
          { field: "body", name: "Texte", interface: "input-multiline" },
          {
            field: "url",
            name: "Lien vers l'offre",
            width: "half",
            note: "Ex. /organisations/audit-rh — vide = aucun lien affiché",
          },
          {
            field: "link_label",
            name: "Libellé du lien",
            width: "half",
            note: "Défaut : « Découvrir cette offre »",
          },
        ],
        { note: "Blocs services (numérotés 1, 2, 3 à l'affichage) + lien vers la page d'offre" },
      ),
      f.input("build_cta_label", { half: true, note: "CTA section (ex. « Explorer »)" }),
      f.input("build_cta_url", { half: true, note: "Cible du CTA (défaut /organisations)" }),
      // — Ma méthode (ancre #approche, étapes numérotées automatiquement) —
      f.divider("method_divider", "Ma méthode (#approche)"),
      f.input("method_eyebrow", { note: "Défaut : « Ma méthode de conseil RH pour PME et ETI »" }),
      f.input("method_title"),
      f.textarea("method_subtitle"),
      f.repeater(
        "method_steps",
        [{ field: "title" }, { field: "body", interface: "input-multiline" }],
        { note: "Étapes (numérotées à l'affichage)" },
      ),
      // — Preuve par l'exemple (cas concrets) —
      // Le reproche n°1 de l'audit : le site ne montre aucun « j'ai fait ça, comme
      // ça, et voilà ce que ça a donné ». Les cas eux-mêmes vivent dans la
      // collection `case_studies` (une image par cas → il faut une vraie relation
      // fichier, impossible dans un répéteur JSON). Ici : l'habillage de la section.
      f.divider("proof_divider", "Preuve par l'exemple (cas concrets)"),
      f.input("proof_eyebrow", { half: true, note: "Défaut : « Preuve par l'exemple »" }),
      f.input("proof_title", { half: true, note: "Ex. « Ce que ça donne, concrètement. »" }),
      f.textarea("proof_intro", {
        note: "Chapeau de section (optionnel). Les cas se gèrent dans « Cas concrets ».",
      }),
      // — Secteurs d'intervention —
      f.divider("sectors_divider", "Secteurs d'intervention"),
      f.input("sectors_eyebrow", { half: true, note: "Défaut : « Secteurs d'intervention »" }),
      f.input("sectors_title", { half: true, note: "Ex. « J'ai travaillé avec… »" }),
      f.textarea("sectors_intro", { note: "Chapeau (optionnel) : la liste parle d'elle-même" }),
      f.repeater(
        "sectors_items",
        [
          ICON_SUBFIELD,
          { field: "title", name: "Secteur" },
          { field: "body", name: "Précisions", interface: "input-multiline" },
        ],
        { note: "Secteurs d'intervention (ex. « Le conseil et la formation professionnelle »)" },
      ),
      // — Ma conviction (respiration) —
      // Ce bloc portait les « trois expertises » jusqu'au run 15 : elles faisaient
      // doublon avec les secteurs ci-dessus et sont parties sur /a-propos
      // (`about_page.expertises_*`). Il ne reste ici qu'une phrase de transition et
      // la citation-manifeste, affichée seule — volontairement pas une section
      // comme les autres. `why_title` / `why_items` sont donc masqués (le bootstrap
      // ne supprime jamais un champ ; `reconcile` porte le `hidden` en prod).
      f.divider("why_divider", "Ma conviction (respiration)"),
      f.input("why_eyebrow", { note: "Petit intitulé discret. Défaut : « Ma conviction »" }),
      f.textarea("why_subtitle", {
        note: "Phrase de transition, juste au-dessus de la citation",
      }),
      f.textarea("why_conclusion", { note: "La citation-manifeste (elle EST le titre)" }),
      f.input("why_title", { hidden: true, note: "Non affiché — déplacé sur À propos" }),
      f.repeater(
        "why_items",
        [{ field: "title" }, { field: "body", interface: "input-multiline" }],
        { hidden: true, note: "Non affiché — déplacé sur À propos (« Trois expertises »)" },
      ),
      // — À propos —
      f.divider("intro_divider", "À propos"),
      f.input("intro_title"),
      f.textarea("intro_text"),
      f.imageFile("intro_photo"),
      f.input("intro_cta_label", { note: "Défaut : « Découvrir mon parcours »" }),
      // — Vous êtes un particulier ? —
      f.divider("b2c_section_divider", "Vous êtes un particulier ?"),
      f.input("b2c_section_title"),
      f.textarea("b2c_section_text"),
      f.repeater(
        "b2c_cards",
        [ICON_SUBFIELD, { field: "title" }, { field: "body", interface: "input-multiline" }],
        { note: "Cartes accompagnement particuliers (icône éditable + titre + texte)" },
      ),
      f.input("b2c_cta_label"),
      // — Témoignage vedette —
      f.divider("testimonial_divider", "Témoignage vedette"),
      f.m2o("featured_testimonial", "testimonials", {
        note: "Témoignage vedette (masqué si vide)",
      }),
      // — Ressources (3 derniers articles) —
      f.divider("resources_divider", "Ressources"),
      f.input("resources_title"),
      f.textarea("resources_subtitle"),
      f.input("resources_cta_label"),
      // — FAQ (avant le CTA final) : questions dans « FAQ », périmètre « Page d'accueil » —
      f.divider("home_faq_divider", "FAQ"),
      f.input("faq_eyebrow", { half: true, note: "Défaut : « FAQ »" }),
      f.input("faq_title", {
        half: true,
        note: "Défaut : « Questions fréquentes ». Les questions se gèrent dans « FAQ » (périmètre « Page d'accueil »).",
      }),
      // — CTA final (phrase de clôture + réassurance) —
      f.divider("home_cta_divider", "CTA final"),
      f.input("final_cta_title"),
      f.textarea("final_cta_description", { note: "Sous-texte rassurant (réassurance)" }),
      f.input("final_cta_label"),
      ...f.seoBlock(),
    ],
  },
  {
    collection: "about_page",
    singleton: true,
    icon: "person",
    fields: [
      // §1 Accroche (h1 + chapeau)
      f.input("accroche_title"),
      f.richtext("accroche_body"),
      // §2 Mon parcours
      f.input("story_title"),
      f.imageFile("story_photo", {
        note: "Photo du 1er bloc, affichée à DROITE (optionnelle, non rognée)",
      }),
      f.richtext("story_body", { note: "Mon parcours — 1er bloc (texte à gauche)" }),
      f.imageFile("story_photo_2", {
        note: "Photo du 2e bloc, affichée à GAUCHE (optionnelle, non rognée)",
      }),
      f.richtext("story_body_2", {
        note: "Mon parcours — 2e bloc (texte à droite). Vide = bloc masqué",
      }),
      // §3 Pourquoi L'Encre Humaine ? + le poulpe
      f.input("why_title"),
      f.richtext("why_body", { note: "L'encre" }),
      f.input("octopus_subtitle", { note: "Ex. « Et pourquoi un poulpe ? »" }),
      f.richtext("octopus_body", { note: "Le poulpe" }),
      // §4 Convictions
      f.input("convictions_title"),
      f.repeater(
        "convictions",
        [{ field: "title" }, { field: "body", interface: "input-multiline" }],
        { note: "Convictions professionnelles (titre + corps)" },
      ),
      // §4bis Trois expertises — bloc rapatrié de l'accueil au run 15 (il y faisait
      // doublon avec « Secteurs d'intervention »). Sa place est ici : c'est du
      // parcours, pas de la promesse commerciale.
      f.divider("expertises_divider", "Trois expertises"),
      f.input("expertises_title", {
        note: "Ex. « Une approche à la croisée de trois expertises. »",
      }),
      f.textarea("expertises_intro"),
      f.repeater(
        "expertises_items",
        [
          ICON_SUBFIELD,
          { field: "title", name: "Expertise" },
          { field: "body", name: "Texte", interface: "input-multiline" },
        ],
        { note: "Piliers (double expertise)" },
      ),
      f.textarea("expertises_conclusion"),
      // §5 Ma manière d'accompagner
      f.input("work_title"),
      f.textarea("work_intro"),
      f.repeater(
        "how_i_work",
        [{ field: "title" }, { field: "body", interface: "input-multiline" }],
        { note: "Principes : affirmation (titre) + explication (corps)" },
      ),
      f.textarea("location", { note: "Zone d'intervention" }),
      // §6 Ce que je ne fais pas
      f.input("what_i_dont_do_title"),
      f.repeater("what_i_dont_do", [{ field: "text", interface: "input-multiline" }], {
        note: "Liste (une entrée par ligne, ✗ ajouté à l'affichage)",
      }),
      // §7 Portrait + citation (optionnels) + CTA
      f.imageFile("portrait_photo", { note: "Portrait (optionnel, section citation)" }),
      f.textarea("personal_quote"),
      f.input("cta_title"),
      f.textarea("cta_body"),
      f.input("cta_label"),
      ...f.seoBlock(),
    ],
  },
  {
    collection: "org_hub_page",
    singleton: true,
    icon: "corporate_fare",
    note: "Offres, témoignages & FAQ (scope=org) branchés dynamiquement (audience=organisation)",
    fields: [
      // §1 Accroche
      f.input("accroche_title"),
      f.textarea("accroche_subtitle"),
      f.textarea("accroche_body"),
      f.input("accroche_signature", { note: "Phrase signature" }),
      f.imageFile("accroche_photo"),
      // §2 Ce que j'observe — bloc RETIRÉ de la page le 2026-09-11 (run 16 : il
      // faisait doublon avec les cartes d'offre, Éléonore en réinjecte les
      // éléments ailleurs). Les champs restent : le bootstrap ne supprime jamais
      // un champ, et son texte ne doit pas disparaître. `reconcile` porte le
      // `hidden` en prod pour que le formulaire reste lisible.
      f.input("observe_title", { hidden: true, note: OBSOLETE_OBSERVE }),
      f.textarea("observe_intro", { hidden: true, note: OBSOLETE_OBSERVE }),
      f.repeater(
        "observe_items",
        [ICON_SUBFIELD, { field: "title" }, { field: "body", interface: "input-multiline" }],
        { hidden: true, note: OBSOLETE_OBSERVE },
      ),
      f.textarea("observe_conclusion", { hidden: true, note: OBSOLETE_OBSERVE }),
      // §3 Offres (cartes dynamiques depuis `offers`) — titre de section
      f.input("offers_title"),
      // §3bis Trois enjeux, trois accompagnements (cartes détaillées, calquées
      // sur les situations B2C). Renseignées → remplacent les cartes compactes.
      f.divider("enjeux_divider", "Trois enjeux, trois accompagnements"),
      f.input("situations_title"),
      f.textarea("situations_intro"),
      f.divider("enjeu_a_divider", "Enjeu A"),
      f.input("situation_a_title"),
      f.textarea("situation_a_body", { note: "Chapô optionnel sous le titre de la carte" }),
      f.textarea("situation_a_audience", { note: "« Pour qui ? »" }),
      f.repeater("situation_a_items", [{ field: "text", interface: "input-multiline" }], {
        note: "« Ce que nous travaillons » (liste)",
      }),
      f.textarea("situation_a_result", { note: "« Résultat »" }),
      f.input("situation_a_takeaway_label", {
        half: true,
        note: "Intitulé du 2e encadré, ex. « Ce que ça vous évite »",
      }),
      f.textarea("situation_a_takeaway_body", {
        note: "Texte du 2e encadré. Vide = encadré masqué",
      }),
      f.input("situation_a_price", {
        half: true,
        note: "Ligne « Investissement : … » au-dessus du bouton. Vide = reprend l'investissement de la fiche d'offre liée",
      }),
      f.input("situation_a_duration", {
        half: true,
        note: "Ligne « Format : … » au-dessus du bouton. Vide = reprend le format de la fiche d'offre liée",
      }),
      f.input("situation_a_cta_label", { half: true }),
      f.input("situation_a_cta_link", { half: true }),
      f.divider("enjeu_b_divider", "Enjeu B"),
      f.input("situation_b_title"),
      f.textarea("situation_b_body", { note: "Chapô optionnel sous le titre de la carte" }),
      f.textarea("situation_b_audience", { note: "« Pour qui ? »" }),
      f.repeater("situation_b_items", [{ field: "text", interface: "input-multiline" }], {
        note: "« Ce que nous travaillons » (liste)",
      }),
      f.textarea("situation_b_result", { note: "« Résultat »" }),
      f.input("situation_b_takeaway_label", {
        half: true,
        note: "Intitulé du 2e encadré, ex. « Pourquoi ça compte »",
      }),
      f.textarea("situation_b_takeaway_body", {
        note: "Texte du 2e encadré. Vide = encadré masqué",
      }),
      f.input("situation_b_price", {
        half: true,
        note: "Ligne « Investissement : … » au-dessus du bouton. Vide = reprend l'investissement de la fiche d'offre liée",
      }),
      f.input("situation_b_duration", {
        half: true,
        note: "Ligne « Format : … » au-dessus du bouton. Vide = reprend le format de la fiche d'offre liée",
      }),
      f.input("situation_b_cta_label", { half: true }),
      f.input("situation_b_cta_link", { half: true }),
      f.divider("enjeu_c_divider", "Enjeu C"),
      f.input("situation_c_title"),
      f.textarea("situation_c_body", { note: "Chapô optionnel sous le titre de la carte" }),
      f.textarea("situation_c_audience", { note: "« Pour qui ? »" }),
      f.repeater("situation_c_items", [{ field: "text", interface: "input-multiline" }], {
        note: "« Ce que nous travaillons » (liste)",
      }),
      f.textarea("situation_c_result", { note: "« Résultat »" }),
      f.input("situation_c_takeaway_label", {
        half: true,
        note: "Intitulé du 2e encadré, ex. « Ce que vous y gagnez »",
      }),
      f.textarea("situation_c_takeaway_body", {
        note: "Texte du 2e encadré. Vide = encadré masqué",
      }),
      f.input("situation_c_price", {
        half: true,
        note: "Ligne « Investissement : … » au-dessus du bouton. Vide = reprend l'investissement de la fiche d'offre liée",
      }),
      f.input("situation_c_duration", {
        half: true,
        note: "Ligne « Format : … » au-dessus du bouton. Vide = reprend le format de la fiche d'offre liée",
      }),
      f.input("situation_c_cta_label", { half: true }),
      f.input("situation_c_cta_link", { half: true }),
      // §4 Ma façon de travailler
      f.input("method_title"),
      f.textarea("method_intro"),
      f.repeater(
        "method_steps",
        [
          { field: "number" },
          { field: "title" },
          { field: "description", interface: "input-multiline" },
        ],
        { note: "Comprendre / Clarifier / Construire / Ancrer" },
      ),
      // §5 Ce qui différencie l'approche
      f.input("differentiator_title"),
      f.richtext("differentiator_body"),
      // §6 « Vous êtes RH ou dirigeant ? » (ex-« Cet accompagnement est fait pour
      // vous si… » : la liste de situations est tombée au run 16, remplacée par un
      // paragraphe — Éléonore, 2026-09-11).
      f.input("audience_title", {
        note: "Titre du bloc. Entourez-le de ** pour l'afficher en doré (ex. « **Vous êtes RH ou dirigeant ?** »)",
      }),
      f.textarea("audience_body", { note: "Paragraphe principal du bloc" }),
      f.repeater("audience_items", [{ field: "text" }], {
        hidden: true,
        note: "Non affiché depuis le 2026-09-11 — la liste a été remplacée par le paragraphe ci-dessus. Texte conservé.",
      }),
      f.textarea("audience_conclusion", { note: "Phrase de clôture, affichée en encadré" }),
      // §7 Témoignages (dynamiques) — titre de section
      f.input("testimonials_title"),
      // §8 CTA final
      f.input("cta_title"),
      f.textarea("cta_body"),
      f.input("cta_label"),
      f.input("cta_subtext", { note: "Sous-texte rassurant sous le bouton" }),
      ...f.seoBlock(),
    ],
  },
  {
    collection: "b2c_hub_page",
    singleton: true,
    icon: "diversity_3",
    note: "FAQ branchée dynamiquement (faq_items scope=b2c). Gabarit riche calqué sur `offers`.",
    fields: [
      // 1. Accroche
      f.input("accroche_title"),
      f.textarea("accroche_subtitle", { note: "Sous-titre empathique sous le h1" }),
      f.textarea("accroche_body", { note: "Texte d'accroche (multi-paragraphes)" }),
      f.input("accroche_signature", { note: "Phrase signature" }),
      f.input("accroche_cta_label", { note: "CTA d'accroche → /contact" }),
      f.imageFile("accroche_photo"),
      // 2. Ce que vous venez chercher (bénéfices)
      f.divider("outcomes_divider", "Ce que vous venez chercher"),
      f.input("outcomes_title"),
      f.textarea("outcomes_intro"),
      f.repeater(
        "outcomes",
        [ICON_SUBFIELD, { field: "title" }, { field: "body", interface: "input-multiline" }],
        { note: "Bénéfices (icône Material Symbols + titre + corps)" },
      ),
      // 3. Deux situations, deux accompagnements (cartes détaillées)
      f.divider("situations_divider", "Deux situations, deux accompagnements"),
      f.input("situations_title"),
      f.textarea("situations_intro"),
      f.divider("sit_a_divider", "Situation A"),
      f.input("situation_a_title"),
      f.textarea("situation_a_body", { note: "Chapô optionnel sous le titre de la carte" }),
      f.textarea("situation_a_audience", { note: "« Pour qui ? »" }),
      f.repeater("situation_a_items", [{ field: "text", interface: "input-multiline" }], {
        note: "« Ce que nous travaillons » (liste)",
      }),
      f.textarea("situation_a_result", { note: "« Résultat »" }),
      f.input("situation_a_takeaway_label", {
        half: true,
        note: "Intitulé du 2e encadré, ex. « Ce que ça vous évite »",
      }),
      f.textarea("situation_a_takeaway_body", {
        note: "Texte du 2e encadré. Vide = encadré masqué",
      }),
      f.input("situation_a_price", {
        half: true,
        note: "Ligne « Investissement : … » au-dessus du bouton. Vide = reprend l'investissement de la fiche d'offre liée",
      }),
      f.input("situation_a_duration", {
        half: true,
        note: "Ligne « Format : … » au-dessus du bouton. Vide = reprend le format de la fiche d'offre liée",
      }),
      f.input("situation_a_cta_label", { half: true }),
      f.input("situation_a_cta_link", { half: true }),
      f.divider("sit_b_divider", "Situation B"),
      f.input("situation_b_title"),
      f.textarea("situation_b_body", { note: "Chapô optionnel sous le titre de la carte" }),
      f.textarea("situation_b_audience", { note: "« Pour qui ? »" }),
      f.repeater("situation_b_items", [{ field: "text", interface: "input-multiline" }], {
        note: "« Ce que nous travaillons » (liste)",
      }),
      f.textarea("situation_b_result", { note: "« Résultat »" }),
      f.input("situation_b_takeaway_label", {
        half: true,
        note: "Intitulé du 2e encadré, ex. « Ce que ça vous évite »",
      }),
      f.textarea("situation_b_takeaway_body", {
        note: "Texte du 2e encadré. Vide = encadré masqué",
      }),
      f.input("situation_b_price", {
        half: true,
        note: "Ligne « Investissement : … » au-dessus du bouton. Vide = reprend l'investissement de la fiche d'offre liée",
      }),
      f.input("situation_b_duration", {
        half: true,
        note: "Ligne « Format : … » au-dessus du bouton. Vide = reprend le format de la fiche d'offre liée",
      }),
      f.input("situation_b_cta_label", { half: true }),
      f.input("situation_b_cta_link", { half: true }),
      // 4. Ma façon d'accompagner
      f.divider("how_i_work_divider", "Ma façon d'accompagner"),
      f.input("how_i_work_title"),
      f.richtext("how_i_work_body"),
      f.textarea("how_i_work_signature", { note: "Encadré signature (facultatif)" }),
      // 5. Pourquoi cet accompagnement est différent
      f.divider("why_different_divider", "Pourquoi c'est différent"),
      f.input("why_different_title"),
      f.richtext("why_different_body", { note: "Texte narratif (liste possible)" }),
      // 6. Comment se déroule l'accompagnement
      f.divider("format_divider", "Comment se déroule l'accompagnement"),
      f.input("format_title"),
      f.repeater("format_items", [{ field: "text" }], { note: "Format (visio, rythme…)" }),
      f.textarea("format_body"),
      // 8. Témoignage
      f.m2o("testimonial", "testimonials"),
      // 9. Appel à l'action
      f.divider("cta_divider", "Appel à l'action"),
      f.input("cta_title"),
      f.textarea("cta_body"),
      f.input("cta_label"),
      f.input("cta_subtext", { note: "Sous-texte rassurant sous le bouton" }),
      ...f.seoBlock(),
    ],
  },
  {
    collection: "resources_page",
    singleton: true,
    icon: "menu_book",
    note: "Blog + newsletter fusionnés (« Les Tentacules »). Catégories dynamiques (article_categories).",
    fields: [
      f.input("accroche_title"),
      f.textarea("accroche_body"),
      f.textarea("hero_signature", {
        note: "Signature sous l'accroche (ex. « 🐙 Les Tentacules… »)",
      }),
      f.m2o("featured_article", "articles", { note: "Article « à lire en premier »" }),
      f.m2o("featured_resource", "resources", {
        note: "Ancien lead magnet vedette — déprécié (le lead magnet vit dans newsletter_page)",
      }),
      f.repeater(
        "explore_cards",
        [
          {
            field: "group",
            interface: "select-dropdown",
            width: "half",
            options: { choices: ARTICLE_GROUP, allowNone: true },
          },
          ICON_SUBFIELD,
          { field: "label" },
          { field: "keywords", interface: "input-multiline" },
        ],
        {
          note: "Cartes « Explorer les Tentacules » : le groupe doit correspondre à une catégorie d'articles ; mots-clés séparés par « • ». Non renseigné = valeurs par défaut.",
        },
      ),
      f.divider("positioning_divider", "Positionnement"),
      f.input("positioning_title"),
      f.richtext("positioning_body", { note: "Approche terrain (listes possibles)" }),
      f.imageFile("positioning_photo", {
        note: "Visuel à côté du texte (optionnel, masqué si vide)",
      }),
      f.input("cta_title", { note: "Titre du CTA final (→ inscription newsletter)" }),
      ...f.seoBlock(),
    ],
  },
  {
    collection: "shop_page",
    singleton: true,
    icon: "science",
    note: "« Le Laboratoire » (/laboratoire) : page vitrine des outils en préparation + boutique quand elle ouvre",
    fields: [
      f.bool("shop_enabled", false, {
        note: "Ouvre la VENTE : catalogue produits + paiement. La page vitrine, elle, est toujours visible",
      }),
      f.input("title", { note: "Titre de la page (ex. « Le Laboratoire »)" }),
      f.textarea("intro", {
        note: "Sous-titre sous le titre (ex. « Des outils conçus à partir du terrain. »)",
      }),
      f.richtext("hero_body", { note: "Paragraphes d'introduction du Laboratoire" }),
      f.imageFile("hero_image", { note: "Illustration du hero (optionnelle, masquée si vide)" }),
      f.textarea("empty_message", {
        note: "Affiché quand la vente est ouverte mais qu'aucun produit n'est disponible",
      }),
      // §2 Ce que vous trouverez bientôt
      f.divider("catalog_divider", "Ce que vous trouverez bientôt"),
      f.input("catalog_title"),
      f.repeater(
        "catalog_items",
        [
          ICON_SUBFIELD,
          { field: "status", width: "half" },
          { field: "title" },
          { field: "body", interface: "input-multiline" },
        ],
        {
          note: "ANCIEN emplacement des familles d'outils : elles vivent désormais dans la collection « Familles du Laboratoire » (ce champ ne sert plus que si elle est vide)",
        },
      ),
      // §3 En ce moment…
      f.divider("focus_divider", "En ce moment…"),
      f.input("focus_eyebrow", { note: "Ex. « En ce moment… »" }),
      f.input("focus_title"),
      f.richtext("focus_body"),
      f.imageFile("focus_image", { note: "Visuel à gauche du texte (optionnel)" }),
      f.input("focus_cta_label", { note: "Ex. « Contribuer au questionnaire »", half: true }),
      f.input("focus_cta_url", { note: "Lien du bouton (questionnaire externe)", half: true }),
      // §4 Manifeste
      f.divider("manifesto_divider", "Le parti pris du jeu"),
      f.input("manifesto_title"),
      f.input("manifesto_subtitle"),
      f.richtext("manifesto_body"),
      f.imageFile("manifesto_image", { note: "Visuel à droite du texte (optionnel)" }),
      // §5 Pourquoi ce Laboratoire (optionnel : masqué tant qu'il est vide)
      f.divider("why_divider", "Pourquoi ce Laboratoire ?"),
      f.input("why_title"),
      f.repeater("why_items", [ICON_SUBFIELD, { field: "title" }, { field: "body" }], {
        note: "Section optionnelle : masquée tant qu'aucun item n'est saisi",
      }),
      // §6 Invitation newsletter
      f.divider("newsletter_divider", "Invitation à la newsletter"),
      f.input("newsletter_title", {
        note: "Ex. « Vous souhaitez être informé des prochaines sorties ? »",
      }),
      f.textarea("newsletter_body"),
      // Mail envoyé avec une ressource gratuite (docs/05-shop.md §13.6)
      f.divider("free_mail_divider", "Mail des ressources gratuites"),
      f.input("free_mail_subject", {
        note: "Objet du mail. Repères : {prénom} et {document}. Vide = « Votre ressource : {document} »",
      }),
      f.textarea("free_mail_body", {
        note: "Texte du mail, placé au-dessus du bouton de téléchargement. Repères : {prénom} et {document} (sans prénom, « Bonjour {prénom}, » devient « Bonjour, »). **gras** et [texte](/lien) acceptés, par exemple pour proposer un rendez-vous. La signature « Eléonore - L'Encre Humaine » s'ajoute toute seule en bas du mail : inutile de l'écrire ici. Vide = texte par défaut",
      }),
      // Vente de fichiers (docs/05-shop.md §3 et §7)
      f.divider("paid_divider", "Vente : CGV et mail de confirmation"),
      f.file("cgv_pdf", {
        note: "Le PDF des CGV en vigueur, à ranger dans le dossier « Produits ». Joint à chaque mail de confirmation d'achat. Sans ce PDF ou sans sa version, rien n'est en vente.",
      }),
      f.input("cgv_version", {
        half: true,
        note: "Numéro de version du PDF ci-dessus (ex. « 1.1 »). Enregistré avec chaque commande : à changer en même temps que le PDF.",
      }),
      f.input("paid_mail_subject", {
        note: "Objet du mail de confirmation d'achat. Repères : {prénom}, {document}, {licence}. Vide = « Votre commande : {document} »",
      }),
      f.textarea("paid_mail_body", {
        note: "Texte d'accueil du mail d'achat, au-dessus du récapitulatif. Repères : {prénom}, {document}, {licence}. **gras** et [texte](/lien) acceptés. Le récapitulatif, le bouton, la licence, les cases cochées, les CGV jointes et la signature s'ajoutent tout seuls. Vide = texte par défaut",
      }),
      ...f.seoBlock(),
    ],
  },
  {
    collection: "newsletter_page",
    singleton: true,
    icon: "mail",
    note: "Newsletter « Les Tentacules » — rendue dans la section newsletter de /ressources.",
    fields: [
      f.input("name", { note: "Ex. « Les Tentacules de L'Encre Humaine »" }),
      f.textarea("subtitle", { note: "Sous-titre (ex. « Une fois tous les 15 jours… »)" }),
      f.richtext("promise_body"),
      f.repeater("helps_with", [{ field: "text" }], { note: "« Chaque édition aide à… »" }),
      f.repeater("what_you_receive", [{ field: "text" }], { note: "« Contenu d'une édition »" }),
      f.m2o("welcome_gift_label", "resources", { note: "Cadeau de bienvenue (lead magnet)" }),
      f.textarea("sample_excerpt"),
      f.input("sample_issue_label", { note: "Ex. « Extrait #07 »" }),
      f.textarea("rgpd_mention"),
      ...f.seoBlock(),
    ],
  },
  {
    collection: "contact_page",
    singleton: true,
    icon: "alternate_email",
    note: "FAQ branchée dynamiquement (faq_items scope=contact)",
    fields: [
      f.input("accroche_title"),
      f.textarea("accroche_subtitle", { note: "Chapeau sous le titre (hero)" }),
      f.textarea("accroche_body", { note: "Encadré « Certaines situations… » à droite du hero" }),
      f.input("accroche_cta_note", {
        note: "Phrase sous les deux boutons du hero (ex. « 30 minutes, sans engagement. Vous repartez avec vos premières priorités. »)",
      }),
      // Pourquoi prendre rendez-vous ? (ce avec quoi on repart)
      f.divider("benefits_divider", "Pourquoi prendre rendez-vous ?"),
      f.input("benefits_title", { note: "Ex. « Ce avec quoi vous repartez, concrètement. »" }),
      f.repeater(
        "benefits",
        [{ field: "title" }, { field: "body", interface: "input-multiline" }],
        { note: "Ce avec quoi on repart : une phrase forte (titre) + son explication" },
      ),
      f.textarea("benefits_org", { note: "Encadré « Si vous êtes une organisation… »" }),
      f.textarea("benefits_b2c", { note: "Encadré « Si vous êtes un particulier… »" }),
      // Deux voies de contact (carte RDV + carte rappel)
      f.divider("contact_ways_divider", "Premier contact"),
      f.input("contact_title", { note: "Titre de la section (ex. « Deux façons de commencer »)" }),
      f.textarea("contact_intro", {
        note: "Introduction sous le titre de la section « Premier contact »",
      }),
      f.textarea("booking_intro", { note: "Texte de la carte « Réserver un échange »" }),
      f.textarea("booking_reassurance", {
        note: "Réassurance sous le RDV (ex. « 🐙 Aucun tentacule commercial caché… »)",
      }),
      f.textarea("callback_intro", { note: "Texte de la carte « Être rappelé·e »" }),
      f.textarea("callback_form_intro", {
        note: "Phrase au-dessus du formulaire de rappel (ex. « Je vous rappelle sous 48 heures ouvrées… »)",
      }),
      f.textarea("message_intro", {
        hidden: true,
        note: "Non affiché — l'ancien formulaire « M'envoyer un message » est remplacé par « Être rappelé·e »",
      }),
      // Comment se déroule le premier échange
      f.input("steps_title", { note: "Ex. « Comment se déroule notre premier échange ? »" }),
      f.repeater("next_steps", [
        { field: "number" },
        { field: "title" },
        { field: "description", interface: "input-multiline" },
      ]),
      f.textarea("steps_conclusion", { note: "Conclusion sous les étapes (optionnel)" }),
      f.textarea("response_time_note", { note: "Ex. « Je réponds sous 48h ouvrées… »" }),
      // Vous pouvez me contacter si…
      f.divider("reasons_divider", "Vous pouvez me contacter si…"),
      f.input("reasons_title"),
      f.input("reasons_org_lead", {
        note: "Amorce de la colonne organisations (ex. « Vous souhaitez… »)",
      }),
      f.repeater("reasons_org", [{ field: "text", interface: "input-multiline" }], {
        note: "Pour les organisations",
      }),
      f.input("reasons_b2c_lead", {
        note: "Amorce de la colonne particuliers (ex. « Aujourd'hui… »)",
      }),
      f.repeater("reasons_b2c", [{ field: "text", interface: "input-multiline" }], {
        note: "Pour les particuliers",
      }),
      // CTA final
      f.divider("contact_cta_divider", "CTA final"),
      f.input("final_cta_title"),
      f.textarea("final_cta_body"),
      f.textarea("final_cta_subtext", { note: "Réassurance sous le bouton du CTA final" }),
      ...f.seoBlock(),
    ],
  },
];

// ── Collections (contenu répétable) ──────────────────────────────────────────

const collections: CollectionDef[] = [
  {
    collection: "legal_documents",
    icon: "gavel",
    note: "Mentions légales, CGV, CGU, confidentialité",
    fields: [f.input("title"), f.slug(), f.richtext("body"), ...publishable()],
  },
  {
    collection: "case_studies",
    icon: "workspace_premium",
    note: "Preuve par l'exemple — un cas = situation / ce qui a été mis en place / résultat. Cocher une offre ajoute le cas sur sa page ; la case « accueil » décide s'il figure aussi sur la page d'accueil. Une image possible par cas (portfolio, travaux d'étude…).",
    fields: [
      f.input("title", {
        note: "Titre du cas. Ex. « Structurer les compétences d'une PME de conseil »",
      }),
      f.textarea("summary", {
        note: "Le contexte en une phrase. Ex. « Une entreprise de conseil et formation, 60 collaborateurs, deux ans de transformation RH. »",
      }),
      f.textarea("situation", { note: "La situation de départ" }),
      f.textarea("actions", { note: "Ce qui a été mis en place" }),
      f.textarea("result", { note: "Le résultat, chiffré si possible" }),
      f.imageFile("image", { note: "Illustration du cas (optionnelle)" }),
      f.input("sector", { half: true, note: "Secteur (optionnel, affiché en pastille)" }),
      f.input("period_label", { half: true, note: "Ex. « 2 ans » (optionnel)" }),
      f.selectMulti("offer_scopes", OFFER_SCOPE, {
        note: "Cochez les offres où ce cas doit apparaître (section « Preuve par l'exemple » de la page d'offre).",
      }),
      // Accueil. Sans la case, chaque cas ajouté pour une offre s'empilait aussi
      // dans le carrousel de l'accueil (run 17) ; cochée par défaut, un cas créé
      // sans y penser reste visible, comme avant.
      // Carte résumée (mail d'Éléonore du 2026-10-26) : le récit complet vit sur
      // la page d'offre, l'accueil n'en montre que l'essentiel, en entier.
      f.divider("teaser_divider", "Accueil : carte résumée"),
      f.bool("show_on_home", true, {
        half: true,
        note: "Afficher aussi ce cas sur l'accueil. Décochez-le pour le réserver aux pages d'offre cochées ci-dessus.",
      }),
      f.input("teaser_label", {
        half: true,
        softLength: 25,
        note: "Étiquette au-dessus du titre. Ex. « Plan de formation »",
      }),
      f.textarea("teaser_situation", {
        softLength: 110,
        note: "La situation en une phrase (110 caractères maximum)",
      }),
      f.textarea("teaser_result", {
        softLength: 110,
        note: "Le résultat en une phrase, sans « Résultat : » (ajouté à l'affichage)",
      }),
      f.input("teaser_button", {
        note: "Texte du bouton. Ex. « Lire le cas : plan de formation » (la flèche s'ajoute seule)",
      }),
      ...publishable(),
    ],
  },
  {
    collection: "offers",
    icon: "work",
    note: "Offres B2B + B2C — schéma phase 1, contenu détaillé phase 2",
    fields: [
      f.input("title"),
      f.slug(),
      f.select("audience", AUDIENCE, { required: true, half: true }),
      f.select("icon", [...ICON_CHOICES], {
        half: true,
        note: "Icône de l'offre (menu déroulant de la navigation)",
      }),
      f.textarea("short_description", { note: "Pour la carte du hub" }),
      f.input("duration_label", { half: true }),
      f.input("price_label", { note: "Texte libre — ex. « 1 500 – 2 500 € HT »", half: true }),
      f.input("price_note"),
      // Accroche
      f.input("accroche_title"),
      f.textarea("accroche_subtitle"),
      f.textarea("accroche_body"),
      f.input("accroche_signature", { note: "Phrase signature" }),
      // Ce que ça change (bénéfices)
      f.input("outcomes_title"),
      f.textarea("outcomes_intro"),
      f.repeater(
        "outcomes",
        [ICON_SUBFIELD, { field: "title" }, { field: "body", interface: "input-multiline" }],
        { note: "Bénéfices (icône Material Symbols + titre + corps)" },
      ),
      // Ce que je vois souvent (contexte)
      f.input("context_title"),
      f.repeater(
        "context_items",
        [ICON_SUBFIELD, { field: "title" }, { field: "body", interface: "input-multiline" }],
        { note: "Situations récurrentes (icône + titre + corps)" },
      ),
      f.textarea("context_conclusion"),
      // Preuve par l'exemple (run 16) — l'habillage vit ici, les cas dans la
      // collection `case_studies` (cochez l'offre dans « Périmètre »). Même bloc
      // que l'accueil : la section se masque tant qu'aucun cas ne pointe l'offre.
      f.input("proof_eyebrow", { half: true, note: "Défaut : « Preuve par l'exemple »" }),
      f.input("proof_title", {
        half: true,
        note: "Défaut : « Ce que ça donne, concrètement. » — les ** passent le fragment en doré",
      }),
      f.textarea("proof_intro", {
        note: "Chapeau de section (optionnel). Les cas se gèrent dans « Cas concrets ».",
      }),
      // Une approche qui relie compétences et parcours (optionnel)
      f.input("approche_title"),
      f.richtext("approche_body", { note: "Texte narratif (puces possibles)" }),
      f.textarea("approche_signature", { note: "Encadré signature (facultatif)" }),
      // Ce que comprend la mission
      f.input("mission_title"),
      f.textarea("mission_intro", { note: "Intro sous le titre de la mission (optionnel)" }),
      f.repeater(
        "mission_includes",
        [ICON_SUBFIELD, { field: "title" }, { field: "body", interface: "input-multiline" }],
        { note: "La mission inclut (icône + titre + corps)" },
      ),
      // Un regard / une expérience (optionnel — récit narratif avec listes)
      f.input("background_title"),
      f.richtext("background_body", {
        note: "Récit d'expérience / regard terrain (puces possibles)",
      }),
      f.input("format_title", {
        note: "Titre de la section format (défaut : « Comment ça se passe »)",
      }),
      f.richtext("format_body", { note: "Comment ça se passe (optionnel)" }),
      // Pour qui
      f.input("audience_fit_title"),
      f.repeater("audience_fit", [{ field: "text" }], { note: "Pour qui (✓)" }),
      f.repeater("audience_fit_exclude", [{ field: "text", interface: "input-multiline" }], {
        note: "Pas pour vous (✗) — optionnel",
      }),
      f.textarea("audience_fit_conclusion"),
      // Ce que vous emportez (livrables — optionnel)
      f.input("takeaways_title"),
      f.textarea("takeaways_intro"),
      f.repeater("takeaways", [{ field: "text", interface: "input-multiline" }], {
        note: "Ce que vous emportez (✓)",
      }),
      // Pour aller plus loin (maillage, audit SEO 2026-10-22) — articles liés
      // aujourd'hui, carnets et guides demain. Section masquée sans lien.
      f.input("further_title", { note: "Défaut : « Pour aller plus loin »" }),
      f.textarea("further_intro", { note: "Chapeau de la section (optionnel)" }),
      f.repeater(
        "further_links",
        [{ field: "title" }, { field: "body", interface: "input-multiline" }, { field: "url" }],
        {
          note: "Contenus liés : titre, phrase d'accroche, lien (ex. /ressources/mon-article ou une page du Laboratoire)",
        },
      ),
      // Témoignage + CTA
      f.m2o("featured_testimonial", "testimonials"),
      f.input("cta_title"),
      f.textarea("cta_body"),
      f.input("cta_label"),
      f.input("cta_subtext", { note: "Sous-texte sous le bouton" }),
      ...f.seoBlock(),
      ...publishable(),
    ],
  },
  {
    collection: "products",
    icon: "casino",
    label: { name: "Outils du Laboratoire", singular: "outil", plural: "outils" },
    note: "Outils du Laboratoire : ressources gratuites (contre un formulaire) et produits payants. AUCUN prix (→ Stripe, lien stripe_product_id).",
    fields: [
      f.select("access", PRODUCT_ACCESS, {
        default: "paid",
        required: true,
        half: true,
        note: "Gratuit = téléchargeable contre un formulaire, sans Stripe, visible même si la vente est fermée. Payant = identifiant Stripe obligatoire.",
      }),
      f.input("stripe_product_id", {
        half: true,
        note: "Produit payant seulement : identifiant du produit dans Stripe (prod_…). Laisser vide pour un gratuit.",
      }),
      f.m2o("family", "lab_families", {
        note: "Carte du Laboratoire où ranger cet outil (ex. « Guides & méthodes »)",
      }),
      f.file("download_file", {
        note: "Le fichier remis à la personne (PDF ou ZIP). Jamais public : il n'est servi qu'après le formulaire ou l'achat. Sans fichier, l'outil n'apparaît pas sur le site.",
      }),
      f.input("name"),
      f.slug(),
      f.input("tagline"),
      f.richtext("description"),
      f.input("edition", {
        half: true,
        note: "Produit payant : l'édition vendue (ex. « Décembre 2026 »), obligatoire pour être en vente. Recopiée dans chaque commande : la licence porte sur l'édition achetée.",
      }),
      f.textarea("table_of_contents", {
        note: "Sommaire détaillé, affiché sur la fiche (une ligne par entrée). Le nombre de pages et le logiciel nécessaire vont dans « Ce que contient l'outil ».",
      }),
      f.files("images", { note: "Galerie (alt obligatoire sur chaque fichier)" }),
      f.repeater("game_details", [{ field: "label" }, { field: "value" }], {
        note: "Ex. Joueurs, Durée, Public",
      }),
      f.select("audience", AUDIENCE_BOTH, { half: true }),
      f.bool("featured", false, { half: true }),
      ...f.seoBlock(),
      ...publishable(),
    ],
  },
  {
    collection: "lab_families",
    displayTemplate: "{{title}}",
    icon: "category",
    label: { name: "Familles du Laboratoire", singular: "famille", plural: "familles" },
    note: "Familles d'outils du Laboratoire : les cartes « Ce que vous trouverez » de /laboratoire. Un outil (produit) se range dans une famille.",
    fields: [
      f.select("icon", [...ICON_CHOICES], { half: true, note: "Icône de la carte" }),
      f.input("availability", {
        half: true,
        note: "Petit statut en pied de carte (ex. « En cours de conception »). Masqué dès qu'un outil de la famille est disponible.",
      }),
      f.input("title"),
      f.slug(),
      f.textarea("body", { note: "Description de la famille" }),
      ...publishable(),
    ],
  },
  {
    collection: "testimonials",
    displayTemplate: "{{author_name}} — {{author_title}}",
    icon: "format_quote",
    note: "Réutilisables. Toute section témoignage se masque proprement si vide. Public (1er menu) = les pages /organisations ou /particuliers ; offres (cases à cocher) = les pages d'offre.",
    fields: [
      f.textarea("quote", { required: true }),
      f.input("author_name", { half: true }),
      f.input("author_title", { half: true }),
      f.input("company", { half: true }),
      f.select("audience", AUDIENCE, {
        half: true,
        note: "Public : page de hub où le témoignage s'affiche (/organisations ou /particuliers).",
      }),
      f.selectMulti("offer_scopes", OFFER_SCOPE, {
        note: "Cochez une ou plusieurs offres : le témoignage n'apparaîtra que sur celles-ci (en plus du hub de son public). Aucune case cochée = il apparaît sur TOUTES les offres de son public.",
      }),
      f.imageFile("photo", {
        note: "Photo de la personne, affichée en bulle ronde. Sans photo (ou si la personne ne le souhaite pas), le petit poulpe s'affiche à la place.",
      }),
      f.selectInt("rating", RATING_CHOICES, {
        half: true,
        note: "Satisfaction globale. Vide = aucune étoile affichée.",
      }),
      f.input("context", { note: "Secteur / enjeu (optionnel)" }),
      f.bool("featured", false, { half: true }),
      ...publishable(),
    ],
  },
  {
    collection: "faq_items",
    icon: "help",
    note: "FAQ réutilisables — le périmètre (scope) nomme la page où la question s'affiche",
    fields: [
      f.input("question"),
      f.richtext("answer"),
      f.select("scope", FAQ_SCOPE, { required: true, half: true }),
      ...publishable(),
    ],
  },
  {
    collection: "articles",
    displayTemplate: "{{title}}",
    icon: "article",
    note: "Blog — schéma phase 1, contenu phases 2-3",
    fields: [
      f.input("title"),
      f.slug(),
      f.textarea("excerpt", { note: "Chapeau 2 lignes" }),
      f.richtext("body"),
      f.imageFile("cover_image"),
      f.m2o("category", "article_categories"),
      f.integer("reading_time", { note: "Minutes (saisi ou calculé)", half: true }),
      f.datetime("published_at", { half: true }),
      ...f.seoBlock(),
      ...publishable(),
    ],
  },
  {
    collection: "article_categories",
    displayTemplate: "{{name}}",
    icon: "label",
    note: "Catégories du blog (3 grands filtres)",
    fields: [f.input("name"), f.slug(), f.select("group", ARTICLE_GROUP, { half: true }), f.sort()],
  },
  {
    collection: "resources",
    displayTemplate: "{{title}}",
    icon: "redeem",
    label: {
      name: "Cadeau de bienvenue (newsletter)",
      singular: "cadeau de bienvenue",
      plural: "cadeaux de bienvenue",
    },
    note: "Ne sert qu'à nommer le cadeau de bienvenue de la newsletter. Les ressources à télécharger (gratuites ou payantes) se créent dans « Outils du Laboratoire ».",
    fields: [
      f.input("title"),
      f.slug(),
      f.textarea("description"),
      f.file("file", { note: "PDF stocké sur R2" }),
      f.imageFile("cover_image"),
      f.bool("requires_email", false, { note: "Déclenche le gating par email", half: true }),
      f.select("audience", AUDIENCE, { half: true }),
      f.bool("featured", false, { half: true }),
      ...f.seoBlock(),
      ...publishable(),
    ],
  },
];

export const allCollections: CollectionDef[] = [
  ...singletons,
  ...diagnosticSingletons,
  ...collections,
];

/** Collections de contenu exposées en lecture à l'app (et éditables par l'éditrice). */
export const contentCollections = allCollections.map((c) => c.collection);

/**
 * Tables de jonction des champs galerie, sous le nom que le bootstrap leur
 * donne. Les droits de l'éditrice se calculent d'ici : recomposer le nom à la
 * main (`<collection>_<champ>`) donnait des droits sur une table inexistante.
 */
export const junctionCollections: string[] = allCollections.flatMap((def) =>
  def.fields.flatMap((spec) =>
    spec.junction ? [String(spec.junction(def.collection).collection.collection)] : [],
  ),
);
