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

## Marchands, achats collectifs et Vol à la tire

Après validation du propriétaire, exécuter une seule fois [commerce.sql](commerce.sql) avant de publier le client. Le script est transactionnel et s’appuie sur les modules existants, dont les formes temporaires. Il ajoute un schéma privé avec RLS, une RPC authentifiée et un branchement sur le repos collectif dans `vital_action`. Si la version attendue est absente, l’installation échoue sans validation partielle. Aucun marchand ni achat n'est injecté dans les campagnes existantes.

### Préparer une échoppe

Dans **Marchands**, choisir l’un des cinq modèles cumulés ou partir d'une offre vide. Les prix de reprise sont fixés article par article. Un stock vide signifie illimité. Enregistrer la fiche, puis ouvrir sa boutique en session. Une ouverture prend une copie de l'offre. Les modifications de la bibliothèque s'appliquent à l'ouverture suivante. Le bouton × de la fenêtre masque seulement l'étal. Le MJ dispose d'une commande distincte de fermeture.

Les 102 articles de [wares.js](wares.js) prennent pour repères les prix Pathfinder 1 du *Core Rulebook* publiés par PCGen dans [Armes et armures](https://github.com/PCGen/pcgen/blob/master/data/pathfinder/paizo/roleplaying_game/core_rulebook/cr_equip_arms_armor.lst), [Matériel](https://github.com/PCGen/pcgen/blob/master/data/pathfinder/paizo/roleplaying_game/core_rulebook/cr_equip_general.lst) et [Objets magiques](https://github.com/PCGen/pcgen/blob/master/data/pathfinder/paizo/roleplaying_game/core_rulebook/cr_equip_magic_items.lst). Par exemple, l’épée longue coûte 15 PO, l’arc long 75 et le harnois 1 500. Lots en PO entières, reprises, stocks, niveaux et effets sont des propositions éditables. Seuls les effets déjà gérés par l’inventaire sont automatisés. Le marchand de création reste indépendant.

### En session

- Un achat personnel est immédiat après confirmation. Le paiement commun requiert tous les autres aventuriers présents, sans voix du MJ. Un départ, une arrivée, la fermeture ou la fin de session annulent les votes concernés. Les retraits ordinaires restent libres.
- Un article d’origine vérifiable et inchangé peut être revendu selon le tarif de la boutique. Pour les autres, demander un devis puis confirmer la vente au prix unitaire proposé par le MJ. Les objets équipés ou engagés dans une action demeurent protégés.
- Les achats et ventes sont annoncés. Les soldes privés ne figurent jamais dans ces annonces. Les signaux de boutique ne transportent aucune donnée métier. Le rappel du trésor sert aussi à resynchroniser les soldes et les stocks, sans minuterie supplémentaire.
- Dans **Bourse → Dérober des pièces**, choisir le trésor ou un autre aventurier présent. Une seule tentative entre deux repos collectifs. Les dés sont déterminés avant progression, selon les seuils 1, 40, 60, 80 et 90 % (1D6, 1D10, 2D10, 3D10 et 5D10). Seul un 01–05 réussi double les dés. Le modificateur du prochain jet est consommé. Les règles existantes des formes temporaires restent applicables.
- Tout échec révèle le voleur et sa cible. Le jet et le butin restent privés dans tous les cas. Le MJ retrouve les opérations dans **Marchands → Historique des vols**. Aucune relance. Les soldes restent exacts, donc leur évolution peut être constatée même sans notification.

### Contrôles

[Tests PostgreSQL](tests/commerce.mjs) à appeler sur une base jetable après installation avec le banc de tests local, quatre personnages actifs finalisés inscrits à une session, leurs connexions authentifiées et celle du MJ. Le test modifie les fixtures puis clôt la session. Ne jamais le lancer sur les données d'une campagne réelle. Vérifier également dans trois fenêtres indépendantes l’ouverture, un vote, un devis et la confidentialité du journal.

## Nature et compagnons

Installation unique de [nature.sql](nature.sql) **après validation**, sur la version qui dispose déjà de la transformation personnelle et du commerce. Le script transactionnel contrôle l’empreinte SHA-256 de l’UUID du personnage actif et les points d’intégration dans les fonctions installées. En cas de divergence, interrompre l’installation et vérifier la version. Ne jamais ignorer une erreur de correspondance. Aucun renommage des anciens événements. La compétence garde la clé `tracking`, son Intelligence, sa valeur et son compteur.

- **Nature et compagnons** sur le tableau de bord, **Nature** en session. En session, Sakoa déplie Nature sous Inventaire pour lancer un pouvoir, changer de forme ou gérer ses compagnons sans quitter la table. Accès réservé à Sakoa, avec arbitrage MJ dans sa fiche en session. Seul le personnage lié peut choisir ses totems (choix définitifs à 65, 80 et 95 %) et utiliser les pouvoirs. Le MJ consulte les modèles, arbitre les effets et gère les compagnons. La flèche de rafraîchissement relit le carnet sans interrogation périodique supplémentaire.
- Les pouvoirs actifs coûtent les PM indiqués même en cas d’échec. La métamorphose consomme aussi une tentative. Un repos individuel accepté ou collectif restitue les tentatives. Les PV animaux valent Constitution entière divisée par dix, arrondie vers le bas, plus 1D5. Les PV humains restent séparés. Retour volontaire en session ou retour à zéro PV en cas d’épuisement.
- Sauter et Fouiller sont des jets contextuels d’Acrobaties et de Perception. Aucun bonus hors de ces situations. Les tailles des modèles sont des choix visuels. Les valeurs initiales des compagnons ordinaires sont proposées au MJ avec un D5 moyen de 3. Le gardien a 20 PV, 75 % en attaque et 4 RD.
- **Approbations → Personnages** pour les effets réussis. L’environnement et le vol sont arbitrés par le MJ. Les zones utilisent le cercle du tableau et proposent des cibles modifiables. La décision porte sur les cibles nommées. Les dégâts végétaux ignorent la RD. Le MJ avance le manteau d’écorce et libère les cibles depuis Nature, sans blocage automatique des pions.
- Déployer le compagnon sur le tableau actif pour attaquer. Les dégâts proposés passent par les validations physiques. Le MJ ajuste les PV dans sa fiche. Un gardien disparaît à zéro PV ou en fin de combat. Un animal permanent reste inscrit à zéro PV.
- Les talents sont classés en passifs, métamorphose, invocations et sorts, sans image individuelle. Les totems non retenus sont proposés à nouveau au prochain choix. Le refuge réunit uniquement les animaux domestiqués. En session, les gardiens actifs disposent d’un onglet distinct.
- 37 illustrations WebP originales dans `assets/nature` (environ 1,40 Mo cumulés). Les portraits des modèles servent également aux pions. Aucun service de génération à l’exécution.

### Vérifications locales

[Tests PostgreSQL](tests/nature.mjs) pour le banc isolé de commerce. Remplacer uniquement dans la copie jetable du script l’empreinte d’installation par celle de `players[1].hero` (SHA-256 de l’UUID textuel en minuscules). Garder la première forme personnelle sur `players[0]`. Appeler le test après ouverture de la session et du combat avec quatre personnages inscrits, compétences à 95 %, plateau actif découvert et pions des héros. Utiliser uniquement des fixtures, jamais la base de production.

En navigateur, vérifier les trois rôles, le choix des portraits, le retour volontaire, une demande d’apprivoisement, un déploiement avec attaque puis une zone et une invocation. Les connexions du banc local ne valident pas la latence ni la diffusion Realtime de Supabase hébergé.

### Faune temporaire
Appel de la faune (1 PM, un animal) et Meute sauvage (2 PM, trois animaux) partagent une tentative par repos individuel accordé ou collectif. Elle est consommée au jet, même sur échec ou refus du MJ. Les autres talents, dont Éveil sylvestre, gardent leurs propres règles.

Chaque réussite tire indépendamment chaque animal à parts égales parmi souris, blaireau, loup, sanglier et ours. La souris a 4 PV, 10 % d’attaque, 1 dégât, 0 RD et 4 cases de déplacement. Le serveur fixe le tirage avant arbitrage. Après accord, chaque animal reçoit son propre pion sur le tableau actif si un emplacement visible est disponible. Sinon, utiliser Déployer dans Faune invoquée. Hors refuge et quotas, ils disparaissent à zéro PV, à la fin du combat où ils ont été invoqués ou en fin de session.

### Combat avec les alliés déployés
Pour chaque ennemi visible, le panneau Attaques conserve les armes personnelles et propose les alliés de Sakoa déployés à découvert sur le tableau actif. La mini-fiche indique les PV, le seuil d’attaque, les dégâts, la RD, le déplacement en cases et l’esquive (Dextérité avec bonus, plafonnée à 100 %). Les mini-fiches apparaissent au-dessus du repos en session. À zéro PV ou en fin de combat, les fiches et les commandes associées disparaissent. Le MJ valide les dégâts comme pour les attaques lancées via Nature. Aucune progression de Sakoa ni esquive automatique.

### Ambroise — L’Art du Poing de l’Aurore

[Registre](docs/aurore/dashboard.webp) · [Session](docs/aurore/session.webp) · [MJ](docs/aurore/mj.webp). Captures locales, campagne fictive.

Après sauvegarde et validation du propriétaire, installer **une seule fois** [aurore.sql](aurore.sql) après nature.sql, avant la publication du client. L’installation vérifie l’empreinte de l’UUID du personnage actif et les points d’intégration SQL. En cas d’erreur, arrêter et comparer les définitions installées. Ne pas modifier les migrations précédentes.

Les paliers sont calculés sur la maîtrise permanente de Combat à mains nues. Aucun talent ordinaire de cette compétence dans le catalogue actuel. Les bonus de déplacement et d’esquive prennent le meilleur palier, sans cumul avec Marathonien pour les pas. Seul Ambroise voit son module personnel. Le MJ conserve sa fiche d’arbitrage en session. Depuis la fiche d’Ambroise le MJ qualifie chaque arme, bouclier ou armure porté. Par prudence, un matériau inconnu suspend les effets jusqu’à confirmation. Les métadonnées suivent l’identifiant de l’exemplaire. Les bijoux restent sans effet. Les mains doivent être libres pour frapper.

La frappe ordinaire reste dans Combat. Les techniques passent par le même circuit de jets et de décisions. Le MJ confirme le Serment avant la première tentative d’esquive. La riposte cible uniquement l’attaquant visible après une esquive réussie au dé. Le contact reste arbitré à la table. Le Cercle reprend les deux cibles minimum de Rotation. Les manœuvres narratives infligent zéro dégât. Renforcer une frappe avant validation coûte 1 PM et conserve le même D8 lors des relances. Courroux consomme 2 PM au lancement et suit les critiques physiques existants, sans RD. Un repos individuel accepté ou collectif le renouvelle.

[Tests PostgreSQL](tests/aurore.mjs) sur le banc local isolé de Nature, avant les tests de Nature, troisième joueur fictif lié à la place du personnage réel. En session, vérifier les matériaux avec le MJ, les cibles au contact, les impacts sur les portraits et le retour des disponibilités après repos.

Après aurore.sql, appliquer modules-mj.sql pour rétablir les deux tuiles du MJ propriétaire hors session dans les campagnes concernées. Les joueurs conservent uniquement leur module personnel. En session, le MJ accède aux modules depuis les fiches respectives.

## Mal Plouk — L’Art des mains sales

[Arbre](docs/filou/guild1.webp) · [Attaque](docs/filou/strike18.webp) · [Ruses](docs/filou/tricks18.webp) · [MJ](docs/filou/mj18.webp). Captures locales avec personnages fictifs.

Après validation et sauvegarde, installer une seule fois [filou.sql](filou.sql) après modules-mj.sql, avant publication du client. L’installation transactionnelle exige la correspondance de l’empreinte de l’UUID, du nom Mal Plouk, du statut actif et du rattachement à la Rage. Toute incompatibilité des fonctions arrête l’installation. Ne pas contourner ces contrôles.

Les 20 talents dépendent de Vol à la tire permanent. Le meilleur palier remplace les précédents. Marathonien et les pas du filou ne se cumulent pas. Le MJ classe explicitement chaque armure dans Talents. Par défaut non lourde, une armure marquée lourde suspend uniquement les passifs d’agilité lorsqu’elle est portée. La Rage suspend tout l’arbre et périme les demandes et accords inutilisés sans rendre les tentatives.

Dans Approbations → Personnages, le MJ statue avant le jet. La demande lie session, combat, cible, arme et mode pour une seule première frappe, même si elle échoue. Les attaques à mains nues utilisent la formule préparée par le MJ dans Combat. Les dés indépendants s’ajoutent après les multiplicateurs de l’arme, avant la RD. Les dégâts définitifs restent soumis au MJ. Pour Main baladeuse, le MJ saisit le nom d’un seul objet narratif attribué sur réussite. La substitution, la dissimulation et l’aveuglement restent manuels. Les jets de ruse sont privés. Un échec de vol d’or ou de Main baladeuse signale publiquement le voleur.

[Tests PostgreSQL](tests/filou.mjs) sur le banc jetable d’Aurore avec le premier joueur fictif nommé Mal Plouk et lié à la Rage. Substituer uniquement en mémoire l’empreinte de son UUID et exécuter avant Aurore et Nature. Le banc modifie les données fictives et ne doit jamais viser une base réelle. Vérifier ensuite avec deux comptes la demande et le refus, la frappe et les effets visuels, le changement d’armure et la confidentialité des larcins.

## Registre MJ et esquive

Après validation du propriétaire, appliquer [registre.sql](registre.sql) une seule fois après filou.sql, avant de servir cette interface. La transaction vérifie les fonctions à adapter et échoue si un point de modification manque ou est ambigu. Les décisions déjà engagées restent en mode manuel.

- Le MJ gère le sac et les compétences depuis la fiche. Les changements de sac sont privés. Les objets engagés restent protégés. Modifier un pourcentage conserve les utilisations. La dixième utilisation passe par la progression habituelle. Attendre la fin d’une transformation pour corriger les compétences permanentes.
- À zéro PV, un ennemi est masqué et conserve sa position. Un soin ne le révèle pas. Pour les aventuriers, le gris indique uniquement les PV de la forme active.
- En session, les six dés ou `/roll 1d20` produisent un résultat public sans verdict ni progression. Faces admises : 4, 6, 8, 12, 20 et 100.
- L’esquive automatique est active par défaut au début du combat. Le mode est fixé par attaque. Chaque frappe réussie et esquivable entraîne un jet par cible ayant des PV. Une réussite annule les dégâts de cette frappe. Sinon les protections normales et la validation MJ s’appliquent. L’esquive d’un aventurier suit la progression habituelle, avec les exceptions de sa forme. Les valeurs d’esquive ennemies restent privées.
- Désactiver l’interrupteur restaure les autorisations manuelles pour les nouvelles attaques. Pour une exception, désigner avant le jet la prochaine attaque d’un personnage (série entière), ou cocher l’option en lançant une attaque ennemie ou avant la résolution d’une Rotation ou d’un sort. L’exception ne change pas le mode global.

[Captures Chromium sur données fictives](docs/registre/) · [Scénarios PostgreSQL sur base de test isolée](tests/registre.mjs)

### Validation des dégâts après esquive

Appliquer [esquive.sql](esquive.sql) une fois après registre.sql. Si fluidite.sql est déjà installé, ne pas le rejouer. Pour les nouvelles frappes physiques et magiques, une esquive réussie suffit à écarter les dégâts. Le journal conserve l’esquive. Si toutes les cibles esquivent, aucune validation de dégâts ne reste au MJ. En cas de succès partiel, seules les cibles encore touchées nécessitent une décision. Les demandes antérieures ne sont pas retraitées à l’installation.

### Synchronisation de la table

Après validation, appliquer synchronisation.sql avant de publier le client. Le MJ charge la bibliothèque et les bilans à leur ouverture. Les jauges réutilisent une lecture de la forme active par personnage. Les notifications de combat sans contenu invitent les clients à relire leurs propres données autorisées. La lecture périodique existante reste disponible en secours.

### Dés 2D
Après synchronisation.sql, appliquer une seule fois des.sql avant de publier le client, après validation du propriétaire. Cette migration transactionnelle conserve les faces déjà tirées pour les soins et pouvoirs concernés et adresse les résultats privés à leur destinataire. En cas de définition SQL incompatible, elle s’interrompt. Aucun jet historique ne doit être reconstitué à partir du total.

Le composant local dice.js anime jusqu’à douze dés, puis restitue toutes les valeurs des grands tirages. Le journal diffère la présentation sans suspendre les actions serveur. Vérifier les formules avec `node tests/des.mjs` et la confidentialité avec tests/registre.mjs sur une base éphémère migrée.

### Synchronisation à cinq comptes — historique de la PR 23
Avant publication, installer une fois renforts.sql (ajout révélé), puis rythme.sql (deux lectures). Les scripts ne modifient aucune ligne de campagne. La PR 23 regroupait toutes les trois secondes les lectures du grimoire, des jauges et des compagnons. Seules les projections modifiées sont retransmises. Elles sont toujours calculées par les RPC autorisées, donc le gain de volume ne mesure pas un gain CPU PostgreSQL. Les commandes, le combat, le tableau et les événements restent indépendants. Après échec de la lecture groupée, les lecteurs individuels prennent le relais pendant une minute.

Sur PostgreSQL éphémère, jouer tests/registre.mjs, tests/rythme.mjs et tests/renforts.mjs dans cet ordre. Comparer les réponses JSON sur cinq contextes Chromium, table ouverte et combat actif au repos. Dans un deuxième essai, lancer quatre jets libres et ajouter un renfort côté MJ. Vérifier une seule apparition par compte et la reprise après interruption de table_updates.

### Lectures indépendantes en session
Aucune nouvelle migration. Conserver rythme.sql installé. La table interroge désormais table_updates avec une seule clé à la fois (vitals, party ou magic). Les réponses inchangées restent filtrées. En cas d’erreur seule la lecture concernée repasse au lecteur individuel au cycle suivant, pendant une minute. Les écritures ne sont jamais rejouées par ce mécanisme.

Les signaux Realtime de session sont vides et invitent à relire les projections autorisées. Quand le canal est connecté, un contrôle de secours suit la fin de chaque lecture après environ 4,3 s pour le tableau, 5,2 s pour le combat, 5,5 s pour les jauges, 6 s pour les compagnons et 8,5 s pour la magie. Sans canal, les intervalles reviennent à 2,2 ou 3 s après réponse, avec un léger décalage. Un signal manqué peut donc retarder un affichage. Les approbations hors combat sont relues à la sélection de l’onglet et toutes les 6 s en consultation, 12 s en arrière-plan pour les listes MJ. La présence est renouvelée toutes les 6,5 s.

Vérifier avec `node tests/horloge.mjs`, puis ralentir uniquement la réponse magique sur le banc à cinq comptes. Vérifier que les déplacements et jauges restent indépendants. Pendant un incident réel, tests/attentes.sql donne un instantané facultatif en lecture seule des attentes PostgreSQL visibles, sans contenu de requête. Un résultat vide ne permet pas d’exclure un blocage antérieur.

### Réactivité en combat
Le premier signal de combat déclenche immédiatement une relecture autorisée. En rafale, une dernière relecture à la fin de chaque fenêtre de 200 ms récupère les modifications intermédiaires. Le contrôle périodique reste actif et évite de répéter une lecture réussie dans les 1,2 s précédentes. Les fenêtres fermées se mettent à jour à l’ouverture. L’historique replié reste dans la réponse du MJ et ses cartes sont construites à la demande. Les jets et leurs animations gardent leur ordre.

Exécuter `node tests/horloge.mjs`. En session, enchaîner des attaques et vérifier le dernier état des jauges, les saisies après réouverture et l’absence de doublons dans l’historique. La présence reste active en arrière-plan pour éviter de déclarer absent un joueur qui consulte un autre onglet.

### Bibliothèque de personnages du MJ

Installer une seule fois `bibliotheque.sql` après `deploiement.sql`, avant de servir le nouveau client. Le script transactionnel contrôle les points d’intégration du moteur existant et s’arrête si leur version diffère. Les modèles de combat restent dans `combat_enemies`. Les anciens modèles de pions y sont importés avec une référence à leur image. Les scènes et les pions déjà dessinés restent intacts.

Depuis le tableau blanc actif, ouvrir 📖 puis **Placer au centre**. Déplacer le pion avec le pointeur. **Pions sur ce tableau** permet de modifier ou retirer un exemplaire. Pendant un combat, renseigner au minimum les PV maximum, le seuil d’attaque et les dégâts, puis choisir le camp. Le pion doit être hors du brouillard pour rejoindre publiquement le combat. Il garde ses PV et sa position puis suit la fin de combat habituelle. Le camp est un repère pour le MJ qui garde la main sur le ciblage. Supprimer une catégorie conserve ses fiches sans catégorie.

`tests/bibliotheque.mjs` utilise une campagne PostgreSQL locale avec un tableau actif sans brouillard, un combat ouvert et un joueur connecté. Les tests modifient ces données de test uniquement.

### Galerie de personnages

Les 40 portraits locaux de `assets/pnj/` sont utilisés à la fois sur les fiches et sur les pions. Après publication des ressources et installation de `bibliotheque.sql`, le propriétaire peut exécuter une fois le script privé `archetypes.sql` remis séparément. Garder ce fichier hors du site public, car il contient les statistiques initiales.

Le script initialise les campagnes existantes et les prochaines créations. Une nouvelle exécution conserve les fiches modifiées et rétablit les modèles d’origine supprimés. Les copies créées par le MJ restent indépendantes. Les modèles préexistants, même homonymes, sont conservés.

Le test PostgreSQL local `tests/archetypes.mjs` utilise le même contexte que le test de la bibliothèque et une fonction migrate qui lit le script privé par son nom.

## L’Art des Ménestrels

Le libellé Chanter conserve la clé leadership, le Charisme, le niveau permanent et les utilisations en cours. Les anciennes acquisitions restent enregistrées mais inactives. Les bonus d’équipement ne donnent aucun rang. Chaque palier de 50 à 80 % fait choisir deux branches différentes, puis les trois avancent automatiquement à 85, 90 et 95 %. Les Cordes suivent les dix paliers sans coût. Le module permet le rattrapage des choix.

Les PI reçus sont dépensés en premier et ne peuvent pas être redistribués. La consommation est manuelle, sans lien avec les dés. Le repos collectif efface les dons et restaure les réserves, même pour les absents. Seul le MJ autorise une représentation et valide son paiement. En session, les demandes de chants collectifs, de sommeil et de représentation figurent dans Approbations, rubrique Combat. Le MJ contrôle les durées dans Effets. Les dégâts sonores passent par la résolution magique.

Le fichier menestrels.sql.in est un gabarit de revue. Utiliser uniquement la migration complète remise au propriétaire, après profils43 et hors session. Les notes et le contenu du catalogue privé sont absents du gabarit. Les instruments utilisent les emplacements d’armes existants et sont exclus des attaques physiques. Les dix articles sont masqués initialement comme les autres nouveaux modèles. Aucun stock existant ne change.

### Cordes du destin et équipement

Après la migration Ménestrels, appliquer une seule fois `cordes.sql` avant la mise à jour du client. Le script modifie les dix modèles 239 à 248 sur place et remplace les anciennes combinaisons de bonus identiques dans les variantes, les stocks et les sacs. Il conserve les combinaisons personnalisées. En cas de version incompatible, la transaction est annulée.

En session, le MJ ouvre les Ménestrels depuis la fiche de l’aventurier. Le bouton − dépense un PI pour un jet complet à relancer manuellement. Dès 55 %, Donner transfère des PI personnels. Mélodie encourageante et Refrain de la destinée créent chacun un PI par bénéficiaire présent sur réussite, pour respectivement 1 et 2 PM. Chaque tentative est consommée même sur échec. Les dons et les tentatives sont réinitialisés au repos collectif. Les PI d’équipement ne sont remplis qu’à ce repos.

Les valeurs turquoise indiquent les contributions des objets portés. Survoler ou maintenir la valeur pour consulter les sources. Les bonus de caractéristique s’ajoutent aux compétences associées, sans modifier les seuils permanents. Les clés spell et heal modifient les sorts ordinaires, song et cure les chants. La commande MJ Déséquiper libère tous les emplacements de l’exemplaire et conserve le contenu du sac.

Validation sur une base PostgreSQL jetable avec quatre participants présents, jamais sur une campagne réelle. Exécuter tests/menestrels.mjs puis tests/cordes.mjs avec le même contexte de test. Le second scénario force temporairement deux résultats de dés pour contrôler les chants.
