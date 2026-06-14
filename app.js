document.addEventListener("DOMContentLoaded", () => {
    // DOM Elements
    const searchInput = document.getElementById("searchInput");
    const clearSearchBtn = document.getElementById("clearSearchBtn");
    const platformFilter = document.getElementById("platformFilter");
    const categoryChips = document.getElementById("categoryChips");
    const resultsCount = document.getElementById("resultsCount");
    const skillsGrid = document.getElementById("skillsGrid");
    const drawerOverlay = document.getElementById("drawerOverlay");
    const skillDrawer = document.getElementById("skillDrawer");
    const drawerCloseBtn = document.getElementById("drawerCloseBtn");
    const drawerContent = document.getElementById("drawerContent");
    const toast = document.getElementById("toast");
    const quickTagsContainer = document.getElementById("quickTags");
    
    // Add Skill elements
    const openAddSkillBtn = document.getElementById("openAddSkillBtn");
    const addSkillModalOverlay = document.getElementById("add-skill-modal-overlay");
    const closeModalBtn = document.getElementById("close-modal-btn");
    const fetchSkillBtn = document.getElementById("fetch-skill-btn");
    const githubUrlInput = document.getElementById("github-url-input");
    const modalStatusMessage = document.getElementById("modal-status-message");

    // Add Plugin elements
    const openAddPluginBtn = document.getElementById("openAddPluginBtn");
    const addPluginModalOverlay = document.getElementById("add-plugin-modal-overlay");
    const closePluginModalBtn = document.getElementById("close-plugin-modal-btn");
    const fetchPluginBtn = document.getElementById("fetch-plugin-btn");
    const pluginGithubUrlInput = document.getElementById("plugin-github-url-input");
    const pluginModalStatusMessage = document.getElementById("plugin-modal-status-message");
    const pluginProgress = document.getElementById("plugin-progress");
    const pluginProgressFill = document.getElementById("plugin-progress-fill");
    const pluginProgressText = document.getElementById("plugin-progress-text");

    // Plugins registry (in-memory)
    let PLUGINS_DB = [];

    // Local UI state
    let state = {
        searchQuery: "",
        platform: "all", // "all", "claude", "antigravity"
        category: "all", // category name or "all"
        activeSkill: null, // Selected skill object
        detailTab: "claude", // "claude", "antigravity"
        osEnv: "powershell", // "powershell", "bash"
        installScope: "project" // "project", "global"
    };

    // Load state from local storage to persist user preferences
    if (localStorage.getItem("osEnv")) {
        state.osEnv = localStorage.getItem("osEnv");
    }

    // Init App
    function init() {
        loadCustomSkills();
        loadCustomPlugins();
        
        // Auto-inject Command Code & Codex support to all skills
        SKILLS_DB.forEach(skill => {
            if (!skill.commandcode && (skill.claude || skill.antigravity)) {
                const sourceConfig = skill.claude || skill.antigravity;
                skill.commandcode = {
                    path: `.commandcode/skills/${skill.id}/skill.md`,
                    content: sourceConfig.content
                };
            }
            if (!skill.codex && (skill.claude || skill.antigravity)) {
                const sourceConfig = skill.claude || skill.antigravity;
                skill.codex = {
                    path: `.codex/skills/${skill.id}/SKILL.md`,
                    content: sourceConfig.content
                };
            }
        });

        renderSkills();
        renderPopularTags();
        setupEventListeners();
        setupAddSkillModal();
        setupAddPluginModal();
    }

    // Render Popular Tags under Search
    function renderPopularTags() {
        const tagCounts = {};
        SKILLS_DB.forEach(skill => {
            skill.tags.forEach(tag => {
                // Ignore base categories or sources
                const ignored = ["mattpocock", "anthropic", "voltagent", "alirezarezvani", "engineering", "productivity", "design&web", "devops&cloud", "business&brand", "data&documents", "tooling"];
                if (!ignored.includes(tag.toLowerCase())) {
                    tagCounts[tag] = (tagCounts[tag] || 0) + 1;
                }
            });
        });

        // Get top 6 tags
        const topTags = Object.entries(tagCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(entry => entry[0]);

        quickTagsContainer.innerHTML = topTags.map(tag => `
            <button class="tag-btn" data-tag="${tag}">${tag}</button>
        `).join("");
    }

    // Scoring & Search Algorithm
    function filterAndScoreSkills() {
        const query = state.searchQuery.toLowerCase().trim();
        
        let filtered = SKILLS_DB;

        // Platform Filter
        if (state.platform !== "all") {
            filtered = filtered.filter(skill => {
                if (state.platform === "claude") return skill.claude;
                if (state.platform === "antigravity") return skill.antigravity;
                if (state.platform === "commandcode") return skill.commandcode;
                if (state.platform === "codex") return skill.codex;
                return true;
            });
        }

        // Category Filter
        if (state.category !== "all") {
            if (state.category === "Plugins") {
                // Special filter: show only skills that belong to a plugin
                filtered = filtered.filter(skill => skill.pluginId);
            } else {
                filtered = filtered.filter(skill => skill.category === state.category);
            }
        }

        // Process Text Search Scoring
        if (query) {
            const scored = filtered.map(skill => {
                let score = 0;
                
                const name = skill.name.toLowerCase();
                const desc = skill.description.toLowerCase();
                const trigger = skill.trigger.toLowerCase();
                const source = skill.source.toLowerCase();
                
                // Perfect Match
                if (name === query) score += 100;
                else if (name.startsWith(query)) score += 60;
                else if (name.includes(query)) score += 40;

                // Trigger Match
                if (trigger.includes(query)) score += 50;

                // Tag Match
                skill.tags.forEach(tag => {
                    if (tag.toLowerCase() === query) score += 40;
                    else if (tag.toLowerCase().includes(query)) score += 20;
                });

                // Description match
                if (desc.includes(query)) score += 20;

                // Source match
                if (source.includes(query)) score += 10;

                return { ...skill, searchScore: score };
            });

            // Filter out non-matching (score = 0)
            return scored.filter(s => s.searchScore > 0).sort((a, b) => b.searchScore - a.searchScore);
        }

        // Default sort by Name
        return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
    }

    // Render Skill Cards to Grid
    function renderSkills() {
        const list = filterAndScoreSkills();
        
        if (list.length === 0) {
            skillsGrid.innerHTML = `
                <div class="empty-state" style="grid-column: 1/-1; text-align: center; padding: 4rem 1rem; color: var(--text-muted);">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="width: 3.5rem; height: 3.5rem; margin-bottom: 1rem;">
                        <circle cx="11" cy="11" r="8"></circle>
                        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                    </svg>
                    <h3>No matching skills found</h3>
                    <p style="margin-top: 0.5rem; font-size: 0.95rem;">Try modifying your keyword, category, or agent filters.</p>
                </div>
            `;
            resultsCount.textContent = "Found 0 skills";
            return;
        }

        resultsCount.textContent = `Found ${list.length} skill${list.length === 1 ? "" : "s"}`;
        
        skillsGrid.innerHTML = list.map(skill => {
            const hasClaude = !!skill.claude;
            const hasAg = !!skill.antigravity;
            const hasCmd = !!skill.commandcode;
            const hasCodex = !!skill.codex;
            
            // Highlight text if search query exists
            let nameHtml = escapeHtml(skill.name);
            let descHtml = escapeHtml(skill.description);
            
            if (state.searchQuery) {
                const regex = new RegExp(`(${escapeRegex(state.searchQuery)})`, "gi");
                nameHtml = nameHtml.replace(regex, '<span class="search-highlight">$1</span>');
                descHtml = descHtml.replace(regex, '<span class="search-highlight">$1</span>');
            }

            // Plugin badge if skill belongs to a plugin
            const pluginBadgeHtml = skill.pluginId ? `<span class="plugin-badge" data-tooltip="Part of plugin: ${escapeHtml(skill.pluginName || skill.pluginId)}">🔌 Plugin</span>` : "";

            return `
                <div class="skill-card" data-id="${skill.id}">
                    <div class="card-top">
                        <div class="card-header">
                            <h3 class="skill-name">${nameHtml}</h3>
                            <span class="trigger-badge" data-tooltip="Trigger command to activate skill">${escapeHtml(skill.trigger)}</span>
                        </div>
                        <p class="skill-desc">${descHtml}</p>
                    </div>
                    <div class="card-bottom">
                        <div style="display:flex; align-items:center; gap:0.5rem;">
                            <span class="card-category">${escapeHtml(skill.category)}</span>
                            ${pluginBadgeHtml}
                        </div>
                        <div class="card-platforms">
                            ${hasClaude ? `<span class="platform-dot dot-claude" data-tooltip="Claude Code supported"></span>` : ""}
                            ${hasAg ? `<span class="platform-dot dot-ag" data-tooltip="Antigravity CLI supported"></span>` : ""}
                            ${hasCmd ? `<span class="platform-dot dot-cmd" data-tooltip="Command Code supported"></span>` : ""}
                            ${hasCodex ? `<span class="platform-dot dot-codex" data-tooltip="Codex CLI supported"></span>` : ""}
                        </div>
                    </div>
                </div>
            `;
        }).join("");

        // Attach listeners to newly created cards
        document.querySelectorAll(".skill-card").forEach(card => {
            card.addEventListener("click", () => {
                const id = card.getAttribute("data-id");
                const skill = SKILLS_DB.find(s => s.id === id);
                if (skill) openSkillDrawer(skill);
            });
        });
    }

    // Open Skill Detail Drawer
    function openSkillDrawer(skill) {
        state.activeSkill = skill;
        // Default to Claude setup if available, otherwise Antigravity, then Command Code, then Codex
        if (skill.claude) {
            state.detailTab = "claude";
        } else if (skill.antigravity) {
            state.detailTab = "antigravity";
        } else if (skill.commandcode) {
            state.detailTab = "commandcode";
        } else {
            state.detailTab = "codex";
        }

        drawerOverlay.classList.add("open");
        skillDrawer.classList.add("open");
        document.body.style.overflow = "hidden"; // Prevent background scroll

        renderDrawerContent();
    }

    // Close Skill Detail Drawer
    function closeSkillDrawer() {
        drawerOverlay.classList.remove("open");
        skillDrawer.classList.remove("open");
        document.body.style.overflow = ""; // Restore background scroll
        state.activeSkill = null;
    }

    // Generate Path and Install Script Based on OS, Scope, & Platform
    function generateInstallScript(skill, platform) {
        const id = skill.id;
        const config = skill[platform];
        if (!config) return { path: "", script: "" };

        let installPath = "";
        let script = "";

        if (platform === "claude") {
            if (state.installScope === "project") {
                installPath = `.claude/skills/${id}/SKILL.md`;
                if (state.osEnv === "powershell") {
                    script = `New-Item -ItemType Directory -Force -Path .claude/skills/${id};\n@'\n${config.content}\n'@ | Out-File -FilePath .claude/skills/${id}/SKILL.md -Encoding utf8`;
                } else {
                    script = `mkdir -p .claude/skills/${id} && cat << 'EOF' > .claude/skills/${id}/SKILL.md\n${config.content}\nEOF`;
                }
            } else { // global
                installPath = state.osEnv === "powershell" 
                    ? `$HOME\\.claude\\skills\\${id}\\SKILL.md` 
                    : `~/.claude/skills/${id}/SKILL.md`;
                
                if (state.osEnv === "powershell") {
                    script = `New-Item -ItemType Directory -Force -Path $HOME\\.claude\\skills\\${id};\n@'\n${config.content}\n'@ | Out-File -FilePath $HOME\\.claude\\skills\\${id}\\SKILL.md -Encoding utf8`;
                } else {
                    script = `mkdir -p ~/.claude/skills/${id} && cat << 'EOF' > ~/.claude/skills/${id}/SKILL.md\n${config.content}\nEOF`;
                }
            }
        } else if (platform === "antigravity") {
            if (state.installScope === "project") {
                installPath = `.antigravitycli/skills/${id}/SKILL.md`;
                if (state.osEnv === "powershell") {
                    script = `New-Item -ItemType Directory -Force -Path .antigravitycli/skills/${id};\n@'\n${config.content}\n'@ | Out-File -FilePath .antigravitycli/skills/${id}/SKILL.md -Encoding utf8`;
                } else {
                    script = `mkdir -p .antigravitycli/skills/${id} && cat << 'EOF' > .antigravitycli/skills/${id}/SKILL.md\n${config.content}\nEOF`;
                }
            } else { // global
                installPath = state.osEnv === "powershell" 
                    ? `$HOME\\.gemini\\antigravity-cli\\skills\\${id}\\SKILL.md` 
                    : `~/.gemini/antigravity-cli/skills/${id}/SKILL.md`;

                if (state.osEnv === "powershell") {
                    script = `New-Item -ItemType Directory -Force -Path $HOME\\.gemini\\antigravity-cli\\skills\\${id};\n@'\n${config.content}\n'@ | Out-File -FilePath $HOME\\.gemini\\antigravity-cli\\skills\\${id}\\SKILL.md -Encoding utf8`;
                } else {
                    script = `mkdir -p ~/.gemini/antigravity-cli/skills/${id} && cat << 'EOF' > ~/.gemini/antigravity-cli/skills/${id}/SKILL.md\n${config.content}\nEOF`;
                }
            }
        } else if (platform === "commandcode") {
            if (state.installScope === "project") {
                installPath = `.commandcode/skills/${id}/skill.md`;
                if (state.osEnv === "powershell") {
                    script = `New-Item -ItemType Directory -Force -Path .commandcode/skills/${id};\n@'\n${config.content}\n'@ | Out-File -FilePath .commandcode/skills/${id}/skill.md -Encoding utf8`;
                } else {
                    script = `mkdir -p .commandcode/skills/${id} && cat << 'EOF' > .commandcode/skills/${id}/skill.md\n${config.content}\nEOF`;
                }
            } else { // global
                installPath = state.osEnv === "powershell" 
                    ? `$HOME\\.commandcode\\skills\\${id}\\skill.md` 
                    : `~/.commandcode/skills/${id}/skill.md`;

                if (state.osEnv === "powershell") {
                    script = `New-Item -ItemType Directory -Force -Path $HOME\\.commandcode\\skills\\${id};\n@'\n${config.content}\n'@ | Out-File -FilePath $HOME\\.commandcode\\skills\\${id}\\skill.md -Encoding utf8`;
                } else {
                    script = `mkdir -p ~/.commandcode/skills/${id} && cat << 'EOF' > ~/.commandcode/skills/${id}/skill.md\n${config.content}\nEOF`;
                }
            }
        } else if (platform === "codex") {
            if (state.installScope === "project") {
                installPath = `.codex/skills/${id}/SKILL.md`;
                if (state.osEnv === "powershell") {
                    script = `New-Item -ItemType Directory -Force -Path .codex/skills/${id};\n@'\n${config.content}\n'@ | Out-File -FilePath .codex/skills/${id}/SKILL.md -Encoding utf8`;
                } else {
                    script = `mkdir -p .codex/skills/${id} && cat << 'EOF' > .codex/skills/${id}/SKILL.md\n${config.content}\nEOF`;
                }
            } else { // global
                installPath = state.osEnv === "powershell" 
                    ? `$HOME\\.codex\\skills\\${id}\\SKILL.md` 
                    : `~/.codex/skills/${id}/SKILL.md`;

                if (state.osEnv === "powershell") {
                    script = `New-Item -ItemType Directory -Force -Path $HOME\\.codex\\skills\\${id};\n@'\n${config.content}\n'@ | Out-File -FilePath $HOME\\.codex\\skills\\${id}\\SKILL.md -Encoding utf8`;
                } else {
                    script = `mkdir -p ~/.codex/skills/${id} && cat << 'EOF' > ~/.codex/skills/${id}/SKILL.md\n${config.content}\nEOF`;
                }
            }
        }

        return { path: installPath, script: script };
    }

    // Render Drawer HTML Content dynamically
    function renderDrawerContent() {
        const skill = state.activeSkill;
        if (!skill) return;

        const hasClaude = !!skill.claude;
        const hasAg = !!skill.antigravity;
        const hasCmd = !!skill.commandcode;
        const hasCodex = !!skill.codex;
        const activePlatform = state.detailTab;
        const skillConfig = skill[activePlatform];

        const { path, script } = generateInstallScript(skill, activePlatform);

        // Plugin info banner (if skill belongs to a plugin)
        const pluginBanner = skill.pluginId ? (() => {
            const plugin = PLUGINS_DB.find(p => p.id === skill.pluginId);
            if (!plugin) return '';
            return `
                <div class="plugin-info-banner" id="pluginBannerLink" data-plugin-id="${escapeHtml(plugin.id)}">
                    <span class="plugin-icon">🔌</span>
                    <div class="plugin-meta">
                        <strong>Part of: ${escapeHtml(plugin.name)}</strong>
                        <span>by ${escapeHtml(plugin.author)} • ${plugin.skillCount} skill${plugin.skillCount === 1 ? '' : 's'} • v${escapeHtml(plugin.version)}</span>
                    </div>
                </div>
            `;
        })() : '';

        drawerContent.innerHTML = `
            ${pluginBanner}
            <div class="detail-header">
                <div class="detail-source">${escapeHtml(skill.source)}</div>
                <h2 class="detail-title">${escapeHtml(skill.name)}</h2>
                <p class="detail-desc">${escapeHtml(skill.description)}</p>
                <div class="detail-tags-row">
                    ${skill.tags.map(t => `<span class="tag-badge">#${escapeHtml(t)}</span>`).join("")}
                </div>
            </div>

            <!-- Platform Tabs -->
            <div class="setup-section">
                <h3 class="section-title">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 1.2rem; height: 1.2rem; color: var(--accent-purple);">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                    </svg>
                    Installation & Setup
                </h3>
                
                <div class="setup-tabs">
                    ${hasClaude ? `
                        <button class="tab-btn ${activePlatform === 'claude' ? 'active' : ''}" id="tabClaudeBtn">
                            Claude Code
                        </button>
                    ` : ""}
                    ${hasAg ? `
                        <button class="tab-btn ${activePlatform === 'antigravity' ? 'active' : ''}" id="tabAgBtn">
                            Antigravity CLI
                        </button>
                    ` : ""}
                    ${hasCmd ? `
                        <button class="tab-btn ${activePlatform === 'commandcode' ? 'active' : ''}" id="tabCmdBtn">
                            Command Code
                        </button>
                    ` : ""}
                    ${hasCodex ? `
                        <button class="tab-btn ${activePlatform === 'codex' ? 'active' : ''}" id="tabCodexBtn">
                            Codex CLI
                        </button>
                    ` : ""}
                </div>

                <!-- Setup Customizers -->
                <div class="options-row">
                    <div class="option-group">
                        <span class="row-label" style="font-size: 0.75rem;">Terminal:</span>
                        <button class="option-btn ${state.osEnv === 'powershell' ? 'active' : ''}" id="optPowerShell">PowerShell</button>
                        <button class="option-btn ${state.osEnv === 'bash' ? 'active' : ''}" id="optBash">Bash / macOS</button>
                    </div>
                    
                    <div class="option-group">
                        <span class="row-label" style="font-size: 0.75rem;">Scope:</span>
                        <button class="option-btn ${state.installScope === 'project' ? 'active' : ''}" id="optProject">Project</button>
                        <button class="option-btn ${state.installScope === 'global' ? 'active' : ''}" id="optGlobal">Global</button>
                    </div>
                </div>

                <!-- Path display -->
                <span class="install-label">Target File Location</span>
                <div class="path-box">
                    <span>${escapeHtml(path)}</span>
                    <button class="copy-btn" id="copyPathBtn" title="Copy Path">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                        </svg>
                        Copy
                    </button>
                </div>

                <!-- Auto install script -->
                <span class="install-label">1-Click Terminal Setup ${state.installScope === 'project' ? '<span style="color: var(--accent-blue); text-transform: none; font-size: 0.75rem; margin-left: 0.5rem; font-weight: normal;">(Run from your project root)</span>' : '<span style="color: var(--accent-green); text-transform: none; font-size: 0.75rem; margin-left: 0.5rem; font-weight: normal;">(Run from any folder)</span>'}</span>
                <div class="code-container">
                    <div class="code-header">
                        <span class="code-title">Terminal Script</span>
                        <button class="copy-btn" id="copyScriptBtn">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                            </svg>
                            Copy Command
                        </button>
                    </div>
                    <div class="code-box" style="white-space: pre; max-height: 120px;">${escapeHtml(script)}</div>
                </div>

                <!-- File Raw Code Content -->
                <span class="install-label">Raw file contents (SKILL.md)</span>
                <div class="code-container">
                    <div class="code-header">
                        <span class="code-title">SKILL.md</span>
                        <button class="copy-btn" id="copyCodeBtn">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                            </svg>
                            Copy Contents
                        </button>
                    </div>
                    <div class="code-box">${escapeHtml(skillConfig.content)}</div>
                </div>

                <!-- Usage Details -->
                <span class="install-label">How to use</span>
                <div class="usage-note">
                    <p style="margin-bottom: 0.5rem; font-weight: 500; color: var(--text-primary);">To activate this skill, you can either:</p>
                    <ul style="margin-left: 1.25rem; margin-bottom: 0.75rem; display: flex; flex-direction: column; gap: 0.4rem;">
                        <li>Type the trigger <code style="background: rgba(0,0,0,0.3); padding: 0.1rem 0.3rem; border-radius: 4px; color: var(--accent-blue);">${escapeHtml(skill.trigger)}</code> anywhere in your prompt.</li>
                        <li>Or explicitly ask the agent to use it: <em style="opacity: 0.9;">"Agent, please use the ${escapeHtml(skill.name)} skill..."</em></li>
                    </ul>
                    ${skill.usage && !skill.usage.startsWith('Type /') && !skill.usage.includes('Imported from') ? `<div style="padding-top: 0.5rem; border-top: 1px dashed rgba(255,255,255,0.1);"><span style="opacity:0.7; font-size:0.8rem;">Note:</span> ${escapeHtml(skill.usage)}</div>` : ''}
                </div>
            </div>
        `;

        // Attach Setup Button Event Listeners inside drawer
        const tabClaudeBtn = document.getElementById("tabClaudeBtn");
        const tabAgBtn = document.getElementById("tabAgBtn");
        const tabCmdBtn = document.getElementById("tabCmdBtn");
        const tabCodexBtn = document.getElementById("tabCodexBtn");
        const optPowerShell = document.getElementById("optPowerShell");
        const optBash = document.getElementById("optBash");
        const optProject = document.getElementById("optProject");
        const optGlobal = document.getElementById("optGlobal");

        const copyPathBtn = document.getElementById("copyPathBtn");
        const copyScriptBtn = document.getElementById("copyScriptBtn");
        const copyCodeBtn = document.getElementById("copyCodeBtn");

        if (tabClaudeBtn) {
            tabClaudeBtn.addEventListener("click", () => {
                state.detailTab = "claude";
                renderDrawerContent();
            });
        }
        if (tabAgBtn) {
            tabAgBtn.addEventListener("click", () => {
                state.detailTab = "antigravity";
                renderDrawerContent();
            });
        }
        if (tabCmdBtn) {
            tabCmdBtn.addEventListener("click", () => {
                state.detailTab = "commandcode";
                renderDrawerContent();
            });
        }
        if (tabCodexBtn) {
            tabCodexBtn.addEventListener("click", () => {
                state.detailTab = "codex";
                renderDrawerContent();
            });
        }

        // Plugin banner click — filter to plugin skills
        const pluginBannerLink = document.getElementById("pluginBannerLink");
        if (pluginBannerLink) {
            pluginBannerLink.addEventListener("click", () => {
                const pluginId = pluginBannerLink.getAttribute("data-plugin-id");
                closeSkillDrawer();
                // Set search to filter by plugin source
                const plugin = PLUGINS_DB.find(p => p.id === pluginId);
                if (plugin) {
                    searchInput.value = plugin.name;
                    state.searchQuery = plugin.name;
                    clearSearchBtn.style.display = "flex";
                    // Switch to Plugins category
                    categoryChips.querySelector(".chip.active").classList.remove("active");
                    const pluginChip = categoryChips.querySelector('[data-category="Plugins"]');
                    if (pluginChip) pluginChip.classList.add("active");
                    state.category = "Plugins";
                    renderSkills();
                }
            });
        }

        optPowerShell.addEventListener("click", () => {
            state.osEnv = "powershell";
            localStorage.setItem("osEnv", "powershell");
            renderDrawerContent();
        });
        optBash.addEventListener("click", () => {
            state.osEnv = "bash";
            localStorage.setItem("osEnv", "bash");
            renderDrawerContent();
        });

        optProject.addEventListener("click", () => {
            state.installScope = "project";
            renderDrawerContent();
        });
        optGlobal.addEventListener("click", () => {
            state.installScope = "global";
            renderDrawerContent();
        });

        // Copy actions
        copyPathBtn.addEventListener("click", () => {
            copyToClipboard(path, copyPathBtn);
        });
        copyScriptBtn.addEventListener("click", () => {
            copyToClipboard(script, copyScriptBtn);
        });
        copyCodeBtn.addEventListener("click", () => {
            copyToClipboard(skillConfig.content, copyCodeBtn);
        });
    }

    // Copy to clipboard helper
    function copyToClipboard(text, btnElement) {
        navigator.clipboard.writeText(text).then(() => {
            // Success toast feedback
            toast.classList.add("show");
            setTimeout(() => {
                toast.classList.remove("show");
            }, 2000);

            // Change button text temporarily
            const originalContent = btnElement.innerHTML;
            btnElement.innerHTML = `
                <svg viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2" style="width:0.85rem; height:0.85rem;">
                    <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
                Copied!
            `;
            btnElement.style.borderColor = "#10b981";
            btnElement.style.color = "#10b981";

            setTimeout(() => {
                btnElement.innerHTML = originalContent;
                btnElement.style.borderColor = "";
                btnElement.style.color = "";
            }, 1800);
        }).catch(err => {
            console.error("Could not copy: ", err);
        });
    }

    // Load custom skills from localStorage
    function loadCustomSkills() {
        const stored = localStorage.getItem("customSkills");
        if (stored) {
            try {
                const customSkills = JSON.parse(stored);
                customSkills.forEach(cs => {
                    if (!SKILLS_DB.some(s => s.id === cs.id)) {
                        SKILLS_DB.push(cs);
                    }
                });
            } catch (e) {
                console.error("Failed to load custom skills", e);
            }
        }
    }

    // Save custom skill to localStorage
    function saveCustomSkill(skill) {
        let customSkills = [];
        const stored = localStorage.getItem("customSkills");
        if (stored) {
            try {
                customSkills = JSON.parse(stored);
            } catch (e) {}
        }
        
        // Remove existing with same id if any, to update
        customSkills = customSkills.filter(s => s.id !== skill.id);
        customSkills.push(skill);
        localStorage.setItem("customSkills", JSON.stringify(customSkills));
        
        // Add to in-memory DB
        if (!SKILLS_DB.some(s => s.id === skill.id)) {
            SKILLS_DB.push(skill);
        } else {
            const idx = SKILLS_DB.findIndex(s => s.id === skill.id);
            SKILLS_DB[idx] = skill;
        }
    }

    // Load custom plugins from localStorage
    function loadCustomPlugins() {
        const stored = localStorage.getItem("customPlugins");
        if (stored) {
            try {
                const plugins = JSON.parse(stored);
                plugins.forEach(plugin => {
                    if (!PLUGINS_DB.some(p => p.id === plugin.id)) {
                        PLUGINS_DB.push(plugin);
                    }
                    // Inject plugin skills into SKILLS_DB
                    plugin.skills.forEach(skill => {
                        if (!SKILLS_DB.some(s => s.id === skill.id)) {
                            SKILLS_DB.push(skill);
                        }
                    });
                });
            } catch (e) {
                console.error("Failed to load custom plugins", e);
            }
        }
    }

    // Save custom plugin to localStorage
    function saveCustomPlugin(plugin) {
        let plugins = [];
        const stored = localStorage.getItem("customPlugins");
        if (stored) {
            try {
                plugins = JSON.parse(stored);
            } catch (e) {}
        }

        // Remove existing with same id if any, to update
        plugins = plugins.filter(p => p.id !== plugin.id);
        plugins.push(plugin);
        localStorage.setItem("customPlugins", JSON.stringify(plugins));

        // Add to in-memory PLUGINS_DB
        if (!PLUGINS_DB.some(p => p.id === plugin.id)) {
            PLUGINS_DB.push(plugin);
        } else {
            const idx = PLUGINS_DB.findIndex(p => p.id === plugin.id);
            PLUGINS_DB[idx] = plugin;
        }

        // Inject plugin skills into SKILLS_DB
        plugin.skills.forEach(skill => {
            if (!SKILLS_DB.some(s => s.id === skill.id)) {
                SKILLS_DB.push(skill);
            } else {
                const idx = SKILLS_DB.findIndex(s => s.id === skill.id);
                SKILLS_DB[idx] = skill;
            }
        });
    }

    // Add Skill Modal Logic
    function setupAddSkillModal() {
        if (!openAddSkillBtn) return;
        
        openAddSkillBtn.addEventListener("click", () => {
            addSkillModalOverlay.classList.remove("hidden");
            githubUrlInput.value = "";
            modalStatusMessage.className = "status-message";
            modalStatusMessage.textContent = "";
            githubUrlInput.focus();
        });

        const closeModal = () => {
            addSkillModalOverlay.classList.add("hidden");
        };

        closeModalBtn.addEventListener("click", closeModal);
        addSkillModalOverlay.addEventListener("click", (e) => {
            if (e.target === addSkillModalOverlay) closeModal();
        });
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && !addSkillModalOverlay.classList.contains("hidden")) {
                closeModal();
            }
        });

        fetchSkillBtn.addEventListener("click", async () => {
            const url = githubUrlInput.value.trim();
            if (!url) return;

            const btnText = fetchSkillBtn.querySelector(".btn-text");
            const spinner = fetchSkillBtn.querySelector(".spinner");

            // UI Loading state
            btnText.classList.add("hidden");
            spinner.classList.remove("hidden");
            fetchSkillBtn.disabled = true;
            modalStatusMessage.className = "status-message";
            modalStatusMessage.textContent = "";

            try {
                const { owner, repo, branch, content } = await fetchSkillMd(url);
                
                // Parse frontmatter
                const parsed = parseFrontmatter(content);
                if (!parsed.name || !parsed.description) {
                    throw new Error("Invalid SKILL.md format: missing name or description in frontmatter.");
                }

                // Construct skill object
                const skillId = `${owner}-${repo}-${parsed.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                
                const newSkill = {
                    id: skillId,
                    name: parsed.name,
                    trigger: parsed.trigger || parsed.activation || `/${parsed.name}`,
                    description: parsed.description,
                    category: parsed.category || "Community",
                    tags: parsed.tags ? (typeof parsed.tags === 'string' ? parsed.tags.split(',').map(s=>s.trim()) : parsed.tags) : ["custom", owner],
                    source: `${owner}/${repo}`,
                    usage: parsed.usage || `Imported from ${url}`,
                    claude: {
                        path: `.claude/skills/${parsed.name}/SKILL.md`,
                        content: content
                    },
                    antigravity: {
                        path: `.antigravitycli/skills/${parsed.name}/SKILL.md`,
                        content: content
                    },
                    commandcode: {
                        path: `.commandcode/skills/${skillId}/skill.md`,
                        content: content
                    },
                    codex: {
                        path: `.codex/skills/${skillId}/SKILL.md`,
                        content: content
                    }
                };

                saveCustomSkill(newSkill);
                // re-apply filters & update grid
                renderSkills();
                renderPopularTags();

                modalStatusMessage.textContent = "Skill imported successfully!";
                modalStatusMessage.classList.add("success", "show");
                
                setTimeout(() => closeModal(), 1500);

            } catch (error) {
                modalStatusMessage.textContent = error.message;
                modalStatusMessage.classList.add("error", "show");
            } finally {
                btnText.classList.remove("hidden");
                spinner.classList.add("hidden");
                fetchSkillBtn.disabled = false;
            }
        });
    }

    function parseGitHubUrl(url) {
        try {
            const urlObj = new URL(url);
            if (urlObj.hostname !== 'github.com') return null;
            const parts = urlObj.pathname.split('/').filter(Boolean);
            if (parts.length >= 2) {
                return { owner: parts[0], repo: parts[1].replace('.git', '') };
            }
            return null;
        } catch (e) {
            return null;
        }
    }

    async function fetchSkillMd(url) {
        const parsed = parseGitHubUrl(url);
        if (!parsed) {
            throw new Error('Invalid GitHub URL. Please provide a valid repository link.');
        }

        const { owner, repo } = parsed;
        const branches = ['main', 'master']; 

        for (const branch of branches) {
            const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/SKILL.md`;
            try {
                const response = await fetch(rawUrl);
                if (response.ok) {
                    const text = await response.text();
                    return { owner, repo, branch, content: text };
                }
                if (response.status === 429) {
                    throw new Error('Rate limit exceeded. Please try again later.');
                }
            } catch (error) {
                if (error.message === 'Failed to fetch') {
                   throw new Error('Network error or CORS issue. Check your connection.');
                }
                if (error.message.includes('Rate limit')) throw error;
            }
        }
        throw new Error('SKILL.md not found on main or master branches.');
    }

    function parseFrontmatter(content) {
        const match = content.match(/^---\s*[\r\n]+([\s\S]*?)[\r\n]+---/);
        const data = {};
        if (match) {
            const lines = match[1].split(/\r?\n/);
            for (const line of lines) {
                const idx = line.indexOf(':');
                if (idx > 0) {
                    const key = line.substring(0, idx).trim();
                    let val = line.substring(idx + 1).trim();
                    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
                        val = val.substring(1, val.length - 1);
                    }
                    data[key] = val;
                }
            }
        }
        return data;
    }

    // Fetch plugin metadata from GitHub repo — smart discovery across multiple locations
    async function fetchPluginJson(url) {
        const parsed = parseGitHubUrl(url);
        if (!parsed) {
            throw new Error('Invalid GitHub URL. Please provide a valid repository link.');
        }

        const { owner, repo } = parsed;
        const branches = ['main', 'master'];

        // Manifest locations to check, in priority order
        const manifestPaths = [
            'plugin.json',
            '.claude-plugin/plugin.json',
            '.codex-plugin/plugin.json',
            'package.json'
        ];

        for (const branch of branches) {
            for (const manifestPath of manifestPaths) {
                const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${manifestPath}`;
                try {
                    const response = await fetch(rawUrl);
                    if (response.ok) {
                        const json = await response.json();
                        // For package.json, only use it if it looks like a plugin (has skills dir or keywords)
                        if (manifestPath === 'package.json' && !json.name) continue;
                        // Normalize author field (can be string or object)
                        if (json.author && typeof json.author === 'object') {
                            json.author = json.author.name || owner;
                        }
                        return { owner, repo, branch, pluginData: json, manifestPath };
                    }
                } catch (error) {
                    if (error.message === 'Failed to fetch') {
                        throw new Error('Network error or CORS issue. Check your connection.');
                    }
                    if (error.message && error.message.includes('Rate limit')) {
                        throw new Error('Rate limit exceeded. Please try again later.');
                    }
                    // JSON parse errors or 404s — just try next location
                    continue;
                }
            }
        }
        throw new Error('No plugin manifest found. Looked for plugin.json, .claude-plugin/plugin.json, .codex-plugin/plugin.json, and package.json on main/master branches.');
    }

    // Discover skill names from the GitHub skills/ directory
    async function discoverSkillNames(owner, repo, branch) {
        // Use GitHub Contents API to list the skills/ directory
        const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/skills?ref=${branch}`;
        try {
            const response = await fetch(apiUrl);
            if (response.ok) {
                const items = await response.json();
                // Filter to directories only (each skill is a subdirectory)
                return items
                    .filter(item => item.type === 'dir')
                    .map(item => item.name);
            }
        } catch (error) {
            console.warn('Could not auto-discover skills from skills/ directory:', error);
        }
        return [];
    }

    // Fetch all skills listed in a plugin's manifest (or auto-discovered)
    async function fetchPluginSkills(owner, repo, branch, skillNames, onProgress) {
        const skills = [];
        for (let i = 0; i < skillNames.length; i++) {
            const skillName = skillNames[i];
            if (onProgress) onProgress(i, skillNames.length, skillName);

            // Try multiple file name conventions: SKILL.md, skill.md
            const fileCandidates = [
                `skills/${skillName}/SKILL.md`,
                `skills/${skillName}/skill.md`
            ];

            let fetched = false;
            for (const filePath of fileCandidates) {
                const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
                try {
                    const response = await fetch(rawUrl);
                    if (response.ok) {
                        const content = await response.text();
                        skills.push({ name: skillName, content });
                        fetched = true;
                        break;
                    }
                } catch (error) {
                    // Try next candidate
                }
            }
            if (!fetched) {
                console.warn(`Could not fetch skill: ${skillName} (tried SKILL.md and skill.md)`);
            }
        }
        if (onProgress) onProgress(skillNames.length, skillNames.length, 'Done');
        return skills;
    }

    // Add Plugin Modal Logic
    function setupAddPluginModal() {
        if (!openAddPluginBtn) return;

        openAddPluginBtn.addEventListener("click", () => {
            addPluginModalOverlay.classList.remove("hidden");
            pluginGithubUrlInput.value = "";
            pluginModalStatusMessage.className = "status-message";
            pluginModalStatusMessage.textContent = "";
            pluginProgress.classList.add("hidden");
            pluginProgressFill.style.width = "0%";
            pluginGithubUrlInput.focus();
        });

        const closePluginModal = () => {
            addPluginModalOverlay.classList.add("hidden");
        };

        closePluginModalBtn.addEventListener("click", closePluginModal);
        addPluginModalOverlay.addEventListener("click", (e) => {
            if (e.target === addPluginModalOverlay) closePluginModal();
        });
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && !addPluginModalOverlay.classList.contains("hidden")) {
                closePluginModal();
            }
        });

        fetchPluginBtn.addEventListener("click", async () => {
            const url = pluginGithubUrlInput.value.trim();
            if (!url) return;

            const btnText = fetchPluginBtn.querySelector(".btn-text");
            const spinner = fetchPluginBtn.querySelector(".spinner");

            // UI Loading state
            btnText.classList.add("hidden");
            spinner.classList.remove("hidden");
            fetchPluginBtn.disabled = true;
            pluginModalStatusMessage.className = "status-message";
            pluginModalStatusMessage.textContent = "";
            pluginProgress.classList.remove("hidden");
            pluginProgressFill.style.width = "5%";
            pluginProgressText.textContent = "Fetching plugin metadata...";

            try {
                // Step 1: Fetch plugin manifest
                const { owner, repo, branch, pluginData, manifestPath } = await fetchPluginJson(url);

                if (!pluginData.name) {
                    throw new Error(`Invalid manifest (${manifestPath}): missing "name" field.`);
                }

                pluginProgressFill.style.width = "15%";
                
                // Step 1.5: Discover skills
                let skillNames = pluginData.skills || [];
                if (!Array.isArray(skillNames) || skillNames.length === 0) {
                    pluginProgressText.textContent = "Discovering skills...";
                    skillNames = await discoverSkillNames(owner, repo, branch);
                }

                if (skillNames.length === 0) {
                    throw new Error('No skills listed in manifest or found in skills/ directory.');
                }

                pluginProgressFill.style.width = "20%";
                pluginProgressText.textContent = `Found ${skillNames.length} skill(s). Fetching...`;

                // Step 2: Fetch each skill
                const fetchedSkills = await fetchPluginSkills(owner, repo, branch, skillNames, (current, total, name) => {
                    const pct = 20 + Math.round((current / total) * 70);
                    pluginProgressFill.style.width = `${pct}%`;
                    if (current < total) {
                        pluginProgressText.textContent = `Loading skill ${current + 1}/${total}: ${name}...`;
                    }
                });

                if (fetchedSkills.length === 0) {
                    throw new Error('No skills could be fetched from this plugin repository.');
                }

                pluginProgressFill.style.width = "95%";
                pluginProgressText.textContent = "Building plugin...";

                // Step 3: Construct plugin + skill objects
                const pluginId = `${owner}-${repo}-${pluginData.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');

                const skillObjects = fetchedSkills.map(fetched => {
                    const parsed = parseFrontmatter(fetched.content);
                    const sName = parsed.name || fetched.name;
                    const sId = `${pluginId}-${sName}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');

                    return {
                        id: sId,
                        name: sName,
                        trigger: parsed.trigger || parsed.activation || `/${sName}`,
                        description: parsed.description || `Skill from plugin: ${pluginData.name}`,
                        category: parsed.category || pluginData.category || "Community",
                        tags: [
                            ...(parsed.tags ? (typeof parsed.tags === 'string' ? parsed.tags.split(',').map(s => s.trim()) : parsed.tags) : []),
                            "plugin",
                            owner
                        ],
                        source: `${owner}/${repo}`,
                        usage: parsed.usage || `Part of plugin: ${pluginData.name}`,
                        pluginId: pluginId,
                        pluginName: pluginData.name,
                        claude: {
                            path: `.claude/skills/${sName}/SKILL.md`,
                            content: fetched.content
                        },
                        antigravity: {
                            path: `.antigravitycli/skills/${sName}/SKILL.md`,
                            content: fetched.content
                        },
                        commandcode: {
                            path: `.commandcode/skills/${sId}/skill.md`,
                            content: fetched.content
                        },
                        codex: {
                            path: `.codex/skills/${sId}/SKILL.md`,
                            content: fetched.content
                        }
                    };
                });

                const pluginObj = {
                    id: pluginId,
                    name: pluginData.name,
                    description: pluginData.description || `Plugin from ${owner}/${repo}`,
                    version: pluginData.version || "1.0.0",
                    author: pluginData.author || owner,
                    source: `${owner}/${repo}`,
                    sourceUrl: url,
                    category: pluginData.category || "Community",
                    tags: pluginData.tags || ["plugin", owner],
                    skillCount: skillObjects.length,
                    skills: skillObjects
                };

                saveCustomPlugin(pluginObj);

                // Re-render
                renderSkills();
                renderPopularTags();

                pluginProgressFill.style.width = "100%";
                pluginProgressText.textContent = `Imported ${skillObjects.length} skill(s) from "${pluginData.name}"!`;
                pluginModalStatusMessage.textContent = "Plugin imported successfully!";
                pluginModalStatusMessage.classList.add("success", "show");

                setTimeout(() => closePluginModal(), 2000);

            } catch (error) {
                pluginModalStatusMessage.textContent = error.message;
                pluginModalStatusMessage.classList.add("error", "show");
                pluginProgress.classList.add("hidden");
            } finally {
                btnText.classList.remove("hidden");
                spinner.classList.add("hidden");
                fetchPluginBtn.disabled = false;
            }
        });
    }

    // Set up general Event Listeners
    function setupEventListeners() {
        // Search Input change
        searchInput.addEventListener("input", (e) => {
            state.searchQuery = e.target.value;
            if (state.searchQuery) {
                clearSearchBtn.style.display = "flex";
            } else {
                clearSearchBtn.style.display = "none";
            }
            renderSkills();
        });

        // Clear Search
        clearSearchBtn.addEventListener("click", () => {
            searchInput.value = "";
            state.searchQuery = "";
            clearSearchBtn.style.display = "none";
            renderSkills();
        });

        // Segmented Control Platform Filter
        platformFilter.querySelectorAll(".segment-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                platformFilter.querySelector(".segment-btn.active").classList.remove("active");
                btn.classList.add("active");
                state.platform = btn.getAttribute("data-platform");
                renderSkills();
            });
        });

        // Category Chips Click
        categoryChips.querySelectorAll(".chip").forEach(chip => {
            chip.addEventListener("click", () => {
                categoryChips.querySelector(".chip.active").classList.remove("active");
                chip.classList.add("active");
                state.category = chip.getAttribute("data-category");
                renderSkills();
            });
        });

        // Quick Tag Click
        quickTagsContainer.addEventListener("click", (e) => {
            const btn = e.target.closest(".tag-btn");
            if (btn) {
                const tag = btn.getAttribute("data-tag");
                searchInput.value = tag;
                state.searchQuery = tag;
                clearSearchBtn.style.display = "flex";
                renderSkills();
            }
        });

        // Drawer Close Click
        drawerCloseBtn.addEventListener("click", closeSkillDrawer);
        drawerOverlay.addEventListener("click", closeSkillDrawer);

        // Escape Key press to close drawer
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                closeSkillDrawer();
            }
        });
    }

    // HTML escape helper
    function escapeHtml(str) {
        if (!str) return "";
        return str
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    // Regex escape helper
    function escapeRegex(string) {
        return string.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
    }

    // Boot
    init();
});
