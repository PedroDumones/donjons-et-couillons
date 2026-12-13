// ==========================================
// DONJONS & COUILLONS
// MODULE DE CREATION DES PERSONNAGES
// Version 0.6
// ==========================================

window.CharacterCreator = {

    async open(client, campaignId, container, onBack) {

        container.innerHTML = `
            <div class="character-creator">
                <p>Ouverture du registre des aventuriers...</p>
            </div>
        `;

        try {

            // Création ou récupération du brouillon

            const { data: characterId, error: createError } =
                await client.rpc("create_character", {
                    p_campaign_id: campaignId
                });

            if (createError) throw createError;

            // Chargement du personnage

            const { data: character, error: readError } =
                await client
                    .from("characters")
                    .select("*")
                    .eq("id", characterId)
                    .single();

            if (readError) throw readError;

            this.renderIdentity(
                client,
                character,
                container,
                onBack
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

            container.querySelector(".character-error")
                .textContent = error.message;

            container.querySelector("#characterBack")
                .onclick = onBack;

        }

    },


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

                <div class="character-progress">
                    <span class="active"></span>
                    <span></span>
                    <span></span>
                    <span></span>
                    <span></span>
                    <span></span>
                    <span></span>
                </div>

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
                        <textarea
                            name="physical_description"
                            rows="5"
                            placeholder="Apparence, cicatrices, signes distinctifs...">
                        </textarea>
                    </div>

                    <button type="submit"
                            class="character-primary">
                        Sauvegarder et continuer →
                    </button>

                    <p id="characterStatus"
                       role="status"></p>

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

        // Récupération des données sauvegardées

        fields.forEach(field => {

            form.elements[field].value =
                character[field] ?? "";

        });

        container.querySelector("#characterBack")
            .onclick = onBack;

        // Sauvegarde de l'identité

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
                return value === "" ? null : Number(value);
            };

            try {

                const { error } = await client.rpc(
                    "save_character_identity",
                    {
                        p_character_id: character.id,
                        p_first_name: data.get("first_name"),
                        p_last_name: data.get("last_name"),
                        p_gender: data.get("gender"),
                        p_age: numberOrNull("age"),
                        p_height_cm: numberOrNull("height_cm"),
                        p_weight_kg: numberOrNull("weight_kg"),
                        p_origin: data.get("origin"),
                        p_physical_description:
                            data.get("physical_description")
                    }
                );

                if (error) throw error;

                status.className = "character-success";

                status.textContent =
                    "✓ Identité sauvegardée ! " +
                    "La prochaine étape sera bientôt disponible.";

            } catch (error) {

                status.className = "character-error";
                status.textContent = error.message;

            } finally {

                button.disabled = false;

            }

        });

    }

};
