# Équipements et puissance

Appliquer le script privé complet fourni au propriétaire après approbation et avant publication du client. Ne pas exécuter directement le gabarit engine.sql.in. Les deux blocs de données retirés du dépôt public contiennent le catalogue chiffré du MJ et la reprise de la galerie privée installée par archetypes.sql. Le script complet est transactionnel et prévu pour une seule installation.

Le catalogue MJ se trouve dans Marchands, en préparant une offre. Le classement du modèle est commun aux marchands d’une même campagne. Les notes sont indépendantes du niveau commercial. La bibliothèque de personnages partage les commandes de filtre, de tri et de notation. Les lectures des joueurs ne passent jamais par gm_balance.

Les inventaires antérieurs gardent leurs effets. Les achats futurs portent les propriétés du modèle lors de l’achat. Les maxima montent sans rendre de points, puis le retrait plafonne les jauges. Les bonus de compétence interviennent sur les jets et non sur les seuils permanents. Les bonus de dégâts des bijoux concernent les armes portées.

Le test PostgreSQL test.mjs utilise le jeu local jetable avec deux joueurs présents, une campagne, une session ouverte et aucune boutique active. Ne pas le lancer sur une campagne réelle.
