# donjons-et-couillons
Plateforme de jeu de rôle Donjons &amp; Couillons
Version 0.6 — Refonte graphique de la fiche personnage.

## Modules permanents de campagne

Le joueur retrouve sa fiche, son inventaire, ses transferts, ses deux soldes et ses talents depuis le tableau de bord. Les descriptions des talents restent consultables avant déblocage. Les phobies sont expliquées sur les fiches privées.

Dans Ma compagnie, le MJ autorise chaque partage séparément. Par défaut aucun profil n’est partagé. La RPC company_profiles limite la réponse aux données autorisées, dont les objets portés. Une révocation empêche les lectures suivantes, sans effacer les informations déjà vues.

Le grimoire accepte des brouillons et des propositions. Toute modification du sort approuvé exige une nouvelle décision avant utilisation. Les arts restent gratuits et narratifs. Les soins et les dégâts dépendent de l’école. En session le moteur magique reste responsable du jet, des PM et de la résolution. L’approbation du modèle ne dispense pas de valider la zone.

La tuile Approbation du MJ compte les demandes de la campagne et ouvre la même fenêtre que la session. Combat nécessite une session active. Objets, Personnages, Encyclopédie et Sorts utilisent les autorisations de chaque action. Les décisions restent privées.

### Installation et vérification

Après autorisation et sauvegarde, appliquer modules.sql une seule fois sur la base 1.0.1 avant de publier les fichiers web ensemble. La transaction vérifie les définitions attendues. En cas de divergence, interrompre la livraison et comparer les fonctions installées. Ne pas exposer les scripts SQL ni les tests dans le répertoire web.

check.mjs exporte une suite pour le banc PostgreSQL isolé du projet. Elle nécessite les clients authentifiés du MJ et des joueurs, une campagne fictive en session avec personnages préparés à 95 %, 8 PM et un objet porté par le premier joueur. Ne jamais utiliser de données réelles. Contrôler le refus de partage par un joueur, la révocation, la réapprobation, la concurrence des décisions et la consommation unique des PM. En complément, tester dans trois navigateurs le compteur du MJ, une décision hors session et un lancement en session.

### Présentation des modules

La bourse ouvre une fenêtre par opération. Les talents sont classés par caractéristique et compétence. Le grimoire présente les écoles et le détail du sort sur deux pages, empilées sur petit écran. Survoler ou toucher un emplacement occupé pour lire les effets.

Après validation, appliquer equipment.sql après modules.sql pour afficher aussi les formules des objets portés dans Ma compagnie. Sans ce complément, les profils partagés affichent uniquement les effets déjà transmis. Le script conserve les droits et les filtres de la fonction existante. Le test check.mjs vérifie les champs autorisés après ce complément.

### Mesure et déplacement

Une case de 100 × 100 unités vaut 1,5 m. Avec le pointeur, glissez sur le fond pour mesurer à vol d’oiseau, même grille masquée. Relâchez pour effacer. Le clic droit glissé déplace la caméra. Sur écran tactile, maintenez le doigt un instant avant de glisser pour mesurer. Glissez immédiatement pour naviguer ou utilisez deux doigts pour zoomer.

Le MJ suit les déplacements manuellement. La fiche indique 6 cases (9 m) par tour, ou 10 cases (15 m) avec Marathonien actif, acquis au seuil de 70 % en Endurance. La mesure est locale et ne consomme aucun déplacement.
