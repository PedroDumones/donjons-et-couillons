# Catalogue des équipements

La migration transactionnelle catalogue.sql se lance une seule fois après le rééquilibrage nº 37. Après validation, coordonner la migration et la publication hors partie. Les anciens clients devront actualiser la page, car une commande sans numéro d’édition sera refusée.

Les articles restent dans dc_trade.templates. Au démarrage, chaque campagne découvre les modèles existants notés de 1 à 3 et les modèles reconnus dans les sacs des personnages actifs. Un nouveau modèle est masqué, y compris pour les futures campagnes. Une modification ultérieure de note ne change jamais la visibilité. Le MJ peut modifier une sélection depuis le tableau de bord ou le raccourci Marchands.

L’achat, l’acquisition et l’activation d’une fiche déclenchent la découverte. Les articles historiques sont associés par identifiant de création ou nom normalisé lorsque le modèle est identifiable. Un objet personnalisé sans modèle correspondant reste indépendant. Masquer un modèle laisse les exemplaires acquis et les prix intacts, et annule les votes d’achat en cours pour ce modèle.

Le serveur filtre les fiches, les offres commerciales, les stocks, les votes et les commandes. Les positions affichées sont traduites côté serveur et les commandes périmées sont rejetées. Les illustrations WebP préexistantes restent publiques. Les notes et le registre de découverte restent privés.

Le livre ouvert écoute uniquement les changements d’édition de la campagne via Supabase Realtime. Vérifier la publication supabase_realtime pour public.gear_editions. En cas de coupure, la reprise de l’onglet ou Actualiser relance la lecture. Aucun sondage permanent.

Le scénario tests/catalogue.mjs utilise la base jetable du rééquilibrage après les deux migrations, avec deux campagnes et une session ouverte. Ne pas lancer le scénario sur une campagne réelle.

## Atelier du MJ

Le bouton Modifier du catalogue agit sur le modèle de la campagne. Depuis Marchands, Modifier le modèle fait de même. Modifier dans Mon offre ne concerne que l’offre et nécessite d’enregistrer le marchand. Sa jauge privée est indépendante dès la première modification de note. Les offres déjà enregistrées ne suivent pas les retouches du modèle.

Dans le sac, Modifier cet exemplaire sépare une unité du lot. Les bonus changent immédiatement sur l’équipement porté. Une modification de type ou d’emplacement, ou un seuil qui n’est plus atteint, retire l’objet de l’équipement. Un seuil de compétence se vérifie sur la maîtrise permanente. Les autres conditions écrites restent à l’appréciation du MJ. Les objets retouchés se revendent sur devis. Une vente retire la quantité cédée et conserve une archive privée, sans créer de stock de revente.

### Installation après validation

Utiliser la migration privée après les migrations 37 et 38, hors session. Ne pas exécuter le gabarit de revue _balance/atelier.sql.in. La migration vérifie les modèles source, conserve les exemplaires détenus et les offres personnalisées et actualise les offres standard en conservant le stock. Les boutiques ouvertes gardent leur instantané. Le marchand de création reste indépendant. Les décisions de visibilité passées sont conservées. Les nouveaux modèles sont masqués.

Tester sur une base jetable avec les fixtures de tests/catalogue.mjs. Après la migration privée, exécuter tests/atelier.mjs puis tests/catalogue.mjs avec atelier=true. Vérifier également l’édition avec deux fenêtres MJ et une connexion joueur. Les données de référence, les simulations et les notes détaillées sont réservées au propriétaire.
