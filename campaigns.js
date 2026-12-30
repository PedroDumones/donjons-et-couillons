
// ==========================================
// DONJONS & COUILLONS
// GESTION DES CAMPAGNES
// Version 0.6
// ==========================================

let campaignUser = null;
let campaignProfile = null;


// ==========================================
// CHARGEMENT DU PORTAIL
// ==========================================

async function loadCampaignPortal(user, profile) {

    campaignUser = user;
    campaignProfile = profile;

    closeCampaign();

    document.getElementById("characterCreationPortal")
        ?.remove();

    document.getElementById("campaignPortal")
        ?.remove();

    const portal = document.createElement("section");

    portal.id = "campaignPortal";

    portal.innerHTML = `
        <hr>

        <h2 id="campaignHeading"></h2>

        <div id="campaignList"></div>

        <hr>

        <div id="createCampaignSection" class="hidden">

            <h3>Créer une campagne</h3>

            <form id="createCampaignForm">

                <div class="field">

                    <label>Nom de la campagne</label>

                    <input id="campaignName"
                           maxlength="100"
                           required
                           placeholder="Les Chroniques de Caledor">

                </div>

                <div class="field">

                    <label>Description</label>

                    <textarea id="campaignDescription"
                              maxlength="2000"
                              rows="4"
                              placeholder="Une nouvelle aventure commence..."></textarea>

                </div>

                <button class="main-button" type="submit">

                    Créer la campagne

                </button>

            </form>

        </div>

        <div id="joinCampaignSection">

            <h3>Rejoindre une campagne</h3>

            <form id="joinCampaignForm">

                <div class="field">

                    <label>Code d'invitation</label>

                    <input id="inviteCode"
                           maxlength="12"
                           placeholder="XXXXXXXXXXXX"
                           required>

                </div>

                <button class="main-button" type="submit">

                    Rejoindre la compagnie

                </button>

            </form>

        </div>

        <p id="campaignStatus" role="status"></p>

        <hr>
    `;

    document.getElementById("logoutButton")
        .before(portal);

    const isMJ = profile.role === "mj";

    document.getElementById("campaignHeading")
        .textContent = isMJ
            ? "Mes campagnes"
            : "Mes aventures";

    document.getElementById("createCampaignSection")
        .classList.toggle("hidden", !isMJ);

    document.getElementById("createCampaignForm")
        .addEventListener("submit", createCampaign);

    document.getElementById("joinCampaignForm")
        .addEventListener("submit", joinCampaign);

    await refreshCampaigns();
    if(isMJ) cleanupCampaignFiles();

}


// ==========================================
// MESSAGES DE STATUT
// ==========================================

function campaignStatus(message, type = "") {

    const status =
        document.getElementById("campaignStatus");

    if (!status) return;

    status.textContent = message;
    status.className = type;

}


// ==========================================
// RECUPERATION DES CAMPAGNES
// ==========================================

async function refreshCampaigns() {

    const list =
        document.getElementById("campaignList");

    if (!list) return;

    list.textContent = "Chargement des campagnes...";

    const { data, error } = await db
        .from("campaigns")
        .select("id,name,description,owner_id,created_at")
        .order("created_at", { ascending: false });

    if(!list.isConnected)return;
    if (error) {

        list.textContent =
            "Impossible de charger les campagnes.";

        campaignStatus(error.message, "error");

        return;

    }

    list.replaceChildren();

    if (data.length === 0) {

        const empty = document.createElement("p");

        empty.className = "subtitle";

        empty.textContent =
            "Aucune campagne pour le moment.";

        list.appendChild(empty);

        return;

    }

    const invites = new Map();
    if (campaignProfile.role === "mj") {
        const result = await db.rpc("get_campaign_invites");
        if(!list.isConnected)return;
        if (result.error) {
            campaignStatus("Codes d’invitation indisponibles.", "error");
        } else {
            for (const row of result.data) invites.set(row.campaign_id, row.invite_code);
        }
    }

    for (const campaign of data) {
        campaign.invite_code = invites.get(campaign.id);

        renderCampaign(campaign, list);

    }

}


// ==========================================
// AFFICHAGE D'UNE CAMPAGNE
// ==========================================

function renderCampaign(campaign, list) {

    const card = document.createElement("article");

    card.className = "campaign-card";


    // ICONE

    const icon = document.createElement("div");

    icon.className = "campaign-icon";
    icon.textContent = "🏰";


    // NOM DE LA CAMPAGNE

    const title = document.createElement("h3");

    title.textContent = campaign.name;


    // DESCRIPTION

    const description = document.createElement("p");

    description.textContent =
        campaign.description || "Aucune description.";


    // ROLE DU JOUEUR

    const role = document.createElement("p");

    const isOwner =
        campaign.owner_id === campaignUser.id
        && campaignProfile.role === "mj";

    role.className = "role";

    role.textContent = isOwner
        ? "Maître du Jeu"
        : "Membre de la compagnie";

    card.append(icon, title, description, role);


    // ======================================
    // CODE D'INVITATION DU MJ
    // ======================================

    if (isOwner && campaign.invite_code) {

        const codeLabel = document.createElement("p");

        codeLabel.textContent = "Code d'invitation";

        const code = document.createElement("div");

        code.className = "invitation-code";
        code.textContent = campaign.invite_code;

        const copyButton = document.createElement("button");

        copyButton.textContent = "Copier le code";

        copyButton.addEventListener("click", async () => {

            try {

                await navigator.clipboard.writeText(
                    campaign.invite_code
                );

                campaignStatus(
                    "Code d'invitation copié !",
                    "success"
                );

            } catch {

                campaignStatus(
                    "Copie manuelle nécessaire.",
                    "error"
                );

            }

        });

        card.append(codeLabel, code, copyButton);

    }


    // ======================================
    // ACCES AU TABLEAU DE BORD
    // ======================================

    const separator = document.createElement("hr");

    const enterButton = document.createElement("button");

    enterButton.className = "main-button";

    enterButton.textContent = isOwner

        ? "👑 Administrer la campagne"

        : "⚔️ Entrer dans la campagne";

    enterButton.addEventListener("click", async () => {

        enterButton.disabled = true;

        try {

            await openCampaign(campaign.id);

        } catch (error) {

            campaignStatus(error.message, "error");

        } finally {

            enterButton.disabled = false;

        }

    });

    card.append(separator, enterButton);


    // ======================================
    // CREATION DU PERSONNAGE - JOUEUR
    // ======================================

    if (!isOwner) {

        const characterButton =
            document.createElement("button");

        characterButton.className = "main-button";

        characterButton.textContent =
            "👤 Créer / reprendre mon personnage";

        characterButton.addEventListener(
            "click",
            async () => {

                characterButton.disabled = true;

                try {

                    await openCharacterCreation(
                        campaign.id
                    );

                } catch (error) {

                    campaignStatus(
                        error.message,
                        "error"
                    );

                } finally {

                    characterButton.disabled = false;

                }

            }
        );

        card.appendChild(characterButton);

    }

    list.appendChild(card);

}


// ==========================================
// CREATION D'UNE CAMPAGNE
// ==========================================

async function createCampaign(event) {

    event.preventDefault();

    if (campaignProfile?.role !== "mj") return;

    const form = event.currentTarget;

    const button = form.querySelector("button");

    const name = document
        .getElementById("campaignName")
        .value.trim();

    const description = document
        .getElementById("campaignDescription")
        .value.trim();

    if (!name) {

        campaignStatus(
            "Indique un nom de campagne.",
            "error"
        );

        return;

    }

    button.disabled = true;

    campaignStatus("Création en cours...");

    try {

        const { error } = await db
            .from("campaigns")
            .insert({

                name: name,
                description: description,
                owner_id: campaignUser.id

            });

        if (error) throw error;

        form.reset();

        await refreshCampaigns();

        campaignStatus(
            "La campagne a été créée !",
            "success"
        );

    } catch (error) {

        campaignStatus(error.message, "error");

    } finally {

        button.disabled = false;

    }

}


// ==========================================
// REJOINDRE UNE CAMPAGNE
// ==========================================

async function joinCampaign(event) {

    event.preventDefault();

    const form = event.currentTarget;

    const button = form.querySelector("button");

    const code = document
        .getElementById("inviteCode")
        .value.trim().toUpperCase();

    if (!/^[A-F0-9]{12}$/.test(code)) {

        campaignStatus(
            "Le code doit contenir 12 caractères valides.",
            "error"
        );

        return;

    }

    button.disabled = true;

    campaignStatus("Recherche de la campagne...");

    try {

        const { error } = await db.rpc(

            "join_campaign",

            {
                code: code
            }

        );

        if (error) throw error;

        form.reset();

        await refreshCampaigns();

        campaignStatus(
            "Bienvenue dans la compagnie !",
            "success"
        );

    } catch (error) {

        campaignStatus(error.message, "error");

    } finally {

        button.disabled = false;

    }

}


// ==========================================
// OUVERTURE DE LA CREATION DU PERSONNAGE
// ==========================================

async function openCharacterCreation(campaignId) {

    const portal =
        document.getElementById("campaignPortal");

    if (!portal) return;

    await loadAssets('creator');
    if (!portal.isConnected) return;
    if (!window.CharacterCreator
        || typeof window.CharacterCreator.open !== "function") {

        campaignStatus(
            "Le module de création des personnages est indisponible.",
            "error"
        );

        return;

    }


    // Fermer un éventuel tableau de bord

    closeCampaign();


    HeroColors.mount(campaignId,null,false);

    // Supprimer une ancienne interface de création

    document.getElementById("characterCreationPortal")
        ?.remove();


    // Masquer le portail des campagnes

    portal.style.display = "none";


    // Créer le nouvel espace

    const creator = document.createElement("div");

    creator.id = "characterCreationPortal";

    portal.insertAdjacentElement(
        "afterend",
        creator
    );


    // Fonction de retour aux campagnes

    const goBack = () => {

        HeroColors.stop();
        creator.remove();

        portal.style.display = "";

        window.scrollTo(0, 0);

    };


    // Charger le module de création

    try {

        await window.CharacterCreator.open(

            db,

            campaignId,

            creator,

            goBack

        );

        window.scrollTo(0, 0);

    } catch (error) {

        goBack();

        campaignStatus(
            error.message,
            "error"
        );

    }

}
