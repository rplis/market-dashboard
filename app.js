const DEFAULT_TILES = [
  { id: "btc", label: "BTC", kind: "crypto", coinId: "bitcoin" },
  { id: "wld", label: "WLD", kind: "crypto", coinId: "worldcoin-wld" },
  { id: "ant", label: "ANT", kind: "stock", symbol: "ANT" },
  { id: "bac", label: "BAC", kind: "stock", symbol: "BAC" },
  { id: "burl", label: "BURL", kind: "stock", symbol: "BURL" },
  { id: "cw", label: "CW", kind: "stock", symbol: "CW" },
  { id: "mrvl", label: "MRVL", kind: "stock", symbol: "MRVL" },
  { id: "mu", label: "MU", kind: "stock", symbol: "MU" },
  { id: "nssc", label: "NSSC", kind: "stock", symbol: "NSSC" },
  { id: "lasr", label: "LASR", kind: "stock", symbol: "LASR" },
  { id: "nvda", label: "NVDA", kind: "stock", symbol: "NVDA" },
  { id: "orcl", label: "ORCL", kind: "stock", symbol: "ORCL" },
  { id: "umc", label: "UMC", kind: "stock", symbol: "UMC" },
];

const REFRESH_MS = 60_000;
const FINNHUB_KEY_STORAGE = "market-dashboard:finnhub-key";
const TILES_STORAGE = "market-dashboard:tiles";
const COINGECKO_URL = "https://api.coingecko.com/api/v3/simple/price";
const COINGECKO_SEARCH_URL = "https://api.coingecko.com/api/v3/search";
const FINNHUB_URL = "https://finnhub.io/api/v1/quote";
const FINNHUB_PROFILE_URL = "https://finnhub.io/api/v1/stock/profile2";
const GOOGLE_EXCHANGE_HINTS = {
  ANT: "NASDAQ",
  BAC: "NYSE",
  BURL: "NYSE",
  CW: "NYSE",
  LASR: "NASDAQ",
  MRVL: "NASDAQ",
  MU: "NASDAQ",
  NSSC: "NASDAQ",
  NVDA: "NASDAQ",
  ORCL: "NYSE",
  UMC: "NYSE",
};

let tiles = loadTiles();
let addOpen = false;
const state = {};

const els = {
  tiles: document.getElementById("tiles"),
  status: document.getElementById("status-text"),
  refreshBtn: document.getElementById("refresh-btn"),
  keyToggleBtn: document.getElementById("key-toggle-btn"),
  keyPanel: document.getElementById("key-panel"),
  keyInput: document.getElementById("finnhub-key"),
  saveKeyBtn: document.getElementById("save-key-btn"),
  clearKeyBtn: document.getElementById("clear-key-btn"),
};

function cloneDefaults() {
  return DEFAULT_TILES.map((tile) => ({ ...tile }));
}

function isValidTile(tile) {
  if (!tile || typeof tile !== "object") return false;
  if (!tile.id || !tile.label || (tile.kind !== "crypto" && tile.kind !== "stock")) return false;
  if (tile.kind === "crypto") return typeof tile.coinId === "string" && tile.coinId.length > 0;
  return typeof tile.symbol === "string" && tile.symbol.length > 0;
}

function loadTiles() {
  let loaded;
  try {
    const raw = localStorage.getItem(TILES_STORAGE);
    if (!raw) loaded = cloneDefaults();
    else {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) loaded = cloneDefaults();
      else {
        const cleaned = parsed.filter(isValidTile);
        loaded = cleaned.length ? cleaned : cloneDefaults();
      }
    }
  } catch {
    loaded = cloneDefaults();
  }
  loaded.sort((a, b) => a.label.localeCompare(b.label, "en", { sensitivity: "base" }));
  return loaded;
}

function sortTiles() {
  tiles.sort((a, b) => a.label.localeCompare(b.label, "en", { sensitivity: "base" }));
}

function saveTiles() {
  sortTiles();
  localStorage.setItem(TILES_STORAGE, JSON.stringify(tiles));
}

function ensureState(id) {
  if (!state[id]) {
    state[id] = { price: null, changePct: null, updatedAt: null, error: false };
  }
}

function syncStateKeys() {
  for (const tile of tiles) ensureState(tile.id);
  for (const id of Object.keys(state)) {
    if (!tiles.some((tile) => tile.id === id)) delete state[id];
  }
}

function getFinnhubKey() {
  return localStorage.getItem(FINNHUB_KEY_STORAGE)?.trim() || "";
}

function setFinnhubKey(value) {
  const trimmed = value.trim();
  if (trimmed) localStorage.setItem(FINNHUB_KEY_STORAGE, trimmed);
  else localStorage.removeItem(FINNHUB_KEY_STORAGE);
  syncKeyUi();
}

function syncKeyUi() {
  const key = getFinnhubKey();
  els.keyInput.value = key;
  els.keyToggleBtn.textContent = key ? "Zmień klucz" : "Finnhub";
  if (!key) {
    els.keyPanel.hidden = false;
    els.keyToggleBtn.setAttribute("aria-expanded", "true");
  }
}

function formatPrice(value) {
  if (value == null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: value >= 1000 ? 0 : 2,
    maximumFractionDigits: value >= 1000 ? 0 : value >= 1 ? 2 : 4,
  }).format(value);
}

function formatChange(value) {
  if (value == null || Number.isNaN(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

function formatTime(date) {
  if (!date) return "brak danych";
  return new Intl.DateTimeFormat("pl-PL", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

function changeClass(value) {
  if (value == null || Number.isNaN(value) || value === 0) return "flat";
  return value > 0 ? "up" : "down";
}

function changeNote(tile) {
  return tile.kind === "crypto" ? "24h" : "dzień";
}

function meanChangePct() {
  const values = [];
  for (const tile of tiles) {
    const value = state[tile.id]?.changePct;
    if (typeof value === "number" && Number.isFinite(value)) values.push(value);
  }
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function renderMeanChange() {
  const wrap = document.getElementById("mean-change");
  const el = document.getElementById("mean-change-value");
  if (!wrap || !el) return;
  const mean = meanChangePct();
  const tone = changeClass(mean);
  el.textContent = formatChange(mean);
  wrap.classList.remove("up", "down", "flat");
  wrap.classList.add(tone);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderTiles() {
  syncStateKeys();

  const tileHtml = tiles
    .map((tile) => {
      const data = state[tile.id];
      const errorClass = data.error ? " error" : "";
      return `
      <article class="tile tile-link${errorClass}" data-id="${escapeHtml(tile.id)}" data-open="${escapeHtml(tile.id)}" role="link" tabindex="0" aria-label="Wykres ${escapeHtml(tile.label)} w Google Finance">
        <div class="tile-top">
          <div class="tile-label">${escapeHtml(tile.label)}</div>
          <button type="button" class="tile-remove" data-remove="${escapeHtml(tile.id)}" aria-label="Usuń ${escapeHtml(tile.label)}">×</button>
        </div>
        <div class="tile-price">${formatPrice(data.price)}</div>
        <div class="tile-meta">
          <div class="tile-change ${changeClass(data.changePct)}">
            ${formatChange(data.changePct)}
            <span class="tile-change-note">${changeNote(tile)}</span>
          </div>
          <div class="tile-time">${formatTime(data.updatedAt)}</div>
        </div>
      </article>`;
    })
    .join("");

  const addHtml = addOpen
    ? `
    <article class="tile tile-add tile-add-form">
      <div class="add-kind">
        <button type="button" class="chip" data-kind="stock">Akcje</button>
        <button type="button" class="chip" data-kind="crypto">Krypto</button>
      </div>
      <input id="add-input" class="add-input" type="text" autocomplete="off" spellcheck="false" placeholder="Ticker / nazwa" />
      <div class="add-actions">
        <button type="button" id="add-confirm" class="btn">Dodaj</button>
        <button type="button" id="add-cancel" class="btn btn-ghost">Anuluj</button>
      </div>
      <p id="add-error" class="add-error" hidden></p>
    </article>`
    : `
    <button type="button" class="tile tile-add" id="add-tile" aria-label="Dodaj asset">
      <span class="add-plus">+</span>
    </button>`;

  els.tiles.innerHTML = tileHtml + addHtml;
  renderMeanChange();

  if (addOpen) {
    const input = document.getElementById("add-input");
    const stockChip = els.tiles.querySelector('[data-kind="stock"]');
    stockChip?.classList.add("active");
    input?.focus();
  }
}

function setStatus(message, isWarn = false) {
  els.status.textContent = message;
  els.status.classList.toggle("warn", isWarn);
}

function slugId(prefix, value) {
  return `${prefix}-${value}`.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
}

function mapGoogleExchange(raw) {
  const value = (raw || "").toUpperCase();
  if (value.includes("NASDAQ")) return "NASDAQ";
  if (value.includes("NEW YORK") || value.includes("NYSE")) return "NYSE";
  if (value.includes("AMERICAN") || value.includes("AMEX")) return "NYSEAMERICAN";
  if (value.includes("OTC")) return "OTCMKTS";
  return null;
}

async function resolveGoogleExchange(symbol) {
  if (GOOGLE_EXCHANGE_HINTS[symbol]) return GOOGLE_EXCHANGE_HINTS[symbol];
  const key = getFinnhubKey();
  if (!key) return "NASDAQ";
  try {
    const res = await fetch(
      `${FINNHUB_PROFILE_URL}?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(key)}`
    );
    if (!res.ok) return "NASDAQ";
    const json = await res.json();
    return mapGoogleExchange(json.exchange) || "NASDAQ";
  } catch {
    return "NASDAQ";
  }
}

async function googleFinanceUrl(tile) {
  if (tile.kind === "crypto") {
    return `https://www.google.com/finance/quote/${encodeURIComponent(tile.label)}-USD?window=1D`;
  }
  const exchange = tile.exchange || (await resolveGoogleExchange(tile.symbol));
  if (tile.exchange !== exchange) {
    tile.exchange = exchange;
    saveTiles();
  }
  return `https://www.google.com/finance/quote/${encodeURIComponent(tile.symbol)}:${encodeURIComponent(exchange)}?window=1D`;
}

async function openTileChart(id) {
  const tile = tiles.find((item) => item.id === id);
  if (!tile) return;
  const url = await googleFinanceUrl(tile);
  window.open(url, "_blank", "noopener,noreferrer");
}

function hasDuplicate(tile) {
  return tiles.some((existing) => {
    if (existing.kind !== tile.kind) return false;
    if (tile.kind === "crypto") return existing.coinId === tile.coinId;
    return existing.symbol.toUpperCase() === tile.symbol.toUpperCase();
  });
}

function selectedKind() {
  return els.tiles.querySelector(".chip.active")?.getAttribute("data-kind") || "stock";
}

function setAddError(message) {
  const el = document.getElementById("add-error");
  if (!el) return;
  if (!message) {
    el.hidden = true;
    el.textContent = "";
    return;
  }
  el.hidden = false;
  el.textContent = message;
}

async function resolveCrypto(query) {
  const q = query.trim();
  if (!q) throw new Error("Podaj symbol lub nazwę");

  const res = await fetch(`${COINGECKO_SEARCH_URL}?query=${encodeURIComponent(q)}`);
  if (!res.ok) throw new Error(`CoinGecko ${res.status}`);
  const json = await res.json();
  const coins = Array.isArray(json.coins) ? json.coins : [];
  if (!coins.length) throw new Error("Nie znaleziono");

  const needle = q.toLowerCase();
  const match =
    coins.find((c) => c.symbol?.toLowerCase() === needle) ||
    coins.find((c) => c.id?.toLowerCase() === needle) ||
    coins.find((c) => c.name?.toLowerCase() === needle) ||
    coins[0];

  const priceRes = await fetch(
    `${COINGECKO_URL}?ids=${encodeURIComponent(match.id)}&vs_currencies=usd&include_24hr_change=true`
  );
  if (!priceRes.ok) throw new Error(`CoinGecko ${priceRes.status}`);
  const priceJson = await priceRes.json();
  if (!priceJson[match.id] || typeof priceJson[match.id].usd !== "number") {
    throw new Error("Brak ceny USD");
  }

  return {
    id: slugId("crypto", match.id),
    label: (match.symbol || match.name || q).toUpperCase(),
    kind: "crypto",
    coinId: match.id,
  };
}

async function resolveStock(symbolRaw) {
  const symbol = symbolRaw.trim().toUpperCase();
  if (!symbol) throw new Error("Podaj ticker");
  const key = getFinnhubKey();
  if (!key) throw new Error("Najpierw zapisz klucz Finnhub");

  const res = await fetch(
    `${FINNHUB_URL}?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(key)}`
  );
  if (!res.ok) throw new Error(`Finnhub ${res.status}`);
  const json = await res.json();
  if (typeof json.c !== "number" || json.c === 0) throw new Error("Nie znaleziono tickera");

  const exchange = await resolveGoogleExchange(symbol);
  return { id: slugId("stock", symbol), label: symbol, kind: "stock", symbol, exchange };
}

async function confirmAdd() {
  const input = document.getElementById("add-input");
  const btn = document.getElementById("add-confirm");
  if (!input || !btn) return;

  btn.disabled = true;
  setAddError("");

  try {
    const kind = selectedKind();
    const tile = kind === "crypto" ? await resolveCrypto(input.value) : await resolveStock(input.value);
    if (hasDuplicate(tile)) throw new Error("Już na liście");
    tiles.push(tile);
    saveTiles();
    ensureState(tile.id);
    addOpen = false;
    renderTiles();
    await refreshAll();
  } catch (err) {
    console.error(err);
    setAddError(err.message || "Błąd");
  } finally {
    btn.disabled = false;
  }
}

function removeAsset(id) {
  const tile = tiles.find((t) => t.id === id);
  if (!tile) return;
  if (!window.confirm(`Usunąć ${tile.label}?`)) return;
  tiles = tiles.filter((t) => t.id !== id);
  saveTiles();
  delete state[id];
  renderTiles();
  if (tiles.length) refreshAll();
  else setStatus("Brak assetów");
}

async function fetchCryptoPrices() {
  const cryptoTiles = tiles.filter((tile) => tile.kind === "crypto");
  if (!cryptoTiles.length) return;

  const ids = cryptoTiles.map((tile) => tile.coinId).join(",");
  const res = await fetch(
    `${COINGECKO_URL}?ids=${encodeURIComponent(ids)}&vs_currencies=usd&include_24hr_change=true`
  );
  if (!res.ok) throw new Error(`CoinGecko ${res.status}`);
  const json = await res.json();
  const now = new Date();

  for (const tile of cryptoTiles) {
    const row = json[tile.coinId];
    if (!row || typeof row.usd !== "number") {
      state[tile.id].error = true;
      continue;
    }
    state[tile.id] = {
      price: row.usd,
      changePct: typeof row.usd_24h_change === "number" ? row.usd_24h_change : null,
      updatedAt: now,
      error: false,
    };
  }
}

async function fetchStockQuote(tile) {
  const key = getFinnhubKey();
  if (!key) {
    state[tile.id].error = true;
    return { missingKey: true };
  }

  const res = await fetch(
    `${FINNHUB_URL}?symbol=${encodeURIComponent(tile.symbol)}&token=${encodeURIComponent(key)}`
  );
  if (!res.ok) throw new Error(`Finnhub ${res.status}`);
  const json = await res.json();

  if (typeof json.c !== "number" || json.c === 0) {
    state[tile.id].error = true;
    return { missingKey: false };
  }

  const price = json.c;
  const prevClose = typeof json.pc === "number" ? json.pc : null;
  const changePct =
    typeof json.dp === "number"
      ? json.dp
      : prevClose && prevClose !== 0
        ? ((price - prevClose) / prevClose) * 100
        : null;

  state[tile.id] = {
    price,
    changePct,
    updatedAt: new Date(),
    error: false,
  };
  return { missingKey: false };
}

async function refreshAll() {
  els.refreshBtn.disabled = true;
  setStatus("Odświeżanie…");
  syncStateKeys();

  const errors = [];
  let missingKey = false;

  try {
    await fetchCryptoPrices();
  } catch (err) {
    console.error(err);
    for (const tile of tiles.filter((t) => t.kind === "crypto")) state[tile.id].error = true;
    errors.push("krypto");
  }

  for (const tile of tiles.filter((t) => t.kind === "stock")) {
    try {
      const result = await fetchStockQuote(tile);
      if (result?.missingKey) missingKey = true;
    } catch (err) {
      console.error(err);
      state[tile.id].error = true;
      errors.push(tile.label);
    }
  }

  renderTiles();
  renderMeanChange();

  const stamp = formatTime(new Date());
  if (!tiles.length) setStatus("Brak assetów");
  else if (missingKey) setStatus(`Brak klucza Finnhub · ${stamp}`, true);
  else if (errors.length) setStatus(`Błąd: ${errors.join(", ")} · ostatnia próba ${stamp}`, true);
  else setStatus(`Zaktualizowano ${stamp}`);

  els.refreshBtn.disabled = false;
}

function bindUi() {
  els.refreshBtn.addEventListener("click", () => refreshAll());

  els.keyToggleBtn.addEventListener("click", () => {
    const next = els.keyPanel.hidden;
    els.keyPanel.hidden = !next;
    els.keyToggleBtn.setAttribute("aria-expanded", String(next));
    if (next) els.keyInput.focus();
  });

  els.saveKeyBtn.addEventListener("click", () => {
    setFinnhubKey(els.keyInput.value);
    els.keyPanel.hidden = true;
    els.keyToggleBtn.setAttribute("aria-expanded", "false");
    refreshAll();
  });

  els.clearKeyBtn.addEventListener("click", () => {
    setFinnhubKey("");
    els.keyInput.focus();
    refreshAll();
  });

  els.keyInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") els.saveKeyBtn.click();
  });

  els.tiles.addEventListener("click", (event) => {
    const removeBtn = event.target.closest("[data-remove]");
    if (removeBtn) {
      event.stopPropagation();
      removeAsset(removeBtn.getAttribute("data-remove"));
      return;
    }

    if (event.target.closest("#add-tile")) {
      addOpen = true;
      renderTiles();
      return;
    }

    const chip = event.target.closest(".chip");
    if (chip) {
      els.tiles.querySelectorAll(".chip").forEach((el) => el.classList.remove("active"));
      chip.classList.add("active");
      document.getElementById("add-input")?.focus();
      return;
    }

    if (event.target.closest("#add-confirm")) {
      confirmAdd();
      return;
    }

    if (event.target.closest("#add-cancel")) {
      addOpen = false;
      renderTiles();
      return;
    }

    if (event.target.closest(".tile-add-form")) return;

    const openTile = event.target.closest("[data-open]");
    if (openTile) {
      openTileChart(openTile.getAttribute("data-open"));
    }
  });

  els.tiles.addEventListener("keydown", (event) => {
    if (event.target.id === "add-input" && event.key === "Enter") {
      confirmAdd();
      return;
    }
    if ((event.key === "Enter" || event.key === " ") && event.target.matches("[data-open]")) {
      event.preventDefault();
      openTileChart(event.target.getAttribute("data-open"));
    }
  });
}

function init() {
  syncStateKeys();
  renderTiles();
  syncKeyUi();
  bindUi();
  refreshAll();
  setInterval(refreshAll, REFRESH_MS);
}

init();
