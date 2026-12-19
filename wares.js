// Nom | vente | reprise | niveau | effet | usage. Prix entiers en PO.
window.Wares=(()=>{
 const goods=[];
 function add(firstTile,group,category,icon,lines){
   for(const line of lines.trim().split('\n')){
     const [name,p,r,l,e,description]=line.split('|');
     const weapon=category==='weapon', shield=category==='shield';
     goods.push({tile:firstTile++,group,icon,price:+p,back:+r,level:+l,stock:+l===1?null:6-l,
       spec:{category,name,description,hands:weapon?+e[0]:shield?1:0,is_bow:weapon&&group==='Distance',
         damage_formula:weapon?e.slice(1):null,healing_formula:category==='potion'&&e?e:null,
         damage_reduction:shield||category==='armor'?+e:0,dodge_bonus:category==='accessory'?+e:0}});
   }
 }
 add(0,'Mêlée','weapon','⚔️',`
Dague|2|1|1|11D4|Lame courte à glisser dans une botte.
Gantelet|2|1|1|11D3|Poing de cuir cerclé de fer.
Dague de poing|2|1|2|11D4|Poignée transversale pour frapper d’estoc.
Gantelet clouté|5|2|2|11D4|Plaques garnies de pointes.
Masse légère|5|2|1|11D6|Tête à ailettes sur manche court.
Faucille|6|2|1|11D6|Lame courbe de moissonneur.
Masse lourde|12|5|2|11D8|Masse de garde aux arêtes épaisses.
Morgenstern|8|3|2|11D8|Boule hérissée de fer.
Épieu|1|1|1|11D6|Hampe courte durcie au feu.
Pique|5|2|2|21D8|Longue hampe ferrée.
Lance|2|1|1|21D8|Fer en feuille de saule.
Marteau léger|1|1|1|11D4|Martelet de milicien.
Hachette|6|3|1|11D6|Compagne des bûcherons.
Kukri|8|4|3|11D4|Lame recourbée vers l’avant.
Pic léger|4|2|2|11D4|Bec d’acier effilé.
Matraque|1|1|1|11D6|Gourdin gainé de cuir.
Épée courte|10|4|2|11D6|Épée droite de fantassin.
Hache de bataille|10|5|2|11D8|Large tranchant en croissant.
Fléau léger|8|3|2|11D8|Chaîne courte et poids de fer.
Épée longue|15|7|2|11D8|Lame à double tranchant.
Pic lourd|8|4|3|11D6|Bec renforcé d’un contrepoids.
Rapière|20|9|3|11D6|Garde en corbeille ouvragée.
Cimeterre|15|6|3|11D6|Sabre courbe des cavaliers.
Trident|15|7|3|11D8|Trois pointes d’acier bleui.
Marteau de guerre|12|6|2|11D8|Tête massive à panne carrée.
Fauchon|75|34|4|22D4|Sabre lourd au fil courbe.
Coutille|8|3|3|21D10|Lame de taille sur une perche.
Grande hache|20|9|3|21D12|Fer large à deux mains.
Massue|5|2|1|21D10|Branche noueuse cerclée de bronze.
Fléau lourd|15|6|3|21D10|Long manche à chaîne.
Espadon|50|22|4|22D6|Grande lame à garde cruciforme.
Guisarme|9|4|3|22D4|Crochet de guerre.
Hallebarde|10|5|3|21D10|Fer de hache coiffé d’une pointe.
Lance de cavalerie|10|4|3|21D8|Hampe de tournoi.
Faux de guerre|18|8|3|22D4|Lame montée sur un long manche.
Épée bâtarde|35|16|4|21D10|Poignée allongée pour deux mains.
Hache naine|30|14|4|21D10|Acier gravé de runes.
Lame elfique|80|36|5|21D10|Épée courbe au fil argenté.`);
 add(38,'Distance','weapon','🏹',`
Arc court|30|14|2|21D6|Arc de chasse en if.
Arc long|75|35|3|21D8|Arc de guerre des archers de rempart.
Arc court composite|75|30|4|21D6+1|Bois, tendons et corne.
Arc long composite|100|45|4|21D8+1|Branches renforcées.
Arbalète légère|35|15|3|21D8|Arbrier court et étrier.
Arbalète lourde|50|22|4|21D10|Mécanisme à treuil.
Arbalète à répétition|400|180|5|21D10+1|Chargeur de précision.`);
 add(45,'Protections','armor','🛡️',`
Armure matelassée|5|2|1|1|Couches de lin piqué.
Cuir|10|4|1|1|Cuir bouilli souple.
Cuir clouté|25|12|2|2|Renforts métalliques rivetés.
Chemise de mailles|100|45|3|3|Anneaux finement entrelacés.
Armure de peau|15|6|2|2|Peaux tannées superposées.
Armure d’écailles|50|22|3|3|Écailles de bronze.
Cotte de mailles|150|70|3|4|Long haubert à manches.
Cuirasse|200|90|4|4|Plastron d’acier poli.
Armure à bandes|250|110|4|5|Lames de métal articulées.
Demi-plate|600|280|4|6|Acier et mailles.
Harnois|1500|700|5|7|Armure complète de chevalier.`);
 add(56,'Protections','shield','🛡️',`
Rondache|5|2|1|1|Petit disque au poignet.
Écu léger en bois|3|1|1|1|Planches de tilleul.
Écu léger en acier|9|4|2|1|Acier martelé.
Grand écu en bois|7|3|2|2|Bois doublé de cuir.
Grand écu en acier|20|9|3|2|Écu de garde.
Pavois|30|12|4|3|Bouclier de siège.`);
 add(62,'Bijoux','accessory','💍',`
Chevalière|5|2|2|0|Pour sceller une lettre.
Bracelets de garde|1000|400|4|1|Gravés de signes protecteurs.
Anneau de protection|2000|900|5|2|Anneau serti d’un œil de chat.
Amulette sylvestre|2000|850|5|2|Bois fossile poli.
Cape de résistance|1000|450|4|1|Cape brodée de fil d’or.`);
 add(67,'Consommables','potion','⚗️',`
Fiole de soins légers|50|20|2|1D8+1|Baume de campagne.
Fiole de soins modérés|300|125|3|2D8+3|Décoction des hospices.
Fiole de soins importants|750|340|4|3D8+5|Élixir des chirurgiens royaux.
Antitoxine|50|18|2||Contre les poisons, à interpréter avec le MJ.
Eau bénite|25|10|2||Pour un rite de purification.
Fumigène|20|8|3||Produit une fumée épaisse, arbitrage du MJ.
Feu grégeois|20|9|3||Fiole inflammable, arbitrage du MJ.
Acide|10|4|3||Liquide corrosif, arbitrage du MJ.`);
 add(75,'Aventure','misc','🎒',`
Sac à dos|2|1|1||Besace de marche.
Tonnelet|2|1|1||Réserve pour le voyage.
Clochette|1|1|1||Pour donner l’alerte.
Palan|5|2|2||Poulies de levage.
Bouteille|2|1|1||Verre épais et bouchon.
Chausse-trapes|1|1|2||Pointes pour gêner un poursuivant.
Étui à parchemins|1|1|1||Cylindre étanche.
Chaîne|30|12|3||Trois mètres de maillons.
Coffre|2|1|1||Rangement en bois.
Pied-de-biche|2|1|1||Levier de fer.
Filet de pêche|4|2|1||Pour les bivouacs au bord de l’eau.
Briquet à silex|1|1|1||Pour allumer un feu.
Grappin|1|1|1||Crochet à trois branches.
Sablier|25|10|3||Pour mesurer le temps.
Encre|8|3|2||Noir de fumée.
Lanterne sourde|7|3|2||Volets rabattables.
Cadenas simple|20|9|2||Fourni avec sa clé.
Corde de chanvre|1|1|1||Quinze mètres de corde.
Corde de soie|10|4|3||Quinze mètres de soie tressée.
Tente|10|4|2||Abri de toile.
Gourde|1|1|1||Eau pour la route.
Rations de voyage|1|1|1||Deux jours de vivres.
Outils de voleur|30|13|3||Crochets et petits leviers.`);
 add(98,'Prestige','misc','🏆',`
Longue-vue|1000|400|4||Lentilles taillées à la main.
Horloge à eau|1000|420|5||Clepsydre de palais.
Sac sans fond|2500|1100|5||Curiosité magique, capacité arbitrée par le MJ.
Bottes de célérité|12000|5300|5||Relique de messager, effet narratif uniquement.`);
 return goods;
})();

// Les tuiles 0–101 sont communes aux boutiques et aux fiches.
// La quatrième planche complète le catalogue de création (4 × 4).
window.ItemArt=(()=>{
 const names=new Map(window.Wares.map(w=>[w.spec.name,w.tile]));
 const icons=new Map(window.Wares.map(w=>[w.tile,w.icon]));
 const starting=new Map([
   ['dagger_short',102],['dagger_telandil',103],['sword_two_handed',104],
   ['axe_short',105],['armor_besantine',106],['armor_layered',107],['shield_large',108],
   ['potion_energy',109],['potion_revigorating',110],['potion_vigor',111],
   ['potion_health',112],['potion_rejuvenation',113],['potion_miraculous',114],
   ['potion_divine',115],['potion_minor_healing',116],['potion_major_healing',117],
   ['axe_battle',17],['armor_leather',46],['armor_plate',55],['shield_heater',58]
 ]);
 const aliases=['Dague courte','Dague en acier de Télandil','Épée à deux mains',"Hache d'arme courte",
   'Besantine','Armure feuilletée','Grand bouclier','Énergie','Revigorante','Vigueur',
   'Santé','Rajeunissement','Miraculeuse','Divine','Soins mineurs','Soins majeurs'];
 aliases.forEach((name,index)=>names.set(name,102+index));
 for(const [name,tile] of [["Hache d'arme",17],['Armure de cuir',46],['Armure de plates',55],['Écu',58],['Arc',38],['Estoc',21]])names.set(name,tile);
 function thumbnail(item,tile,icon){
   const key=icons.has(tile)?tile:starting.get(item.catalog_id||item.id)??names.get(item.name?.replaceAll('’',"'"))
     ??(item.subcategory==='bow'||item.is_bow?38:undefined);
   if(key===undefined || (icon && icon!==icons.get(key)))return null;
   const extra=key>=102, sheet=extra?4:1+Math.floor(key/36);
   const index=extra?key-102:key%36, cols=extra?4:6, rows=sheet===3?5:cols;
   const art=document.createElement('span');
   art.className='ware-art';
   art.setAttribute('aria-hidden','true');
   art.style.backgroundImage='url("assets/wares-'+sheet+'.webp")';
   art.style.backgroundSize=cols*100+'% '+rows*100+'%';
   art.style.backgroundPosition=(index%cols)*100/(cols-1)+'% '+Math.floor(index/cols)*100/(rows-1)+'%';
   return art;
 }
 return thumbnail;
})();
