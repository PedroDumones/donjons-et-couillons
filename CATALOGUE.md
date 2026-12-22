# Catalogue des équipements

La migration transactionnelle catalogue.sql se lance une seule fois après le rééquilibrage nº 37. Après validation, coordonner la migration et la publication hors partie. Les anciens clients devront actualiser la page, car une commande sans numéro d’édition sera refusée.

Les articles restent dans dc_trade.templates. Au démarrage, chaque campagne découvre les modèles existants notés de 1 à 3 et les modèles reconnus dans les sacs des personnages actifs. Un nouveau modèle est masqué, y compris pour les futures campagnes. Une modification ultérieure de note ne change jamais la visibilité. Le MJ peut modifier une sélection depuis le tableau de bord ou le raccourci Marchands.

L’achat, l’acquisition et l’activation d’une fiche déclenchent la découverte. Les articles historiques sont associés par identifiant de création ou nom normalisé lorsque le modèle est identifiable. Un objet personnalisé sans modèle correspondant reste indépendant. Masquer un modèle laisse les exemplaires acquis et les prix intacts, et annule les votes d’achat en cours pour ce modèle.

Le serveur filtre les fiches, les offres commerciales, les stocks, les votes et les commandes. Les positions affichées sont traduites côté serveur et les commandes périmées sont rejetées. Les illustrations WebP préexistantes restent publiques. Les notes et le registre de découverte restent privés.

Le livre ouvert écoute uniquement les changements d’édition de la campagne via Supabase Realtime. Vérifier la publication supabase_realtime pour public.gear_editions. En cas de coupure, la reprise de l’onglet ou Actualiser relance la lecture. Aucun sondage permanent.

Le scénario tests/catalogue.mjs utilise la base jetable du rééquilibrage après les deux migrations, avec deux campagnes et une session ouverte. Ne pas lancer le scénario sur une campagne réelle.
