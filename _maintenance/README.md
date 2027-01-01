# Sauvegarder Donjons & Couillons

**Rien ne s’active à l’installation.** Utiliser un ordinateur Linux personnel, chiffré et à jour. La copie lit le projet indiqué. La restauration écrit uniquement sur un Supabase local vierge. Commencer avec un projet de test et des données fictives. Attendre l’accord du propriétaire avant toute lecture de production.

## 1. Préparer une seule fois

Extraire le kit dans le dossier personnel, sous `dc-outils`. Le dossier doit contenir `_maintenance/coffre.py`. Ne jamais mettre de sauvegarde ou de clé dans le dossier du site, Git, Pages, une conversation ou un disque partagé.

Sur Debian 13 avec PostgreSQL 17, ouvrir le Terminal et copier ces lignes. Vérifier la version majeure dans Supabase avant de choisir le client PostgreSQL. Il faut Python 3.11 ou plus récent.

```sh
sudo apt install python3 postgresql-client-17 age
cd ~/dc-outils
umask 077
age-keygen -o "$HOME/cle-dc.agekey"
age-keygen -y "$HOME/cle-dc.agekey"
```

La dernière ligne affiche une clé **publique** commençant par age1. Garder deux copies de la clé **privée** cle-dc.agekey sur supports chiffrés séparés, hors ligne après vérification. Sa perte rend les archives irrécupérables. Ne pas régénérer la clé à chaque copie.

Dans Supabase, relever la référence du projet et dans Connect, le nom d’hôte direct ou du pooler de session, port 5432. Copier uniquement l’hôte, sans identifiant ni port. Préparer le mot de passe de base et une clé serveur secrète du même projet (API Keys, sb_secret_ ou service_role). Ne jamais les mettre dans une commande. Exécuter depuis dc-outils :

```sh
python3 -B _maintenance/coffre.py init
```

Répondre aux questions. La saisie des secrets est invisible. Le fichier privé ~/dc-coffre/dc-source.json contient ces deux secrets **en clair** et la clé publique. Réserver ce compte système à la sauvegarde, protéger le disque et exclure ce dossier de la synchronisation cloud. La clé serveur est très privilégiée. En cas de fuite, révoquer les accès et renouveler les secrets. Le script impose TLS avec vérification du serveur. Si nécessaire, faire ajouter le champ JSON ca avec le chemin absolu du certificat racine fourni par Supabase. Ne pas désactiver la vérification.

## 2. Faire une copie puis la vérifier

Choisir une période sans joueurs connectés, achats, mises à jour ou changements de compte. Prévoir de la place pour les fichiers temporaires en clair, la base et l’archive chiffrée. En cas d’arrêt brutal, contrôler les dossiers temporaires privés avant de libérer de l’espace.

```sh
cd ~/dc-outils
python3 -B _maintenance/coffre.py copier
```

Attendre « OK ». Copier le fichier dc-…Z.age indiqué vers un second disque déconnecté après copie. Sur le poste de contrôle, remplacer le nom entre guillemets par celui de l’archive réelle et adapter le chemin de la clé privée (fichier personnel, droits 600).

```sh
cd ~/dc-outils
ARCHIVE="$HOME/dc-coffre/dc-AAAAMMJJ-HHMMSSZ.age"
CLE="$HOME/cle-dc.agekey"
python3 -B _maintenance/coffre.py verifier --archive "$ARCHIVE" --identite "$CLE"
```

Vérifier le nombre de comptes et de fichiers affiché. Le contrôle déchiffre et compare les empreintes SHA-256. Il ne garantit pas que le jeu redémarre. Restaurer uniquement ses propres archives de confiance, car elles contiennent du SQL exécutable. Si une étape échoue, garder la dernière bonne copie, contrôler les versions, les droits et l’espace libre puis recommencer au calme.

## 3. Répéter une restauration sur une autre instance

Utiliser une machine isolée et chiffrée, sans accès entrant, sans redirection de ports, tunnel, courriels sortants ni intégration de production. Installer Docker et la [CLI Supabase](https://supabase.com/docs/guides/local-development/cli/getting-started). Dans le même terminal avec ARCHIVE et CLE définis, utiliser un nouveau dossier vide hors du dépôt. Ne jamais utiliser link, db push ou reset.

```sh
mkdir ~/dc-essai && cd ~/dc-essai && supabase init && supabase start
```

En cas d’erreur arrêter ici. Vérifier que le projet lancé est bien celui de l’essai sur 127.0.0.1, base 54322 et API 54321. Il faut une installation vierge avec mêmes versions majeures PostgreSQL, extensions, rôles et schémas Supabase compatibles. Préparer le mot de passe local et la clé serveur **locale** affichés au démarrage. Aucun accès source n’est requis.

```sh
python3 -B ~/dc-outils/_maintenance/coffre.py restaurer-local --archive "$ARCHIVE" --identite "$CLE"
```

Confirmer avec LOCAL. Le programme refuse une cible contenant déjà les données du jeu, des utilisateurs ou des buckets. Il charge comptes et jeu dans une transaction puis les fichiers via Storage et les règles associées. Ces dernières étapes sont séparées. Après une erreur, isoler la cible incomplète et repartir sur une autre instance vierge.

- [ ] Attendre OK, vérifier les comptages par table et les fichiers relus par le programme. Si des propriétaires Storage diffèrent, suspendre toute réouverture et réattribuer les fichiers concernés via les comptes autorisés. La clé serveur peut modifier la propriété.
- [ ] Avec une copie du jeu configurée exclusivement en local, tester une connexion MJ et joueur, un personnage, ses objets, ses notes, un portrait privé et une page masquée. Vérifier les refus d’accès depuis un deuxième compte.
- [ ] Vérifier les rôles propriétaires des fonctions privilégiées, politiques RLS, abonnements et permissions. Les objets sont restaurés sans réimposer les anciens propriétaires SQL. Tester une reconnexion et le second facteur.
- [ ] Arrêter avec `supabase stop` depuis dc-essai. Les volumes locaux restent sensibles. Garder la machine isolée, puis détruire la machine d’essai selon la procédure du propriétaire. Aucune bascule vers la production n’est prévue.

## 4. Automatisation proposée, non installée

Utiliser un PC allumé à 03 h 15, avec cron et flock, sans CI publique. Après un essai manuel réussi et autorisation, ajouter via `crontab -e` cette ligne sur le compte privé déjà initialisé. Le verrou évite deux tâches planifiées simultanées. Ne pas lancer de copie manuelle en parallèle.

```cron
15 3 * * * umask 077; /usr/bin/flock -n "$HOME/dc-coffre/tache.lock" /usr/bin/python3 -B "$HOME/dc-outils/_maintenance/coffre.py" copier >> "$HOME/dc-coffre/suivi.log" 2>&1
```

Contrôler chaque matin la date du nouveau fichier et la dernière ligne du journal. Retirer la ligne cron pour arrêter. Pas d’alerte automatique. Conserver les 7 derniers jours réussis, puis une copie par semaine pour les 4 semaines complètes précédant cette période. Garder les anciennes en cas de trou. Vérifier sur le second disque avant toute suppression manuelle. Répéter la restauration chaque mois et après une migration importante.

Prévoir au moins 11 archives par support, plus l’espace de travail. Une copie quotidienne peut perdre jusqu’à 24 h de changements, davantage si elle échoue. Logiciels gratuits, mais chaque copie relit toute la base et tous les fichiers. Multiplier le volume téléchargé par 30 et comparer au quota de trafic disponible dans Usage avant activation. Espacer si nécessaire. Aucun abonnement supplémentaire requis par le script.

## Couverture et limites

- Jeu : schémas public et dc_*, données, séquences, fonctions, droits, RLS et déclencheurs. En complément, déclencheurs applicatifs sur auth.users et Storage, politiques sur storage.objects, storage.buckets et realtime.messages, tables publiques de supabase_realtime. [Inventaire historique](MIGRATIONS.md).
- Auth : users, identities et mfa_factors, dont empreintes de mots de passe. Pas de sessions ni de jetons de renouvellement. Reconfigurer fournisseurs, clés de chiffrement, MFA si nécessaire, redirections, SMTP, secrets, fonctions externes et paramètres d’hébergement séparément. Conserver leurs réglages dans un coffre privé. Ce kit ne clone pas l’infrastructure Supabase.
- Storage : inventaire, contenu binaire, paramètres principaux des buckets et métadonnées utilisateur. Les versions et dates techniques peuvent changer. Le plus gros fichier doit tenir en mémoire et respecter les limites locales d’envoi.
- Le jeu utilise un instantané PostgreSQL. Les comptes et fichiers sont lus séparément. Les contrôles avant/après ne détectent pas toutes les modifications à effectif constant. Éviter les écritures pendant la copie.
- Test technique reproductible sans projet distant : installer aussi postgresql-17, puis depuis dc-outils lancer comme utilisateur ordinaire `PATH="/usr/lib/postgresql/17/bin:$PATH" python3 -B _maintenance/test_local.py`. Deux bases jetables, comptes fictifs et API Storage simulée. Ne remplace pas un essai complet avec Auth et Storage réels.
