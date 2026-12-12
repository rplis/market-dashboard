# Market Dashboard

Jedna strona w Safari na iPadzie: duże kafelki cen (krypto + akcje z watchlisty), auto-odświeżanie co minutę, ikona na ekranie początkowym.

Statyczny frontend (bez builda). Hosting: **GitHub Pages** z root brancha `main`.

## Lokalnie

Otwórz `index.html` w przeglądarce albo serwuj folder:

```bash
python3 -m http.server 8080
```

Potem: http://localhost:8080

## Deploy (GitHub Pages)

1. Push tego repo na GitHub.
2. **Settings → Pages → Build and deployment**
   - Source: **Deploy from a branch**
   - Branch: **`main`** / **`/` (root)**
3. Po chwili strona będzie pod:
   `https://<user>.github.io/<repo>/`

## iPad — Do ekranu początkowego

1. Otwórz URL Pages w Safari.
2. **Udostępnij → Do ekranu początkowego**.
3. Wklej klucz Finnhub raz (przycisk **Finnhub** / panel na górze).

## Dane

| Ticker | Źródło | Klucz |
|--------|--------|-------|
| BTC, WLD | CoinGecko `simple/price` | nie |
| ANT, BAC, BURL, CW, MRVL, MU, NSSC, LASR, NVDA, ORCL, UMC | Finnhub quote | free key w `localStorage` |

Waluta: **USD**. Odświeżanie: start + co 60 s. Przy błędzie kafelek pokazuje „—” i ostatni znany czas.

Δ%: krypto = **24h**, akcje = **dzień** (vs poprzednie zamknięcie).

Galaxy Physical Bitcoin (XXBT.DE) nie jest dostępne na free Finnhub (EU) — zamiast tego jest spot **BTC**.

Klucz Finnhub: [finnhub.io](https://finnhub.io) (free signup). Nie commituj klucza do repo.

## Dodawanie / usuwanie tickerów

Na stronie: przycisk **Assety** → dodaj akcje (ticker) lub krypto (symbol/nazwa CoinGecko).  
Na kafelku **×** usuwa asset. Lista jest w `localStorage`. **Przywróć domyślne** resetuje watchlistę.
