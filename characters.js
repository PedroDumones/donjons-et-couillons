// ==========================================
// DONJONS & COUILLONS
// CREATION DES PERSONNAGES
// Création et confirmation finale
// ==========================================

window.CharacterCreator = {

    // Noms publics des localités du catalogue initial 02500, sans données de l’Atlas.
    towns: {
        "Caledor": [
                "HautFort",
                "Bravefort",
                "Babyl",
                "Mortevigne",
                "Gregos",
                "Noirtour",
                "Valengarde",
                "Tribe",
                "Florys",
                "Foletdouve"
        ],
        "Eriador": [
                "Port-Jamais",
                "Aquir",
                "Strongwood",
                "Norwik",
                "Duyon",
                "Mirgly",
                "Wilboa",
                "Ombreval",
                "Passe-Loin"
        ],
        "Îles Diamants": [
                "Folroc",
                "Casteldor",
                "Aprechamp",
                "Malaroche",
                "Noblecombe",
                "Valréal",
                "Braveport"
        ],
        "Telandil": [
                "Myrandil",
                "Doulour",
                "Vald’huile",
                "Ankdar",
                "Izdril",
                "Constantil",
                "Riveclaire",
                "Ethrandel",
                "Linduil",
                "Terot",
                "Eridril",
                "Byzantel",
                "Valary",
                "Ashtare",
                "Hameau des Insurgés"
        ]
},
    themes: {
        "Abadar": "Commerce, loi, richesse et villes",
        "Asmodéus": "Contrats, esclavagisme, orgueil et tyrannie",
        "Calistria": "Luxure, tromperie et vengeance",
        "Cayden Cailéan": "Bière, bravoure, liberté et vin",
        "Desna": "Chance, étoiles, rêves et voyageurs",
        "Érastil": "Agriculture, chasse, commerce et famille",
        "Foi Verte": "Air, bêtes, eau, feu et terre",
        "Gorum": "Armes, bataille et force",
        "Gozreh": "Climat, mer, nature et vent",
        "Iomédae": "Courage, commandement, justice et honneur",
        "Irori": "Connaissance, histoire et perfection de soi",
        "Lamashtu": "Fertilité, folie, cauchemars et monstres",
        "Néthys": "Magie",
        "Norgorber": "Avarice, meurtre, poison et secrets",
        "Pharasma": "Destin, mort, naissance et prophétie",
        "Rovagug": "Colère, désastres et destruction",
        "Sarenraé": "Guérison, honnêteté, rédemption et soleil",
        "Shélyn": "Amour, art, beauté et musique",
        "Torag": "Forge, protection et stratégie",
        "Urgathoa": "Gloutonnerie, maladie et mort-vivance",
        "Zon-Kuthon": "Douleur, envie, perte et ténèbres"
},
    menu(select,values,previous){
        if(previous && !values.includes(previous))values.push(previous);
        for(const value of values)select.add(new Option(value||'—',value));
        select.value=previous||'';
    },
    draftText(client,character,form,status){
        let timer,queue=Promise.resolve(),saved=JSON.stringify(Object.fromEntries(new FormData(form)));
        const flush=()=>{
            clearTimeout(timer);
            const fields=Object.fromEntries(new FormData(form));
            const raw=JSON.stringify(fields);
            queue=queue.then(async()=>{
                if(raw===saved)return true;
                try{
                    const {error}=await client.rpc('save_creation_text',{p_character_id:character.id,p_data:fields});
                    if(error)throw error;
                }catch(error){this.showError(status,error);return false;}
                saved=raw;
                Object.assign(character,fields);
                return true;
            });
            return queue;
        };
        form.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(flush,450);});
        return flush;
    },
    groupMagic(rows){
        const groups=new Map(),cards=[];
        for(const row of rows){
            if(!['elemental_magic','mental_magic','summoning_magic','necromancy'].includes(row.skill_key)){
                cards.push(row);continue;
            }
            const key=JSON.stringify([row.name,row.description,row.threshold,row.frequency,row.pending,row.family]);
            if(!groups.has(key)){
                const card={...row,schools:[]};
                groups.set(key,card);cards.push(card);
            }
            groups.get(key).schools.push(row.skill_key);
        }
        return cards;
    },

    phobias: {
        "Arachnophobie": "Peur des araignées",
        "Ophidiophobie": "Peur des serpents",
        "Acrophobie": "Peur du vide et des hauteurs",
        "Claustrophobie": "Peur des espaces clos",
        "Nyctophobie": "Peur de l'obscurité",
        "Thalassophobie": "Peur des profondeurs marines",
        "Hématophobie": "Peur du sang",
        "Pyrophobie": "Peur du feu",
        "Astraphobie": "Peur des orages",
        "Nécrophobie": "Peur des cadavres",
        "Cynophobie": "Peur des chiens",
        "Ornithophobie": "Peur des oiseaux",
        "Entomophobie": "Peur des insectes",
        "Musophobie": "Peur des rats et des souris",
        "Trypanophobie": "Peur des aiguilles",
        "Spectrophobie": "Peur des miroirs",
        "Pédiophobie": "Peur des poupées",
        "Automatonophobie": "Peur des figures humanoïdes artificielles",
        "Phasmophobie": "Peur des fantômes",
        "Taphophobie": "Peur d'être enterré vivant",
        "Aichmophobie": "Peur des objets pointus",
        "Agoraphobie": "Peur des situations dont il est difficile de s'échapper",
        "Monophobie": "Peur de la solitude",
        "Mysophobie": "Peur de la contamination",
        "Coulrophobie": "Peur des clowns",
        "Pogonophobie": "Peur des barbes",
        "Alektorophobie": "Peur des poules",
        "Peur des morts-vivants": "Les créatures revenues d'entre les morts vous terrifient.",
        "Peur de la magie": "Les manifestations surnaturelles vous inspirent une profonde terreur.",
        "Peur des malédictions": "Vous redoutez les mauvais sorts et les objets maudits."
    },

    // ======================================
    // OUTILS GENERAUX
    // ======================================

    escape(value) {

        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");

    },

    progress(step) {

        return `
            <div class="character-progress">
                ${Array.from({ length: 7 }, (_, i) =>
                    `<span class="${i < step ? "active" : ""}"></span>`
                ).join("")}
            </div>
        `;

    },

    header(step, icon, title, subtitle, label) {

        return `
            <button type="button"
                    class="character-back"
                    id="characterBack">
                ← Mes aventures
            </button>

            <div class="character-header">
                <div class="character-emblem">${icon}</div>
                <h1>${title}</h1>
                <p>${subtitle}</p>
            </div>

            ${this.progress(step)}

            <p class="character-step">
                Étape ${step} sur 7 — ${label}
            </p>
        `;

    },

    showError(element, error) {

        element.className = "character-error";
        element.textContent =
            error?.message || String(error);

    },

    // ======================================
    // OUVERTURE DU PERSONNAGE
    // ======================================

    async open(client, campaignId, container, onBack) {

        container.innerHTML = `
            <div class="character-creator">
                <p>Ouverture du registre des aventuriers...</p>
            </div>
        `;

        try {

            const { data: existing, error: existingError } = await client.from("characters").select("*").eq("campaign_id", campaignId).eq("status", "active").eq("user_id", (await client.auth.getUser()).data.user?.id).limit(1).maybeSingle();
            if (existingError) throw existingError;
            if (existing) { if(container.isConnected) await window.CharacterSheet.open(client, existing.id, container, onBack); return; }

            const { data: characterId, error: createError } =
                await client.rpc("create_character", {
                    p_campaign_id: campaignId
                });

            if (createError) throw createError;

            const { data: character, error: readError } =
                await client
                    .from("characters")
                    .select("*")
                    .eq("id", characterId)
                    .single();

            if (readError) throw readError;

            if (!container.isConnected) return;

            await this.route(
                client, character, container, onBack
            );

        } catch (error) {

            container.innerHTML = `
                <div class="character-creator">
                    <p class="character-error"></p>
                    <button id="characterBack">
                        Retour aux campagnes
                    </button>
                </div>
            `;

            this.showError(
                container.querySelector(".character-error"),
                error
            );

            container.querySelector("#characterBack")
                .onclick = onBack;

        }

    },

    async route(client, character, container, onBack) {

        if(character.status === "active") return window.CharacterSheet.open(client, character.id, container, onBack);
        const step = Number(character.creation_step || 1);

        if (step >= 4) {

            this.renderNextStep(
                client, character, container, onBack
            );

        } else if (step === 3) {

            await this.renderAttributes(
                client, character, container, onBack
            );

        } else if (step === 2) {

            this.renderPersonality(
                client, character, container, onBack
            );

        } else {

            this.renderIdentity(
                client, character, container, onBack
            );

        }

    },

    // ======================================
    // ETAPE 1 : IDENTITE
    // ======================================

    renderIdentity(client, character, container, onBack) {

        container.innerHTML = `
            <div class="character-creator">

                ${this.header(
                    1,
                    "⚔️",
                    "La naissance d'une légende",
                    "Toute grande aventure commence par un inconnu.",
                    "Identité"
                )}

                <div id="identityPortrait"></div>

                <form id="characterIdentityForm">

                    <div class="character-grid">

                        <div class="character-field">
                            <label>Prénom *</label>
                            <input name="first_name"
                                   required maxlength="80"
                                   placeholder="Aldric">
                        </div>

                        <div class="character-field">
                            <label>Nom</label>
                            <input name="last_name"
                                   maxlength="80"
                                   placeholder="De HautFort">
                        </div>

                        <div class="character-field">
                            <label>Âge</label>
                            <input name="age" type="number"
                                   min="1" placeholder="28">
                        </div>

                        <div class="character-field">
                            <label>Sexe</label>
                            <select name="gender"></select>
                        </div>

                        <div class="character-field">
                            <label>Taille (cm)</label>
                            <input name="height_cm"
                                   type="number" min="1"
                                   placeholder="180">
                        </div>

                        <div class="character-field">
                            <label>Poids (kg)</label>
                            <input name="weight_kg"
                                   type="number" min="1"
                                   step="0.1" placeholder="75">
                        </div>

                    </div>

                    <div class="character-field">
                        <label>Lieu d'origine</label>
                        <select name="origin"></select>
                    </div>

                    <div class="character-field">
                        <label>Description physique</label>
                        <textarea name="physical_description"
                                  rows="5"
                                  placeholder="Apparence, cicatrices, signes distinctifs..."></textarea>
                    </div>

                    <button type="submit"
                            class="character-primary">
                        Sauvegarder et continuer →
                    </button>

                    <p id="characterStatus" role="status"></p>

                </form>

            </div>
        `;

        window.CharacterPortrait.mount(client, character, container.querySelector("#identityPortrait"));

        const form =
            container.querySelector("#characterIdentityForm");

        const status =
            container.querySelector("#characterStatus");

        const fields = [
            "first_name",
            "last_name",
            "gender",
            "age",
            "height_cm",
            "weight_kg",
            "origin",
            "physical_description"
        ];

        const cities=Object.keys(this.towns).sort((a,b)=>a.localeCompare(b,'fr')).flatMap(region=>
            this.towns[region].slice().sort((a,b)=>a.localeCompare(b,'fr')).map(city=>region.toUpperCase()+' - '+city));
        this.menu(form.elements.origin,['',...cities],character.origin);
        this.menu(form.elements.gender,['','Masculin','Féminin','Indéterminé'],character.gender);
        fields.forEach(field => {

            form.elements[field].value =
                character[field] ?? "";

        });

        const confirmLeave=this.draftText(client,character,form,status);

        container.querySelector("#characterBack")
            .onclick = async () => {

                if (await confirmLeave()) onBack();

            };

        form.addEventListener("submit", async event => {

            event.preventDefault();

            if(!await confirmLeave())return;
            const button =
                form.querySelector('button[type="submit"]');

            button.disabled = true;

            status.className = "";
            status.textContent = "Sauvegarde en cours...";

            const data = new FormData(form);

            const numberOrNull = name => {

                const value = data.get(name);

                return value === ""
                    ? null
                    : Number(value);

            };

            const identity = {

                first_name: data.get("first_name").trim(),
                last_name: data.get("last_name").trim(),
                gender: data.get("gender"),
                age: numberOrNull("age"),
                height_cm: numberOrNull("height_cm"),
                weight_kg: numberOrNull("weight_kg"),
                origin: data.get("origin"),
                physical_description:
                    data.get("physical_description")

            };

            try {

                const { error } = await client.rpc(
                    "save_character_identity",
                    {
                        p_character_id: character.id,
                        p_first_name: identity.first_name,
                        p_last_name: identity.last_name,
                        p_gender: identity.gender,
                        p_age: identity.age,
                        p_height_cm: identity.height_cm,
                        p_weight_kg: identity.weight_kg,
                        p_origin: identity.origin,
                        p_physical_description:
                            identity.physical_description
                    }
                );

                if (error) throw error;

                Object.assign(character, identity);

                character.creation_step = Math.max(
                    Number(character.creation_step), 2
                );

                if (!form.isConnected) return;

                this.renderPersonality(
                    client, character, container, onBack
                );

                window.scrollTo(0, 0);

            } catch (error) {

                this.showError(status, error);

            } finally {

                button.disabled = false;

            }

        });

    },

    // ======================================
    // ETAPE 2 : PERSONNALITE
    // ======================================

    renderPersonality(client, character, container, onBack) {

        container.innerHTML = `
            <div class="character-creator">

                ${this.header(
                    2,
                    "📜",
                    "Au-delà des apparences",
                    "Chaque aventurier possède une histoire, des ambitions et des démons.",
                    "Personnalité"
                )}

                <form id="characterPersonalityForm">

                    <div class="character-field">
                        <label>Histoire personnelle</label>
                        <textarea name="backstory"
                                  rows="7"
                                  placeholder="Quel passé vous a conduit sur les chemins de l'aventure ?"></textarea>
                    </div>

                    <div class="character-field">
                        <label>Personnalité</label>
                        <textarea name="personality"
                                  rows="4"
                                  placeholder="Votre caractère, vos qualités, vos défauts..."></textarea>
                    </div>

                    <div class="character-field">
                        <label>Divinité vénérée (facultatif)</label>
                        <select name="deity"></select><small id="deityThemes"></small>
                    </div>

                    <div class="character-field">
                        <label>Objectif personnel</label>
                        <textarea name="personal_objective"
                                  rows="4"
                                  placeholder="Quelle ambition guide votre existence ?"></textarea>
                    </div>

                    <div class="character-field">
                        <label>Informations complémentaires</label>
                        <textarea name="additional_notes"
                                  rows="4"
                                  placeholder="Secrets, habitudes, relations, anecdotes..."></textarea>
                    </div>

                    <div class="phobia-section">

                        <h2>Les démons intérieurs</h2>

                        <p class="phobia-intro">
                            Même les plus courageux des aventuriers
                            redoutent quelque chose.
                        </p>

                        <div class="phobia-dice" id="phobiaDice">
                            <span id="phobiaDiceValue">D30</span>
                        </div>

                        <button type="button"
                                id="rollPhobiaButton"
                                class="character-primary">
                            🎲 Découvrir ma phobie
                        </button>

                        <div id="phobiaResult"
                             class="phobia-result hidden">

                            <small>VOTRE PHOBIE</small>

                            <h3 id="phobiaName"></h3>

                            <p id="phobiaDescription"></p>

                            <small>
                                Seul le Maître du Jeu pourra
                                autoriser un nouveau tirage.
                            </small>

                        </div>

                        <p id="phobiaStatus" role="status"></p>

                    </div>

                    <div class="character-navigation">

                        <button type="button"
                                id="previousStep"
                                class="character-back">
                            ← Identité
                        </button>

                        <button type="submit"
                                class="character-primary"
                                id="savePersonalityButton">
                            Sauvegarder et continuer →
                        </button>

                    </div>

                    <p id="characterStatus" role="status"></p>

                </form>

            </div>
        `;

        const form =
            container.querySelector("#characterPersonalityForm");

        const status =
            container.querySelector("#characterStatus");

        const rollButton =
            container.querySelector("#rollPhobiaButton");

        const saveButton =
            container.querySelector("#savePersonalityButton");

        const dice =
            container.querySelector("#phobiaDice");

        const diceValue =
            container.querySelector("#phobiaDiceValue");

        const phobiaStatus =
            container.querySelector("#phobiaStatus");

        const fields = [
            "backstory",
            "personality",
            "deity",
            "personal_objective",
            "additional_notes"
        ];

        let busy = false;

        const deity=form.elements.deity;
        deity.add(new Option('Aucune divinité',''));
        this.menu(deity,Object.keys(this.themes),character.deity);
        deity.onchange=()=>container.querySelector('#deityThemes').textContent=Object.hasOwn(this.themes,deity.value)?this.themes[deity.value]:'';
        deity.onchange();
        fields.forEach(field => {

            form.elements[field].value =
                character[field] ?? "";

        });

        const readFields = () => {

            const data = new FormData(form);

            return Object.fromEntries(
                fields.map(field => [
                    field, data.get(field)
                ])
            );

        };

        const showPhobia = phobia => {

            character.phobia = phobia;

            const index =
                Object.keys(this.phobias).indexOf(phobia);

            diceValue.textContent =
                index >= 0 ? index + 1 : "✓";

            container.querySelector("#phobiaName")
                .textContent = phobia;

            container.querySelector("#phobiaDescription")
                .textContent = this.phobias[phobia] || "";

            container.querySelector("#phobiaResult")
                .classList.remove("hidden");

            rollButton.classList.add("hidden");

            saveButton.disabled = false;

        };

        saveButton.disabled = !character.phobia;

        if (character.phobia) {

            showPhobia(character.phobia);

        }

        // Tirage de la phobie

        rollButton.addEventListener("click", async () => {

            if (busy) return;

            busy = true;
            rollButton.disabled = true;

            phobiaStatus.textContent = "";

            dice.classList.add("rolling");

            const animation = setInterval(() => {

                diceValue.textContent =
                    Math.floor(Math.random() * 30) + 1;

            }, 85);

            try {

                const { data, error } = await client.rpc(
                    "roll_character_phobia",
                    {
                        p_character_id: character.id
                    }
                );

                if (error) throw error;

                character.phobia = data;

                await new Promise(resolve =>
                    setTimeout(resolve, 1200)
                );

                if (!form.isConnected) return;

                showPhobia(data);

            } catch (error) {

                diceValue.textContent = "D30";

                this.showError(phobiaStatus, error);

                rollButton.disabled = false;

            } finally {

                clearInterval(animation);

                dice.classList.remove("rolling");

                busy = false;

            }

        });

        const flush=this.draftText(client,character,form,status);
        const confirmLeave=()=>!busy&&flush();

        container.querySelector("#characterBack")
            .onclick = async () => {

                if (await confirmLeave()) onBack();

            };

        container.querySelector("#previousStep")
            .onclick = async () => {

                if (!await confirmLeave()) return;

                this.renderIdentity(
                    client, character, container, onBack
                );

                window.scrollTo(0, 0);

            };

        // Sauvegarde de la personnalité

        form.addEventListener("submit", async event => {

            event.preventDefault();

            if (busy || !character.phobia || !await flush()) return;

            busy = true;

            saveButton.disabled = true;

            status.className = "";
            status.textContent = "Sauvegarde en cours...";

            const values = readFields();

            try {

                const { error } = await client.rpc(
                    "save_character_personality",
                    {
                        p_character_id: character.id,
                        p_backstory: values.backstory,
                        p_personality: values.personality,
                        p_deity: values.deity,
                        p_personal_objective:
                            values.personal_objective,
                        p_additional_notes:
                            values.additional_notes
                    }
                );

                if (error) throw error;

                Object.assign(character, values);

                character.creation_step = Math.max(
                    Number(character.creation_step), 3
                );

                if (!form.isConnected) return;

                await this.renderAttributes(
                    client, character, container, onBack
                );

                window.scrollTo(0, 0);

            } catch (error) {

                this.showError(status, error);

            } finally {

                busy = false;
                saveButton.disabled = false;

            }

        });

    },

    // ======================================
    // ETAPE 3 : CARACTERISTIQUES
    // ======================================

    async renderAttributes(
        client, character, container, onBack
    ) {

        if (!window.TalentCatalog) {

            container.innerHTML = `
                <div class="character-creator">
                    <p class="character-error">
                        Le catalogue talents.js n'est pas chargé.
                    </p>
                    <button id="characterBack">
                        ← Mes aventures
                    </button>
                </div>
            `;

            container.querySelector("#characterBack")
                .onclick = onBack;

            return;

        }

        const catalog = window.TalentCatalog;

        container.innerHTML = `
            <div class="character-creator">
                <p>Préparation des caractéristiques...</p>
            </div>
        `;

        const loadingView = container.firstElementChild;

        const { data: saved, error } = await client
            .from("character_attributes")
            .select("*")
            .eq("character_id", character.id)
            .maybeSingle();

        if (!loadingView.isConnected) return;

        if (error) {

            container.innerHTML = `
                <div class="character-creator">
                    <p class="character-error"></p>
                    <button id="characterBack">
                        ← Mes aventures
                    </button>
                </div>
            `;

            this.showError(
                container.querySelector(".character-error"),
                error
            );

            container.querySelector("#characterBack")
                .onclick = onBack;

            return;

        }

        const values = {};

        catalog.attributes.forEach(attribute => {

            values[attribute.key] =
                Number(saved?.[attribute.key] ?? 25);

        });

        let savedValues = { ...values };
        let showLocked = false;
        let busy = false;

        const getTotal = () =>
            Object.values(values)
                .reduce((sum, value) => sum + value, 0);

        const getRemaining = () => 270 - getTotal();

        const isDirty = () =>
            catalog.attributes.some(attribute =>
                values[attribute.key] !==
                savedValues[attribute.key]
            );

        container.innerHTML = `
            <div class="character-creator attribute-creator">

                ${this.header(
                    3,
                    "⚖️",
                    "Forgez votre destinée",
                    "Nul ne peut exceller en tout. Choisissez vos forces et acceptez vos faiblesses.",
                    "Caractéristiques"
                )}

                <div class="attribute-budget">

                    <small>POINTS DISPONIBLES</small>

                    <div id="remainingPoints"
                         class="attribute-remaining">
                    </div>

                    <div class="attribute-budget-track">
                        <div id="budgetFill"></div>
                    </div>

                    <p id="attributeTotal"></p>

                </div>

                <label class="talent-toggle">

                    <input type="checkbox"
                           id="showLockedTalents">

                    Afficher également les talents
                    non débloqués jusqu'à 80 %

                </label>

                <div id="attributeCards"></div>

                <div class="attribute-talent-summary">

                    <small>TALENTS ACTIFS ACCESSIBLES</small>

                    <strong id="activeTalentCount">0</strong>

                </div>

                <p id="attributeHint"></p>

                <button type="button"
                        id="resetAttributes"
                        class="character-back attribute-reset">
                    Réinitialiser la répartition
                </button>

                <button type="button"
                        id="saveAttributeDraft"
                        class="character-primary">
                    💾 Sauvegarder et reprendre plus tard
                </button>

                <button type="button"
                        id="validateAttributes"
                        class="character-primary">
                    Valider mes caractéristiques →
                </button>

                <div class="character-navigation">

                    <button type="button"
                            id="previousStep"
                            class="character-back">
                        ← Personnalité
                    </button>

                </div>

                <p id="characterStatus" role="status"></p>

            </div>
        `;

        const root =
            container.querySelector(".attribute-creator");

        const cards =
            root.querySelector("#attributeCards");

        const status =
            root.querySelector("#characterStatus");

        const saveButton =
            root.querySelector("#saveAttributeDraft");

        const validateButton =
            root.querySelector("#validateAttributes");

        const resetButton =
            root.querySelector("#resetAttributes");

        const previousButton =
            root.querySelector("#previousStep");

        const backButton =
            root.querySelector("#characterBack");

        const lockedCheckbox =
            root.querySelector("#showLockedTalents");

        // ==================================
        // AFFICHAGE DES TALENTS
        // ==================================

        const renderTalent = item => {

            let state = "talent-active";
            let icon = "✦";

            if (!item.unlocked) {

                state = "talent-locked";
                icon = "🔒";

            } else if (item.replaced) {

                state = "talent-replaced";
                icon = "↗";

            }

            const description = item.replaced

                ? "Remplacé par " + item.replacedBy + "."

                : catalog.getDescription(item);

            return `
                <div class="attribute-talent ${state}">

                    <span class="talent-icon">${icon}</span>

                    <div class="talent-content">

                        <div class="talent-heading">

                            <span class="talent-name">
                                ${this.escape(item.name)}
                            </span>

                            <span class="talent-threshold">
                                ${item.threshold} %
                            </span>

                        </div>

                        <div class="talent-description">
                            ${this.escape(description)}
                        </div>

                        ${item.pending && !item.replaced
                            ? `<small class="talent-pending">
                                Effet précis à confirmer par le MJ
                               </small>`
                            : ""
                        }

                    </div>

                </div>
            `;

        };

        // ==================================
        // AFFICHAGE DES COMPETENCES
        // ==================================

        const renderSkill = (skillKey, skillName, value) => {

            const talents = catalog.getTalents(
                skillKey,
                value,
                {
                    showLocked,
                    maxThreshold: 80
                }
            );

            const hasTree =
                Boolean(catalog.trees[skillKey]);

            const hasTalent =
                catalog.getActiveTalents(skillKey, value)
                    .length > 0;

            return `
                <div class="attribute-skill">

                    <div class="skill-heading">

                        <span>
                            ${this.escape(skillName)}
                        </span>

                        <strong class="${hasTalent
                            ? "skill-unlocked"
                            : ""}">
                            ${value} %
                        </strong>

                    </div>

                    <div class="skill-track">
                        <div style="width:${value}%"></div>
                    </div>

                    ${talents.map(renderTalent).join("")}

                    ${hasTree && value < (skillKey==='endurance'?60:65) && !showLocked
                        ? `<small class="skill-first-talent">
                            🔒 Premier talent à ${skillKey==='endurance'?60:65} %
                           </small>`
                        : ""
                    }

                </div>
            `;

        };

        // ==================================
        // APERCU DES PV ET PM
        // ==================================

        const renderVital = key => {

            const preview =
                catalog.getVitalPreview(values);

            if (key === "constitution") {

                return `
                    <div class="attribute-vital hp-preview">

                        <div>
                            <strong>❤️ Points de vie</strong>
                            <small>
                                ${preview.hpBonus > 0
                                    ? "Bonus d’Endurance inclus"
                                    : "Valeur initiale"}
                            </small>
                        </div>

                        <strong class="vital-formula">
                            ${preview.hpFormula}
                        </strong>

                    </div>
                `;

            }

            if (key === "power") {

                return `
                    <div class="attribute-vital mp-preview">

                        <div>
                            <strong>💧 Points de magie</strong>
                            <small>Valeur initiale</small>
                        </div>

                        <strong class="vital-formula">
                            ${preview.mpFormula}
                        </strong>

                    </div>
                `;

            }

            return "";

        };

        // ==================================
        // AFFICHAGE D'UNE CARACTERISTIQUE
        // ==================================

        const renderAttribute = attribute => {

            const key = attribute.key;
            const value = values[key];

            const minusDisabled =
                busy || value <= 25 ? "disabled" : "";

            const plusDisabled =
                busy || value >= 80 || getRemaining() <= 0
                    ? "disabled"
                    : "";

            return `
                <div class="attribute-card"
                     data-attribute="${key}">

                    <div class="attribute-heading">

                        <span class="attribute-icon">
                            ${attribute.icon}
                        </span>

                        <h2>${attribute.name}</h2>

                        <strong class="attribute-value">
                            ${value}
                        </strong>

                    </div>

                    <div class="attribute-controls">

                        <button type="button"
                                data-key="${key}"
                                data-change="-5"
                                ${minusDisabled}>
                            −5
                        </button>

                        <button type="button"
                                data-key="${key}"
                                data-change="-1"
                                ${minusDisabled}>
                            −
                        </button>

                        <div class="attribute-track">
                            <div style="width:${value / 80 * 100}%">
                            </div>
                        </div>

                        <button type="button"
                                data-key="${key}"
                                data-change="1"
                                ${plusDisabled}>
                            +
                        </button>

                        <button type="button"
                                data-key="${key}"
                                data-change="5"
                                ${plusDisabled}>
                            +5
                        </button>

                    </div>

                    <div class="attribute-divider"></div>

                    <small class="attribute-skills-label">
                        COMPÉTENCES ASSOCIÉES
                    </small>

                    <div class="attribute-skills">

                        ${attribute.skills.map(
                            ([skillKey, skillName]) =>
                                renderSkill(
                                    skillKey,
                                    skillName,
                                    value
                                )
                        ).join("")}

                    </div>

                    ${renderVital(key)}

                </div>
            `;

        };

        // ==================================
        // ACTUALISATION DE L'INTERFACE
        // ==================================

        const refresh = () => {

            if (!root.isConnected) return;

            const remaining = getRemaining();

            const counter =
                root.querySelector("#remainingPoints");

            counter.textContent = remaining + " / 120";

            counter.classList.toggle(
                "budget-complete",
                remaining === 0
            );

            root.querySelector("#budgetFill")
                .style.width =
                    ((120 - remaining) / 120 * 100) + "%";

            root.querySelector("#attributeTotal")
                .textContent =
                    getTotal() + " / 270 points attribués";

            cards.innerHTML =
                catalog.attributes
                    .map(renderAttribute)
                    .join("");

            root.querySelector("#activeTalentCount")
                .textContent =
                    catalog.getCreationTalents(values).length;

            const hint =
                root.querySelector("#attributeHint");

            hint.textContent = remaining === 0

                ? "✓ Les 270 points sont répartis."

                : "Il reste " + remaining +
                  " points à distribuer.";

            hint.className = remaining === 0

                ? "character-success"

                : "";

            validateButton.disabled =
                busy || remaining !== 0;

            saveButton.disabled = busy;

            resetButton.disabled = busy;

            previousButton.disabled = busy;

            backButton.disabled = busy;

            lockedCheckbox.disabled = busy;

        };

        // ==================================
        // REPARTITION DES POINTS
        // ==================================

        cards.addEventListener("click", event => {

            const button =
                event.target.closest("button[data-change]");

            if (!button || busy) return;

            const key = button.dataset.key;

            const change =
                Number(button.dataset.change);

            if (!Object.hasOwn(values, key)) return;

            const current = values[key];

            const allowedChange = change > 0

                ? Math.min(
                    change,
                    getRemaining(),
                    80 - current
                )

                : Math.max(
                    change,
                    25 - current
                );

            values[key] = current + allowedChange;
            autosave();

            status.textContent = "";

            refresh();

        });

        lockedCheckbox.addEventListener("change", event => {

            showLocked = event.target.checked;

            refresh();

        });

        resetButton.addEventListener("click", async () => {

            if (busy) return;

            if (!await window.confirmAction(
                "Réinitialiser toutes les caractéristiques à 25 ?"
            )) return;

            catalog.attributes.forEach(attribute => {

                values[attribute.key] = 25;

            });
            autosave();

            status.textContent = "";

            refresh();

        });

        // ==================================
        // SAUVEGARDE SECURISEE
        // ==================================

        let timer;
        const autosave=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(root.isConnected&&isDirty())persist(false);},750);};
        const persist = async validate => {
            clearTimeout(timer);

            if (busy) return false;

            if (validate && getRemaining() !== 0) {

                this.showError(
                    status,
                    "Les 270 points doivent être distribués."
                );

                return false;

            }

            busy = true;

            status.className = "";

            status.textContent = validate

                ? "Validation des caractéristiques..."

                : "Sauvegarde de la répartition...";

            refresh();

            try {

                const { error } = await client.rpc(
                    "save_character_attributes",
                    {
                        p_character_id: character.id,
                        p_strength: values.strength,
                        p_dexterity: values.dexterity,
                        p_constitution: values.constitution,
                        p_intelligence: values.intelligence,
                        p_power: values.power,
                        p_charisma: values.charisma,
                        p_validate: validate
                    }
                );

                if (error) throw error;

                savedValues = { ...values };
                if(!validate)character.creation_step=3;

                if (validate) {

                    character.creation_step = 5;

                }

                status.className = "character-success";

                status.textContent = validate

                    ? "✓ Caractéristiques validées !"

                    : "✓ Répartition sauvegardée !";

                return true;

            } catch (error) {

                this.showError(status, error);

                return false;

            } finally {

                busy = false;

                refresh();

            }

        };

        saveButton.addEventListener("click", async () => {

            await persist(false);

        });

        validateButton.addEventListener("click", async () => {

            if (busy || getRemaining() !== 0) return;

            const success = await persist(true);

            if (!success || !root.isConnected) return;

            this.renderNextStep(
                client, character, container, onBack
            );

            window.scrollTo(0, 0);

        });

        // ==================================
        // NAVIGATION AVEC SAUVEGARDE
        // ==================================

        const leave = async callback => {

            if (busy) return;

            clearTimeout(timer);
            if (isDirty()) {

                const success = await persist(false);

                if (!success) return;

            }

            if (!root.isConnected) return;

            callback();

        };

        backButton.onclick = () => {

            leave(onBack);

        };

        previousButton.onclick = () => {

            leave(() => {

                this.renderPersonality(
                    client, character, container, onBack
                );

                window.scrollTo(0, 0);

            });

        };

        refresh();

    },

    // ======================================
    // Reprise des étapes serveur historiques et révélation après confirmation
    // ======================================

    async renderNextStep(client, character, container, onBack) {
        if (Number(character.creation_step) >= 7) {
            return this.renderAlignmentPlaceholder(client, character, container, onBack);
        }
        if (Number(character.creation_step) === 6) {
            return this.renderMerchant(client, character, container, onBack);
        }
        if (Number(character.creation_step) >= 4) {
            return this.renderTalents(client, character, container, onBack);
        }
    },
    async destiny(client,character,container,onBack){
        container.innerHTML = '<div class="character-creator"><p>Préparation des dés du destin...</p></div>';
        const loading = container.firstElementChild;
        try {
            const {data: attrs, error} = await client.from('character_attributes').select('*').eq('character_id', character.id).single();
            if (error) throw error;
            if (!loading.isConnected) return;
            const {data: fresh, error: readError} = await client.from('characters').select('*').eq('id', character.id).single();
            if (readError) throw readError;
            if (!loading.isConnected) return;
            Object.assign(character, fresh);
            if(fresh.status!=='active')throw Error('Confirmation finale requise');
            const dice={hp:fresh.hp_roll,mp:fresh.mp_roll};
            character.hp_roll=character.mp_roll=null;
            const panels = [
                {key:'hp', name:'Points de vie', icon:'❤️', stat:'Constitution', value:Number(attrs.constitution), bonus:TalentCatalog.getEnduranceBonuses(attrs.constitution).hp, color:'#e6a19a', unit:'PV'},
                {key:'mp', name:'Points de magie', icon:'💧', stat:'Pouvoir', value:Number(attrs.power), bonus:0, color:'#9ebee8', unit:'PM'}
            ];
            const die = `<svg class="vital-die" viewBox="0 0 120 125" width="105" height="110" aria-hidden="true"><polygon points="60,4 113,42 93,110 27,110 7,42" fill="#17120e" stroke="#dfc18a" stroke-width="2"/><polygon points="60,4 60,29 7,42" fill="#80613b"/><polygon points="60,4 113,42 60,29" fill="#493a2a"/><polygon points="7,42 60,29 25,57 27,110" fill="#392d21"/><polygon points="113,42 60,29 95,57 93,110" fill="#695238"/><polygon points="60,29 95,57 93,110 27,110 25,57" fill="#30271c" stroke="#b4935c"/><text class="vital-face" x="60" y="83" text-anchor="middle" fill="#f3d9a3" font-size="29" font-weight="bold">D5</text></svg>`;
            container.innerHTML = `<div class="character-creator vital-creator">
                ${this.header(7,'🎲','Le souffle de la vie','Que les dés du destin révèlent votre puissance.','Points de vie et de magie')}
                <div class="vital-grid">${panels.map(p=>`<section class="vital-panel" data-vital="${p.key}" style="--vital-glow:${p.color}">
                <h2 style="color:${p.color}">${p.icon} ${p.name}</h2><p>${p.stat} : ${p.value}</p>
                <div class="vital-stage"><div class="vital-shadow"></div>${die}<div class="vital-particles"></div></div>
                <button type="button" class="character-primary vital-roll">🎲 Révéler le D5</button>
                <p class="vital-detail"></p><strong class="vital-total" style="color:${p.color}"></strong>
                <p class="vital-error" role="status"></p></section>`).join('')}</div>
                <p id="vitalSummary" class="character-success" aria-live="polite"></p>
                <button type="button" id="validateVitals" class="character-primary" disabled>Découvrir mon alignement →</button>
                <p id="characterStatus" role="status"></p></div>`;
            const root = container.firstElementChild;
            const back = root.querySelector('#characterBack');
            const validate = root.querySelector('#validateVitals');
            const status = root.querySelector('#characterStatus');
            let running = 0, validating = false;
            const done = p => Number.isInteger(character[p.key+'_roll']) && character[p.key+'_roll'] >= 1 && character[p.key+'_roll'] <= 5;
            const refresh = () => {
                const complete = panels.every(done);
                validate.disabled = !complete || running>0 || validating;
                back.disabled = running>0 || validating;
                root.querySelector('#vitalSummary').textContent = complete && !running ? `✓ Tirages enregistrés — ❤️ ${character.hp_max}/${character.hp_max} PV · 💧 ${character.mp_max}/${character.mp_max} PM` : '';
            };
            back.onclick = () => {if (!running && !validating) onBack();};
            for (const p of panels) {
                const panel = root.querySelector(`[data-vital="${p.key}"]`);
                const button = panel.querySelector('.vital-roll');
                const face = panel.querySelector('.vital-face');
                const svg = panel.querySelector('.vital-die');
                const detail = panel.querySelector('.vital-detail');
                const total = panel.querySelector('.vital-total');
                const err = panel.querySelector('.vital-error');
                const base = Math.floor(p.value/10);
                const paint = () => {
                    const rolled = done(p);
                    face.textContent = rolled ? character[p.key+'_roll'] : 'D5';
                    detail.textContent = `${base} de base${p.bonus ? ' + '+p.bonus+' Endurance' : ''} + ${rolled ? character[p.key+'_roll']+' (D5)' : '1D5'}`;
                    total.textContent = rolled ? `${character[p.key+'_max']} ${p.unit}` : `${base+p.bonus} + 1D5`;
                    button.disabled = rolled;
                    button.textContent = rolled ? '✓ Tirage enregistré' : '🎲 Révéler le D5';
                };
                paint();
                button.onclick = async () => {
                    if (button.disabled || done(p) || validating) return;
                    running++; button.disabled=true; button.textContent='Le destin décide...'; err.textContent=''; refresh();
                    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                    const start = performance.now();
                    let timer;
                    if (!reduced) {
                        svg.classList.add('rolling');
                        const tick = () => {face.textContent=1+Math.floor(Math.random()*5); const elapsed=performance.now()-start; if(elapsed<1500) timer=setTimeout(tick,65+elapsed*.1);};
                        tick();
                    }
                    try {
                        character[p.key+'_roll']=dice[p.key];
                        if(!reduced) await new Promise(resolve=>setTimeout(resolve,Math.max(0,1650-(performance.now()-start))));
                        if(root.isConnected && !reduced){
                            svg.classList.add('finished');
                            const particles=panel.querySelector('.vital-particles');
                            for(let i=0;i<20;i++){const spark=document.createElement('span');spark.className='vital-spark';const a=i*Math.PI/10,r=45+Math.random()*40;spark.style.setProperty('--x',Math.cos(a)*r+'px');spark.style.setProperty('--y',Math.sin(a)*r+'px');particles.append(spark);}
                            setTimeout(()=>particles.replaceChildren(),900);
                        }
                    } catch(error) {this.showError(err,error);}
                    finally {clearTimeout(timer);svg.classList.remove('rolling');running--;if(root.isConnected){paint();refresh();}}
                };
            }
            validate.onclick = async () => {
                if(validate.disabled || running || validating) return;
                validating=true;refresh();status.textContent='Validation en cours...';
                try {
                    if(root.isConnected){await this.renderAlignmentPlaceholder(client,character,container,onBack);window.scrollTo(0,0);}
                } catch(error){this.showError(status,error);}
                finally{validating=false;if(root.isConnected)refresh();}
            };
            refresh();
        } catch(error) {
            if(!loading.isConnected)return;
            container.innerHTML='<div class="character-creator"><p class="character-error"></p><button class="character-back" id="characterBack">← Mes aventures</button></div>';
            this.showError(container.querySelector('.character-error'),error);
            container.querySelector('#characterBack').onclick=onBack;
        }
    },
    // ETAPE 4 : TALENTS
    async renderTalents(client, character, container, onBack) {
        container.innerHTML = '<div class="character-creator"><p>Ouverture du registre des talents...</p></div>';
        const loading = container.firstElementChild;
        const labels = {
            armed_combat:['Combat armé','⚔️'], archery:['Tir à l’arc','🏹'],
            endurance:['Endurance','🛡️'], crafting:['Artisanat','⚒️'],
            elemental_magic:['Magie élémentaire','♦'], mental_magic:['Magie mentale','♥'],
            summoning_magic:['Magie invocation','♠'], necromancy:['Nécromancie','♣'],
            healing_magic:['Soins magiques','💚'], magical_arts:['Arts magiques','🔮'],
            leadership:['Chanter','♫']
        };
        try {
            const prepared = await client.rpc('prepare_character_talents',{p_character_id:character.id});
            if(prepared.error) throw prepared.error;
            const {data,error} = await client.from('character_talents')
                .select('active,talent_id,talent_catalog(id,skill_key,name,description,threshold,sort_order,pending,frequency,family)')
                .eq('character_id',character.id);
            if(error) throw error;
            if(!loading.isConnected) return;
            if(data.some(row=>!row.talent_catalog)) throw new Error('Catalogue de talents incomplet.');
            const rows = data.filter(row=>row.talent_catalog.skill_key!=='leadership').map(row=>({...row.talent_catalog,description:Movement.description(row.talent_catalog),active:row.active})).sort((a,b)=>a.skill_key.localeCompare(b.skill_key)||a.threshold-b.threshold||a.sort_order-b.sort_order);
            const active = this.groupMagic(rows.filter(t=>t.active)), replaced = this.groupMagic(rows.filter(t=>!t.active));
            const esc = v=>this.escape(v);
            const label = t=>t.schools?[t.schools.map(k=>labels[k][0]).join(' · '),labels[t.skill_key][1]]:labels[t.skill_key]||[t.skill_key,'✦'];
            const icon = t=> t.skill_key==='armed_combat' ? ({multiple_attacks:'⚔️'}[t.family] || (t.name.includes('puissant')?'⚡':t.name==='Rotation'?'↻':'⚔️')) : label(t)[1];
            container.innerHTML = `<div class="character-creator talent-creator">
                ${this.header(4,'✦','Les dons du destin','Chaque aptitude exceptionnelle ouvre la voie à de nouveaux pouvoirs.','Talents')}
                <div class="talent-discovery-summary"><h2>${esc(character.first_name)} ${esc(character.last_name)}</h2><p>Les D5 de vie et de magie seront tirés à la confirmation finale.</p><p>${active.length} cartes à révéler · ${rows.filter(t=>!t.active).length} talents remplacés</p></div>
                <div class="talent-discovery-grid">${active.map((t,i)=>`<article class="talent-discovery-card" data-index="${i}" role="button" tabindex="0" aria-label="Révéler le talent ${i+1}"><div class="talent-card-inner"><div class="talent-card-back"><span class="talent-card-question">?</span><p>Talent mystérieux — cliquez pour révéler</p></div><div class="talent-card-front" hidden><span class="talent-card-emblem">${esc(icon(t))}</span><h3>${esc(t.name)}</h3><small>${esc(label(t)[0])} · ${esc(t.threshold)} %</small><p>${esc(t.description)}</p>${t.frequency?`<small>${t.frequency==='daily'?'Utilisation quotidienne':'Utilisation hebdomadaire'}</small>`:''}${t.pending?'<small class="talent-pending">Effet précis à confirmer par le MJ</small>':''}<p class="character-success">✦ Talent acquis</p></div></div><div class="talent-card-particles" aria-hidden="true"></div></article>`).join('')}</div>
                ${active.length?'':'<div class="attribute-completion"><h2>Votre potentiel reste à découvrir</h2><p>Vous débloquerez des talents en progressant dans vos compétences.</p></div>'}
                <p id="talentRevealCount" aria-live="polite"></p>
                
                <section id="talentFinalSummary" hidden><h2>✦ Félicitations, aventurier ! ✦</h2>${replaced.length?`<details><summary>${replaced.length} talents remplacés</summary>${replaced.map(t=>`<p><s>${esc(t.name)}</s> — ${esc(label(t)[0])} · ${esc(t.threshold)} %</p>`).join('')}</details>`:''}<p>Vos talents actifs sont acquis.</p></section>
                <button type="button" class="character-primary" id="validateTalents" disabled>Valider et préparer mon équipement →</button><p id="characterStatus" role="status"></p></div>`;
            const root = container.firstElementChild;
            const cards = [...root.querySelectorAll('.talent-discovery-card')];
            const validate = root.querySelector('#validateTalents'), back = root.querySelector('#characterBack'), status = root.querySelector('#characterStatus');
            let count=0, busy=false;
            const refresh=()=>{
                root.querySelector('#talentRevealCount').textContent=`${count} / ${active.length} cartes révélées`;
                cards.forEach(card=>{if(!card.classList.contains('revealed')) card.setAttribute('aria-disabled',String(busy));});
                validate.hidden=count!==active.length;
                validate.disabled=busy||count!==active.length;
                root.querySelector('#talentFinalSummary').hidden=count!==active.length;
                back.disabled=busy;
            };
            back.onclick=()=>{if(!busy)onBack();};
            back.after(dcButton('← Caractéristiques',()=>{if(!busy)this.renderAttributes(client,character,container,onBack);}));
            const revealCard=async card=>{
                if(busy||card.classList.contains('revealed'))return;
                busy=true;refresh();
                const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                card.classList.add('revealing');
                if(!reduced)await new Promise(r=>setTimeout(r,350));
                if(!root.isConnected)return;
                card.querySelector('.talent-card-back').hidden=true;
                card.querySelector('.talent-card-front').hidden=false;
                card.classList.add('revealed');
                if(!reduced){
                    const particles=card.querySelector('.talent-card-particles');
                    for(let i=0;i<20;i++){const spark=document.createElement('span');spark.className='talent-card-spark';const a=i*Math.PI/10,r=45+Math.random()*65;spark.style.setProperty('--x',Math.cos(a)*r+'px');spark.style.setProperty('--y',Math.sin(a)*r+'px');particles.append(spark);}
                    await new Promise(r=>setTimeout(r,550));particles.replaceChildren();
                }
                card.classList.remove('revealing');card.removeAttribute('role');card.removeAttribute('tabindex');card.removeAttribute('aria-label');card.removeAttribute('aria-disabled');count++;busy=false;refresh();
            };
            cards.forEach(card=>{
                card.onclick=()=>revealCard(card);
                card.onkeydown=event=>{if(card.classList.contains('revealed'))return;if(event.key==='Enter'||event.key===' '){event.preventDefault();revealCard(card);}};
            });
            validate.onclick=async()=>{
                if(busy||count!==active.length)return;
                busy=true;refresh();status.textContent='Validation en cours...';
                try{
                    const {error}=await client.rpc('validate_character_talents',{p_character_id:character.id});
                    if(error)throw error;
                    character.creation_step=6;
                    if(root.isConnected){this.renderMerchant(client,character,container,onBack);window.scrollTo(0,0);}
                }catch(error){this.showError(status,error);}
                finally{busy=false;if(root.isConnected)refresh();}
            };
            refresh();
        }catch(error){
            if(!loading.isConnected)return;
            container.innerHTML='<div class="character-creator"><p class="character-error"></p><button class="character-back" id="characterBack">← Mes aventures</button></div>';
            this.showError(container.querySelector('.character-error'),error);
            container.querySelector('#characterBack').onclick=onBack;
        }
    },
    renderAlignmentPlaceholder(client,character,container,onBack){
        return window.AlignmentCreator.open(client,character,container,onBack,this);
    },
    async renderMerchant(client,character,container,onBack){
        container.innerHTML='<div class="character-creator"><p>Ouverture du comptoir du voyageur...</p></div>';
        const loading=container.firstElementChild;
        const args={p_character_id:character.id};
        const categories={weapon:'Armes',armor:'Armures',shield:'Boucliers',potion:'Potions'};
        const icons={weapon:'⚔️',armor:'🥋',shield:'🛡️',potion:'🧪'};
        const esc=v=>this.escape(v);
        let gold, inventory=[], equipment=[], skills=[], talents=[], catalog=[], category='weapon', affordable=false, busy=false, stale=false;
        const readState=async()=>{
            const [wallet,bag,gear,skillRows,talentRows]=await Promise.all([
                client.from('characters').select('gold,creation_step').eq('id',character.id).single(),
                client.from('character_inventory').select('*').eq('character_id',character.id).order('created_at').order('id'),
                client.from('character_equipment').select('*').eq('character_id',character.id),
                client.from('character_skills').select('skill_key,value').eq('character_id',character.id),
                client.from('character_talents').select('active,talent_catalog(skill_key,name,description,pending)').eq('character_id',character.id).eq('active',true)
            ]);
            if(wallet.error)throw wallet.error;
            if(bag.error)throw bag.error;
            for(const result of [gear,skillRows,talentRows])if(result.error)throw result.error;
            equipment=gear.data||[];skills=skillRows.data||[];talents=(talentRows.data||[]).map(t=>t.talent_catalog).filter(Boolean);
            Object.assign(character,wallet.data);gold=Number(wallet.data.gold);inventory=bag.data||[];
        };
        try{
            const prepared=await client.rpc('prepare_starting_equipment',args);
            if(prepared.error)throw prepared.error;
            const result=await client.from('merchant_catalog').select('*').eq('available',true).order('sort_order');
            if(result.error)throw result.error;
            catalog=result.data||[];
            await readState();
            if(!loading.isConnected)return;

            container.innerHTML=`<div class="character-creator merchant-creator">${this.header(5,'🎒','Le paquetage de l’aventurier','Mieux vaut une bonne lame qu’une belle épitaphe.','Équipement')}
                <section class="merchant-wallet attribute-budget"><small>VOTRE BOURSE</small><div class="attribute-remaining" id="merchantGold"></div><div class="attribute-budget-track"><div id="merchantGoldFill"></div></div><p id="merchantSpent"></p></section>
                <section id="merchantCombat" class="merchant-combat"></section><div class="merchant-layout"><div class="merchant-shop"><div class="merchant-tabs" role="group" aria-label="Catégories">${Object.entries(categories).map(([k,v])=>`<button type="button" class="character-back" data-category="${k}">${icons[k]} ${v}</button>`).join('')}</div>
                <label class="talent-toggle"><input type="checkbox" id="merchantAffordable"> Afficher uniquement les articles abordables</label>
                <div class="merchant-grid" id="merchantItems"></div>
                </div><aside class="merchant-side"><section class="merchant-gear attribute-card"><h2>Équipement porté</h2><div id="merchantSlots"></div></section><section class="merchant-bag attribute-completion"><h2>🎒 Mon paquetage</h2><div id="merchantBag"></div></section></aside></div><section id="merchantTalents" class="attribute-card"></section>
                <p id="characterStatus" role="status" aria-live="polite"></p>
                <button type="button" class="character-back hidden" id="merchantRetry">Actualiser les données</button>
                <button type="button" class="character-primary" id="merchantValidate">Valider mon paquetage →</button></div>`;
            const root=container.firstElementChild;
            const q=s=>root.querySelector(s);
            const status=q('#characterStatus');
            const detail=item=>item.category==='weapon'?`${item.damage_formula} · ${item.hands} main${item.hands===2?'s':''}`:item.category==='armor'?`RD ${item.damage_reduction}`:item.category==='shield'?`+${item.dodge_bonus} % Esquive`:`+${item.healing_formula} PV`;
            const refresh=()=>{
                if(!root.isConnected)return;
                q('#merchantGold').textContent=`🪙 ${gold} PO`;
                q('#merchantGoldFill').style.width=`${Math.max(0,Math.min(100,gold*10))}%`;
                q('#merchantSpent').textContent=`Dépenses : ${inventory.filter(i=>i.source==='starting_merchant').reduce((s,i)=>s+i.purchase_price,0)} PO`;
                root.querySelectorAll('[data-category]').forEach(b=>{b.classList.toggle('active',b.dataset.category===category);b.setAttribute('aria-pressed',String(b.dataset.category===category));});
                q('#merchantItems').innerHTML=catalog.filter(i=>i.category===category&&(!affordable||i.price<=gold)).map(i=>`<article class="merchant-item attribute-card">${ItemArt(i)?.outerHTML||`<span class="merchant-icon">${icons[i.category]}</span>`}<div class="merchant-item-info"><strong>${esc(i.name)}</strong><p>${esc(detail(i))}</p></div><div class="merchant-price"><strong>${i.price} PO</strong><button type="button" class="character-back" data-buy="${esc(i.id)}" ${busy||stale||i.price>gold?'disabled':''}>Acheter</button></div></article>`).join('')||'<p>Aucun article abordable dans cette catégorie.</p>';
                const get=slot=>inventory.find(i=>i.id===equipment.find(e=>e.slot===slot)?.inventory_id);
                const right=get('right_hand'),left=get('left_hand');
                const equipped=inventory.filter(i=>equipment.some(e=>e.inventory_id===i.id));
                const skill=key=>Number(skills.find(i=>i.skill_key===key)?.value||0);
                const bow=right && catalog.some(i=>i.id===right.catalog_id && i.subcategory==='bow');
                const endurance=skill('endurance');
                const rd=equipped.reduce((sum,i)=>sum+Number(i.damage_reduction||0),0)+(endurance>=75?1:0)+(endurance>=90?1:0);
                const dodge=equipped.reduce((sum,i)=>sum+Number(i.dodge_bonus||0),0);
                const stats=[['❤️ Vie','D5 à la confirmation'],['🔮 Magie','D5 à la confirmation'],[bow?'🏹 Tir à l’arc':'⚔️ Combat armé',`${skill(bow?'archery':'armed_combat')} %`],['🛡️ Réduction',`${rd} RD`],['💨 Esquive',`${Math.min(100,skill('dodge')+dodge)} % (+${dodge})`],['Armes',`${right?.damage_formula||'—'}${left&&left.id!==right?.id&&left.category==='weapon'?' / '+left.damage_formula:''}`]];
                q('#merchantCombat').innerHTML=stats.map(([label,value])=>`<div><small>${esc(label)}</small><strong>${esc(value)}</strong></div>`).join('');
                const slots=[['helmet','Tête','🪖'],['necklace','Collier','📿'],['right_hand','Main droite','⚔️'],['armor','Armure','🥋'],['left_hand','Main gauche','🛡️'],['right_ring','Anneau droit','💍'],['boots','Bottes','🥾'],['left_ring','Anneau gauche','💍']];
                q('#merchantSlots').innerHTML=slots.map(([key,label,icon])=>{const i=get(key);return `<div class="merchant-slot ${i?'occupied':''}" data-slot="${key}"><span>${i?icons[i.category]:icon}</span><small>${label}</small><strong>${i?esc(i.name):'Vide'}</strong>${i?`<small>${esc(detail(i))}</small>`:''}</div>`;}).join('');
                for(const cell of q('#merchantSlots').children)Inventory.equipmentHint(cell,get(cell.dataset.slot));
                const disabled=busy||stale?'disabled':'';
                const equipButton=(i,slot,label,blocked=false)=>`<button type="button" class="character-back" data-equip="${esc(i.id)}" data-target="${slot}" ${blocked?'disabled':disabled}>${label}</button>`;
                q('#merchantBag').innerHTML=inventory.map(i=>{
                    const worn=equipped.some(x=>x.id===i.id);
                    let actions='';
                    if(worn)actions=`<span class="character-success">✓ Équipé</span><button type="button" class="character-back" data-unequip="${esc(i.id)}" ${disabled}>Déséquiper</button>`;
                    else if(i.category==='weapon')actions=i.hands===2?equipButton(i,'right_hand','Équiper (2 mains)'):equipButton(i,'right_hand','Main droite')+equipButton(i,'left_hand','Main gauche',!right||right.hands===2);
                    else if(i.category==='armor')actions=equipButton(i,'armor','Équiper');
                    else if(i.category==='shield')actions=equipButton(i,'left_hand','Équiper',!right||right.hands===2);
                    return `<div class="merchant-bag-row gear-bag-row">${ItemArt(i)?.outerHTML||`<span>${icons[i.category]||'🎒'}</span>`}<div><strong>${esc(i.name)}</strong><small>${esc(detail(i))} · ${i.purchase_price} PO</small><div class="gear-actions">${actions}${i.source==='starting_merchant'?`<button type="button" class="character-back" data-refund="${esc(i.id)}" ${disabled}>Rembourser</button>`:''}</div></div></div>`;
                }).join('')||'<p>Votre sac est encore vide.</p>';
                const combatTalents=talents.filter(t=>t.skill_key===(bow?'archery':'armed_combat'));
                q('#merchantTalents').innerHTML=(bow?'<h2>Talents de tir à l’arc</h2>':'<h2>Talents de combat armé</h2>')+(!right?'<p>Équipez une arme pour utiliser vos talents.</p>':combatTalents.length?'<p>Talents utilisables sur une seule arme choisie lors du combat.</p>'+combatTalents.map(t=>`<p><strong>${esc(t.name)}</strong> — ${esc(t.description)}${t.pending?' (effet à préciser)':''}</p>`).join(''):'<p>Aucun talent correspondant acquis.</p>');
                q('#merchantValidate').disabled=busy||stale;
                q('#characterBack').disabled=busy;
                q('#merchantRetry').classList.toggle('hidden',!stale);
                q('#merchantRetry').disabled=busy;
            };
            const transact=async(fn,params)=>{
                if(busy||stale)return;
                busy=true;status.className='';status.textContent='Transaction en cours...';refresh();
                try{
                    const {error}=await client.rpc(fn,{...args,...params});
                    if(error)throw error;
                    await readState();
                    if(root.isConnected){status.className='character-success';status.textContent='✓ Transaction sauvegardée';}
                }catch(error){
                    try{await readState();}catch{stale=true;}
                    if(root.isConnected)this.showError(status,error);
                }finally{busy=false;if(root.isConnected){refresh();}}
            };
            q('#characterBack').onclick=()=>{if(!busy)onBack();};
            q('#characterBack').after(dcButton('← Talents',()=>{if(!busy)this.renderTalents(client,character,container,onBack);}));
            q('#merchantAffordable').onchange=e=>{affordable=e.target.checked;refresh();};
            root.addEventListener('click',e=>{
                const b=e.target.closest('button');if(!b||b.disabled)return;
                if(b.dataset.category){category=b.dataset.category;refresh();}
                else if(b.dataset.buy)transact('buy_starting_item',{p_catalog_id:b.dataset.buy});
                else if(b.dataset.equip)transact('equip_starting_item',{p_inventory_id:b.dataset.equip,p_slot:b.dataset.target});
                else if(b.dataset.unequip)transact('unequip_starting_item',{p_inventory_id:b.dataset.unequip});
                else if(b.dataset.refund)transact('refund_starting_item',{p_inventory_id:b.dataset.refund});
            });
            q('#merchantRetry').onclick=async()=>{if(busy)return;busy=true;refresh();try{await readState();stale=false;status.textContent='';}catch(error){this.showError(status,error);}finally{busy=false;if(root.isConnected){refresh();}}};
            q('#merchantValidate').onclick=async()=>{
                if(busy||stale||!await window.confirmAction('Continuer vers le questionnaire ? Le paquetage reste modifiable.'))return;
                busy=true;refresh();status.textContent='Validation en cours...';
                try{const {error}=await client.rpc('validate_starting_equipment',args);if(error)throw error;character.creation_step=7;if(root.isConnected){this.renderAlignmentPlaceholder(client,character,container,onBack);window.scrollTo(0,0);}}
                catch(error){try{await readState();}catch{stale=true;}if(root.isConnected){if(Number(character.creation_step)>=7)this.renderAlignmentPlaceholder(client,character,container,onBack);else this.showError(status,error);}}
                finally{busy=false;refresh();}
            };
            refresh();
        }catch(error){if(!loading.isConnected)return;container.innerHTML='<div class="character-creator"><p class="character-error"></p><button class="character-back" id="characterBack">← Mes aventures</button></div>';this.showError(container.querySelector('.character-error'),error);container.querySelector('#characterBack').onclick=onBack;}
    }
};
