require("dotenv").config();
const { Telegraf }  = require("telegraf");
const cron          = require("node-cron");
const express       = require("express");

const { fetchAll }                     = require("./fetcher");
const { analyzeAll }                   = require("./analyzer");
const { load, save, addSnap, stats }   = require("./storage");
const { buildReport, buildMorningReport, buildAlertMsg } = require("./bot");

// ── Config ─────────────────────────────────────────────
const BOT_TOKEN = process.env.BOT_TOKEN;
const CHAT_ID   = process.env.CHAT_ID;   // your Telegram chat ID
const PORT      = process.env.PORT || 3000;

if (!BOT_TOKEN) { console.error("❌ BOT_TOKEN missing in .env!"); process.exit(1); }
if (!CHAT_ID)   { console.error("❌ CHAT_ID missing in .env!");   process.exit(1); }

// ── State ──────────────────────────────────────────────
const bot     = new Telegraf(BOT_TOKEN);
let history   = load();
let lastSigs  = [];
let scanning  = false;
let sentAlerts = new Set(); // prevent duplicate alerts

// ── Core scan ──────────────────────────────────────────
async function runScan(label = "auto") {
  if (scanning) return [];
  scanning = true;
  console.log(`\n[SCAN] ${label} @ ${new Date().toISOString()}`);
  try {
    const coins  = await fetchAll();
    if (!coins.length) throw new Error("No coins");
    history      = addSnap(history, coins);
    save(history);
    lastSigs     = analyzeAll(coins, history);
    console.log(`[SCAN] ${coins.length} coins → ${lastSigs.length} signals`);
    return lastSigs;
  } catch(e) {
    console.error("[SCAN] Error:", e.message);
    return [];
  } finally {
    scanning = false;
  }
}

// ── Send alert for new strong signals ──────────────────
async function sendNewAlerts(signals) {
  const strong = signals.filter(s => s.score >= 78);
  for (const sig of strong) {
    const key = `${sig.symbol}__${sig.market}__${new Date().toDateString()}`;
    if (sentAlerts.has(key)) continue;
    sentAlerts.add(key);
    try {
      await bot.telegram.sendMessage(CHAT_ID, buildAlertMsg(sig), { parse_mode: "MarkdownV2" });
      console.log(`[Alert] Sent: ${sig.symbol}`);
    } catch(e) {
      console.error("[Alert] Error:", e.message);
    }
  }
  // clean old alerts (keep last 200)
  if (sentAlerts.size > 200) sentAlerts = new Set([...sentAlerts].slice(-100));
}

// ── Crons ──────────────────────────────────────────────

// Scan every 2 hours + send alerts if strong signals found
cron.schedule("0 */2 * * *", async () => {
  const sigs = await runScan("auto-2h");
  await sendNewAlerts(sigs);
});

// Morning report: 8 AM PKT (3 AM UTC)
cron.schedule("0 3 * * *", async () => {
  const sigs = await runScan("morning");
  const s    = stats(history);
  try {
    await bot.telegram.sendMessage(
      CHAT_ID,
      buildMorningReport(sigs, s),
      { parse_mode: "MarkdownV2" }
    );
    console.log("[Morning] Report sent");
  } catch(e) {
    console.error("[Morning] Error:", e.message);
  }
});

// ── Bot Commands ───────────────────────────────────────

bot.command("start", ctx => {
  ctx.reply([
    "👋 *MEXC Sleeping Coin Detector*",
    "",
    "Jo coin kaafi din se soya tha — aaj jaag gaya = pump signal\\!",
    "",
    "*Commands:*",
    "/scan — Abhi scan karo",
    "/signals — Last scan ke results",
    "/stats — Database info",
    "/help — Yeh message",
  ].join("\n"), { parse_mode: "MarkdownV2" });
});

bot.command("help", ctx => ctx.reply([
  "📖 *Help*",
  "",
  "/scan — Fresh scan karo \\(30s lagega\\)",
  "/signals — Last scan ke signals dekho",
  "/stats — Kitna data collect hua",
  "",
  "⏰ Auto\\-scan: Har 2 ghante",
  "☀️ Morning report: Roz 8 AM PKT",
  "🚨 Strong signal\\(78\\+\\) milne pe turant alert\\!",
].join("\n"), { parse_mode: "MarkdownV2" });
});

bot.command("scan", async ctx => {
  if (scanning) return ctx.reply("⟳ Scan already chal raha hai...");
  const msg = await ctx.reply("⟳ Scanning MEXC... 30 seconds wait karo.");
  const sigs = await runScan("manual");
  const s    = stats(history);
  try {
    await ctx.telegram.editMessageText(
      ctx.chat.id, msg.message_id, null,
      buildReport(sigs, s, "Manual Scan Results"),
      { parse_mode: "MarkdownV2" }
    );
  } catch {
    await ctx.reply(buildReport(sigs, s, "Manual Scan Results"), { parse_mode: "MarkdownV2" });
  }
  await sendNewAlerts(sigs);
});

bot.command("signals", async ctx => {
  if (!lastSigs.length) return ctx.reply("Pehle /scan karo — koi data nahi abhi.");
  const s = stats(history);
  ctx.reply(buildReport(lastSigs, s), { parse_mode: "MarkdownV2" });
});

bot.command("stats", ctx => {
  const s = stats(history);
  ctx.reply([
    `📊 *Database Stats*`,
    ``,
    `🗂 Coins tracked: \`${s.coins}\``,
    `📅 Days of data: \`${s.days}\``,
    ``,
    `_Jitne zyada din — utne accurate signals_`,
  ].join("\n"), { parse_mode: "MarkdownV2" });
});

// Unknown command
bot.on("text", ctx => {
  ctx.reply("❓ /help likhao commands ke liye.");
});

// ── Ping server (UptimeRobot ke liye) ─────────────────
const app = express();
app.get("/ping",   (_, res) => res.send("pong"));
app.get("/health", (_, res) => res.json({ ok: true, signals: lastSigs.length }));
app.listen(PORT, () => console.log(`[Server] Ping server on port ${PORT}`));

// ── Start ──────────────────────────────────────────────
bot.launch().then(() => {
  console.log("✅ Bot started!");
  setTimeout(() => runScan("startup"), 3000);
});

process.once("SIGINT",  () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
