/**
 * bot.js — Telegram message formatting + commands
 */

const fmtVol = v => {
  v = Number(v);
  if (v>=1e9) return (v/1e9).toFixed(1)+"B";
  if (v>=1e6) return (v/1e6).toFixed(1)+"M";
  if (v>=1e3) return (v/1e3).toFixed(0)+"K";
  return v.toFixed(0);
};

const gradeLabel = s => s>=78 ? "🔥 STRONG" : s>=62 ? "⚡ WATCH" : "👀 POSSIBLE";

function formatSignal(s, rank) {
  const fr = s.market==="FUTURES" && s.fr!=null
    ? `\n   FR: ${(s.fr*100).toFixed(4)}%` : "";
  const change = s.change>=0 ? `+${s.change.toFixed(2)}%` : `${s.change.toFixed(2)}%`;

  return [
    `${rank}\\. *${s.symbol}* \\[${s.market}\\]  ${gradeLabel(s.score)} — Score: *${s.score}*`,
    `   ${s.type}`,
    `   Change: \`${change}\`  Vol: \`$${fmtVol(s.vol)}\`  Spike: \`${s.ratio}x\`${fr}`,
    `   Soya tha: ${s.sleepN} sessions \\| Data: ${s.days} din`,
    `   ${s.tags.slice(0,3).join("  ")}`,
  ].join("\n");
}

function buildReport(signals, stats, label="Scan Results") {
  const strong   = signals.filter(s=>s.score>=78);
  const watch    = signals.filter(s=>s.score>=62&&s.score<78);
  const possible = signals.filter(s=>s.score<62);

  let msg = `*📡 MEXC ${escMd(label)}*\n`;
  msg += `🗂 Tracked: ${stats.coins} coins \\| 📅 Data: ${stats.days} din\n`;
  msg += `━━━━━━━━━━━━━━━━━━\n\n`;

  if (!signals.length) {
    msg += `😴 *Koi signal nahi abhi*\n\nMarket flat hai — data collect ho raha hai\\. Kal dobara check karo\\.`;
    return msg;
  }

  let rank = 1;

  if (strong.length) {
    msg += `🔥 *STRONG SIGNALS \\(${strong.length}\\)*\n\n`;
    strong.forEach(s => { msg += formatSignal(s, rank++) + "\n\n"; });
  }

  if (watch.length) {
    msg += `⚡ *WATCH LIST \\(${watch.length}\\)*\n\n`;
    watch.forEach(s => { msg += formatSignal(s, rank++) + "\n\n"; });
  }

  if (possible.length && possible.length <= 4) {
    msg += `👀 *POSSIBLE \\(${possible.length}\\)*\n\n`;
    possible.forEach(s => { msg += formatSignal(s, rank++) + "\n\n"; });
  }

  msg += `━━━━━━━━━━━━━━━━━━\n`;
  msg += `⚠ Sirf signal hai — khud MEXC pe verify karo\\.`;
  return msg;
}

function buildMorningReport(signals, stats) {
  return buildReport(signals, stats, "☀️ Morning Scan — Aaj ke signals");
}

function buildAlertMsg(signal) {
  const fr = signal.market==="FUTURES" && signal.fr!=null
    ? `\nFunding Rate: \`${(signal.fr*100).toFixed(4)}%\`` : "";
  const change = signal.change>=0 ? `+${signal.change.toFixed(2)}%` : `${signal.change.toFixed(2)}%`;

  return [
    `🚨 *STRONG SIGNAL DETECTED\\!*`,
    ``,
    `*${escMd(signal.symbol)}* \\[${signal.market}\\]`,
    `Type: *${escMd(signal.type)}*`,
    `Score: *${signal.score}/100*`,
    ``,
    `Change: \`${change}\``,
    `Volume: \`$${fmtVol(signal.vol)}\` \\(${signal.ratio}x spike\\)`,
    `Avg Vol was: \`$${fmtVol(signal.avgVol)}\``,
    `Soya tha: ${signal.sleepN} sessions${fr}`,
    ``,
    signal.tags.join("  "),
    ``,
    `⚠ Khud MEXC pe verify karo\\.`,
  ].join("\n");
}

// Escape special chars for MarkdownV2
function escMd(text) {
  return String(text).replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, "\\$&");
}

module.exports = { buildReport, buildMorningReport, buildAlertMsg, escMd };
