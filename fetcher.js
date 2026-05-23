const fetch   = require("node-fetch");
const HEADERS = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" };
const STABLES = new Set(["USDT","USDC","BUSD","DAI","TUSD","USDP","FDUSD","USDD","FRAX","LUSD"]);

async function get(url) {
  const r = await fetch(url, { headers: HEADERS, timeout: 20000 });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function fetchAll() {
  const [s, f] = await Promise.allSettled([
    get("https://api.mexc.com/api/v3/ticker/24hr"),
    get("https://contract.mexc.com/api/v1/contract/ticker"),
  ]);

  const coins = [];

  if (s.status === "fulfilled" && Array.isArray(s.value)) {
    for (const c of s.value) {
      if (!c.symbol?.endsWith("USDT")) continue;
      const base = c.symbol.slice(0,-4);
      if (STABLES.has(base)) continue;
      const vol = parseFloat(c.quoteVolume)||0;
      if (vol < 15000) continue;
      coins.push({ symbol:base, market:"SPOT",
        price:  parseFloat(c.lastPrice)||0,
        change: parseFloat(c.priceChangePercent)||0,
        vol, fr: null });
    }
  }

  if (f.status === "fulfilled" && Array.isArray(f.value?.data)) {
    for (const c of f.value.data) {
      if (!c.symbol?.endsWith("_USDT")) continue;
      const base = c.symbol.slice(0,-5);
      if (STABLES.has(base)) continue;
      const vol = parseFloat(c.amount24)||0;
      if (vol < 15000) continue;
      coins.push({ symbol:base, market:"FUTURES",
        price:  parseFloat(c.lastPrice)||0,
        change: (parseFloat(c.riseFallRate)||0)*100,
        vol, fr: parseFloat(c.fundingRate)||0 });
    }
  }

  console.log(`[Fetch] ${coins.length} coins`);
  return coins;
}

module.exports = { fetchAll };
