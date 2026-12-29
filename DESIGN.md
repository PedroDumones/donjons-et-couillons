# Charte de Donjons & Couillons

La référence est harmonie.css, chargée après les modules. Les modules conservent leurs illustrations, leur géométrie et les couleurs des personnages et écoles.

- Fond #211B16, panneau #30241B, commande #392D21, bronze #80613B, or #DFC18A pour les titres, texte #E3D1A7. Utiliser les variables du socle.
- PV et dégâts #B65349, PM #618DC5, inspiration #C39AEF, équipement #7ED9CF, réussite #83CF9B, alerte #E9AC69. Sur fond sombre, préférer --perte pour le texte des dégâts. Associer un libellé ou signe à la couleur. Conserver les marques privées et l'or du MJ.
- Titres dans la police historique, texte de lecture Georgia, corps 16 px, légendes 13 px. Chiffres tabulaires, jauges avec valeur lisible, bonus distincts via .gear-delta et détail accessible.
- Pas de 8 px, demi-pas de 4 px. .ui-card et .ui-header pour les surfaces, rayon 6 px, une bordure bronze. Garder les portraits proportionnés et réutiliser les illustrations locales.
- Boutons natifs .ui-primary, .ui-secondary, .ui-quiet, .ui-danger, .ui-confirm. Pour une commande .ui-icon, fournir title et aria-label, icône de la collection existante, cible de 32 px ou 40 px au toucher. Utiliser disabled, aria-pressed et aria-busy selon le cas. Réserver la largeur du libellé le plus long avec --largeur-action lors d'un changement de texte.
- Formulaires avec label, message associé et aria-invalid en cas d'erreur. Préférer details et summary aux panneaux simulés. Ne jamais retirer le focus clavier.
- En partie, conserver le plateau prioritaire, le bandeau compact et les menus de pion dans la fenêtre. Réutiliser les fenêtres mobiles existantes, leurs commandes, leur mémoire de position et les niveaux --z-combat, --z-fenetre et --z-pion. Ne pas déplacer les fenêtres via CSS ni ajouter de synchronisation pour le style.
- Vérifier les deux rôles, le clavier et le tactile de 390 à 1920 px, avec mouvements réduits. Éviter les effets animés permanents et préserver les animations de dés.
