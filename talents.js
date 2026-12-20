
// ==========================================
// DONJONS & COUILLONS
// CATALOGUE DES TALENTS
// Version 0.6
// ==========================================

window.TalentCatalog = (() => {

    function talent(
        threshold,
        name,
        description,
        family = null,
        frequency = null,
        pending = false
    ) {
        return {
            threshold,
            name,
            description,
            family,
            frequency,
            pending
        };
    }

    // ======================================
    // COMBAT ARME
    // ======================================

    const armedCombat = [

        talent(65, "Double touche",
            "Deux attaques avec une arme.",
            "multiple_attacks"),

        talent(70, "Habile bretteur",
            "+1 dégât sur une arme.",
            "weapon_mastery"),

        talent(75, "Triple touche",
            "Trois attaques avec une arme.",
            "multiple_attacks"),

        talent(75, "Coup puissant",
            "Multiplie par 2 les dégâts d'une seule touche.",
            "powerful_attack"),

        talent(80, "Maître d’arme",
            "+2 dégâts sur une arme.",
            "weapon_mastery"),

        talent(80, "Rotation",
            "Attaque tous les ennemis au contact."),

        talent(85, "Quadruple touche",
            "Quatre attaques avec une arme.",
            "multiple_attacks"),

        talent(85, "Coup surpuissant",
            "Multiplie par 3 les dégâts d'une seule touche.",
            "powerful_attack"),

        talent(88, "Virtuose du combat",
            "+3 dégâts sur une arme.",
            "weapon_mastery"),

        talent(88, "Expert des armes",
            "+2 dégâts sur toutes les armes.",
            null, null, true),

        talent(90, "Enchaînement",
            "Une seule attaque supplémentaire par action, dès la première réussite validée par le MJ. Hors Rotation et sans récursion."),

        talent(95, "Coup surhumain",
            "Multiplie par 4 les dégâts d'une seule touche.",
            "powerful_attack"),

        talent(95, "Légende armée",
            "Multiplie les dégâts par 2.")

    ];


    // ======================================
    // TIR A L'ARC
    // ======================================

    const archery = [

        talent(65, "Double tir",
            "Deux tirs à l'arc.",
            "multiple_shots"),

        talent(70, "Science de l’archerie",
            "+1 dégât sur une touche.",
            "bow_mastery"),

        talent(75, "Triple tir",
            "Trois tirs à l'arc.",
            "multiple_shots"),

        talent(75, "Double tir rapide",
            "Multiplie par 2 les dégâts d'une seule flèche.",
            "rapid_shot"),

        talent(80, "Fin tireur",
            "+2 dégâts sur une touche.",
            "bow_mastery"),

        talent(85, "Quadruple tir",
            "Quatre tirs à l'arc.",
            "multiple_shots"),

        talent(85, "Triple tir rapide",
            "Multiplie par 3 les dégâts d'une seule flèche.",
            "rapid_shot"),

        talent(88, "Maître archer",
            "+4 dégâts sur une touche.",
            "bow_mastery"),

        talent(90, "Pluie de flèches",
            "Une seule attaque supplémentaire par action, dès la première réussite validée par le MJ. Hors Rotation et sans récursion."),

        talent(95, "Tireur légendaire",
            "Multiplie par 2 les dégâts d'une touche.")

    ];


    // ======================================
    // ENDURANCE
    // Tous les talents sont cumulatifs
    // ======================================

    const endurance = [

        talent(65, "Vigueur",
            "+1 PV maximum."),

        talent(70, "Marathonien",
            "+4 cases de déplacement par tour."),

        talent(75, "Colosse",
            "+1 réduction de dégâts."),

        talent(80, "Athlète",
            "Permet de relancer un jet raté de Natation ou Courir."),

        talent(85, "Énergie vitale",
            "+1 PV maximum."),

        talent(88, "Infatigable",
            "+1 déplacement."),

        talent(90, "Golgoth",
            "+1 réduction de dégâts."),

        talent(95, "Corps de fer",
            "Ignore intégralement les dégâts d'une attaque.",
            null, "daily")

    ];


    // ======================================
    // ARTISANAT
    // ======================================

    const crafting = [

        talent(65, "Réparation",
            "Permet de réparer une arme ou une armure endommagée."),

        talent(70, "Science des armures",
            "+1 réduction de dégâts à une armure.",
            null, "daily"),

        talent(75, "Science des armes",
            "+1 dégât à une arme.",
            null, "daily"),

        talent(80, "Science pyrotechnique",
            "Permet de fabriquer des fumigènes et des feux d'artifice."),

        talent(85, "Science de l’explosion",
            "Permet de fabriquer des grenades et des pièges explosifs."),

        talent(88, "Expert des armures",
            "+2 réduction de dégâts à une armure.",
            null, "daily"),

        talent(90, "Expert des armes",
            "+2 dégâts à une arme."),

        talent(95, "Génie de la forge",
            "+1D6 dégâts à une arme ou +1D6 réduction de dégâts à une armure.",
            null, "weekly")

    ];


    // ======================================
    // ECOLES DE MAGIE
    // Chaque ecole progresse independamment
    // ======================================

    function magicSchool() {

        return [

            talent(65, "Dégâts 1D4",
                "Inflige 1D4 dégâts. Coût : 1 PM. Aucun jet de réussite.",
                "magic_damage"),

            talent(70, "Zone de cône",
                "Permet un sort affectant une zone conique.",
                null, null, true),

            talent(75, "Dégâts 1D6",
                "Inflige 1D6 dégâts. Coût : 1 PM. Aucun jet de réussite.",
                "magic_damage"),

            talent(80, "Explosion",
                "Permet un sort de zone autour de la cible.",
                null, null, true),

            talent(85, "Dégâts 1D8",
                "Inflige 1D8 dégâts. Coût : 1 PM. Aucun jet de réussite.",
                "magic_damage"),

            talent(88, "Dégâts 1D10",
                "Inflige 1D10 dégâts. Coût : 1 PM. Aucun jet de réussite.",
                "magic_damage"),

            talent(90, "Dégâts 1D12",
                "Inflige 1D12 dégâts. Coût : 1 PM. Aucun jet de réussite.",
                "magic_damage"),

            talent(90, "Colonnes",
                "Permet de manifester la magie sous forme de colonnes.",
                null, null, true),

            talent(95, "Dégâts 1D20",
                "Inflige 1D20 dégâts. Coût : 1 PM. Aucun jet de réussite.",
                "magic_damage")

        ];

    }


    // ======================================
    // SOINS MAGIQUES
    // ======================================

    const healingMagic = [

        talent(65, "Soins 1D4",
            "Restaure 1D4 PV. Coût : 1 PM. Aucun jet de réussite.",
            "magic_healing"),

        talent(70, "Soins en cône",
            "Permet de soigner dans une zone conique.",
            null, null, true),

        talent(75, "Soins 1D6",
            "Restaure 1D6 PV. Coût : 1 PM. Aucun jet de réussite.",
            "magic_healing"),

        talent(80, "Soins de zone",
            "Permet de soigner dans une zone autour de la cible.",
            null, null, true),

        talent(85, "Soins 1D8",
            "Restaure 1D8 PV. Coût : 1 PM. Aucun jet de réussite.",
            "magic_healing"),

        talent(88, "Soins 1D10",
            "Restaure 1D10 PV. Coût : 1 PM. Aucun jet de réussite.",
            "magic_healing"),

        talent(90, "Soins 1D12",
            "Restaure 1D12 PV. Coût : 1 PM.",
            "magic_healing", null, true),

        talent(90, "Colonnes de soins",
            "Permet de manifester des colonnes de soins.",
            null, null, true),

        talent(95, "Soins 1D20",
            "Restaure 1D20 PV. Coût : 1 PM. Aucun jet de réussite.",
            "magic_healing")

    ];


    // ======================================
    // ARTS MAGIQUES
    // ======================================

    const magicalArts = [

        talent(65, "Faire briller son arme",
            "Permet d'illuminer son arme."),

        talent(70, "Rappel d’arme",
            "Permet de rappeler son arme à soi."),

        talent(75, "Enflammer son arme",
            "Enveloppe son arme de flammes.",
            null, null, true),

        talent(80, "Arme ardente chauffée à blanc",
            "Permet de chauffer son arme à blanc.",
            null, null, true),

        talent(85, "Téléportation d’arme en main",
            "Permet de téléporter son arme directement dans sa main.",
            null, null, true),

        talent(88, "Arme divine",
            "Confère une nature divine à son arme.",
            null, null, true),

        talent(90, "Coup divin",
            "Permet de porter un coup imprégné de puissance divine.",
            null, null, true),

        talent(95, "Châtiment divin",
            "Déchaîne la puissance divine de son arme.",
            null, null, true)

    ];


    // ======================================
    // LEADER
    // ======================================

    const leadership = [

        talent(65, "Relever",
            "Soigne l'étourdissement d'un allié."),

        talent(70, "Encouragement",
            "+1 déplacement aux personnages joueurs adjacents."),

        talent(75, "Dynamique de groupe",
            "+5 % au jet d'un allié.",
            null, "daily"),

        talent(80, "Chef exemplaire",
            "Permet de relancer le jet d'un allié.",
            null, "daily"),

        talent(85, "Motivation",
            "+1 dégât aux personnages joueurs adjacents."),

        talent(88, "Loyauté",
            "Permet un échange de dégâts avec un personnage joueur adjacent."),

        talent(90, "Compagnie soudée",
            "+10 % au jet d'un allié.",
            null, "daily"),

        talent(95, "Leader charismatique",
            "Permet de relancer le jet d'un allié, 5 fois par jour.")

    ];


    // ======================================
    // ASSOCIATION COMPETENCES / TALENTS
    // ======================================

    const trees = {

        armed_combat: armedCombat,
        archery: archery,
        endurance: endurance,
        crafting: crafting,

        elemental_magic: magicSchool(),
        mental_magic: magicSchool(),
        summoning_magic: magicSchool(),
        necromancy: magicSchool(),

        healing_magic: healingMagic,
        magical_arts: magicalArts,
        leadership: leadership

    };


    // ======================================
    // CARACTERISTIQUES ET COMPETENCES
    // ======================================

    const attributes = [

        {
            key: "strength",
            name: "Force",
            icon: "⚔️",
            skills: [
                ["swimming", "Natation"],
                ["running", "Courir"],
                ["riding", "Équitation"],
                ["weightlifting", "Musculation"],
                ["armed_combat", "Combat armé"],
                ["unarmed_combat", "Combat mains nus"]
            ]
        },

        {
            key: "dexterity",
            name: "Dextérité",
            icon: "🏹",
            skills: [
                ["acrobatics", "Acrobaties"],
                ["lockpicking", "Crochetage"],
                ["pickpocketing", "Vol à la tire"],
                ["stealth", "Discrétion"],
                ["dodge", "Esquive"],
                ["archery", "Tir à l’arc"]
            ]
        },

        {
            key: "constitution",
            name: "Constitution",
            icon: "🛡️",
            skills: [
                ["endurance", "Endurance"],
                ["pain_resistance", "Résistance douleur"],
                ["poison_resistance", "Résistance poison"],
                ["stun_resistance", "Résistance étourdissement"],
                ["alcohol_resistance", "Résistance alcool"],
                ["temperature_resistance", "Résistance froid / chaleur"]
            ]
        },

        {
            key: "intelligence",
            name: "Intelligence",
            icon: "📚",
            skills: [
                ["perception", "Perception"],
                ["culture", "Culture"],
                ["mechanisms", "Mécanismes"],
                ["crafting", "Artisanat"],
                ["survival", "Survie"],
                ["tracking", "Nature"]
            ]
        },

        {
            key: "power",
            name: "Pouvoir",
            icon: "🔮",
            skills: [
                ["elemental_magic", "Magie élémentaire ♦"],
                ["mental_magic", "Magie mentale ♥"],
                ["summoning_magic", "Magie invocation ♠"],
                ["necromancy", "Nécromancie ♣"],
                ["healing_magic", "Soins magiques"],
                ["magical_arts", "Arts magiques"]
            ]
        },

        {
            key: "charisma",
            name: "Charisme",
            icon: "👑",
            skills: [
                ["diplomacy", "Diplomatie"],
                ["bluff", "Bluff"],
                ["charm", "Charmer"],
                ["intimidation", "Intimidation"],
                ["disguise", "Déguisement"],
                ["leadership", "Leader"]
            ]
        }

    ];


    // ======================================
    // IDENTIFIANTS UNIQUES DES TALENTS
    // ======================================

    Object.entries(trees).forEach(([skillKey, list]) => {

        list.forEach((item, index) => {

            item.id =
                skillKey + "_" +
                item.threshold + "_" +
                index;

            item.skillKey = skillKey;

        });

    });


    // ======================================
    // RECUPERATION DES TALENTS
    // ======================================

    function getTalents(
        skillKey,
        value,
        options = {}
    ) {

        const {
            showLocked = false,
            maxThreshold = 95
        } = options;

        const tree = trees[skillKey] || [];

        return tree
            .filter(item =>
                item.threshold <= maxThreshold
            )
            .map(item => {

                const unlocked =
                    value >= item.threshold;

                const replacement = unlocked && item.family

                    ? tree
                        .filter(other =>
                            other.family === item.family &&
                            other.threshold > item.threshold &&
                            other.threshold <= value
                        )
                        .sort((a, b) =>
                            b.threshold - a.threshold
                        )[0]

                    : null;

                return {

                    ...item,

                    unlocked,

                    replaced: Boolean(replacement),

                    replacedBy:
                        replacement?.name || null,

                    active:
                        unlocked && !replacement

                };

            })
            .filter(item =>
                showLocked || item.unlocked
            );

    }


    // ======================================
    // TALENTS ACTIFS D'UNE COMPETENCE
    // ======================================

    function getActiveTalents(skillKey, value) {

        return getTalents(skillKey, value)
            .filter(item => item.active);

    }


    // ======================================
    // BONUS D'ENDURANCE
    // ======================================

    function getEnduranceBonuses(value) {

        return {

            hp:
                (value >= 65 ? 1 : 0) +
                (value >= 85 ? 1 : 0),

            movement:
                (value >= 70 ? 1 : 0) +
                (value >= 88 ? 1 : 0),

            damageReduction:
                (value >= 75 ? 1 : 0) +
                (value >= 90 ? 1 : 0),

            athlete:
                value >= 80,

            ironBody:
                value >= 95

        };

    }


    // ======================================
    // APERCU DES PV ET PM A LA CREATION
    // ======================================

    function getVitalPreview(values) {

        const constitution =
            Number(values.constitution ?? 25);

        const power =
            Number(values.power ?? 25);

        const bonuses =
            getEnduranceBonuses(constitution);

        const hpBase =
            Math.floor(constitution / 10);

        const mpBase =
            Math.floor(power / 10);

        return {

            hpBase,
            hpBonus: bonuses.hp,

            hpMin: hpBase + 1 + bonuses.hp,
            hpMax: hpBase + 5 + bonuses.hp,

            mpBase,

            mpMin: mpBase + 1,
            mpMax: mpBase + 5,

            hpFormula:
                hpBase + " + 1D5" +
                (bonuses.hp > 0
                    ? " + " + bonuses.hp
                    : ""),

            mpFormula:
                mpBase + " + 1D5"

        };

    }


    // ======================================
    // TALENTS ACTIFS A LA CREATION
    // ======================================

    function getCreationTalents(values) {

        const result = [];

        attributes.forEach(attribute => {

            const value =
                Number(values[attribute.key] ?? 25);

            attribute.skills.forEach(([key, name]) => {

                getActiveTalents(key, value)
                    .forEach(item => {

                        result.push({

                            ...item,

                            skillName: name,

                            attributeName: attribute.name

                        });

                    });

            });

        });

        return result;

    }


    // ======================================
    // DESCRIPTION COMPLETE
    // ======================================

    function getDescription(item) {

        let description = item.description;

        if (item.frequency === "daily") {

            description += " 1 fois par jour.";

        }

        if (item.frequency === "weekly") {

            description += " 1 fois par semaine.";

        }

        return description;

    }


    // ======================================
    // INTERFACE PUBLIQUE DU CATALOGUE
    // ======================================

    return {

        attributes,
        trees,

        getTalents,
        getActiveTalents,
        getEnduranceBonuses,
        getVitalPreview,
        getCreationTalents,
        getDescription

    };

})();
