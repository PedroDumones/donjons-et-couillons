# Révélation des pages

Installer encyclopedia.sql une seule fois après validation, avant d’activer le nouveau client. Vérifier la publication Supabase Realtime de public.book_editions. Ne pas publier book_pages ni book_notices. Les anciennes pages restent révélées. Le MJ crée en privé par défaut, le joueur publie directement.

L’œil change la visibilité sans toucher au texte, à la révision ou à la demande de suppression. Les cases cochées restent sélectionnées entre deux recherches. Les commandes de catégorie portent sur toute la catégorie après confirmation. Le MJ retrouve les demandes, même masquées, dans Approbations. Les décisions envoyées aux joueurs ne citent plus le titre.

Le serveur filtre le sommaire et les accès par identifiant avant toute lecture d’image ou écriture. La recherche porte sur le sommaire reçu. Le texte des pages ne contient aucun lien interne généré. Les signaux Realtime sont distincts pour le MJ et les joueurs. Une page qui disparaît du sommaire est retirée du cache d’images et de la feuille ouverte, y compris si une saisie était en cours. Prévenir les contributeurs avant masquage. Les copies déjà effectuées par les joueurs ne sont pas révocables.

Exécuter tests/encyclopedia.mjs uniquement sur les fixtures locales avant installation de cette migration. En recette, ouvrir le livre avec deux comptes, révéler puis masquer une page illustrée, contrôler la recherche et les réponses réseau, puis vérifier une décision de suppression après masquage.
