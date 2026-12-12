const TILES = [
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
const COINGECKO_URL = "https://api.coingecko.com/api/v3/simple/price";
const FINNHUB_URL = "https://finnhub.io/api/v1/quote";

const state = Object.fromEntries(
  TILES.map((tile) => [
    tile.id,
    {
      price: null,
      changePct: null,
      updatedAt: null,
      error: false,
    },
  ])
);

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

function renderTiles() {
  els.tiles.innerHTML = TILES.map((tile) => {
    const data = state[tile.id];
    const errorClass = data.error ? " error" : "";
    return `
      <article class="tile${errorClass}" data-id="${tile.id}">
        <div class="tile-label">${tile.label}</div>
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
  }).join("");
}

function setStatus(message, isWarn = false) {
  els.status.textContent = message;
  els.status.classList.toggle("warn", isWarn);
}

async function fetchCryptoPrices() {
  const cryptoTiles = TILES.filter((tile) => tile.kind === "crypto");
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

  const errors = [];
  let missingKey = false;

  try {
    await fetchCryptoPrices();
  } catch (err) {
    console.error(err);
    for (const tile of TILES.filter((t) => t.kind === "crypto")) {
      state[tile.id].error = true;
    }
    errors.push("krypto");
  }

  for (const tile of TILES.filter((t) => t.kind === "stock")) {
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
  if (missingKey) {
    setStatus(`Brak klucza Finnhub · ${stamp}`, true);
  } else if (errors.length) {
    setStatus(`Błąd: ${errors.join(", ")} · ostatnia próba ${stamp}`, true);
  } else {
    setStatus(`Zaktualizowano ${stamp}`);
  }

  els.refreshBtn.disabled = false;
}

function bindUi() {
  els.refreshBtn.addEventListener("click", () => {
    refreshAll();
  });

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
    if (event.key === "Enter") {
      els.saveKeyBtn.click();
    }
  });
}

function init() {
  renderTiles();
  syncKeyUi();
  bindUi();
  refreshAll();
  setInterval(refreshAll, REFRESH_MS);
}

init();
