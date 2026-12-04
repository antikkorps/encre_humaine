-- « Téléchargements » dans l'admin Directus — docs/05-shop.md §13.7.
-- Éléonore lit la liste et peut supprimer une ligne (demande d'effacement) ;
-- rien ne se modifie, il n'y a pas de statut à ranger.
-- Garde-fou : src/schema/directus-grants.test.ts.
GRANT SELECT ON app.resource_downloads TO directus_user;
--> statement-breakpoint
GRANT DELETE ON app.resource_downloads TO directus_user;
