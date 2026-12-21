// Menu screens drawn over the live fjord: title with mission cards, the
// pilot's handbook (help), pause, and the sortie debrief with its grade.

import { MISSIONS } from './world.js';
import { gradeFor } from './flight.js';

const INK = '#eef6ff';
const DIM = 'rgba(195,218,245,0.88)';
const AMBER = '#ffb84a';
const MINT = '#3dffc0';

function shade(ctx, W, H, alpha) {
  ctx.fillStyle = `rgba(5,10,26,${alpha})`;
  ctx.fillRect(0, 0, W, H);
}

function card(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(10,20,42,${alpha ?? 0.78})`;
  ctx.strokeStyle = 'rgba(140,200,250,0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.stroke();
}

// Set ctx.font to `weight px family`, shrinking px until the text fits
// maxWidth, so a narrow window scales type down instead of clipping it.
// Returns the px actually used. On a wide window nothing shrinks.
function fitFont(ctx, text, weight, px, family, maxWidth) {
  let size = px;
  ctx.font = `${weight} ${size}px ${family}`;
  const width = ctx.measureText(text).width;
  if (width > maxWidth && width > 0) {
    size = Math.max(9, Math.floor(px * (maxWidth / width) * 10) / 10);
    ctx.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

// Mission card rectangles on the title screen, shared with click handling.
// Small windows trade margin for card room: tighter gaps, taller cards,
// so five sorties still fit across an 800×600 window without spilling.
export function missionCardRects(W, H) {
  const n = MISSIONS.length;
  const small = W < 1024 || H < 660;
  const gap = small ? 10 : 16;
  const w = Math.min(308, (W - (small ? 40 : 72) - (n - 1) * gap) / n);
  const h = small ? Math.min(244, H * 0.4) : Math.min(228, H * 0.32);
  const total = w * n + (n - 1) * gap;
  const x0 = W / 2 - total / 2;
  const y = H - h - (small ? 42 : Math.max(54, H * 0.075));
  return MISSIONS.map((m, i) => ({ x: x0 + i * (w + gap), y, w, h, mission: m }));
}

const CARD_ACCENTS = ['#3dffc0', '#ffb84a', '#8fd0ff', '#ff9a6a', '#c9a0ff'];

export function drawTitle(ctx, W, H, best, t, badges) {
  shade(ctx, W, H, 0.18);
  // Extra dusk behind the masthead so an aurora band never cuts across the
  // title text; the curtains still show at the sides and below.
  const mast = ctx.createLinearGradient(0, 0, 0, H * 0.44);
  mast.addColorStop(0, 'rgba(5,10,26,0.52)');
  mast.addColorStop(1, 'rgba(5,10,26,0)');
  ctx.fillStyle = mast;
  ctx.fillRect(0, 0, W, H * 0.44);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  const eyebrow = '✉  P O L A R   P O S T   ·   E S T .   U N D E R   T H E   A U R O R A';
  fitFont(ctx, eyebrow, 700, 17, 'system-ui, sans-serif', W - 48);
  ctx.fillText(eyebrow, W / 2, H * 0.1);
  ctx.shadowColor = 'rgba(61,255,192,0.55)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = INK;
  const titlePx = fitFont(ctx, 'Aurora Mail Runner', 900,
    Math.round(Math.min(92, W * 0.072)), "Georgia, 'Times New Roman', serif", W - 48);
  ctx.fillText('Aurora Mail Runner', W / 2, H * 0.1 + titlePx + 14);
  ctx.shadowBlur = 0;
  ctx.fillStyle = DIM;
  const subtitle = 'Thread the aurora rings, drop parcels to the fjord villages, and land on the ice — before the tank runs dry.';
  fitFont(ctx, subtitle, 600, 19, 'system-ui, sans-serif', W - 48);
  ctx.fillText(subtitle, W / 2, H * 0.1 + titlePx + 52);
  ctx.fillStyle = 'rgba(255,214,90,0.92)';
  const sellLine = '⚡ Charge the AURORA SURGE for ×2 in-air + touchdown points · chain COMBOs · ✦ star stamps · ◇ slipstream gates · dead-centre pays PERFECT';
  fitFont(ctx, sellLine, 700, 15.5, 'system-ui, sans-serif', W - 48);
  ctx.fillText(sellLine, W / 2, H * 0.1 + titlePx + 80);

  const rects = missionCardRects(W, H);
  rects.forEach((r, i) => {
    const m = r.mission;
    card(ctx, r.x, r.y, r.w, r.h, 0.82);
    // Accent bar so each sortie has its own colour at a glance.
    ctx.fillStyle = CARD_ACCENTS[i % CARD_ACCENTS.length];
    ctx.beginPath();
    ctx.roundRect(r.x + 18, r.y + 14, 44, 5, 2.5);
    ctx.fill();
    const badge = m.id === 'aurora-crown' ? ['♛ FINALE', '#c9a0ff']
      : m.dawn > 0.5 ? ['☀ DAWN', '#ffb37a']
      : m.storm > 0.6 ? ['❄ STORM', '#8fd0ff'] : null;
    if (badge) {
      ctx.textAlign = 'right';
      ctx.fillStyle = badge[1];
      // Keep clear of the accent bar on narrow cards.
      fitFont(ctx, badge[0], 800, 12, 'system-ui, sans-serif', r.w - 84);
      ctx.fillText(badge[0], r.x + r.w - 18, r.y + 20);
    }
    // Five cards share the row now, so card type shrinks to fit its card:
    // narrower padding, fitted title/meta, and a brief capped to the lines
    // that fit above the footer (ellipsised rather than overprinting it).
    const pad = r.w < 170 ? 12 : 20;
    const inner = r.w - pad * 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = MINT;
    fitFont(ctx, m.title, 800, r.w < 260 ? 17 : 20, 'system-ui, sans-serif', inner);
    ctx.fillText(m.title, r.x + pad, r.y + 48);
    const narrow = r.w < 190;
    const metaLines = narrow
      ? [`${m.objectives.length} obj · fuel ${m.fuel}%`,
         `✦ ${(m.stamps || []).length} stamps · ◇ ${(m.gates || []).length} gates`]
      : [`${m.objectives.length} obj · ✦ ${(m.stamps || []).length} · ◇ ${(m.gates || []).length} · fuel ${m.fuel}%`];
    const briefPx = r.w < 170 ? 12.5 : r.w < 260 ? 14 : 15.5;
    const briefLine = r.w < 170 ? 16 : r.w < 260 ? 19 : 21;
    const briefY = r.y + (r.w < 170 ? 68 : 74);
    const metaTop = r.y + r.h - 52 - (metaLines.length - 1) * 19;
    const maxBriefLines = Math.max(1,
      Math.floor((metaTop - 14 - briefY) / briefLine) + 1);
    ctx.fillStyle = INK;
    ctx.font = `500 ${briefPx}px system-ui, sans-serif`;
    wrapText(ctx, m.brief, r.x + pad, briefY, inner, briefLine, maxBriefLines);
    ctx.fillStyle = DIM;
    metaLines.forEach((meta, li) => {
      fitFont(ctx, meta, 600, 13.5, 'system-ui, sans-serif', inner);
      ctx.fillText(meta, r.x + pad, metaTop + li * 19);
    });
    const bestScore = best[m.id];
    const bestText = bestScore
      ? (narrow ? `Best ${bestScore}` : `Best score ${bestScore}`)
      : (narrow ? 'Not flown' : 'Not flown yet');
    ctx.fillStyle = bestScore ? AMBER : DIM;
    fitFont(ctx, bestText, 700, 15, 'system-ui, sans-serif', inner * 0.58);
    ctx.fillText(bestText, r.x + pad, r.y + r.h - 26);
    ctx.fillStyle = AMBER;
    fitFont(ctx, `FLY  [${i + 1}]`, 800, 15, 'system-ui, sans-serif', inner * 0.4);
    ctx.textAlign = 'right';
    ctx.fillText(`FLY  [${i + 1}]`, r.x + r.w - pad, r.y + r.h - 26);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = DIM;
  const pulse = 0.65 + 0.35 * Math.sin(t * 2.6);
  ctx.globalAlpha = pulse;
  const log = badges && badges.total
    ? ` · Pilot log: ${badges.earned}/${badges.total} badges` : '';
  const footer = 'Click a mission or press 1–5 · H for the pilot’s handbook · C swaps chase / cockpit' + log;
  fitFont(ctx, footer, 600, 15, 'system-ui, sans-serif', W - 32);
  ctx.fillText(footer, W / 2, H - 26);
  ctx.globalAlpha = 1;
}

// Word-wrap into at most maxLines lines; if the text runs longer, the last
// line is trimmed to fit with an ellipsis instead of spilling onward.
function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = Infinity) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(last + '…').width > maxWidth) {
      last = last.slice(0, last.lastIndexOf(' '));
    }
    lines[maxLines - 1] = last + '…';
  }
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineHeight));
  return y + (lines.length - 1) * lineHeight;
}

// [key, what, short key, short what] — the short pair is for short windows,
// where the handbook lays the controls out in two columns.
const CONTROLS = [
  ['↑ / ↓', 'Pitch trim — hold to wind the nose, release to hold it', '↑ / ↓', 'Pitch trim (hold, then release)'],
  ['← →  or  A / D', 'Bank — the bank is what turns her', '← → / A D', 'Bank — bank turns her'],
  ['W / S  (or Shift / Ctrl)', 'Throttle up / down', 'W / S', 'Throttle up / down'],
  ['Mouse drag', 'Steer like a yoke', 'Drag', 'Steer like a yoke'],
  ['Mouse wheel', 'Trim the throttle', 'Wheel', 'Trim the throttle'],
  ['SPACE', 'Drop a mail parcel', 'SPACE', 'Drop a parcel'],
  ['C', 'Chase view ⇄ cockpit view', 'C', 'Chase ⇄ cockpit'],
  ['P or Esc', 'Pause', 'P / Esc', 'Pause'],
  ['R', 'Restart the sortie', 'R', 'Restart sortie'],
  ['M', 'Mute', 'M', 'Mute'],
  ['H', 'This handbook', 'H', 'This handbook'],
];

export function drawHelp(ctx, W, H) {
  shade(ctx, W, H, 0.55);
  const w = Math.min(760, W - 48), h = Math.min(640, H - 48);
  const x = W / 2 - w / 2, y = H / 2 - h / 2;
  card(ctx, x, y, w, h, 0.92);
  const compact = h < 560;
  ctx.textAlign = 'center';
  ctx.fillStyle = MINT;
  ctx.font = `800 ${compact ? 24 : 30}px Georgia, serif`;
  ctx.fillText('Pilot’s Handbook', W / 2, y + (compact ? 38 : 52));
  ctx.fillStyle = DIM;
  ctx.font = '600 14.5px system-ui, sans-serif';
  if (!compact) {
    ctx.fillText('Fly the objectives in order — the mint arrow and fjord chart always point at the next one.', W / 2, y + 80);
  }

  const tips = [
    'Rings score more the nearer their centre you pass — dead centre is PERFECT (+250).',
    'Chain objectives for a COMBO multiplier; ✦ stamps pay 200 and refresh the clock,',
    '◇ slipstream gates pay 150 and boost your speed. Scoring in the air charges',
    'the ⚡ AURORA SURGE — at 100% it ignites for 12 s: in-air points and the',
    'touchdown double; finish bonuses pay face value. Hold her fast and',
    'low for a snow skim (+100), then climb to re-arm it. Parcels keep your speed;',
    'the dotted arc shows where one dropped now would land — green = go. Land',
    'through the green glidepath gates, slow and flat, sink under 7 m/s; too high,',
    'circle once. Too slow in the air and she stalls: nose down, add power.',
  ];
  // Row metrics shrink with the card so nothing spills past its footer,
  // however short the window: controls go two-column when compact.
  const footerY = y + h - 24;
  const top = y + (compact ? 62 : 122);
  const tipLine = compact ? 17 : 21;
  const tipsH = tips.length * tipLine + 10;
  const cols = compact ? 2 : 1;
  const rows = Math.ceil(CONTROLS.length / cols);
  const rowH = Math.max(17, Math.min(28, (footerY - 34 - top - tipsH) / rows));
  const fontPx = Math.round(Math.min(16, rowH * 0.62));
  ctx.textAlign = 'left';
  CONTROLS.forEach((entry, i) => {
    const key = compact ? entry[2] : entry[0];
    const what = compact ? entry[3] : entry[1];
    const col = Math.floor(i / rows), row = i % rows;
    const cx = x + 40 + col * (w / 2 - 16);
    const cy = top + row * rowH;
    ctx.fillStyle = AMBER;
    ctx.font = `800 ${fontPx}px system-ui, sans-serif`;
    ctx.fillText(key, cx, cy);
    ctx.fillStyle = INK;
    ctx.font = `500 ${fontPx}px system-ui, sans-serif`;
    ctx.fillText(what, cx + (compact ? 104 : 248), cy);
  });
  let cy = top + rows * rowH + 8;
  ctx.fillStyle = DIM;
  ctx.font = `500 ${compact ? 13.5 : 15}px system-ui, sans-serif`;
  for (const line of tips) { ctx.fillText(line, x + 40, cy); cy += tipLine; }
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('Press H or click to close', W / 2, footerY);
}

export function drawPause(ctx, W, H) {
  shade(ctx, W, H, 0.5);
  const w = Math.min(560, W - 80), h = 196;
  const x = W / 2 - w / 2, y = H / 2 - h / 2;
  card(ctx, x, y, w, h, 0.94);
  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('✉  P O L A R   P O S T', W / 2, y + 40);
  ctx.fillStyle = INK;
  ctx.font = '900 46px Georgia, serif';
  ctx.fillText('Holding pattern', W / 2, y + 92);
  ctx.fillStyle = DIM;
  ctx.font = '600 16.5px system-ui, sans-serif';
  ctx.fillText('P or Esc — fly on', W / 2, y + 130);
  ctx.fillText('R — restart the sortie · H — pilot’s handbook · M — mute', W / 2, y + 158);
}

export function drawDebrief(ctx, W, H, s, isBest, newBadges) {
  shade(ctx, W, H, 0.55);
  const w = Math.min(640, W - 80);
  const rowCount = 8 + (s.landingBreakdown ? 1 : 0) + (s.bonus
    ? 2 + (s.bonus.stampBonus ? 1 : 0) + (s.bonus.gateBonus ? 1 : 0) : 0)
    + (newBadges && newBadges.length ? (newBadges.length >= 4 ? 2 : 1) : 0);
  const h = Math.min(150 + rowCount * 34 + 108, H - 56);
  const x = W / 2 - w / 2, y = H / 2 - h / 2;
  // When the window caps the panel height (800×600, or a full house of
  // bonus/badge rows at 720p), the header, row spacing and type all
  // shrink together so SCORE and the footer stay inside the card —
  // fixed 34 px rows used to run the last lines off the bottom edge.
  const compact = h < 150 + rowCount * 34 + 108;
  card(ctx, x, y, w, h, 0.97);
  ctx.textAlign = 'center';
  ctx.fillStyle = s.success ? MINT : '#ff8a7a';
  ctx.font = `900 ${compact ? 36 : 42}px Georgia, serif`;
  ctx.fillText(s.success ? 'Mail delivered!' : s.crashed ? 'Down in the snow' : 'Sortie over', W / 2, y + (compact ? 52 : 66));
  ctx.fillStyle = DIM;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(s.failReason || s.mission.title, W / 2, y + (compact ? 78 : 94));

  // Grade stamp, tucked into the top-right corner clear of the stat rows
  // (its lowest point stays above the first row's text).
  const grade = gradeFor(s);
  ctx.save();
  ctx.translate(x + w - 82, y + (compact ? 60 : 76));
  ctx.rotate(-0.16);
  ctx.strokeStyle = s.success ? AMBER : '#ff8a7a';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(0, 0, compact ? 30 : 37, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = s.success ? AMBER : '#ff8a7a';
  ctx.font = `900 ${compact ? 37 : 45}px Georgia, serif`;
  ctx.fillText(grade, 0, compact ? 13 : 16);
  ctx.restore();

  const mins = Math.floor(s.time / 60), secs = Math.floor(s.time % 60);
  const rows = [
    ['Objectives flown', `${Math.min(s.objective, s.mission.objectives.length)} / ${s.mission.objectives.length}`],
    ['Flight time', `${mins}:${String(secs).padStart(2, '0')}  (par ${Math.floor(s.mission.par / 60)}:${String(s.mission.par % 60).padStart(2, '0')})`],
    ['Perfect passes', String(s.perfects || 0)],
    ['Best combo', s.maxCombo >= 2 ? '×' + s.maxCombo : '—'],
    ['Star stamps ✦', `${s.stampsGot || 0} / ${(s.stamps || []).length}`],
    ['Slipstream gates ◇ · snow skims', `${s.gatesGot || 0} / ${(s.gates || []).length} · ${s.skims || 0}`],
    ['Aurora Surges ⚡', s.surges
      ? `${s.surges} ignited · +${s.surgeBonus || 0} bonus` : 'none ignited'],
    ['Fuel · hull remaining', `${Math.round(s.fuel)}% · ${Math.round(s.hull)}%`],
  ];
  if (s.landingBreakdown) {
    const lb = s.landingBreakdown;
    rows.push(['Touchdown: sink · speed · centre',
      `+${lb.sinkPts} · +${lb.speedPts} · +${lb.centrePts}`]);
  }
  if (s.bonus) {
    rows.push(['Time bonus', '+' + s.bonus.timeBonus]);
    rows.push(['Fuel & hull bonus', '+' + s.bonus.careBonus]);
    if (s.bonus.stampBonus) rows.push(['Full stamp set bonus', '+' + s.bonus.stampBonus]);
    if (s.bonus.gateBonus) rows.push(['Every slipstream gate bonus', '+' + s.bonus.gateBonus]);
  }
  // Anchor SCORE/footer to the panel bottom and fit the stat lines
  // (rows plus the badge line) into the space above the divider:
  // rowH is the classic 34 whenever there is room, tighter when not.
  const footerY = y + h - (compact ? 20 : 28);
  const scoreY = footerY - 48;
  const dividerY = scoreY - 46;
  const firstRowY = y + (compact ? 116 : 150);
  const rowH = rowCount > 1
    ? Math.min(34, (dividerY - 18 - firstRowY) / (rowCount - 1)) : 34;
  const rowFont = Math.min(17, Math.max(13, rowH * 0.72));
  ctx.textAlign = 'left';
  let cy = firstRowY;
  for (const [label, value] of rows) {
    ctx.fillStyle = DIM;
    ctx.font = `600 ${rowFont}px system-ui, sans-serif`;
    ctx.fillText(label, x + 64, cy);
    ctx.fillStyle = INK;
    ctx.font = `800 ${rowFont}px system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w - 64, cy);
    ctx.textAlign = 'left';
    cy += rowH;
  }
  if (newBadges && newBadges.length) {
    ctx.fillStyle = '#ffd65a';
    // A full house of badges is far wider than the panel at row size —
    // shrinking one line to fit would take it under 9 px — so four or
    // more badges wrap onto a second line (rowCount reserves it), and
    // each line is fitted to the panel's inner width (the rows' 64 px
    // insets) instead of spilling past both edges.
    const head = '✦ Pilot log badge' + (newBadges.length > 1 ? 's' : '') + ' earned: ';
    const lines = newBadges.length >= 4
      ? [head + newBadges.slice(0, Math.ceil(newBadges.length / 2)).join(' · '),
         newBadges.slice(Math.ceil(newBadges.length / 2)).join(' · ')]
      : [head + newBadges.join(' · ')];
    const badgeFont = Math.min(newBadges.join(' · ').length > 38 ? 14.5 : 16.5, rowFont);
    ctx.textAlign = 'center';
    for (const line of lines) {
      fitFont(ctx, line, 800, badgeFont, 'system-ui, sans-serif', w - 128);
      ctx.fillText(line, W / 2, cy + 2);
      cy += rowH;
    }
  }
  ctx.strokeStyle = 'rgba(140,200,250,0.4)';
  ctx.beginPath(); ctx.moveTo(x + 64, dividerY); ctx.lineTo(x + w - 64, dividerY); ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCORE  ' + s.score + (isBest ? '   ·   NEW BEST' : ''), W / 2, scoreY);
  ctx.fillStyle = DIM;
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('Click or Enter — fly it again · 1–5 — another mission · Esc — title', W / 2, footerY);
}
