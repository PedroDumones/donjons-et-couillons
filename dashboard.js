
// DONJONS & COUILLONS
// Tableau de bord des campagnes - Version 0.5

let activeCampaign = null;

async function openCampaign(campaignId) {

    const { data: campaign, error } = await db
        .from("campaigns")
        .select("*")
        .eq("id", campaignId)
        .single();

    if (error) {
        campaignStatus(error.message, "error");
        return;
    }

    activeCampaign = campaign;

    const isOwner =
        campaign.owner_id === campaignUser.id
        && campaignProfile.role === "mj";

    document.getElementById("campaignDashboard")?.remove();

    const dashboard = document.createElement("section");

    dashboard.id = "campaignDashboard";

    dashboard.innerHTML = `
        <div class="dashboard-header">

            <button id="backToCampaigns">
                ← Mes campagnes
            </button>

            <div class="dashboard-emblem">🏰</div>

            <h2 id="dashboardTitle"></h2>

            <p id="dashboardSubtitle"
               class="subtitle"></p>

            <p id="dashboardDescription"></p>

        </div>

        <div class="dashboard-stats">

            <div class="dashboard-stat">
                <strong id="memberCount">...</strong>
                <span>Joueurs</span>
            </div>

            <div class="dashboard-stat">
                <strong>—</strong>
                <span>Personnages</span>
            </div>

            <div class="dashboard-stat">
                <strong>—</strong>
                <span>Or commun</span>
            </div>

        </div>

        <div class="dashboard-panel">

            <h3>👥 La compagnie</h3>

            <div id="dashboardMembers">
                Chargement...
            </div>

        </div>

        <h3>Espace de jeu</h3>

        <div id="dashboardModules"
             class="dashboard-grid">
        </div>

        <p id="dashboardStatus"
           role="status"></p>
    `;

    document.getElementById("logoutButton")
        .before(dashboard);

    document.getElementById("dashboardTitle")
        .textContent = campaign.name;

    document.getElementById("dashboardDescription")
        .textContent = campaign.description;

    document.getElementById("dashboardSubtitle")
        .textContent = isOwner
            ? "Quartier général du Maître du Jeu"
            : "Votre aventure commence ici.";

    document.getElementById("campaignPortal")
        .classList.add("hidden");

    document.querySelector(".container")
        .classList.add("dashboard-mode");

    document.getElementById("backToCampaigns")
        .addEventListener("click", closeCampaign);

    renderDashboardModules(isOwner);

    await loadDashboardMembers(campaign.id);

    window.scrollTo(0, 0);
}


// FERMER LE TABLEAU DE BORD

function closeCampaign() {

    activeCampaign = null;

    document.getElementById("campaignDashboard")
        ?.remove();

    document.getElementById("campaignPortal")
        ?.classList.remove("hidden");

    document.querySelector(".container")
        ?.classList.remove("dashboard-mode");

}


// CHARGER LES MEMBRES

async function loadDashboardMembers(campaignId) {

    const { data, error } = await db.rpc(
        "get_campaign_members",
        { cid: campaignId }
    );

    if (activeCampaign?.id !== campaignId) return;

    const list = document.getElementById(
        "dashboardMembers"
    );

    if (!list) return;

    if (error) {
        list.textContent = error.message;
        return;
    }

    document.getElementById("memberCount")
        .textContent = data.length;

    list.replaceChildren();

    if (data.length === 0) {

        list.textContent =
            "Aucun joueur dans la compagnie.";

        return;
    }

    for (const member of data) {

        const row = document.createElement("div");

        row.className = "member-row";

        const icon = document.createElement("span");

        icon.className = "member-icon";
        icon.textContent = "👤";

        const info = document.createElement("div");

        const name = document.createElement("strong");

        name.textContent = member.username;

        const subtitle = document.createElement("small");

        subtitle.textContent =
            "Membre de la compagnie";

        info.append(name, subtitle);

        row.append(icon, info);

        list.appendChild(row);
    }
}


// MODULES DU TABLEAU DE BORD

function renderDashboardModules(isOwner) {

    const modules = isOwner

        ? [
            ["👥", "Personnages"],
            ["🎲", "Lancer une session"],
            ["⚔️", "Gestion des combats"],
            ["📋", "Approbations MJ"],
            ["🗺️", "Atlas du monde"],
            ["📚", "Encyclopédie"],
            ["📜", "Journal de quête"],
            ["💰", "Trésor commun"],
            ["⚙️", "Paramètres"]
        ]

        : [
            ["👤", "Mon personnage"],
            ["🏅", "Mes talents"],
            ["🔮", "Mon grimoire"],
            ["🎒", "Mon inventaire"],
            ["🎲", "Rejoindre la session"],
            ["🗺️", "Atlas du monde"],
            ["📚", "Encyclopédie"],
            ["📜", "Journal de quête"],
            ["👥", "Ma compagnie"]
        ];

    const grid = document.getElementById(
        "dashboardModules"
    );

    grid.replaceChildren();

    for (const [icon, title] of modules) {

        const button = document.createElement("button");

        button.className = "dashboard-tile";

        const symbol = document.createElement("span");

        symbol.className = "tile-icon";
        symbol.textContent = icon;

        const label = document.createElement("strong");

        label.textContent = title;

        const hint = document.createElement("small");

        hint.textContent = "À venir";

        button.append(symbol, label, hint);

        button.addEventListener("click", () => {

            document.getElementById("dashboardStatus")
                .textContent =
                    title + " : module en construction.";

        });

        grid.appendChild(button);
    }
}
