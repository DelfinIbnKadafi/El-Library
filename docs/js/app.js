import { createHighlighter } from "https://esm.sh/shiki@1.24.0";

const REPO_OWNER = "DelfinIbnKadafi";
const REPO_NAME = "El-Library";
const REPO_BRANCH = "main";
const LIB_DIR = "library";

const API_BASE = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents`;
const RAW_BASE = `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${REPO_BRANCH}`;

const NAV_CONFIG_PATH = "content.json";
const EL_GRAMMAR_PATH = "https://raw.githubusercontent.com/DelfinIbnKadafi/El-Language/main/el.tmlanguage.json";
const HOME_PATH = "content/getting-started/welcome.md";

const sidebarEl = document.getElementById("sidebar-content");
const contentEl = document.getElementById("content");
const searchInput = document.getElementById("search-input");
const searchResults = document.getElementById("search-results");
const navToggle = document.getElementById("nav-toggle");
const sidebar = document.getElementById("sidebar");
const navScrim = document.getElementById("nav-scrim");

let pages = [];
let groups = [];
let libraries = [];
let librariesLoaded = false;
let librariesLoading = null;
let highlighter = null;

function parseNavConfig(data) {
  const parsedGroups = [];
  for (const groupName of Object.keys(data)) {
    const group = { name: groupName, pages: [] };
    const groupPages = data[groupName] || {};
    for (const title of Object.keys(groupPages)) {
      const entry = groupPages[title] || {};
      group.pages.push({
        title,
        path: entry.file_md,
        desc: entry.desc || "",
        group: groupName,
      });
    }
    parsedGroups.push(group);
  }
  return parsedGroups;
}

function isNonEmptyString(v) { return typeof v === "string" && v.trim().length > 0; }
function isStringArray(v) { return Array.isArray(v) && v.length > 0 && v.every(isNonEmptyString); }

function validateLibrary(manifest, folderName) {
  const errors = [];
  if (!isNonEmptyString(manifest.name)) errors.push('missing "name"');
  if (!isNonEmptyString(manifest.version)) errors.push('missing "version"');
  if (!isNonEmptyString(manifest.description)) errors.push('missing "description"');
  if (!isNonEmptyString(manifest.author)) errors.push('missing "author"');
  const hasFiles = isStringArray(manifest.files);
  const hasPlugins = isStringArray(manifest.plugins);
  if (!hasFiles && !hasPlugins) errors.push('needs "files" or "plugins"');
  if (isNonEmptyString(manifest.name) && manifest.name !== folderName) {
    errors.push(`name "${manifest.name}" does not match folder "${folderName}"`);
  }
  return errors;
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { "Accept": "application/vnd.github+json" } });
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} for ${url}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function fetchText(url) {
  const res = await fetch(url);
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status} for ${url}`);
    err.status = res.status;
    throw err;
  }
  return res.text();
}

async function listLibraryFolders() {
  // Uses GitHub API to list folders in /library (equivalent to the GitHub tree page).
  const data = await fetchJson(`${API_BASE}/${LIB_DIR}?ref=${encodeURIComponent(REPO_BRANCH)}`);
  if (!Array.isArray(data)) throw new Error("Unexpected GitHub API response");
  return data.filter((item) => item.type === "dir").map((item) => item.name).sort();
}

async function fetchLibraryManifest(folder) {
  const url = `${RAW_BASE}/${LIB_DIR}/${encodeURIComponent(folder)}/library.json`;
  const res = await fetch(url);
  if (!res.ok) return { ok: false, error: `library.json not found (${res.status})` };
  try {
    const data = await res.json();
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: "invalid JSON" };
  }
}

async function fetchLibraryReadme(folder) {
  for (const name of ["README.md", "readme.md", "Readme.md"]) {
    try {
      const url = `${RAW_BASE}/${LIB_DIR}/${encodeURIComponent(folder)}/${name}`;
      const res = await fetch(url);
      if (res.ok) return { name, text: await res.text() };
    } catch { /* ignore */ }
  }
  return null;
}

async function fetchLibraryMdFiles(folder) {
  // List files in the library folder and pick .md files (besides README which we handle separately)
  try {
    const data = await fetchJson(`${API_BASE}/${LIB_DIR}/${encodeURIComponent(folder)}?ref=${encodeURIComponent(REPO_BRANCH)}`);
    if (!Array.isArray(data)) return [];
    return data
      .filter((item) => item.type === "file" && /\.md$/i.test(item.name) && !/^readme\.md$/i.test(item.name))
      .map((item) => item.name)
      .sort();
  } catch {
    return [];
  }
}

async function loadLibraries() {
  if (librariesLoaded) return libraries;
  if (librariesLoading) return librariesLoading;

  librariesLoading = (async () => {
    const folders = await listLibraryFolders();
    const results = await Promise.all(folders.map(async (folder) => {
      const manifestRes = await fetchLibraryManifest(folder);
      if (!manifestRes.ok) {
        console.warn(`[library:${folder}] skipped: ${manifestRes.error}`);
        return null;
      }
      const manifest = manifestRes.data;
      const errors = validateLibrary(manifest, folder);
      if (errors.length) {
        console.warn(`[library:${folder}] skipped: ${errors.join("; ")}`);
        return null;
      }
      return {
        name: manifest.name,
        description: manifest.description,
        version: manifest.version,
        author: manifest.author,
        type: (manifest.plugins && manifest.plugins.length) ? ((manifest.files && manifest.files.length) ? "module+plugin" : "plugin") : "module",
        files: manifest.files || [],
        plugins: manifest.plugins || [],
        folder,
        path: `library/${manifest.name}`,
      };
    }));

    libraries = results.filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
    librariesLoaded = true;
    injectLibrariesIntoNav();
    return libraries;
  })();

  try {
    return await librariesLoading;
  } finally {
    librariesLoading = null;
  }
}

function injectLibrariesIntoNav() {
  const group = groups.find((g) => g.name === "Official Libraries");
  if (!group) return;
  // Keep only the Browse Libraries page, then add discovered libraries
  const browse = group.pages.filter((p) => p.path === "content/libraries/index.md");
  group.pages = [
    ...browse,
    ...libraries.map((lib) => ({
      title: lib.name,
      path: lib.path,
      desc: lib.description,
      group: "Official Libraries",
      isLibrary: true,
    })),
  ];
  pages = groups.flatMap((g) => g.pages);
  renderSidebar(currentPathFromHash());
}

function renderSidebar(activePath) {
  sidebarEl.innerHTML = "";
  for (const group of groups) {
    const groupEl = document.createElement("div");
    groupEl.className = "nav-group";

    const titleEl = document.createElement("div");
    titleEl.className = "nav-group-title";
    titleEl.textContent = group.name;
    groupEl.appendChild(titleEl);

    for (const page of group.pages) {
      const link = document.createElement("a");
      link.className = "nav-link" + (page.path === activePath ? " active" : "");
      link.textContent = page.title;
      link.href = "#" + page.path;
      groupEl.appendChild(link);
    }
    sidebarEl.appendChild(groupEl);
  }
}

function runSearch(query) {
  const q = query.trim().toLowerCase();
  searchResults.innerHTML = "";
  if (!q) { searchResults.classList.add("hidden"); return; }

  const matches = pages.filter((p) =>
    p.title.toLowerCase().includes(q) ||
    (p.desc || "").toLowerCase().includes(q) ||
    p.group.toLowerCase().includes(q)
  );

  if (matches.length === 0) {
    const empty = document.createElement("div");
    empty.className = "search-empty";
    empty.textContent = "No results found";
    searchResults.appendChild(empty);
  } else {
    for (const page of matches.slice(0, 10)) {
      const item = document.createElement("div");
      item.className = "search-result-item";
      const isLib = page.group === "Official Libraries" && page.title !== "Browse Libraries";
      const badge = isLib ? '<span class="search-badge">verified</span>' : "";
      const descLine = page.desc ? escapeHtml(page.desc) : escapeHtml(page.group);
      item.innerHTML = `<span class="search-title-row"><span>${escapeHtml(page.title)}</span>${badge}</span><span class="group-label">${descLine}</span>`;
      item.addEventListener("click", () => {
        window.location.hash = page.path;
        searchInput.value = "";
        searchResults.classList.add("hidden");
      });
      searchResults.appendChild(item);
    }
  }
  searchResults.classList.remove("hidden");
}

searchInput.addEventListener("input", (e) => runSearch(e.target.value));
searchInput.addEventListener("focus", (e) => { if (e.target.value) runSearch(e.target.value); });
document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-wrap")) searchResults.classList.add("hidden");
});

navToggle.addEventListener("click", () => {
  const open = sidebar.classList.toggle("open");
  navScrim.classList.toggle("hidden", !open);
  navToggle.setAttribute("aria-expanded", String(open));
});
navScrim.addEventListener("click", () => {
  sidebar.classList.remove("open");
  navScrim.classList.add("hidden");
  navToggle.setAttribute("aria-expanded", "false");
});

function dirOf(path) {
  const idx = path.lastIndexOf("/");
  return idx === -1 ? "" : path.slice(0, idx + 1);
}

function resolveRelative(base, target) {
  if (/^https?:\/\//.test(target) || target.startsWith("/") || target.startsWith("#")) return target;
  if (!base) return target;
  // simple relative resolve
  const stack = base.replace(/\/$/, "").split("/").filter(Boolean);
  for (const part of target.split("/")) {
    if (part === "." || part === "") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return stack.join("/");
}

function renderErrorCard(title, reason) {
  return `
    <div class="notice-card notice-card--error">
      <div class="notice-label">${escapeHtml(title)}</div>
      <div class="notice-box">${escapeHtml(reason)}</div>
    </div>
  `;
}

function renderFooterNav(path) {
  const index = pages.findIndex((p) => p.path === path);
  if (index === -1) return "";
  const prev = pages[index - 1];
  const next = pages[index + 1];
  if (!prev && !next) return "";
  const prevHtml = prev
    ? `<a class="footer-nav-link footer-nav-link--prev" href="#${prev.path}">
         <span class="footer-nav-label">← Previous</span>
         <span class="footer-nav-title">${escapeHtml(prev.title)}</span>
       </a>`
    : "";
  const nextHtml = next
    ? `<a class="footer-nav-link footer-nav-link--next" href="#${next.path}">
         <span class="footer-nav-label">Next →</span>
         <span class="footer-nav-title">${escapeHtml(next.title)}</span>
       </a>`
    : "";
  return `<div class="page-footer-nav">${prevHtml}${nextHtml}</div>`;
}

function expandPageLinkButtons(md, baseDir) {
  const lines = md.split("\n");
  let inFence = false;
  return lines.map((line) => {
    if (/^```/.test(line.trim())) { inFence = !inFence; return line; }
    if (inFence) return line;
    return line.replace(/(?<!!)\[([\w\-./]+\.md)\](?!\()/g, (match, rawPath) => {
      const resolved = resolveRelative(baseDir, rawPath);
      const known = pages.find((p) => p.path === resolved);
      const label = known ? known.title : rawPath.split("/").pop().replace(/\.md$/, "");
      return `<a class="page-link-button" href="#${resolved}">${escapeHtml(label)} →</a>`;
    });
  }).join("\n");
}

function makeRenderer(baseDir) {
  const renderer = new marked.Renderer();
  renderer.image = (href, title, text) => {
    const src = resolveRelative(baseDir, href);
    return `<img src="${src}" alt="${escapeHtml(text || "")}"${title ? ` title="${escapeHtml(title)}"` : ""} />`;
  };
  renderer.link = (href, title, text) => {
    if (!href) return `<a>${text}</a>`;
    if (/^https?:\/\//.test(href)) return `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
    if (href.startsWith("#")) return `<a href="${href}">${text}</a>`;
    if (href.endsWith(".md")) return `<a href="#${resolveRelative(baseDir, href)}">${text}</a>`;
    return `<a href="${resolveRelative(baseDir, href)}">${text}</a>`;
  };
  renderer.code = (code, infostring) => {
    const lang = (infostring || "").trim().toLowerCase();
    if (lang === "mermaid") return `<div class="mermaid">${escapeHtml(code)}</div>`;
    const id = "code-" + Math.random().toString(36).slice(2, 9);
    return `<pre data-lang="${lang}" data-pending="${id}"><code id="${id}">${escapeHtml(code)}</code></pre>`;
  };
  return renderer;
}

async function highlightPendingBlocks(container) {
  const blocks = container.querySelectorAll("pre[data-pending]");
  for (const pre of blocks) {
    const lang = pre.getAttribute("data-lang");
    const raw = pre.querySelector("code").textContent;
    if (lang === "el" && highlighter) {
      try {
        const html = highlighter.codeToHtml(raw, { lang: "ellang", theme: "github-dark-default" });
        const tmp = document.createElement("div");
        tmp.innerHTML = html;
        const highlighted = tmp.querySelector("pre");
        if (highlighted) { pre.replaceWith(highlighted); continue; }
      } catch (err) { console.warn("Highlight failed:", err); }
    }
    pre.removeAttribute("data-pending");
  }
}

async function renderMermaidBlocks(container) {
  if (!window.mermaid) return;
  const blocks = container.querySelectorAll(".mermaid");
  if (!blocks.length) return;
  mermaid.initialize({ startOnLoad: false, theme: "neutral" });
  await mermaid.run({ nodes: blocks });
}

function initLibraryFilter() {
  const input = document.getElementById("lib-search");
  const grid = document.getElementById("lib-grid");
  const empty = document.getElementById("lib-empty");
  const status = document.getElementById("lib-status");
  if (!input || !grid) return;

  const apply = () => {
    const q = input.value.trim().toLowerCase();
    const cards = grid.querySelectorAll(".lib-card");
    let visible = 0;
    for (const card of cards) {
      const hay = `${card.dataset.name || ""} ${card.dataset.desc || ""} ${card.dataset.author || ""}`.toLowerCase();
      const show = !q || hay.includes(q);
      card.style.display = show ? "" : "none";
      if (show) visible++;
    }
    if (empty) empty.style.display = visible === 0 ? "" : "none";
  };

  input.addEventListener("input", apply);

  // Render cards if libraries are loaded
  if (librariesLoaded) {
    renderLibraryCards(grid, status);
    apply();
  }
}

function renderLibraryCards(grid, status) {
  grid.innerHTML = "";
  for (const lib of libraries) {
    const badge = lib.type.includes("plugin") ? "Plugin" : "Module";
    const card = document.createElement("a");
    card.className = "lib-card";
    card.href = `#${lib.path}`;
    card.dataset.name = lib.name;
    card.dataset.desc = lib.description;
    card.dataset.author = lib.author;
    card.innerHTML = `
      <div class="lib-card-top">
        <span class="lib-card-name">${escapeHtml(lib.name)}</span>
        <span class="lib-badge lib-badge-verified">verified</span>
      </div>
      <div class="lib-card-desc">${escapeHtml(lib.description)}</div>
      <div class="lib-card-bottom">
        <span class="lib-card-version">v${escapeHtml(lib.version)}</span>
        <span class="lib-card-dot">·</span>
        <span class="lib-card-type">${escapeHtml(badge)}</span>
        <span class="lib-card-dot">·</span>
        <span class="lib-card-author">${escapeHtml(lib.author)}</span>
      </div>
    `;
    grid.appendChild(card);
  }
  if (status) status.textContent = `${libraries.length} verified official ${libraries.length === 1 ? "library" : "libraries"} found.`;
}

function renderLibraryPage(lib) {
  const type = lib.type === "module+plugin" ? "Module + Plugin" : (lib.type === "plugin" ? "Plugin" : "Module");
  const sourceUrl = `https://github.com/${REPO_OWNER}/${REPO_NAME}/tree/${REPO_BRANCH}/${LIB_DIR}/${encodeURIComponent(lib.folder)}`;

  return `
    <h1>${escapeHtml(lib.name)}</h1>
    <p>${escapeHtml(lib.description)}</p>

    <div class="lib-meta">
      <span class="lib-badge lib-badge-verified" title="Official library from the EL Library repository">Verified official</span>
      <span class="lib-badge">v${escapeHtml(lib.version)}</span>
      <span class="lib-badge">${escapeHtml(type)}</span>
    </div>

    <h2>Install</h2>
    <pre data-lang="bash" data-pending="install-${escapeHtml(lib.name)}"><code id="install-${escapeHtml(lib.name)}">ellib install ${escapeHtml(lib.name)}</code></pre>

    <h2>Details</h2>
    <table>
      <thead><tr><th>Field</th><th>Value</th></tr></thead>
      <tbody>
        <tr><td>Name</td><td><code>${escapeHtml(lib.name)}</code></td></tr>
        <tr><td>Version</td><td><code>${escapeHtml(lib.version)}</code></td></tr>
        <tr><td>Author</td><td>${escapeHtml(lib.author)}</td></tr>
        <tr><td>Type</td><td>${escapeHtml(type)}</td></tr>
        ${lib.files.length ? `<tr><td>Files</td><td>${lib.files.map(f => `<code>${escapeHtml(f)}</code>`).join(", ")}</td></tr>` : ""}
        ${lib.plugins.length ? `<tr><td>Plugins</td><td>${lib.plugins.map(f => `<code>${escapeHtml(f)}</code>`).join(", ")}</td></tr>` : ""}
        <tr><td>Source</td><td><a href="${sourceUrl}" target="_blank" rel="noopener">library/${escapeHtml(lib.folder)}</a></td></tr>
      </tbody>
    </table>

    <div id="lib-readme"><p class="loading">Loading documentation…</p></div>
  `;
}

async function loadLibraryReadme(lib) {
  const container = document.getElementById("lib-readme");
  if (!container) return;

  try {
    const readme = await fetchLibraryReadme(lib.folder);
    if (!readme) {
      container.innerHTML = `
        <h2>Usage</h2>
        <pre data-lang="el" data-pending="usage-${escapeHtml(lib.name)}"><code id="usage-${escapeHtml(lib.name)}">library "${escapeHtml(lib.name)}";</code></pre>
      `;
      await highlightPendingBlocks(container);
      return;
    }

    // Strip top-level heading that repeats the library name
    let cleaned = readme.text.replace(/^\uFEFF/, "").trim();
    const headingRe = new RegExp(`^#\\s+${lib.name.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&")}\\s*\\n+`, "i");
    cleaned = cleaned.replace(headingRe, "");

    // Fix relative image/link URLs to point at raw.githubusercontent.com
    const baseRaw = `${RAW_BASE}/${LIB_DIR}/${encodeURIComponent(lib.folder)}/`;
    const basePage = `https://github.com/${REPO_OWNER}/${REPO_NAME}/tree/${REPO_BRANCH}/${LIB_DIR}/${encodeURIComponent(lib.folder)}/`;

    const renderer = new marked.Renderer();
    renderer.image = (href, title, text) => {
      const src = /^https?:\/\//.test(href) ? href : baseRaw + href.replace(/^\.\//, "");
      return `<img src="${src}" alt="${escapeHtml(text || "")}"${title ? ` title="${escapeHtml(title)}"` : ""} loading="lazy" />`;
    };
    renderer.link = (href, title, text) => {
      if (!href) return `<a>${text}</a>`;
      if (/^https?:\/\//.test(href) || href.startsWith("#")) {
        const ext = /^https?:\/\//.test(href) ? ' target="_blank" rel="noopener"' : "";
        return `<a href="${href}"${ext}>${text}</a>`;
      }
      // relative links point to GitHub source (md files in repo, etc.)
      const resolved = /^https?:\/\//.test(href) ? href : basePage + href.replace(/^\.\//, "");
      return `<a href="${resolved}" target="_blank" rel="noopener">${text}</a>`;
    };
    renderer.code = (code, infostring) => {
      const lang = (infostring || "").trim().toLowerCase();
      if (lang === "mermaid") return `<div class="mermaid">${escapeHtml(code)}</div>`;
      const id = "code-" + Math.random().toString(36).slice(2, 9);
      return `<pre data-lang="${lang}" data-pending="${id}"><code id="${id}">${escapeHtml(code)}</code></pre>`;
    };

    container.innerHTML = `<h2>Documentation</h2>` + marked.parse(cleaned, { renderer });
    await highlightPendingBlocks(container);
    await renderMermaidBlocks(container);
  } catch (err) {
    console.warn("Failed to load README:", err);
    container.innerHTML = renderErrorCard("README", "Could not load documentation from GitHub.");
  }
}

async function loadPage(path) {
  contentEl.innerHTML = '<p class="loading">Loading…</p>';

  try {
    // Library route: library/<name>
    if (path.startsWith("library/")) {
      const name = decodeURIComponent(path.slice("library/".length));
      // Ensure libraries are loaded
      if (!librariesLoaded) {
        contentEl.innerHTML = '<p class="loading">Loading library catalog from GitHub…</p>';
        await loadLibraries();
      }
      const lib = libraries.find((l) => l.name === name);
      if (!lib) {
        contentEl.innerHTML = renderErrorCard(name, "Library not found or not verified (invalid/missing library.json).");
        renderSidebar(path);
        document.title = `${name} — EL Library Docs`;
        return;
      }

      contentEl.innerHTML = renderLibraryPage(lib) + renderFooterNav(path);
      await highlightPendingBlocks(contentEl);
      renderSidebar(path);
      document.title = `${lib.name} — EL Library Docs`;
      // Load README async (after main content shown)
      loadLibraryReadme(lib);

      sidebar.classList.remove("open");
      navScrim.classList.add("hidden");
      window.scrollTo(0, 0);
      return;
    }

    // Markdown page route
    const res = await fetch(path);
    if (!res.ok) throw new Error("not found");
    const md = await res.text();

    const baseDir = dirOf(path);
    const html = marked.parse(expandPageLinkButtons(md, baseDir), { renderer: makeRenderer(baseDir) });
    contentEl.innerHTML = html + renderFooterNav(path);

    await highlightPendingBlocks(contentEl);
    await renderMermaidBlocks(contentEl);
    initLibraryFilter();

    // If this is the browse page, load libraries and render cards
    if (path === "content/libraries/index.md") {
      const grid = document.getElementById("lib-grid");
      const status = document.getElementById("lib-status");
      try {
        await loadLibraries();
        if (grid) renderLibraryCards(grid, status);
        // re-apply filter if user typed while loading
        const input = document.getElementById("lib-search");
        if (input && input.value) input.dispatchEvent(new Event("input"));
      } catch (err) {
        console.error("Failed to load libraries:", err);
        if (status) status.innerHTML = `<span style="color:#8A2A2A;">Could not load library list from GitHub (${escapeHtml(err.message || "error")}). GitHub API rate limits may apply for unauthenticated requests.</span>`;
      }
    }

    renderSidebar(path);
    const activePage = pages.find((p) => p.path === path);
    document.title = activePage ? `${activePage.title} — EL Library Docs` : "EL Library Docs";
  } catch (err) {
    console.error("Failed to load", path, err);
    contentEl.innerHTML = renderErrorCard(path, "Can't load this page.");
  }

  sidebar.classList.remove("open");
  navScrim.classList.add("hidden");
  window.scrollTo(0, 0);
}

function currentPathFromHash() {
  return window.location.hash.replace(/^#/, "") || HOME_PATH;
}

window.addEventListener("hashchange", () => loadPage(currentPathFromHash()));

document.querySelector("[data-home]").addEventListener("click", (e) => {
  e.preventDefault();
  window.location.hash = HOME_PATH;
});

async function init() {
  const navData = await fetch(NAV_CONFIG_PATH).then((r) => r.json());
  groups = parseNavConfig(navData);
  pages = groups.flatMap((g) => g.pages);
  renderSidebar(null);

  try {
    highlighter = await createHighlighter({ themes: ["github-dark-default"], langs: [] });
    const grammar = await fetch(EL_GRAMMAR_PATH).then((r) => r.json());
    grammar.name = "ellang";
    await highlighter.loadLanguage(grammar);
  } catch (err) {
    console.warn("EL syntax highlighter didn't load, falling back to plain code blocks:", err);
  }

  // Load the page first, then fetch library catalog in background (also triggered by browse page)
  await loadPage(currentPathFromHash());
  // Preload library list in background so sidebar/search includes libraries
  loadLibraries().catch((err) => console.warn("Background library load failed:", err));
}

init();
