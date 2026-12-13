
// DONJONS & COUILLONS
// Gestion des campagnes - Version 0.5

let campaignUser = null;
let campaignProfile = null;


// CHARGEMENT DU PORTAIL

async function loadCampaignPortal(user, profile) {

    campaignUser = user;
    campaignProfile = profile;

    closeCampaign();

    document.getElementById("campaignPortal")?.remove();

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
}


// MESSAGES DE STATUT

function campaignStatus(message, type = "") {

    const status =
        document.getElementById("campaignStatus");

    if (!status) return;

    status.textContent = message;
    status.className = type;
}


// RECUPERATION DES CAMPAGNES

async function refreshCampaigns() {

    const list =
        document.getElementById("campaignList");

    if (!list) return;

    list.textContent = "Chargement des campagnes...";

    const { data, error } = await db
        .from("campaigns")
        .select("*")
        .order("created_at", { ascending: false });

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

    for (const campaign of data) {

        renderCampaign(campaign, list);
    }
}


// AFFICHAGE D'UNE CAMPAGNE

function renderCampaign(campaign, list) {

    const card = document.createElement("article");

    card.className = "campaign-card";

    const icon = document.createElement("div");

    icon.className = "campaign-icon";
    icon.textContent = "🏰";

    const title = document.createElement("h3");

    title.textContent = campaign.name;

    const description = document.createElement("p");

    description.textContent =
        campaign.description || "Aucune description.";

    const role = document.createElement("p");

    const isOwner =
        campaign.owner_id === campaignUser.id
        && campaignProfile.role === "mj";

    role.className = "role";

    role.textContent = isOwner
        ? "Maître du Jeu"
        : "Membre de la compagnie";

    card.append(icon, title, description, role);


    // CODE D'INVITATION DU MJ

    if (isOwner) {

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


    // NOUVEAU : ENTRER DANS LA CAMPAGNE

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

    list.appendChild(card);
}


// CREATION D'UNE CAMPAGNE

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


// REJOINDRE UNE CAMPAGNE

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
            { code: code }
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
