const fs   = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "data", "history.json");
if (!fs.existsSync(path.join(__dirname, "data"))) fs.mkdirSync(path.join(__dirname, "data"));
if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, "{}");

function load()       { try { return JSON.parse(fs.readFileSync(FILE,"utf8")); } catch { return {}; } }
function save(h)      { fs.writeFileSync(FILE, JSON.stringify(h)); }

function addSnap(history, coins) {
  const ts = Date.now(), out = { ...history };
  for (const c of coins) {
    const k  = `${c.symbol}__${c.market}`;
    out[k]   = [...(out[k]||[]), { ts, vol:c.vol, change:c.change, price:c.price, fr:c.fr??null }].slice(-300);
  }
  return out;
}

function stats(h) {
  const days = new Set();
  for (const snaps of Object.values(h))
    for (const s of snaps) days.add(new Date(s.ts).toDateString());
  return { coins: Object.keys(h).length, days: days.size };
}

module.exports = { load, save, addSnap, stats };
