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

let tiles = loadTiles();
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
  assetsToggleBtn: document.getElementById("assets-toggle-btn"),
  assetsPanel: document.getElementById("assets-panel"),
  assetKind: document.getElementById("asset-kind"),
  assetInput: document.getElementById("asset-input"),
  addAssetBtn: document.getElementById("add-asset-btn"),
  resetAssetsBtn: document.getElementById("reset-assets-btn"),
  assetsHint: document.getElementById("assets-hint"),
  assetsFeedback: document.getElementById("assets-feedback"),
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
  try {
    const raw = localStorage.getItem(TILES_STORAGE);
    if (!raw) return cloneDefaults();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return cloneDefaults();
    const cleaned = parsed.filter(isValidTile);
    return cleaned.length ? cleaned : cloneDefaults();
  } catch {
    return cloneDefaults();
  }
}

function saveTiles() {
  localStorage.setItem(TILES_STORAGE, JSON.stringify(tiles));
}

function ensureState(id) {
  if (!state[id]) {
    state[id] = {
      price: null,
      changePct: null,
      updatedAt: null,
      error: false,
    };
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
  if (trimmed) {
    localStorage.setItem(FINNHUB_KEY_STORAGE, trimmed);
  } else {
    localStorage.removeItem(FINNHUB_KEY_STORAGE);
  }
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

function syncAssetHint() {
  els.assetsHint.textContent =
    els.assetKind.value === "crypto"
      ? "Krypto: symbol lub nazwa CoinGecko (ETH, bitcoin, worldcoin)."
      : "Akcje: ticker Finnhub (NVDA, AAPL). Wymaga klucza Finnhub.";
  els.assetInput.placeholder = els.assetKind.value === "crypto" ? "np. ETH" : "np. AAPL";
}

function setAssetsFeedback(message, isWarn = false) {
  if (!message) {
    els.assetsFeedback.hidden = true;
    els.assetsFeedback.textContent = "";
    return;
  }
  els.assetsFeedback.hidden = false;
  els.assetsFeedback.textContent = message;
  els.assetsFeedback.classList.toggle("warn", isWarn);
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

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderTiles() {
  syncStateKeys();
  if (tiles.length === 0) {
    els.tiles.innerHTML = `<p class="empty">Brak assetów. Dodaj je w panelu „Assety”.</p>`;
    return;
  }

  els.tiles.innerHTML = tiles
    .map((tile) => {
      const data = state[tile.id];
      const errorClass = data.error ? " error" : "";
      return `
      <article class="tile${errorClass}" data-id="${escapeHtml(tile.id)}">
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
      </article>
    `;
    })
    .join("");
}

function setStatus(message, isWarn = false) {
  els.status.textContent = message;
  els.status.classList.toggle("warn", isWarn);
}

function slugId(prefix, value) {
  return `${prefix}-${value}`.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
}

function hasDuplicate(tile) {
  return tiles.some((existing) => {
    if (existing.kind !== tile.kind) return false;
    if (tile.kind === "crypto") return existing.coinId === tile.coinId;
    return existing.symbol.toUpperCase() === tile.symbol.toUpperCase();
  });
}

async function resolveCrypto(query) {
  const q = query.trim();
  if (!q) throw new Error("Podaj symbol lub nazwę krypto");

  const url = `${COINGECKO_SEARCH_URL}?query=${encodeURIComponent(q)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`CoinGecko search ${res.status}`);
  const json = await res.json();
  const coins = Array.isArray(json.coins) ? json.coins : [];
  if (!coins.length) throw new Error("Nie znaleziono krypto");

  const needle = q.toLowerCase();
  const match =
    coins.find((c) => c.symbol?.toLowerCase() === needle) ||
    coins.find((c) => c.id?.toLowerCase() === needle) ||
    coins.find((c) => c.name?.toLowerCase() === needle) ||
    coins[0];

  const priceRes = await fetch(
    `${COINGECKO_URL}?ids=${encodeURIComponent(match.id)}&vs_currencies=usd&include_24hr_change=true`
  );
  if (!priceRes.ok) throw new Error(`CoinGecko price ${priceRes.status}`);
  const priceJson = await priceRes.json();
  if (!priceJson[match.id] || typeof priceJson[match.id].usd !== "number") {
    throw new Error("Brak ceny USD dla tego krypto");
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
  if (!symbol) throw new Error("Podaj ticker akcji");

  const key = getFinnhubKey();
  if (!key) throw new Error("Najpierw zapisz klucz Finnhub");

  const url = `${FINNHUB_URL}?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(key)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Finnhub ${res.status}`);
  const json = await res.json();
  if (typeof json.c !== "number" || json.c === 0) {
    throw new Error("Nie znaleziono tickera / brak notowania");
  }

  return {
    id: slugId("stock", symbol),
    label: symbol,
    kind: "stock",
    symbol,
  };
}

async function addAsset() {
  const kind = els.assetKind.value;
  const query = els.assetInput.value.trim();
  els.addAssetBtn.disabled = true;
  setAssetsFeedback("Dodawanie…");

  try {
    const tile = kind === "crypto" ? await resolveCrypto(query) : await resolveStock(query);
    if (hasDuplicate(tile)) throw new Error("Ten asset już jest na liście");
    tiles.push(tile);
    saveTiles();
    ensureState(tile.id);
    els.assetInput.value = "";
    setAssetsFeedback(`Dodano ${tile.label}`);
    renderTiles();
    await refreshAll();
  } catch (err) {
    console.error(err);
    setAssetsFeedback(err.message || "Nie udało się dodać", true);
  } finally {
    els.addAssetBtn.disabled = false;
  }
}

function removeAsset(id) {
  tiles = tiles.filter((tile) => tile.id !== id);
  saveTiles();
  delete state[id];
  renderTiles();
  setAssetsFeedback("Usunięto asset");
  if (tiles.length) refreshAll();
  else setStatus("Brak assetów");
}

function resetAssets() {
  tiles = cloneDefaults();
  saveTiles();
  for (const id of Object.keys(state)) delete state[id];
  syncStateKeys();
  setAssetsFeedback("Przywrócono listę domyślną");
  renderTiles();
  refreshAll();
}

async function fetchCryptoPrices() {
  const cryptoTiles = tiles.filter((tile) => tile.kind === "crypto");
  if (cryptoTiles.length === 0) return;

  const ids = cryptoTiles.map((tile) => tile.coinId).join(",");
  const url = `${COINGECKO_URL}?ids=${encodeURIComponent(ids)}&vs_currencies=usd&include_24hr_change=true`;
  const res = await fetch(url);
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

  const url = `${FINNHUB_URL}?symbol=${encodeURIComponent(tile.symbol)}&token=${encodeURIComponent(key)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Finnhub ${res.status}`);
  const json = await res.json();

  if (typeof json.c !== "number" || json.c === 0) {
    state[tile.id].error = true;
    return { missingKey: false };
  }

  const price = json.c;
  const prevClose = typeof json.pc === "number" ? json.pc : null;
  const changePct =
    prevClose && prevClose !== 0 ? ((price - prevClose) / prevClose) * 100 : null;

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
    for (const tile of tiles.filter((t) => t.kind === "crypto")) {
      state[tile.id].error = true;
    }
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

  const stamp = formatTime(new Date());
  if (!tiles.length) {
    setStatus("Brak assetów");
  } else if (missingKey) {
    setStatus(`Brak klucza Finnhub · ${stamp}`, true);
  } else if (errors.length) {
    setStatus(`Błąd: ${errors.join(", ")} · ostatnia próba ${stamp}`, true);
  } else {
    setStatus(`Zaktualizowano ${stamp}`);
  }

  els.refreshBtn.disabled = false;
}

function togglePanel(panel, button, open) {
  const next = open ?? panel.hidden;
  panel.hidden = !next;
  button.setAttribute("aria-expanded", String(next));
  return next;
}

function bindUi() {
  els.refreshBtn.addEventListener("click", () => {
    refreshAll();
  });

  els.assetsToggleBtn.addEventListener("click", () => {
    const opened = togglePanel(els.assetsPanel, els.assetsToggleBtn);
    if (opened) {
      els.keyPanel.hidden = true;
      els.keyToggleBtn.setAttribute("aria-expanded", "false");
      els.assetInput.focus();
    }
  });

  els.keyToggleBtn.addEventListener("click", () => {
    const opened = togglePanel(els.keyPanel, els.keyToggleBtn);
    if (opened) {
      els.assetsPanel.hidden = true;
      els.assetsToggleBtn.setAttribute("aria-expanded", "false");
      els.keyInput.focus();
    }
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

  els.assetKind.addEventListener("change", () => {
    syncAssetHint();
    setAssetsFeedback("");
  });

  els.addAssetBtn.addEventListener("click", () => {
    addAsset();
  });

  els.assetInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") addAsset();
  });

  els.resetAssetsBtn.addEventListener("click", () => {
    resetAssets();
  });

  els.tiles.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-remove]");
    if (!btn) return;
    removeAsset(btn.getAttribute("data-remove"));
  });
}

function init() {
  syncStateKeys();
  syncAssetHint();
  renderTiles();
  syncKeyUi();
  bindUi();
  refreshAll();
  setInterval(refreshAll, REFRESH_MS);
}

init();
