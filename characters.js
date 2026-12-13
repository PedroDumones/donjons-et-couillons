
// ==========================================
// DONJONS & COUILLONS
// CREATION DES PERSONNAGES
// Version 0.6 - Etapes 1 et 2
// ==========================================

window.CharacterCreator = {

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
    // OUVERTURE DU PERSONNAGE
    // ======================================

    async open(client, campaignId, container, onBack) {

        container.innerHTML = `
            <div class="character-creator">
                <p>Ouverture du registre des aventuriers...</p>
            </div>
        `;

        try {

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

            if (character.creation_step >= 2) {

                this.renderPersonality(
                    client, character, container, onBack
                );

            } else {

                this.renderIdentity(
                    client, character, container, onBack
                );

            }

        } catch (error) {

            container.innerHTML = `
                <div class="character-creator">
                    <p class="character-error"></p>
                    <button id="characterBack">
                        Retour aux campagnes
                    </button>
                </div>
            `;

            container.querySelector(".character-error")
                .textContent = error.message;

            container.querySelector("#characterBack")
                .onclick = onBack;

        }

    },


    // ======================================
    // BARRE DE PROGRESSION
    // ======================================

    progress(step) {

        return `
            <div class="character-progress">
                ${Array.from({ length: 7 }, (_, i) =>
                    `<span class="${i < step ? "active" : ""}"></span>`
                ).join("")}
            </div>
        `;

    },


    // ======================================
    // ETAPE 1 : IDENTITE
    // ======================================

    renderIdentity(client, character, container, onBack) {

        container.innerHTML = `
            <div class="character-creator">

                <button class="character-back" id="characterBack">
                    ← Mes aventures
                </button>

                <div class="character-header">
                    <div class="character-emblem">⚔️</div>
                    <h1>La naissance d'une légende</h1>
                    <p>Toute grande aventure commence par un inconnu.</p>
                </div>

                ${this.progress(1)}

                <p class="character-step">
                    Étape 1 sur 7 — Identité
                </p>

                <div class="character-portrait">
                    <span>👤</span>
                    <small>Portrait à venir</small>
                </div>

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
                            <input name="gender"
                                   placeholder="Libre">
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
                        <input name="origin"
                               placeholder="Votre terre natale...">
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

        const form = container.querySelector(
            "#characterIdentityForm"
        );

        const status = container.querySelector(
            "#characterStatus"
        );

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

        fields.forEach(field => {

            form.elements[field].value =
                character[field] ?? "";

        });

        container.querySelector("#characterBack")
            .onclick = onBack;

        form.addEventListener("submit", async event => {

            event.preventDefault();

            const button = form.querySelector(
                'button[type="submit"]'
            );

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
                    character.creation_step, 2
                );

                if (!form.isConnected) return;

                this.renderPersonality(
                    client,
                    character,
                    container,
                    onBack
                );

                window.scrollTo(0, 0);

            } catch (error) {

                status.className = "character-error";
                status.textContent = error.message;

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

                <button class="character-back" id="characterBack">
                    ← Mes aventures
                </button>

                <div class="character-header">
                    <div class="character-emblem">📜</div>
                    <h1>Au-delà des apparences</h1>
                    <p>
                        Chaque aventurier possède une histoire,
                        des ambitions et des démons.
                    </p>
                </div>

                ${this.progress(2)}

                <p class="character-step">
                    Étape 2 sur 7 — Personnalité
                </p>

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

                        <input name="deity"
                               placeholder="Gorum, Erastil, Saranae...">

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

                        <p id="phobiaStatus"
                           role="status"></p>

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

                    <p id="characterStatus"
                       role="status"></p>

                </form>

            </div>
        `;

        const form = container.querySelector(
            "#characterPersonalityForm"
        );

        const status = container.querySelector(
            "#characterStatus"
        );

        const rollButton = container.querySelector(
            "#rollPhobiaButton"
        );

        const saveButton = container.querySelector(
            "#savePersonalityButton"
        );

        const dice = container.querySelector(
            "#phobiaDice"
        );

        const diceValue = container.querySelector(
            "#phobiaDiceValue"
        );

        const phobiaStatus = container.querySelector(
            "#phobiaStatus"
        );

        const fields = [
            "backstory",
            "personality",
            "deity",
            "personal_objective",
            "additional_notes"
        ];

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

        // Affichage de la phobie obtenue

        const showPhobia = phobia => {

            character.phobia = phobia;

            const index = Object.keys(this.phobias)
                .indexOf(phobia);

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


        // ==================================
        // TIRAGE SECURISE DE LA PHOBIE
        // ==================================

        rollButton.addEventListener("click", async () => {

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

                clearInterval(animation);

                dice.classList.remove("rolling");

                if (!form.isConnected) return;

                showPhobia(data);

            } catch (error) {

                clearInterval(animation);

                dice.classList.remove("rolling");

                diceValue.textContent = "D30";

                phobiaStatus.className =
                    "character-error";

                phobiaStatus.textContent =
                    error.message;

                rollButton.disabled = false;

            }

        });


        // ==================================
        // NAVIGATION
        // ==================================

        const confirmLeave = () => {

            const values = readFields();

            const changed = fields.some(field =>
                values[field] !== (character[field] ?? "")
            );

            return !changed || window.confirm(
                "Les modifications non sauvegardées seront perdues. Continuer ?"
            );

        };

        container.querySelector("#characterBack")
            .onclick = () => {

                if (confirmLeave()) onBack();

            };

        container.querySelector("#previousStep")
            .onclick = () => {

                if (!confirmLeave()) return;

                this.renderIdentity(
                    client,
                    character,
                    container,
                    onBack
                );

                window.scrollTo(0, 0);

            };


        // ==================================
        // SAUVEGARDE DE LA PERSONNALITE
        // ==================================

        form.addEventListener("submit", async event => {

            event.preventDefault();

            if (!character.phobia) {

                status.className = "character-error";

                status.textContent =
                    "Vous devez d'abord découvrir votre phobie.";

                return;

            }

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
                    character.creation_step, 3
                );

                status.className = "character-success";

                status.textContent =
                    "✓ Personnalité sauvegardée ! " +
                    "La prochaine étape sera la répartition des caractéristiques.";

            } catch (error) {

                status.className = "character-error";

                status.textContent = error.message;

            } finally {

                saveButton.disabled = false;

            }

        });

    }

};
