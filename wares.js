// Les prix, les modèles et les notes sont lus depuis la bibliothèque privée du MJ.
window.ItemArt=(()=>{
 const names=new Map([
   ["Dague", 0],
   ["Gantelet", 1],
   ["Dague de poing", 2],
   ["Gantelet clouté", 3],
   ["Masse légère", 4],
   ["Faucille", 5],
   ["Masse lourde", 6],
   ["Morgenstern", 7],
   ["Épieu", 8],
   ["Pique", 9],
   ["Lance", 10],
   ["Marteau léger", 11],
   ["Hachette", 12],
   ["Kukri", 13],
   ["Pic léger", 14],
   ["Matraque", 15],
   ["Épée courte", 16],
   ["Hache de bataille", 17],
   ["Fléau léger", 18],
   ["Épée longue", 19],
   ["Pic lourd", 20],
   ["Rapière", 21],
   ["Cimeterre", 22],
   ["Trident", 23],
   ["Marteau de guerre", 24],
   ["Fauchon", 25],
   ["Coutille", 26],
   ["Grande hache", 27],
   ["Massue", 28],
   ["Fléau lourd", 29],
   ["Espadon", 30],
   ["Guisarme", 31],
   ["Hallebarde", 32],
   ["Lance de cavalerie", 33],
   ["Faux de guerre", 34],
   ["Épée bâtarde", 35],
   ["Hache naine", 36],
   ["Lame elfique", 37],
   ["Arc court", 38],
   ["Arc long", 39],
   ["Arc court composite", 40],
   ["Arc long composite", 41],
   ["Arbalète légère", 42],
   ["Arbalète lourde", 43],
   ["Arbalète à répétition", 44],
   ["Armure matelassée", 45],
   ["Cuir", 46],
   ["Cuir clouté", 47],
   ["Chemise de mailles", 48],
   ["Armure de peau", 49],
   ["Armure d'écailles", 50],
   ["Cotte de mailles", 51],
   ["Cuirasse", 52],
   ["Armure à bandes", 53],
   ["Demi-plate", 54],
   ["Harnois", 55],
   ["Rondache", 56],
   ["Écu léger en bois", 57],
   ["Écu léger en acier", 58],
   ["Grand écu en bois", 59],
   ["Grand écu en acier", 60],
   ["Pavois", 61],
   ["Chevalière", 62],
   ["Bracelets de garde", 63],
   ["Anneau de protection", 64],
   ["Amulette sylvestre", 65],
   ["Cape de résistance", 66],
   ["Fiole de soins légers", 67],
   ["Fiole de soins modérés", 68],
   ["Fiole de soins importants", 69],
   ["Antitoxine", 70],
   ["Eau bénite", 71],
   ["Fumigène", 72],
   ["Feu grégeois", 73],
   ["Acide", 74],
   ["Sac à dos", 75],
   ["Tonnelet", 76],
   ["Clochette", 77],
   ["Palan", 78],
   ["Bouteille", 79],
   ["Chausse-trapes", 80],
   ["Étui à parchemins", 81],
   ["Chaîne", 82],
   ["Coffre", 83],
   ["Pied-de-biche", 84],
   ["Filet de pêche", 85],
   ["Briquet à silex", 86],
   ["Grappin", 87],
   ["Sablier", 88],
   ["Encre", 89],
   ["Lanterne sourde", 90],
   ["Cadenas simple", 91],
   ["Corde de chanvre", 92],
   ["Corde de soie", 93],
   ["Tente", 94],
   ["Gourde", 95],
   ["Rations de voyage", 96],
   ["Outils de voleur", 97],
   ["Longue-vue", 98],
   ["Horloge à eau", 99],
   ["Sac sans fond", 100],
   ["Bottes de célérité", 101],
   ["Bois du premier printemps", 118],
   ["Bandes du soleil levant", 119],
   ["Pas de minuit", 120],
   ["Serre de HautFort", 121],
   ["Rugissement du roi", 122],
   ["Orrerie du veilleur", 123],
   ["Cervelière de fer", 124],
   ["Bottes de marche", 125],
   ["Croissant des marées", 126],
   ["Arc du brasier", 127],
   ["Aube du dernier jour", 128],
   ["Croc de la veuve", 129],
   ["Capuche du pisteur", 130],
   ["Chaussons du rêve", 131],
   ["Écorce des anciens", 132],
   ["Plastron des séraphins", 133],
   ["Nœud de cuivre", 134],
   ["Crâne du fossoyeur", 135],
   ["Feuille de bronze", 136],
   ["Perle de brume", 137],
   ["Croc du loup", 138],
   ["Grenat de la garde", 139],
   ["Vipère de jade", 140],
   ["Sceau du guet", 141],
   ["Lune pâle", 142],
   ["Ambre tisseuse", 143],
   ["Rune du vide", 144],
   ["Givre bleu", 145],
   ["Œil du wyrm", 146],
   ["Cendres du phénix", 147],
   ["Orage captif", 148],
   ["Étoile du zénith", 149],
   ["Poisson de saule", 150],
   ["Plume d'os", 151],
   ["Rose des vents", 152],
   ["Gland d'argent", 153],
   ["Ours de fer", 154],
   ["Lame du passeur", 155],
   ["Soleil de grenat", 156],
   ["Crapaud des mares", 157],
   ["Lune en exil", 158],
   ["Prisme d'Aquir", 159],
   ["Sablier oublié", 160],
   ["Corbeau muet", 161],
   ["Cœur de braise", 162],
   ["Lyre des astres", 163],
   ["Dragon de l'aube", 164],
   ["Étoile du sanctuaire", 165],
   ["Onyx du guetteur", 194],
   ["Couronne déchue", 195],
   ["Corail des abysses", 196],
   ["Soleil du cénobite", 197],
   ["Cuir souple", 166],
   ["Armure elfique", 167],
   ["Armure de plates", 168],
   ["Voile des ombres", 169],
   ["Bronze du colosse", 170],
   ["Robe des courants", 171],
   ["Carapace du Titan", 172],
   ["Écailles du brasier", 173],
   ["Bouclier du duelliste", 174],
   ["Écu d'ivoire", 175],
   ["Cercle du loup", 176],
   ["Ronces de fer", 177],
   ["Lune du rempart", 178],
   ["Rempart du dragon", 179],
   ["Égide divine", 180],
   ["Mur de basalte", 181],
   ["Coiffe du novice", 182],
   ["Nasal du guet", 183],
   ["Heaume du faucon", 184],
   ["Diadème des songes", 185],
   ["Ramure des profondeurs", 186],
   ["Cornes des immortels", 187],
   ["Sandales du pèlerin", 188],
   ["Fourrures du nord", 189],
   ["Solerets du barrage", 190],
   ["Bottes de la traque", 191],
   ["Ailes du messager", 192],
   ["Marche céleste", 193],
   ["Épée courte +1", 198],
   ["Arc long +2", 199],
   ["Hache de bataille +3", 200],
   ["Croissant des marées +4", 201],
   ["Aube du dernier jour +5", 202],
   ["Cuir +1", 203],
   ["Armure elfique +2", 204],
   ["Armure de plates +3", 205],
   ["Rondache +1", 206],
   ["Écu d'ivoire +2", 207]
 ]);
 const starting=new Map([
   ['sword_short',16],['sword_long',19],['scimitar',22],['sword_bastard',35],
   ['greatsword',30],['halberd',32],['armor_chainmail',51],['shield_buckler',56],['shield_pavise',61],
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
 for(const [name,tile] of [["Hache d'arme",17],['Armure de cuir',46],['Écu',58],['Arc',38],['Estoc',21]])names.set(name,tile);
 function thumbnail(item,tile){
   const key=item.relic?.tile??tile??starting.get(item.catalog_id||item.id)??names.get(item.name?.replaceAll('’',"'"));
   if(!Number.isInteger(key)||key<0||key>207)return null;
   const art=document.createElement('img');
   art.className='ware-art';
   art.alt='';
   art.loading='lazy';
   art.decoding='async';
   art.src='assets/gear/'+key+'.webp';
   art.title=[item.name,item.damage_formula,item.damage_reduction?'RD '+item.damage_reduction:'',
     item.dodge_bonus?'Esquive +'+item.dodge_bonus+' %':'',item.description].filter(Boolean).join(' · ');
   return art;
 }
 return thumbnail;
})();

window.GmPower=async function(cid,kind){
 async function request(extra={}){
   const {data,error}=await db.rpc('gm_balance',{cid,kind,...extra});
   if(error)throw error;
   return data;
 }
 const result=await request(), scores=kind==='gear'?result.scores:result;
 const key=i=>kind==='npc'?i.id:String(i.tile??i.localId??i.spec.name);
 const value=i=>scores[key(i)]??1;
 function gauge(i){
   const label=document.createElement('label'), meter=document.createElement('meter'), input=document.createElement('input');
   label.className='gm-grade';
   input.type='number'; input.required=true;
   meter.min=input.min=1; meter.max=input.max=20;
   meter.value=input.value=value(i);
   label.append('Puissance ',meter,input,' / 20');
   input.onchange=async()=>{
     if(!input.reportValidity())return;
     input.disabled=true;
     try{
       const saved=await request({ref_key:key(i),score:input.valueAsNumber});
       scores[key(i)]=meter.value=saved;
       label.title='Enregistré';
     }catch(e){input.value=value(i);alert(e.message);}
     finally{input.disabled=false;}
   };
   return label;
 }
 function controls(host,draw){
   const order=document.createElement('select'), filter=document.createElement('select');
   filter.add(new Option('Toutes puissances',''));
   for(let p=1;p<=20;p++)filter.add(new Option(p+' / 20',p));
   order.add(new Option('Ordre initial',0));
   order.add(new Option('Puissance croissante',1));
   order.add(new Option('Puissance décroissante',-1));
   filter.onchange=order.onchange=draw;
   host.append(filter,order);
   return items=>items.filter(i=>!filter.value||value(i)===+filter.value)
     .sort((a,b)=>+order.value*(value(a)-value(b)));
 }
 return {items:result.items,gauge,controls};
};
