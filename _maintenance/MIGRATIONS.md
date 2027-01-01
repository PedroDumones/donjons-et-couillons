# Inventaire au 0ca995c (main après 64 et 65)

38 fichiers suivis, dont 33 SQL et 5 gabarits. Ordre partiel de dépendance à vérifier sur une installation historique. **Ne pas exécuter cette liste en bloc, ni après une restauration.** Les modules indépendants peuvent avoir été installés dans un autre ordre. Les numéros de PR ne constituent pas un journal de migration du serveur.

## Socle absent et incohérences

Le dépôt public ne reconstruit pas un projet vierge. Il suppose Supabase (rôles, Auth, Storage, Realtime), les tables et RPC historiques de campagne, personnages, sessions, plateau, inventaires, économie et magie. Exemples de définitions d'origine nécessaires aux extensions ou correctifs : `public.create_character`, `inventory_action`, `economy_action`, `magic_read`, `atlas_action`. Les scripts privés, notamment Rage et les données générées du catalogue, ne se déduisent pas des seuls fichiers publics.

Plusieurs scripts extraient le corps de fonctions via `pg_get_functiondef` et cherchent un fragment précis. Une ancienne variante ou une seconde exécution peut échouer même avec la bonne signature. Un gabarit .in ne remplace pas son SQL assemblé. La présence du fichier dans Git ne prouve pas son installation. Conserver les scripts privés et leur ordre réel séparément, chiffrés. Pour la suite, noter date, commit, version assemblée et résultat dans un registre privé. Restaurer le schéma effectivement sauvegardé.

## Parcours historique indicatif

| Étape | Fichiers dans l’ordre conseillé | Prérequis et points de contrôle |
|---|---|---|
| Socle des modules | modules.sql → equipment.sql | Tables personnages et compétences, inventaire historique |
| Journal personnel | travel-journal.sql | Auth, personnages et droits du propriétaire |
| Marchands | commerce.sql | Économie, inventaire et équipement en place |
| Pouvoirs | nature.sql → aurore.sql → modules-mj.sql → filou.sql | Transformations privées dc_forms, attaques, compétences et droits MJ |
| Combat | registre.sql → fluidite.sql → esquive.sql → synchronisation.sql → des.sql | Registre sur le moteur précédent. Fluidité est un correctif historique, vérifier la variante déjà installée avant Esquive |
| Charge et renforts | renforts.sql, rythme.sql | Combat, adversaires et synchronisation antérieurs |
| Compagnons | bestiaire.sql → deploiement.sql | Nature et autorisations personnelles, puis plateau et combat |
| Couleurs | couleurs.sql | Personnages et campagnes, branche indépendante |
| Bibliothèque | bibliotheque.sql | Plateau et combat existants, puis import privé des archétypes |
| Puissance et visibilité | _balance/engine.sql.in → catalogue.sql | Générer et installer le lot privé 37 avant le catalogue 38 |
| Livre | encyclopedia.sql | RPC et pages du livre existant |
| Rééquilibrage | _balance/atelier.sql.in → _balance/profils.sql.in → _balance/aurelius.sql.in | Lots privés 41 puis 43 après équipement et bibliothèque, puis Aurelius |
| Barde | menestrels.sql.in → pedro-menestrels.sql, cordes.sql | Combat compatible et gabarit assemblé avant les deux extensions |
| Esquives multiples | esquive55.sql | Esquive et moteur de combat de la version visée. Vérifier aussi les évolutions privées intermédiaires, notamment le lot 52 |
| Plateau | plateau59.sql → placement60.sql | Plateau synchronisé et bibliothèque |
| Journal collectif | journal-clear.sql | Événements de session et droits MJ |
| Atlas | atlas-notes.sql | Cartes et atlas_action d’origine |
| Stabilisation | pression64.sql → portail65.sql | Version renforcée 64 sur présences, compagnons, commerce et dc_forms.live, puis événements et tables métier du portail 65 |

## Hors installation

- diagnostic64.sql et tests/attentes.sql sont des diagnostics.
- revoquer-pedro.sql retire une exception de test. Ne jamais le lancer pour restaurer.
