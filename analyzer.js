const SLEEP_VOL = 500_000, MIN_SPIKE = 2.5, MIN_SCORE = 42;

function days(snaps) {
  return new Set(snaps.map(s => new Date(s.ts).toDateString())).size;
}

function score(coin, snaps) {
  if (snaps.length < 3) return null;
  if (days(snaps) < 2) return null;

  const past = snaps.slice(0,-1);
  const pvols = past.map(s => s.vol);
  const avg = pvols.reduce((a,b)=>a+b,0) / pvols.length;
  if (avg < 1) return null;

  const ratio = coin.vol / avg;
  if (ratio < MIN_SPIKE) return null;

  const sleepN = pvols.filter(v => v < SLEEP_VOL).length;
  if (sleepN/pvols.length < 0.55 && avg > 3_000_000) return null;

  const ch = coin.change, fr = coin.fr;
  let pts = 0, tags = [], type = "";

  // Volume spike (0-45)
  if      (ratio>=12){ pts+=45; tags.push(`🔥 ${ratio.toFixed(0)}x BLAST`);   type="💥 BLAST"; }
  else if (ratio>=7) { pts+=38; tags.push(`🔥 ${ratio.toFixed(1)}x spike`);   type="💥 WAKEUP"; }
  else if (ratio>=4) { pts+=27; tags.push(`⚡ ${ratio.toFixed(1)}x spike`);   type="⚡ STIRRING"; }
  else               { pts+=14; tags.push(`📊 ${ratio.toFixed(1)}x avg`);     type="👀 WATCH"; }

  // Sleep duration (0-22)
  if      (sleepN>=8){ pts+=22; tags.push(`😴 ${sleepN} sessions dead`); }
  else if (sleepN>=5){ pts+=15; tags.push(`😴 ${sleepN} sessions quiet`); }
  else if (sleepN>=2){ pts+=7;  tags.push(`😴 ${sleepN} sessions low`); }
  else               { pts-=5; }

  // Price (0-25)
  if      (ch>=1.5&&ch<=14){ pts+=25; tags.push(`📈 +${ch.toFixed(1)}% early`);   if(!type.includes("💥")) type="📈 DAY GAINER"; }
  else if (ch>0   &&ch<1.5){ pts+=13; tags.push(`📊 Flat — accumulating`);        if(!type.includes("💥")&&!type.includes("📈")) type="👀 ACCUMULATING"; }
  else if (ch>14  &&ch<=40){ pts+=7;  tags.push(`🚀 +${ch.toFixed(1)}% running`); }
  else if (ch<-5)           { pts-=12; }

  // Funding (0-18)
  if (coin.market==="FUTURES" && fr!=null) {
    if      (fr<-0.003) { pts+=18; tags.push("🔴 Massive squeeze"); type="💥 SQUEEZE+WAKEUP"; }
    else if (fr<-0.001) { pts+=11; tags.push("🟠 Shorts trapped");  if(!type.includes("💥")) type="💥 SQUEEZE"; }
    else if (fr<-0.0003){ pts+=5;  tags.push("🟡 Neg funding"); }
    else if (fr>0.004)  { pts-=7; }
  }

  if      (coin.vol<60_000)  pts-=12;
  else if (coin.vol>800_000) pts+=5;

  const final = Math.max(0,Math.min(100,Math.round(pts)));
  if (final < MIN_SCORE || !type) return null;

  return {
    symbol:coin.symbol, market:coin.market, type, score:final,
    ratio:Math.round(ratio*10)/10,
    change:Math.round(ch*100)/100,
    vol:coin.vol, avgVol:avg, fr:fr??null,
    sleepN, days:days(past), tags,
  };
}

function analyzeAll(coins, history) {
  const results = [], seen = new Set();
  for (const c of coins) {
    const r = score(c, history[`${c.symbol}__${c.market}`]||[]);
    if (r) results.push(r);
  }
  return results
    .sort((a,b)=>b.score-a.score)
    .filter(r=>{ if(seen.has(r.symbol)) return false; seen.add(r.symbol); return true; })
    .slice(0,15);
}

module.exports = { analyzeAll };
