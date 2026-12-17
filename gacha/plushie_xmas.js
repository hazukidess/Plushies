/* Christmas accessories for the plushies: TEST ONLY for now.
   Loaded by "Plushie Settings.html" (the test page), NOT by any OBS page, so nobody can see it on stream yet.
   Everything is drawn in code (SVG) on top of each plushie, so it moves, hops and squishes with it.
   Where things go comes from xmas_fit.js (measured from every picture by dev/tools/xmas_fit.py)
   plus your own fixes per plushie (saved into Physics/xmas_adjust.js by the 🎄 tab).

   LIGHTER DRAWING (2026-12-07): the moving parts (RGB glow, the gold shine, the fairy lights' twinkle, the stars on
   the 2027 glasses) are drawn on small canvases, about 30 times a second, and the rest of the outfit is a still picture
   that the browser never has to redraw. Before, any moving part made the browser redraw the plushie's whole outfit
   (filters, masks, blending) every frame, which cost OBS about 2 CPU cores with 31 dressed plushies.
   The old way is still here: edit mode (still pictures) uses it, and so does any page opened with ?xmold=1.
   The file as it was before this change: backup/outfits-before-cheaper-2026-12-07/plushie_xmas.js
   (copy it back over this one to undo everything). Test page: dev/tools/outfit_bench.html */
(function () {
'use strict';
const NS = 'http://www.w3.org/2000/svg';
const NOPX = /[?&]nopx\b/.test(location.search);          // ?nopx: draw as if the picture's pixels can't be read (file://)
const LITE_ON = !(/[?&]xmold=1\b/.test(location.search) || window.PLUSHIE_XMAS_OLD === true) && typeof DOMMatrix === 'function';
const U = 1000;                                   // 1 picture height = 1000 units
const FIT = window.PLUSHIE_XMAS_FIT || {};

const ITEMS = {
    hat:       { slot: 'head',    name: '🎅 Santa hat' },
    antlers:   { slot: 'head',    name: '🦌 Antlers' },
    snowflake: { slot: 'clip',    name: '❄️ Snowflake clip' },
    holly:     { slot: 'clip',    name: '🌿 Holly sprig' },
    scarf:     { slot: 'neck',    name: '🧣 Scarf', styles: ['Red', 'Green', 'Blue', 'Pink'] },
    collar:    { slot: 'neck',    name: '🔔 Bell collar' },
    bow:       { slot: 'neck',    name: '🎀 Big bow', styles: ['Red', 'Gold', 'Green', 'Pink'] },
    gift:      { slot: 'wrap',    name: '🎁 Gift wrap', styles: ['Candy cane', 'Green + gold', 'Snowflakes', 'Plaid'] },
    lights:    { slot: 'lights',  name: '💡 Fairy lights' },
    sparkle:   { slot: 'sparkle', name: '✨ Glitter on bounce' },
    breath:    { slot: 'breath',  name: '💨 Frosty breath' },
    glasses:   { slot: 'face',    name: '🥳 2027 glasses' },
    catears:   { slot: 'ears',    name: '🐱 Cat ears', styles: ['Black', 'White', 'Ginger', 'Pink'] },
    umaears:   { slot: 'ears',    name: '🐴 Uma ears', styles: ['Brown', 'Black', 'White', 'Grey'] },
    rgb:       { slot: 'tint',    name: '🌈 RGB glow' },
    gold:      { slot: 'tint',    name: '🏆 Golden plush' },
    // (2026-12-09) Trophy plushies for the 1st, 2nd and 3rd person to own all 31 items: Streamer.bot gives them out
    // ("medals" in gacha_catalog.js), they're worn like any item. Not in the gacha.
    platinum:  { slot: 'tint',    name: '💠 Platinum plush' },
    silver:    { slot: 'tint',    name: '🥈 Silver plush' },
    bronze:    { slot: 'tint',    name: '🥉 Bronze plush' },
    // (2026-12-09) theirs once their coal reaches 50 ("rewards" in gacha_catalog.js)
    coal:      { slot: 'tint',    name: '🪨 Coal plush' }
};
// drawing order, back to front. Glasses go over hats/antlers so "2027" stays readable.
// (2026-12-17, Hazu) hats/antlers go behind the ears, so ears poke out over a Santa hat instead of being hidden.
// Before: ['tint', 'wrap', 'lights', 'neck', 'ears', 'head', 'face', 'clip'] (backup/hats-behind-ears-2026-12-17/)
const ORDER = ['tint', 'wrap', 'lights', 'neck', 'head', 'ears', 'face', 'clip'];
const FX_ONLY = { sparkle: 1, breath: 1 };

// ------------------------------------------------------------------ saved data
const lsGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v || d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };
let outfits = lsGet('xmas_outfits', {});                 // filename -> { head: 'hat', neck: 'scarf', ..., st: { scarf: 1 } }  (test page only)
// Per-plushie fixes: filename -> { head, neck, cx, items: { hat: {dx,dy,s,r}, gift: {dx,dy,s,cut:[[r,x,y,x,y,...],...]} } }
// Made in edit mode > Sizes > 🎄 and saved into Physics/xmas_adjust.js; this file is the only copy.
let adj = JSON.parse(JSON.stringify((window.PLUSHIE_XMAS_ADJUST && window.PLUSHIE_XMAS_ADJUST.plushies) || {}));
let enabled = lsGet('xmas_on', 1) !== 0;
const saveOutfits = () => lsSet('xmas_outfits', outfits);
function parseAdjFile(text) {
    const m = /PLUSHIE_XMAS_ADJUST\s*=\s*(\{[\s\S]*\})\s*;?\s*$/.exec(text || '');
    if (!m) return null;
    try { const d = JSON.parse(m[1]); return d && d.plushies ? d : null; } catch (e) { return null; }
}
function adjFileText(source) {
    return '// Christmas accessory fixes per plushie, saved by ' + source + ' on ' + new Date().toLocaleString() + '\n' +
        'window.PLUSHIE_XMAS_ADJUST = ' + JSON.stringify({ updated: Math.floor(Date.now() / 1000), plushies: adj }) + ';\n';
}

function rng(str) {
    let h = 2166136261;
    for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
}

// ------------------------------------------------------------------ where things go on a plushie
function geom(fn, aspect, headFrac) {           // headFrac: the head line from edit mode > Sizes, when the page knows it
    const f = FIT[fn] || {}, a = adj[fn] || {};
    const A = (f.aspect || aspect || 0.75);
    const g = {
        A: A * U,
        head: (a.head != null ? a.head : headFrac != null ? headFrac : f.head != null ? f.head : 0.15) * U,
        neck: (a.neck != null ? a.neck : f.neck != null ? f.neck : 0.57) * U,
        feet: (f.feet || 1) * U,
        cx: (a.cx != null ? a.cx : f.cx != null ? f.cx : A / 2) * U,
        headW: Math.min(A, f.headW || A * 0.8) * U,
        neckW: Math.min(A, f.neckW || A * 0.7) * U,
        bodyW: Math.min(A, f.bodyW || A * 0.85) * U
    };
    g.hh = g.neck - g.head;
    // body edges (left, right) at a few heights between neck and feet, measured by dev/tools/xmas_fit.py; the lights wrap these
    g.body = Array.isArray(f.body) && f.neck != null ? f.body.map(([l, r], i) => ({ y: (f.neck + BODY_T[i] * ((f.feet || 1) - f.neck)) * U, l: l * U, r: r * U })) : null;
    return g;
}
const BODY_T = [0.1, 0.3, 0.5, 0.7, 0.88];          // same heights as BODY_T in dev/tools/xmas_fit.py
// Default size per accessory (what edit mode shows as ×1.35 etc. when nobody resized it on that plushie)
const DEF_S = { holly: 1.35 };
const defScale = id => DEF_S[id] || 1;
const PLACE = {
    hat:       g => ({ x: g.cx, y: g.head + 0.2 * g.hh, k: g.headW * 0.74 }),
    antlers:   g => ({ x: g.cx, y: g.head + 0.1 * g.hh, k: g.headW * 0.95 }),
    snowflake: g => ({ x: g.cx + 0.3 * g.headW, y: g.head + 0.2 * g.hh, k: g.headW * 0.32 }),
    holly:     g => ({ x: g.cx + 0.3 * g.headW, y: g.head + 0.2 * g.hh, k: g.headW * 0.32 }),
    scarf:     g => ({ x: g.cx, y: g.neck, k: g.headW * 0.62 }),
    collar:    g => ({ x: g.cx, y: g.neck, k: g.headW * 0.55 }),
    bow:       g => ({ x: g.cx, y: g.neck + 10, k: g.headW * 0.42 }),
    lights:    g => ({ x: g.cx, y: (g.neck + g.feet) / 2, k: 1 }),
    glasses:   g => ({ x: g.cx, y: g.head + 0.6 * (g.neck - g.head), k: g.headW * 0.78 }),
    catears:   g => ({ x: g.cx, y: g.head + 0.12 * (g.neck - g.head), k: g.headW * 0.92 }),
    umaears:   g => ({ x: g.cx, y: g.head + 0.12 * (g.neck - g.head), k: g.headW * 0.92 })
};
const itemAdj = (fn, id) => ((adj[fn] || {}).items || {})[id] || {};
const styleOf = (o, id) => ((o.st || {})[id] | 0);

// ------------------------------------------------------------------ SVG helpers
function add(parent, tag, attrs) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
}
function grad(defs, id, type, attrs, stops) {
    const g = add(defs, type, Object.assign({ id }, attrs || {}));
    stops.forEach(([o, c, op]) => add(g, 'stop', { offset: o, 'stop-color': c, 'stop-opacity': op == null ? 1 : op }));
    return g;
}
function baseDefs(defs, p) {
    grad(defs, p + 'red', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [[0, '#f24a52'], [0.55, '#c8161f'], [1, '#8a0c13']]);
    grad(defs, p + 'fur', 'radialGradient', { cx: 0.4, cy: 0.3, r: 0.85 }, [[0, '#ffffff'], [0.6, '#f1f3f7'], [1, '#c4cad6']]);
    grad(defs, p + 'gold', 'radialGradient', { cx: 0.35, cy: 0.3, r: 0.75 }, [[0, '#fff6c4'], [0.45, '#f3c63a'], [1, '#9a680a']]);
    grad(defs, p + 'vel', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, '#e83e4c'], [1, '#93131f']]);
    grad(defs, p + 'shade', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, '#000', 0], [1, '#000', 0.3]]);
    const blur = add(defs, 'filter', { id: p + 'blur', x: '-1', y: '-1', width: '3', height: '3' });
    add(blur, 'feGaussianBlur', { stdDeviation: 6 });
}

// ------------------------------------------------------------------ the accessories (drawn 1 unit wide)
const DRAW = {};
DRAW.hat = (c, grp) => {
    const p = c.p;
    add(grp, 'path', { d: 'M-0.44 0 C-0.40 -0.42 -0.10 -0.74 0.26 -0.72 C0.46 -0.70 0.58 -0.52 0.66 -0.30 C0.52 -0.40 0.40 -0.48 0.26 -0.46 C0.34 -0.30 0.42 -0.14 0.44 0 Z', fill: `url(#${p}red)` });
    add(grp, 'path', { d: 'M0.08 -0.64 C0.22 -0.42 0.30 -0.22 0.30 0', stroke: '#000', 'stroke-opacity': 0.16, 'stroke-width': 0.05, fill: 'none', 'stroke-linecap': 'round' });
    const pom = add(grp, 'g', { class: 'xm-pom' });
    add(pom, 'circle', { cx: 0.66, cy: -0.28, r: 0.12, fill: `url(#${p}fur)` });
    add(grp, 'rect', { x: -0.54, y: -0.11, width: 1.08, height: 0.22, rx: 0.11, fill: `url(#${p}fur)` });
    for (let i = 0; i <= 10; i++) add(grp, 'circle', { cx: -0.5 + i * 0.1, cy: (i % 2 ? -0.07 : 0.07), r: 0.05, fill: '#fff', 'fill-opacity': 0.75 });
};
DRAW.antlers = (c, grp) => {
    add(grp, 'path', { d: 'M-0.44 0.05 Q0 -0.14 0.44 0.05', stroke: '#7a1d24', 'stroke-width': 0.06, fill: 'none', 'stroke-linecap': 'round' });
    const d = 'M0.22 -0.02 C0.28 -0.22 0.38 -0.40 0.50 -0.62 M0.32 -0.24 C0.44 -0.26 0.54 -0.30 0.62 -0.42 M0.42 -0.44 C0.38 -0.54 0.36 -0.62 0.34 -0.72';
    for (const m of [1, -1]) {
        const s = add(grp, 'g', { transform: `scale(${m} 0.7)` });           // 0.7: shorter antlers (were too tall)
        add(s, 'path', { d, stroke: '#4a2a12', 'stroke-width': 0.11, fill: 'none', 'stroke-linecap': 'round' });
        add(s, 'path', { d, stroke: '#a8703a', 'stroke-width': 0.075, fill: 'none', 'stroke-linecap': 'round' });
        add(s, 'path', { d, stroke: '#dcaa6e', 'stroke-width': 0.022, fill: 'none', 'stroke-linecap': 'round', transform: 'translate(-0.012 -0.01)' });
        const bell = add(s, 'g', { class: 'xm-swing' });
        add(bell, 'circle', { cx: 0.26, cy: 0.06, r: 0.06, fill: `url(#${c.p}gold)` });
    }
};
DRAW.snowflake = (c, grp) => {
    const arm = 'M0 0 L0 -0.45 M0 -0.22 L-0.12 -0.32 M0 -0.22 L0.12 -0.32 M0 -0.34 L-0.08 -0.42 M0 -0.34 L0.08 -0.42';
    for (const [col, w] of [['#4f9fd6', 0.13], ['#f4fbff', 0.065]])
        for (let i = 0; i < 6; i++) add(grp, 'path', { d: arm, stroke: col, 'stroke-width': w, fill: 'none', 'stroke-linecap': 'round', transform: `rotate(${i * 60})` });
    add(grp, 'circle', { r: 0.08, fill: '#f4fbff', stroke: '#4f9fd6', 'stroke-width': 0.03 });
};
function leafPath(L, W, n) {
    let top = 'M0 0', bot = '';
    for (let i = 1; i <= n; i++) {
        const t0 = (i - 1) / n, t1 = i / n, tm = (t0 + t1) / 2;
        const w1 = i === n ? 0 : W * Math.sin(Math.PI * t1) + W * 0.25, wm = W * Math.sin(Math.PI * tm) * 0.75;
        top += ` Q${(tm * L).toFixed(3)} ${(-wm).toFixed(3)} ${(t1 * L).toFixed(3)} ${(-w1).toFixed(3)}`;
    }
    for (let i = n; i >= 1; i--) {
        const t1 = (i - 1) / n, t0 = i / n, tm = (t0 + t1) / 2;
        const w1 = i === 1 ? 0 : W * Math.sin(Math.PI * t1) + W * 0.25, wm = W * Math.sin(Math.PI * tm) * 0.75;
        bot += ` Q${(tm * L).toFixed(3)} ${wm.toFixed(3)} ${(t1 * L).toFixed(3)} ${w1.toFixed(3)}`;
    }
    return top + bot + ' Z';
}
// 2027 party glasses: round glitter-gold frames, dark lenses, "2027" on top
DRAW.glasses = (c, grp) => {
    const p = c.p;
    grad(c.defs, p + 'gg', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, '#fff3b0'], [0.45, '#f2c230'], [1, '#a36d06']]);
    grad(c.defs, p + 'lens', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [[0, '#3a3f78', 0.75], [1, '#121433', 0.85]]);
    add(grp, 'path', { d: 'M-0.58 -0.02 L-0.42 0.02 M0.58 -0.02 L0.42 0.02', stroke: '#a36d06', 'stroke-width': 0.05, 'stroke-linecap': 'round' });   // arms
    for (const x of [-0.24, 0.24]) {
        add(grp, 'circle', { cx: x, cy: 0.02, r: 0.17, fill: `url(#${p}lens)` });
        add(grp, 'circle', { cx: x, cy: 0.02, r: 0.17, fill: 'none', stroke: `url(#${p}gg)`, 'stroke-width': 0.06 });
        add(grp, 'path', { d: `M${x - 0.1} -0.04 Q${x - 0.06} -0.1 ${x + 0.01} -0.11`, stroke: '#fff', 'stroke-opacity': 0.7, 'stroke-width': 0.03, fill: 'none', 'stroke-linecap': 'round' });
    }
    add(grp, 'path', { d: 'M-0.07 0 Q0 -0.05 0.07 0', stroke: `url(#${p}gg)`, 'stroke-width': 0.05, fill: 'none' });              // bridge
    const t = add(grp, 'text', { x: 0, y: -0.2, 'text-anchor': 'middle', 'font-size': 0.3, 'font-weight': 900, 'font-family': 'Arial Black, Segoe UI, sans-serif',
        fill: `url(#${p}gg)`, stroke: '#6b4304', 'stroke-width': 0.025, 'paint-order': 'stroke', 'letter-spacing': '-0.01' });
    t.textContent = '2027';
    for (const [x, y, k] of [[-0.42, -0.36, 0.06], [0.44, -0.4, 0.05], [0.02, -0.52, 0.045]]) {
        if (c.lite) { c.stars.push({ m: c.M.translate(x, y).scale(k), off: -x * 3 }); continue; }   // twinkles on a canvas
        const st = add(grp, 'g',{ transform: `translate(${x} ${y}) scale(${k})`, class: 'xm-tw', style: `animation-delay:${(x * 3).toFixed(2)}s` });
        add(st, 'path', { d: 'M0 -1 L0.25 -0.25 L1 0 L0.25 0.25 L0 1 L-0.25 0.25 L-1 0 L-0.25 -0.25 Z', fill: '#fff6b0', stroke: '#c99a1c', 'stroke-width': 0.15 });
    }
};
// Cat ears (redrawn 2026-12-03): smaller, wide at the base with fairly straight sides and a rounded point,
// pink inside, a fluffy tuft of fur filling the bottom of the ear (soft wisps, a shaded base and a few fine hairs)
const CATEAR = [['#2b2730', '#4a4452', '#f4a9c0'], ['#f7f5f2', '#ffffff', '#f6b6c8'], ['#e98a3a', '#f6aa5c', '#f7b8a8'], ['#f49ac2', '#ffc0dc', '#ffe1ee']];
DRAW.catears = (c, grp, a, st) => {
    const [out, hi, inn] = CATEAR[st] || CATEAR[0];
    const tuft = st === 1 ? '#ebe6ee' : st === 3 ? '#fff6fa' : '#ffffff';
    const FLUFF = 'M-0.1 0.05 Q-0.122 -0.02 -0.084 -0.112 Q-0.07 -0.062 -0.045 -0.07 Q-0.045 -0.14 -0.012 -0.172 Q-0.004 -0.112 0.012 -0.098 '
        + 'Q0.028 -0.146 0.048 -0.138 Q0.042 -0.084 0.06 -0.068 Q0.084 -0.094 0.1 -0.104 Q0.092 -0.024 0.096 0.05 Q0 0.075 -0.1 0.05 Z';
    const FLUFF2 = 'M-0.08 0.05 Q-0.09 0.0 -0.064 -0.05 Q-0.05 -0.02 -0.03 -0.03 Q-0.026 -0.09 -0.006 -0.11 Q0.0 -0.06 0.016 -0.05 '
        + 'Q0.03 -0.09 0.042 -0.088 Q0.04 -0.04 0.054 -0.03 Q0.07 -0.046 0.078 -0.05 Q0.076 0.0 0.078 0.05 Q0 0.064 -0.08 0.05 Z';
    for (const m of [-1, 1]) {
        const e = add(add(grp, 'g', { transform: `translate(${m * 0.3} 0.02) scale(${m} 1) rotate(16)` }), 'g', { class: 'xm-sway' });   // the sway is CSS, so it sits inside the placed group
        add(e, 'path', { d: 'M-0.16 0.05 C-0.14 -0.07 -0.08 -0.19 0 -0.3 Q0.03 -0.33 0.05 -0.29 C0.1 -0.19 0.14 -0.07 0.15 0.05 Q0 0.09 -0.16 0.05 Z',
            fill: out, stroke: '#1d1a22', 'stroke-width': 0.022, 'stroke-linejoin': 'round' });
        add(e, 'path', { d: 'M-0.1 0.04 C-0.08 -0.05 -0.04 -0.13 0.01 -0.21 C0.05 -0.13 0.08 -0.05 0.09 0.04 Q0 0.06 -0.1 0.04 Z', fill: inn });
        add(e, 'path', { d: 'M-0.1 0.04 C-0.08 -0.05 -0.04 -0.13 0.01 -0.21', stroke: '#000', 'stroke-opacity': 0.12, 'stroke-width': 0.02, fill: 'none', 'stroke-linecap': 'round' });
        add(e, 'path', { d: FLUFF, fill: tuft, stroke: '#000', 'stroke-opacity': 0.13, 'stroke-width': 0.008, 'stroke-linejoin': 'round' });   // the fluff
        add(e, 'path', { d: FLUFF2, fill: '#000', 'fill-opacity': 0.06 });                                       // soft shade lower down, so it looks thick
        add(e, 'path', { d: 'M-0.07 -0.02 Q-0.075 -0.06 -0.07 -0.09 M-0.02 -0.03 Q-0.022 -0.1 -0.01 -0.15 M0.03 -0.03 Q0.032 -0.08 0.044 -0.12 M0.07 -0.02 Q0.075 -0.05 0.088 -0.085',
            stroke: '#000', 'stroke-opacity': 0.1, 'stroke-width': 0.006, fill: 'none', 'stroke-linecap': 'round' });   // fine hairs
        add(e, 'path', { d: 'M0.12 0.0 C0.1 -0.1 0.07 -0.18 0.04 -0.25', stroke: hi, 'stroke-opacity': 0.55, 'stroke-width': 0.018, fill: 'none', 'stroke-linecap': 'round' });
    }
};
// Uma Musume style horse ears (redrawn 2026-12-03): tall almond shapes, pinched at the base, pointing up and a bit
// outward, a fluffy tuft inside instead of dots; the red ribbon on the left ear stays
const UMAEAR = [['#7a4a2a', '#a8703e', '#f1d6c0'], ['#25222a', '#4a4452', '#d9c9d8'], ['#f3efe8', '#ffffff', '#f1d6dc'], ['#8d939e', '#b6bcc6', '#eceef2']];
DRAW.umaears = (c, grp, a, st) => {
    const [out, hi, inn] = UMAEAR[st] || UMAEAR[0];
    for (const m of [-1, 1]) {
        const e = add(add(grp, 'g', { transform: `translate(${m * 0.28} 0.03) scale(${m} 1) rotate(17)` }), 'g', { class: 'xm-sway' });   // the sway is CSS, so it sits inside the placed group
        add(e, 'path', { d: 'M-0.055 0.06 C-0.14 -0.04 -0.15 -0.28 -0.05 -0.5 Q0 -0.58 0.045 -0.5 C0.145 -0.3 0.135 -0.05 0.055 0.06 Q0 0.085 -0.055 0.06 Z',
            fill: out, stroke: '#1d1a22', 'stroke-width': 0.022, 'stroke-linejoin': 'round' });
        add(e, 'path', { d: 'M-0.03 0.02 C-0.09 -0.08 -0.09 -0.27 -0.01 -0.43 C0.07 -0.28 0.08 -0.1 0.03 0.02 Q0 0.035 -0.03 0.02 Z', fill: inn });
        add(e, 'path', { d: 'M-0.035 0.03 Q-0.07 -0.06 -0.035 -0.15 Q-0.02 -0.08 0 -0.19 Q0.02 -0.09 0.04 -0.14 Q0.06 -0.05 0.035 0.03 Z', fill: '#ffffff', 'fill-opacity': 0.85 });
        add(e, 'path', { d: 'M-0.1 -0.08 C-0.11 -0.24 -0.08 -0.38 -0.03 -0.48', stroke: hi, 'stroke-opacity': 0.6, 'stroke-width': 0.018, fill: 'none', 'stroke-linecap': 'round' });
        if (m === -1) {                                     // ribbon / ear cover tie
            const r = add(e, 'g', { transform: 'translate(0 -0.14)' });
            add(r, 'path', { d: 'M0 0 L-0.12 -0.07 L-0.12 0.07 Z M0 0 L0.12 -0.07 L0.12 0.07 Z', fill: '#e0303d', stroke: '#8f1520', 'stroke-width': 0.015, 'stroke-linejoin': 'round' });
            add(r, 'circle', { r: 0.035, fill: '#c8161f', stroke: '#8f1520', 'stroke-width': 0.012 });
        }
    }
};
DRAW.holly = (c, grp) => {
    const leaf = leafPath(0.55, 0.13, 4);
    for (const r of [-160, -25]) {
        const g = add(grp, 'g', { transform: `rotate(${r})` });
        add(g, 'path', { d: leaf, fill: '#2c8a3c', stroke: '#14501f', 'stroke-width': 0.025, 'stroke-linejoin': 'round' });
        add(g, 'path', { d: 'M0.02 0 L0.5 0', stroke: '#8fd18f', 'stroke-width': 0.02, 'stroke-opacity': 0.8 });
    }
    for (const [x, y] of [[-0.05, 0.03], [0.07, 0.01], [0.01, 0.11]]) {
        add(grp, 'circle', { cx: x, cy: y, r: 0.075, fill: '#d4142a', stroke: '#7d0a16', 'stroke-width': 0.015 });
        add(grp, 'circle', { cx: x - 0.022, cy: y - 0.024, r: 0.02, fill: '#fff', 'fill-opacity': 0.75 });
    }
};
const SCARF = [['#c8242f', '#f3efe6'], ['#25804a', '#f3efe6'], ['#2c5db5', '#eaf1ff'], ['#ee7aae', '#ffffff']];
DRAW.scarf = (c, grp, a, st) => {
    const [c1, c2] = SCARF[st] || SCARF[0], p = c.p;
    const pv = add(c.defs, 'pattern', { id: p + 'sv', patternUnits: 'userSpaceOnUse', width: 0.16, height: 2 });
    add(pv, 'rect', { width: 0.16, height: 2, fill: c1 }); add(pv, 'rect', { width: 0.07, height: 2, fill: c2 });
    const ph = add(c.defs, 'pattern', { id: p + 'sh', patternUnits: 'userSpaceOnUse', width: 2, height: 0.16 });
    add(ph, 'rect', { width: 2, height: 0.16, fill: c1 }); add(ph, 'rect', { width: 2, height: 0.07, fill: c2 });
    const tail = add(grp, 'g', { class: 'xm-sway' });
    const td = 'M0.12 0.10 L0.36 0.09 L0.41 0.66 L0.16 0.68 Z';
    add(tail, 'path', { d: td, fill: `url(#${p}sh)` });
    add(tail, 'path', { d: td, fill: `url(#${p}shade)` });
    for (let i = 0; i < 6; i++) add(tail, 'path', { d: `M${0.17 + i * 0.045} 0.67 L${0.175 + i * 0.045} 0.77`, stroke: c1, 'stroke-width': 0.025, 'stroke-linecap': 'round' });
    const bd = 'M-0.52 -0.10 Q0 0.04 0.52 -0.10 L0.54 0.10 Q0 0.26 -0.54 0.10 Z';
    add(grp, 'path', { d: bd, fill: `url(#${p}sv)` });
    add(grp, 'path', { d: bd, fill: `url(#${p}shade)` });
    add(grp, 'ellipse', { cx: 0.24, cy: 0.12, rx: 0.14, ry: 0.11, fill: `url(#${p}sv)` });
    add(grp, 'ellipse', { cx: 0.24, cy: 0.12, rx: 0.14, ry: 0.11, fill: `url(#${p}shade)` });
};
DRAW.collar = (c, grp) => {
    add(grp, 'path', { d: 'M-0.52 -0.05 Q0 0.08 0.52 -0.05 L0.52 0.05 Q0 0.18 -0.52 0.05 Z', fill: `url(#${c.p}vel)` });
    const bell = add(grp, 'g', { class: 'xm-swing' });
    add(bell, 'circle', { cx: 0, cy: 0.14, r: 0.04, fill: 'none', stroke: '#c99a1c', 'stroke-width': 0.025 });
    add(bell, 'circle', { cx: 0, cy: 0.27, r: 0.12, fill: `url(#${c.p}gold)` });
    add(bell, 'path', { d: 'M-0.09 0.30 L0.09 0.30', stroke: '#5e4205', 'stroke-width': 0.025, 'stroke-linecap': 'round' });
    add(bell, 'circle', { cx: 0, cy: 0.34, r: 0.025, fill: '#5e4205' });
    add(bell, 'ellipse', { cx: -0.04, cy: 0.22, rx: 0.035, ry: 0.025, fill: '#fff', 'fill-opacity': 0.75 });
};
const BOW = [['#ff5560', '#e0303d', '#8f1520'], ['#ffe27a', '#f2c94c', '#a77a10'], ['#4fc074', '#2f9a52', '#17582c'], ['#ffb0d4', '#f58cbc', '#b84a7c']];
function bowShape(c, grp, cols, id) {
    const [hi, mid, dark] = cols;
    grad(c.defs, id, 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, hi], [0.6, mid], [1, dark]]);
    for (const m of [1, -1]) {
        const s = add(grp, 'g', { transform: `scale(${m} 1)` });
        add(s, 'path', { d: 'M-0.02 0.04 L0.2 0.46 L0.12 0.4 L0.06 0.5 L-0.05 0.06 Z', fill: dark });
        add(s, 'path', { d: 'M0 0 C0.18 -0.34 0.52 -0.30 0.50 -0.02 C0.52 0.24 0.20 0.28 0 0 Z', fill: `url(#${id})`, stroke: dark, 'stroke-width': 0.02 });
        add(s, 'path', { d: 'M0.07 -0.02 C0.2 -0.2 0.38 -0.18 0.41 -0.04', stroke: dark, 'stroke-opacity': 0.55, 'stroke-width': 0.05, fill: 'none', 'stroke-linecap': 'round' });
    }
    add(grp, 'rect', { x: -0.09, y: -0.1, width: 0.18, height: 0.2, rx: 0.06, fill: mid, stroke: dark, 'stroke-width': 0.02 });
}
DRAW.bow = (c, grp, a, st) => bowShape(c, grp, BOW[st] || BOW[0], c.p + 'bow');
const BULBS = ['#ff4b55', '#ffd34d', '#4be07a', '#4bb5ff', '#ff7ad9'];
DRAW.lights = (c, grp) => {
    const g = c.g, mid = (g.neck + g.feet) / 2;
    const r = Math.max(9, g.headW * 0.032);
    BULBS.forEach((col, i) => grad(c.defs, c.p + 'gl' + i, 'radialGradient', {}, [[0, col, 0.85], [1, col, 0]]));
    let wires;
    if (g.body) {
        // Wrapped around this plushie's own body: from one side to the other and back, a little inside the outline.
        // Points are relative to the placed spot (cx, middle of the body), like everything else in this group.
        const at = (i, side) => {
            const e = g.body[i], w = e.r - e.l, x = side < 0 ? e.l + w * 0.1 : e.r - w * 0.1;
            return [x - g.cx, e.y - mid];
        };
        const a0 = at(0, -1), b0 = at(2, 1), c0 = at(4, -1);
        const sag = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.08 * (g.feet - g.neck)];
        wires = [[a0, sag(a0, b0), b0], [b0, sag(b0, c0), c0]];
    } else {
        const top = g.neck + 0.1 * (g.feet - g.neck) - mid, bot = g.feet - 0.3 * (g.feet - g.neck) - mid, h = bot - top, bw = g.bodyW * 0.38;
        wires = [[[-bw, top], [0, top + 0.62 * h], [bw, top + 0.42 * h]], [[bw, top + 0.42 * h], [0, bot + 0.12 * h], [-bw * 0.9, bot]]];
    }
    let n = 0;
    for (const [a, q, b] of wires) {
        add(grp, 'path', { d: `M${a[0]} ${a[1]} Q${q[0]} ${q[1]} ${b[0]} ${b[1]}`, stroke: '#1f3d22', 'stroke-width': r * 0.28, fill: 'none', 'stroke-linecap': 'round' });
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]), count = Math.max(4, Math.min(8, Math.round(len / (r * 6))));
        for (let i = 0; i < count; i++) {
            const t = (i + 0.5) / count, u = 1 - t;
            const x = u * u * a[0] + 2 * u * t * q[0] + t * t * b[0], y = u * u * a[1] + 2 * u * t * q[1] + t * t * b[1];
            const col = n % BULBS.length;
            const rot = (i % 2 ? 1 : -1) * 18;
            const bulb = add(grp, 'g', { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot})` });
            if (c.lite) {                                    // the glow twinkles on a canvas (between the wrap and the bulbs)
                const m = c.M.translate(+x.toFixed(1), +y.toFixed(1)).rotate(rot), q = m.transformPoint(new DOMPoint(0, r * 0.9));
                c.halos.push({ x: q.x, y: q.y, R: r * 2.6 * Math.hypot(m.a, m.b), col, off: n * 0.37 });
            } else {
                const tw = add(bulb, 'g', { class: 'xm-tw', style: `animation-delay:${(-n * 0.37).toFixed(2)}s` });
                add(tw, 'circle', { cy: r * 0.9, r: r * 2.6, fill: `url(#${c.p}gl${col})` });
            }
            add(bulb, 'rect', { x: -r * 0.35, y: -r * 0.2, width: r * 0.7, height: r * 0.5, rx: r * 0.12, fill: '#2b4a2d' });
            add(bulb, 'ellipse', { cx: 0, cy: r * 0.95, rx: r * 0.62, ry: r, fill: BULBS[col] });
            add(bulb, 'ellipse', { cx: -r * 0.2, cy: r * 0.7, rx: r * 0.16, ry: r * 0.3, fill: '#fff', 'fill-opacity': 0.7 });
            n++;
        }
    }
};
const PAPER = [
    { ribbon: ['#ffe27a', '#f2c94c', '#a77a10'], edge: '#ffd7da' },
    { ribbon: ['#ff5560', '#e0303d', '#8f1520'], edge: '#7fcf9d' },
    { ribbon: ['#ffffff', '#e3e9f1', '#8d9aab'], edge: '#a9c6f2' },
    { ribbon: ['#ffe27a', '#f2c94c', '#a77a10'], edge: '#f08a93' }
];
function paperPattern(defs, id, st) {
    const S = 64, pt = add(defs, 'pattern', { id, patternUnits: 'userSpaceOnUse', width: S, height: S, patternTransform: st === 0 ? 'rotate(40)' : '' });
    if (st === 0) {
        add(pt, 'rect', { width: S, height: S, fill: '#d3202e' });
        add(pt, 'rect', { width: 22, height: S, fill: '#fbf6ef' });
        add(pt, 'rect', { x: 28, width: 5, height: S, fill: '#fbf6ef', 'fill-opacity': 0.6 });
    } else if (st === 1) {
        add(pt, 'rect', { width: S, height: S, fill: '#1d7a45' });
        add(pt, 'circle', { cx: 16, cy: 16, r: 7, fill: '#f2c94c' });
        add(pt, 'circle', { cx: 48, cy: 48, r: 7, fill: '#f2c94c' });
        add(pt, 'circle', { cx: 48, cy: 16, r: 2.5, fill: '#fff' });
        add(pt, 'circle', { cx: 16, cy: 48, r: 2.5, fill: '#fff' });
    } else if (st === 2) {
        add(pt, 'rect', { width: S, height: S, fill: '#2a5cab' });
        for (let i = 0; i < 3; i++) add(pt, 'path', { d: 'M32 20 L32 44', stroke: '#fff', 'stroke-width': 3, 'stroke-linecap': 'round', transform: `rotate(${i * 60} 32 32)` });
        add(pt, 'circle', { cx: 6, cy: 8, r: 2.5, fill: '#fff' });
        add(pt, 'circle', { cx: 58, cy: 56, r: 2, fill: '#fff' });
    } else {
        add(pt, 'rect', { width: S, height: S, fill: '#b91c2a' });
        add(pt, 'rect', { y: 10, width: S, height: 20, fill: '#145a32', 'fill-opacity': 0.55 });
        add(pt, 'rect', { x: 10, width: 20, height: S, fill: '#145a32', 'fill-opacity': 0.55 });
        add(pt, 'rect', { y: 46, width: S, height: 3, fill: '#f2c94c', 'fill-opacity': 0.8 });
        add(pt, 'rect', { x: 46, width: 3, height: S, fill: '#f2c94c', 'fill-opacity': 0.8 });
    }
}
// Whole-plushie effects. RGB: a rainbow that runs left to right like an RGB keyboard, over the whole plushie
// (hair included; the gift wrap's "don't wrap here" strokes don't affect it). Gold: the whole plushie turns gold, with a shine.
// Platinum / Silver / Bronze (2026-12-09): the same as gold with their own colours (from Blue Archive's Total Assault
// trophies); Platinum also has a rainbow shine, a soft cyan glow and little sparkles. Preview: dev/gacha_preview/medal_plush_preview.html
// Coal plush (2026-12-09): charcoal black, matte (no shine: charcoal doesn't shine), with a texture. It never moves.
// lut: brightness of the grey picture (dark .. bright, 5 steps) -> red, green, blue.
// shine: [offset, r, g, b, alpha] stops of the band that sweeps across for 45% of every "period" seconds (none: no shine).
// glow: soft light around the plushie. glints: sparkles that flash now and then (glintColor = their halo).
// motes: { n, color: [r, g, b] } little lights drifting up. tex: texture made once (grain = fine noise,
// lumps = big bumps, pores = dark pits, ash = grey dust), only where the page can read the picture's pixels.
const CLEAR = a => [a, 255, 255, 255, 0];
// Platinum's look: Hazu picked A, purple sparkle (2026-12-10). "now" is the first look (icy blue), b and c are the
// other purple ones (dev/gacha_preview/medal_plush_preview.html shows all four). PLATINUM_PICK switches between them.
// icon = the small plushie on the website, light to dark, then its outline.
const PURPLE_SHINE = [CLEAR(0), CLEAR(0.36), [0.43, 255, 165, 240, 0.55], [0.5, 238, 220, 255, 0.95], [0.57, 165, 130, 255, 0.6], CLEAR(0.64), CLEAR(1)];
const PLAT_LUT = [[0.16, 0.45, 0.74, 0.88, 0.97], [0.27, 0.61, 0.87, 0.96, 1], [0.40, 0.74, 0.94, 0.99, 1]];
const PLATINUM_LOOKS = {
    now: { lut: PLAT_LUT, period: 2.8, glow: 'rgba(110,225,255,0.8)', glints: 6, glintColor: 'rgba(160,235,255,0.95)',
           shine: [CLEAR(0), CLEAR(0.36), [0.43, 255, 190, 235, 0.5], [0.5, 205, 250, 255, 0.95], [0.57, 200, 195, 255, 0.5], CLEAR(0.64), CLEAR(1)],
           icon: ['#ffffff', '#d4f3ff', '#8fd3ee', '#3f7f9c', '#2f5f74'] },
    a:   { lut: PLAT_LUT, period: 2.8, glow: 'rgba(170,110,255,0.85)', glints: 6, glintColor: 'rgba(200,130,255,0.95)', shine: PURPLE_SHINE,
           icon: ['#ffffff', '#e6dcff', '#b18cff', '#5a3a9c', '#3a2768'] },
    b:   { lut: PLAT_LUT, period: 2.8, glow: 'rgba(170,110,255,0.85)', glints: 6, glintColor: 'rgba(200,130,255,0.95)', shine: PURPLE_SHINE,
           motes: { n: 14, color: [190, 140, 255] }, icon: ['#ffffff', '#e6dcff', '#b18cff', '#5a3a9c', '#3a2768'] },
    c:   { lut: [[0.24, 0.53, 0.79, 0.92, 0.99], [0.18, 0.46, 0.73, 0.88, 0.98], [0.40, 0.73, 0.93, 0.99, 1]], period: 2.8,
           glow: 'rgba(170,110,255,0.85)', glints: 6, glintColor: 'rgba(200,130,255,0.95)', shine: PURPLE_SHINE,
           motes: { n: 14, color: [190, 140, 255] }, icon: ['#ffffff', '#eadfff', '#c3a6f5', '#6b4f9e', '#45336b'] }
};
const PLATINUM_PICK = 'a';
const METAL = {
    gold:     { lut: [[0.28, 0.62, 0.93, 1, 1], [0.16, 0.40, 0.72, 0.90, 0.98], [0.02, 0.06, 0.16, 0.42, 0.78]], period: 3.2,
                shine: [CLEAR(0), CLEAR(0.42), [0.5, 255, 251, 224, 0.85], CLEAR(0.58), CLEAR(1)] },
    platinum: PLATINUM_LOOKS[PLATINUM_PICK] || PLATINUM_LOOKS.now,
    silver:   { lut: [[0.05, 0.22, 0.43, 0.63, 0.88], [0.055, 0.23, 0.445, 0.65, 0.90], [0.065, 0.245, 0.47, 0.67, 0.91]], period: 3.2,
                shine: [CLEAR(0), CLEAR(0.42), [0.5, 255, 255, 255, 0.9], CLEAR(0.58), CLEAR(1)] },
    bronze:   { lut: [[0.21, 0.415, 0.68, 0.89, 0.985], [0.11, 0.277, 0.495, 0.69, 0.93], [0.05, 0.185, 0.36, 0.525, 0.76]], period: 3.2,
                shine: [CLEAR(0), CLEAR(0.42), [0.5, 255, 232, 195, 0.85], CLEAR(0.58), CLEAR(1)] },
    // Coal: the "fine grain" texture, Hazu's pick (2026-12-09). The other two from the preview: rough = { grain: 0.4, lumps: 0.4,
    // pores: 0.5 }; rough with ash = { grain: 0.4, lumps: 0.4, pores: 0.5, ash: 0.45 } plus glow: 'rgba(170,172,180,0.45)'
    coal:     { lut: [[0.012, 0.035, 0.08, 0.15, 0.29], [0.012, 0.035, 0.08, 0.15, 0.29], [0.016, 0.042, 0.09, 0.165, 0.31]],
                tex: { grain: 0.5 } }
};
const isTint = id => !!ITEMS[id] && ITEMS[id].slot === 'tint';
function drawTint(c, kind) {
    const g = c.g, p = c.p, W = g.A, M = METAL[kind];
    const mk = add(c.defs, 'mask', { id: p + 'tm', maskUnits: 'userSpaceOnUse', x: -50, y: -50, width: W + 100, height: U + 100, style: 'mask-type:alpha' });
    add(mk, 'image', { href: c.src, x: 0, y: 0, width: W, height: U, preserveAspectRatio: 'none' });
    const outer = add(M && M.glow ? add(c.layer, 'g', { style: `filter:drop-shadow(0 0 14px ${M.glow})` }) : c.layer, 'g', { mask: `url(#${p}tm)` });
    const host = outer;
    const f = add(c.defs, 'filter', { id: p + 'tf', 'color-interpolation-filters': 'sRGB' });
    add(f, 'feColorMatrix', { type: 'saturate', values: 0 });
    const ct = add(f, 'feComponentTransfer', {});
    if (M) {                                                // grey picture → the metal's colours (gold: dark bronze ... bright gold)
        ['R', 'G', 'B'].forEach((ch, i) => add(ct, 'feFunc' + ch, { type: 'table', tableValues: M.lut[i].join(' ') }));
    } else {                                                // grey picture, brighter, so the colours glow
        for (const ch of ['R', 'G', 'B']) add(ct, 'feFunc' + ch, { type: 'linear', slope: 0.85, intercept: 0.25 });
    }
    add(host, 'image', { href: c.src, x: 0, y: 0, width: W, height: U, preserveAspectRatio: 'none', filter: `url(#${p}tf)` });
    if (kind === 'rgb') {
        const lg = add(c.defs, 'linearGradient', { id: p + 'rgb', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: W, y2: 0, spreadMethod: 'repeat' });
        ['#ff2a2a', '#ff9a00', '#ffe600', '#2bff4a', '#00e5ff', '#2a5bff', '#c32aff', '#ff2a2a'].forEach((col, i, a) => add(lg, 'stop', { offset: i / (a.length - 1), 'stop-color': col }));
        add(lg, 'animateTransform', { attributeName: 'gradientTransform', type: 'translate', from: '0 0', to: `${W} 0`, dur: '2.4s', repeatCount: 'indefinite' });
        add(host, 'rect', { x: -10, y: -10, width: W + 20, height: U + 20, fill: `url(#${p}rgb)`, style: 'mix-blend-mode:color' });
        add(host, 'rect', { x: -10, y: -10, width: W + 20, height: U + 20, fill: `url(#${p}rgb)`, opacity: 0.28, style: 'mix-blend-mode:screen' });
    } else if (M.shine) {
        const sh = add(c.defs, 'linearGradient', { id: p + 'shine', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: W, y2: U * 0.6 });
        M.shine.forEach(([o, r, gg, b, op]) => add(sh, 'stop', { offset: o, 'stop-color': `rgb(${r},${gg},${b})`, 'stop-opacity': op }));
        add(sh, 'animateTransform', { attributeName: 'gradientTransform', type: 'translate', values: `${-W * 1.4} 0; ${W * 1.4} 0; ${W * 1.4} 0`, keyTimes: '0; 0.45; 1', dur: M.period + 's', repeatCount: 'indefinite' });
        add(host, 'rect', { x: -10, y: -10, width: W + 20, height: U + 20, fill: `url(#${p}shine)`, style: 'mix-blend-mode:screen' });
    }
    return outer;
}

// gift wrap: paper around the body (below the neck, inside the plushie's outline), crumpled top edge, ribbon + bow
function drawGift(c, a, st) {
    const g = c.g, p = c.p, P = PAPER[st] || PAPER[0], s = a.s || 1;
    const top = g.neck + (a.dy || 0), rx = g.cx + (a.dx || 0), R = rng(c.fn);
    const pts = [];
    for (let x = -40; x <= g.A + 40; x += 18) pts.push([x, top + (R() - 0.5) * 26 + Math.sin(x * 0.045) * 7]);
    const edge = pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');
    const cp = add(c.defs, 'clipPath', { id: p + 'wc' });
    add(cp, 'path', { d: `${edge} L${g.A + 40} ${U + 60} L-40 ${U + 60} Z` });
    const mk = add(c.defs, 'mask', { id: p + 'm', maskUnits: 'userSpaceOnUse', x: -50, y: -50, width: g.A + 100, height: U + 100, style: 'mask-type:alpha' });
    add(mk, 'image', { href: c.src, x: 0, y: 0, width: g.A, height: U, preserveAspectRatio: 'none' });
    const gray = add(c.defs, 'filter', { id: p + 'gray', 'color-interpolation-filters': 'sRGB' });
    add(gray, 'feColorMatrix', { type: 'saturate', values: 0 });
    const ct = add(gray, 'feComponentTransfer', {});
    for (const ch of ['R', 'G', 'B']) add(ct, 'feFunc' + ch, { type: 'linear', slope: 0.75, intercept: 0.4 });
    paperPattern(c.defs, p + 'pp', st);
    grad(c.defs, p + 'round', 'radialGradient', { cx: g.cx / g.A, cy: 0.62, r: 0.6 }, [[0, '#000', 0], [0.7, '#000', 0.08], [1, '#000', 0.35]]);
    grad(c.defs, p + 'rib', 'linearGradient', {}, [[0, P.ribbon[2]], [0.3, P.ribbon[0]], [0.65, P.ribbon[1]], [1, P.ribbon[2]]]);
    grad(c.defs, p + 'ribh', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, P.ribbon[2]], [0.3, P.ribbon[0]], [0.65, P.ribbon[1]], [1, P.ribbon[2]]]);

    // parts painted out by hand (hair etc.): white = wrap, black brush strokes = leave the plushie showing
    const cm = add(c.defs, 'mask', { id: p + 'cut', maskUnits: 'userSpaceOnUse', x: -50, y: -50, width: g.A + 100, height: U + 100 });
    add(cm, 'rect', { x: -50, y: -50, width: g.A + 100, height: U + 100, fill: '#fff' });
    c.cutG = add(cm, 'g', { fill: 'none', stroke: '#000', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    (a.cut || []).forEach(st => addCut(c.cutG, st));

    const outer = add(c.layer, 'g', { mask: `url(#${p}m)` });
    const grp = add(outer, 'g', { mask: `url(#${p}cut)` });
    const inner = add(grp, 'g', { 'clip-path': `url(#${p}wc)` });
    add(inner, 'rect', { x: -40, y: top - 40, width: g.A + 80, height: U - top + 100, fill: `url(#${p}pp)` });
    add(inner, 'image', { href: c.src, x: 0, y: 0, width: g.A, height: U, preserveAspectRatio: 'none', filter: `url(#${p}gray)`, style: 'mix-blend-mode:multiply', opacity: 0.6 });
    add(inner, 'rect', { x: 0, y: 0, width: g.A, height: U, fill: `url(#${p}round)` });
    for (let i = 0; i < 6; i++) {                       // crinkles
        const x = R() * g.A, y = top + 40 + R() * (g.feet - top - 60), l = 40 + R() * 80, an = (R() - 0.5) * 1.6;
        add(inner, 'path', { d: `M${x} ${y} l${Math.cos(an) * l} ${Math.sin(an) * l}`, stroke: '#fff', 'stroke-opacity': 0.22, 'stroke-width': 4, 'stroke-linecap': 'round' });
    }
    const rw = Math.max(26, g.bodyW * 0.11) * s, hy = top + 0.58 * (g.feet - top);
    add(inner, 'rect', { x: rx - rw / 2, y: top - 30, width: rw, height: U, fill: `url(#${p}rib)` });
    add(inner, 'rect', { x: -40, y: hy - rw / 2, width: g.A + 80, height: rw, fill: `url(#${p}ribh)` });
    add(grp, 'path', { d: edge, stroke: '#000', 'stroke-opacity': 0.25, 'stroke-width': 7, fill: 'none', transform: 'translate(0 5)', 'clip-path': `url(#${p}wc)` });
    add(grp, 'path', { d: edge, stroke: P.edge, 'stroke-width': 6, fill: 'none', 'stroke-linejoin': 'round', 'clip-path': `url(#${p}wc)`, transform: 'translate(0 2)' });
    if (!c.o.neck) {                                     // its own bow on top (unless something is worn on the neck)
        const bw = add(c.layer, 'g', { transform: `translate(${rx} ${top + 8}) scale(${g.headW * 0.42 * s})` });
        bowShape(c, bw, P.ribbon, p + 'gbow');
    }
    return outer;
}
function cutPath(st) {                                    // st = [radius, x1, y1, x2, y2, ...]
    let d = '';
    for (let i = 1; i + 1 < st.length; i += 2) d += (i === 1 ? 'M' : 'L') + st[i] + ' ' + st[i + 1] + ' ';
    if (st.length === 3) d += 'l0.1 0';                   // a single dab
    return d;
}
// positive radius = brush that keeps the wrap off (black in the mask), negative = brush that paints the wrap back (white)
function addCut(parent, st) { return add(parent, 'path', { d: cutPath(st), 'stroke-width': Math.abs(st[0]) * 2, stroke: st[0] < 0 ? '#fff' : '#000' }); }

// ------------------------------------------------------------------ drawing one plushie's accessories
let uid = 0;
// host: the element the <svg> goes into (same box as the picture)
// opt: { fn, aspect, src, outfit, head (head line 0..1, optional), part (item to highlight), lines (show the measured lines), cls }
function render(host, opt) {
    const fn = opt.fn, o = opt.outfit || {}, g = geom(fn, opt.aspect, opt.head), p = 'xm' + (++uid) + '_';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'xm' + (opt.still ? ' xm-still' : '') + (opt.cls ? ' ' + opt.cls : ''));   // still: no twinkling (edit mode)
    svg.setAttribute('viewBox', `0 0 ${g.A.toFixed(1)} ${U}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    const defs = add(svg, 'defs');
    baseDefs(defs, p);
    // lite: the moving parts go on canvases (see LIGHTER DRAWING at the top); edit mode (still) keeps the old way
    const lite = LITE_ON && !opt.still;
    const c = { svg, defs, p, g, fn, o, src: opt.src, lite, tint: '', halos: [], stars: [], M: null };
    let under = null;                                        // the gift wrap, when the light glow has to go over it
    for (const slot of ORDER) {
        const id = o[slot];
        if (!id || !ITEMS[id]) continue;
        const a = itemAdj(fn, id);
        if (lite && isTint(id)) { c.tint = id; continue; }
        let into = svg;
        if (lite && id === 'gift' && o.lights === 'lights') {
            under = document.createElementNS(NS, 'svg');
            under.setAttribute('class', 'xm-l');
            under.setAttribute('viewBox', `0 0 ${g.A.toFixed(1)} ${U}`);
            under.setAttribute('preserveAspectRatio', 'none');
            into = under;
        }
        const wrap = add(into, 'g', { class: 'xm-item' + (opt.part === id ? ' xm-sel' : '') });
        wrap.dataset.item = id;
        c.layer = wrap;
        if (id === 'gift') {
            const d0 = c.defs;
            if (into !== svg) c.defs = add(into, 'defs');
            drawGift(c, a, styleOf(o, id));
            c.defs = d0;
            continue;
        }
        if (isTint(id)) { drawTint(c, id); continue; }
        const pl = PLACE[id](g);
        const grp = add(wrap, 'g', { transform: placed(pl, a, id) });
        grp.dataset.pl = [pl.x, pl.y, pl.k].join(',');
        c.M = lite ? new DOMMatrix().translate(pl.x + (a.dx || 0), pl.y + (a.dy || 0)).rotate(a.r || 0).scale(pl.k * (a.s || defScale(id))) : null;
        DRAW[id](c, grp, a, styleOf(o, id));
    }
    if (opt.lines) {
        const ln = add(svg, 'g', { 'stroke-width': 5, 'stroke-dasharray': '16 9', class: 'xm-lines' });
        add(ln, 'line', { x1: -60, x2: g.A + 60, y1: g.head, y2: g.head, stroke: '#4cd964' });
        add(ln, 'line', { x1: -60, x2: g.A + 60, y1: g.neck, y2: g.neck, stroke: '#ff5a5a' });
        add(ln, 'line', { x1: g.cx, x2: g.cx, y1: g.head - 60, y2: g.feet, stroke: '#7fe3ff' });
    }
    c.fx = add(svg, 'g', { class: 'xm-fx' });
    svg._c = c;
    if (lite && (c.tint || c.halos.length || c.stars.length)) liveLayers(host, svg, c, under);
    else host.appendChild(svg);
    return svg;
}

// ------------------------------------------------------------------ the moving parts, on canvases (lite drawing)
// Back to front inside the plushie's box: picture, [tint canvas], [gift wrap svg], [glow canvas], outfit svg, [star canvas].
// The outfit svg is what render() returns (as before); removing it removes its canvases too.
const LIVE = new Set();
let liveRaf = 0, liveLast = 0;
function liveLayers(host, svg, c, under) {
    const canvas = margin => { const cv = document.createElement('canvas'); cv.className = 'xm-l' + (margin ? ' xm-lm' : ''); return cv; };
    const e = { svg, c, kind: c.tint, tint: null, glow: null, top: null, parts: [], base: null, sized: false, chk: 0, gone: 0, dirty: true, idle: false };
    if (c.tint) { e.tint = canvas(false); host.appendChild(e.tint); e.parts.push(e.tint); }
    if (under) { host.appendChild(under); e.parts.push(under); }
    if (c.halos.length) { e.glow = canvas(true); host.appendChild(e.glow); e.parts.push(e.glow); }
    host.appendChild(svg);
    if (c.stars.length) { e.top = canvas(true); host.appendChild(e.top); e.parts.push(e.top); }
    if (e.tint) bakeTint(e);
    svg.remove = function () { e.parts.forEach(x => x.remove()); LIVE.delete(e); return Element.prototype.remove.call(this); };
    LIVE.add(e);
    if (!liveRaf) liveRaf = requestAnimationFrame(liveFrame);
}
function liveFrame(now) {
    liveRaf = 0;
    if (now - liveLast >= 28) {                              // about 30 times a second, whatever the page's frame rate (OBS: the stream's 60; a 144 Hz monitor: 144)
        liveLast = now;
        const t = now / 1000;
        for (const e of LIVE) {
            if (!e.svg.isConnected) {                        // plushie gone: forget it after 10 s (it may only be moving in the page)
                if (!e.gone) e.gone = now;
                else if (now - e.gone > 10000) { e.parts.forEach(x => x.remove()); LIVE.delete(e); }
                continue;
            }
            e.gone = 0;
            try { liveDraw(e, t); } catch (err) { }
        }
    }
    if (LIVE.size) liveRaf = requestAnimationFrame(liveFrame);
}
function liveDraw(e, t) {
    if (!e.sized || ++e.chk >= 30) {                         // canvas size follows the plushie's size (checked about once a second)
        e.chk = 0;
        const d = Math.min(2, window.devicePixelRatio || 1);
        let ok = true;
        for (const cv of [e.tint, e.glow, e.top]) {
            if (!cv) continue;
            const w = Math.min(1600, Math.round(cv.clientWidth * d)), h = Math.min(1600, Math.round(cv.clientHeight * d));
            if (!w || !h) { ok = false; continue; }
            if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; e.dirty = true; }
        }
        const M = METAL[e.kind];                             // Platinum: a soft glow around the plushie, sized to it
        if (e.tint && M && M.glow) {
            const f = `drop-shadow(0 0 ${Math.max(3, Math.round(e.tint.clientHeight / 45))}px ${M.glow})`;
            if (e.tint.style.filter !== f) e.tint.style.filter = f;
        }
        e.sized = ok;
        if (!ok) return;
    }
    if (e.tint && e.base) tintFrame(e, t);
    if (e.glow) twinkleFrame(e.glow, e, t, false);
    if (e.top) twinkleFrame(e.top, e, t, true);
}
// opacity of the old "xm-tw" CSS twinkle: 1 → 0.15 → 1 every 1.7 s, ease-in-out
function twOp(t) {
    let p = (t / 1.7) % 1; if (p < 0) p += 1;
    const u = p < 0.5 ? p * 2 : (p - 0.5) * 2, k = u * u * (3 - 2 * u);
    return p < 0.5 ? 1 - 0.85 * k : 0.15 + 0.85 * k;
}
// RGB glow: the plushie in grey, the rainbow on top in "color" blending (+ a little "screen"), cut to the plushie's shape.
// Golden plush: the plushie in gold, a shine sweeping across for 1.44 s of every 3.2 s (nothing is redrawn in between).
const RGB_COLS = ['#ff2a2a', '#ff9a00', '#ffe600', '#2bff4a', '#00e5ff', '#2a5bff', '#c32aff', '#ff2a2a'];
let STRIP = null;
function rainbowStrip() {                                    // two rainbows side by side, 1 pixel tall (stretched when drawn)
    if (STRIP) return STRIP;
    const s = document.createElement('canvas'); s.width = 512; s.height = 1;
    const x = s.getContext('2d');
    for (const o of [0, 256]) {
        const gr = x.createLinearGradient(o, 0, o + 256, 0);
        RGB_COLS.forEach((col, i, a) => gr.addColorStop(i / (a.length - 1), col));
        x.fillStyle = gr; x.fillRect(o, 0, 256, 1);
    }
    return (STRIP = s);
}
// Platinum's sparkles: each flashes now and then (strength 0..1)
const glintK = (g, t) => Math.pow(Math.max(0, Math.sin((t * 0.9 + g.off) * Math.PI)), 14);
const GLINT = 'M0 -1 L0.22 -0.22 L1 0 L0.22 0.22 L0 1 L-0.22 0.22 L-1 0 L-0.22 -0.22 Z';
let GLINT_PATH = null;
function tintFrame(e, t) {
    const cv = e.tint, x = cv.getContext('2d'), w = cv.width, h = cv.height, M = METAL[e.kind];
    let shine = -1;
    if (M) {                                                 // gold and the medal plushies
        const ph = M.shine ? (t % M.period) / M.period : 1;
        if (ph < 0.45) shine = ph / 0.45;
        const flash = !!e.glints && e.glints.some(g => glintK(g, t) >= 0.02);
        const busy = shine >= 0 || flash || !!M.motes;
        if (!busy && e.idle && !e.dirty) return;             // shine is off the plushie: the picture doesn't change
        e.idle = !busy;
    }
    e.dirty = false;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    x.clearRect(0, 0, w, h);
    x.drawImage(e.base, 0, 0, w, h);
    if (e.kind === 'rgb') {
        const off = ((t / 2.4) % 1) * w;                     // the rainbow runs left to right, one plushie width every 2.4 s
        x.globalCompositeOperation = 'color'; x.drawImage(rainbowStrip(), off - w, 0, 2 * w, h);
        x.globalCompositeOperation = 'screen'; x.globalAlpha = 0.28; x.drawImage(rainbowStrip(), off - w, 0, 2 * w, h);
    } else if (shine >= 0) {
        const tx = (-1.4 + 2.8 * shine) * w, gr = x.createLinearGradient(tx, 0, tx + w, 0.6 * h);
        for (const [o, r, g, b, a] of M.shine) gr.addColorStop(o, `rgba(${r},${g},${b},${a})`);
        x.globalCompositeOperation = 'screen'; x.fillStyle = gr; x.fillRect(0, 0, w, h);
    }
    x.globalCompositeOperation = 'destination-in'; x.globalAlpha = 1;
    x.drawImage(e.base, 0, 0, w, h);
    x.globalCompositeOperation = 'source-over';
    if (e.glints) {                                          // Platinum: little white sparkles with a coloured glow
        if (!GLINT_PATH && window.Path2D) GLINT_PATH = new Path2D(GLINT);
        for (const g of e.glints) {
            const k = glintK(g, t);
            if (k < 0.02 || !GLINT_PATH) continue;
            const r = w * 0.05 * (0.6 + 0.4 * k);
            x.setTransform(r, 0, 0, r, g.x * w, g.y * h);
            x.globalAlpha = k; x.shadowColor = (M && M.glintColor) || 'rgba(160,235,255,0.95)'; x.shadowBlur = 8;
            x.fillStyle = '#ffffff'; x.fill(GLINT_PATH);
        }
        x.shadowBlur = 0; x.globalAlpha = 1; x.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (M && M.motes) {                                      // little lights drifting up around the plushie, fading in and out
        const [cr, cg, cb] = M.motes.color;
        for (let i = 0; i < M.motes.n; i++) {
            const sp = 0.07 + (i * 37 % 11) / 110, life = (t * sp + i * 0.618) % 1;
            const mx = (0.08 + ((i * 0.381) % 1) * 0.84 + 0.035 * Math.sin(t * 1.3 + i)) * w, my = (1.02 - life * 1.05) * h;
            const a = Math.sin(life * Math.PI) * 0.9, r = w * (0.008 + 0.006 * ((i * 7) % 3));
            const rg = x.createRadialGradient(mx, my, 0, mx, my, r * 3);
            rg.addColorStop(0, `rgba(255,240,255,${a})`); rg.addColorStop(0.3, `rgba(${cr},${cg},${cb},${0.8 * a})`); rg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
            x.fillStyle = rg; x.fillRect(mx - r * 3, my - r * 3, r * 6, r * 6);
        }
    }
}
// The coal texture as its own layers, never reading the plushie's pixels, so it looks the same on a page opened
// straight from the folder (file://), where the browser won't let a page read a picture's pixels.
// grain: a grey layer (50% grey = no change) laid over the coloured plushie with "overlay": on dark colours that's
// "times 2 x grey", so grey 0.4 makes a pixel 20% darker and 0.6 makes it 20% lighter. ash: light grey dust on top.
function texLayers(T, W, H) {
    const S = Math.max(W, H), lumps = noise(12, 3), pores = noise(48, 5), ash = noise(26, 9), ashFine = noise(80, 13);
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const g = document.createElement('canvas'); g.width = W; g.height = H;
    const gi = g.getContext('2d').createImageData(W, H), gp = gi.data;
    const a = T.ash ? document.createElement('canvas') : null;
    let ai = null;
    if (a) { a.width = W; a.height = H; ai = a.getContext('2d').createImageData(W, H); }
    for (let k = 0, i = 0; k < W * H; k++, i += 4) {
        const u = (k % W) / S, v = Math.floor(k / W) / S;           // bumps keep their size on tall and wide plushies
        let f = 1;
        if (T.lumps) f *= 1 - T.lumps / 2 + T.lumps * lumps(u, v);
        if (T.pores) { const q = pores(u, v); if (q < 0.3) f *= 1 - T.pores * (0.3 - q) / 0.3; }
        if (T.grain) f *= 1 - T.grain / 2 + T.grain * rnd();
        gp[i] = gp[i + 1] = gp[i + 2] = Math.max(0, Math.min(255, Math.round(127.5 * f))); gp[i + 3] = 255;
        if (ai) {
            const m = Math.max(0, (ash(u, v) - 0.66) / 0.34) * (0.4 + 0.6 * ashFine(u, v)) * T.ash * 2.2 * (0.6 + 0.4 * rnd());
            if (m > 0) { const c = 120 + 40 * rnd(); ai.data[i] = ai.data[i + 1] = c; ai.data[i + 2] = c + 4; ai.data[i + 3] = Math.round(Math.min(1, m) * 255); }
        }
    }
    g.getContext('2d').putImageData(gi, 0, 0);
    if (a) a.getContext('2d').putImageData(ai, 0, 0);
    return { grain: g, ash: a };
}
// x: the bake canvas, already in the coal colours; im: the plushie picture (its shape)
function applyTex(x, im, W, H, T) {
    const L = texLayers(T, W, H), gx = L.grain.getContext('2d');
    gx.globalCompositeOperation = 'destination-in'; gx.drawImage(im, 0, 0, W, H);       // the grain only where the plushie is
    x.globalCompositeOperation = 'overlay'; x.drawImage(L.grain, 0, 0);
    if (L.ash) { x.globalCompositeOperation = 'source-atop'; x.drawImage(L.ash, 0, 0); }
    x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0, W, H);          // the plushie's own edges again
    x.globalCompositeOperation = 'source-over';
}
// smooth random bumps for the coal texture: an n x n grid of random values, blended (value noise). u, v from 0 to 1.
function noise(n, seed) {
    const g = new Float32Array((n + 1) * (n + 1));
    for (let i = 0; i < g.length; i++) { seed = (seed * 16807) % 2147483647; g[i] = seed / 2147483647; }
    return (u, v) => {
        const x = u * n, y = v * n, i = Math.max(0, Math.min(n - 1, Math.floor(x))), j = Math.max(0, Math.min(n - 1, Math.floor(y)));
        const fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const a = g[j * (n + 1) + i], b = g[j * (n + 1) + i + 1], c = g[(j + 1) * (n + 1) + i], d = g[(j + 1) * (n + 1) + i + 1];
        return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
}
// The metal colours as an SVG filter, for when the page can't read the picture's pixels (file:// in a normal browser)
function metalFilter(kind) {
    const id = 'xm-metal-' + kind;
    if (document.getElementById(id)) return id;
    let host = document.getElementById('xm-metal-filters');
    if (!host) {
        host = document.createElementNS(NS, 'svg');
        host.id = 'xm-metal-filters'; host.setAttribute('width', '0'); host.setAttribute('height', '0');
        host.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
        (document.body || document.documentElement).appendChild(host);
    }
    const f = add(host, 'filter', { id, 'color-interpolation-filters': 'sRGB', x: 0, y: 0, width: '100%', height: '100%' });
    const gr = '0.213 0.715 0.072 0 0 ';
    add(f, 'feColorMatrix', { type: 'matrix', values: gr + gr + gr + '0 0 0 1 0' });
    const ct = add(f, 'feComponentTransfer', {});
    ['R', 'G', 'B'].forEach((ch, i) => add(ct, 'feFunc' + ch, { type: 'table', tableValues: METAL[kind].lut[i].join(' ') }));
    return id;
}
// The grey (RGB), gold or medal picture, made once per plushie: same maths as the old SVG filters.
function bakeTint(e) {
    const im = new Image();
    im.onload = () => {
        const H = Math.min(512, im.naturalHeight), W = Math.max(1, Math.round(H * im.naturalWidth / im.naturalHeight));
        const b = document.createElement('canvas'); b.width = W; b.height = H;
        const x = b.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0, W, H);
        let px = null;
        try {
            if (NOPX) throw new Error('?nopx');                      // test the file:// way on a local server
            const id = x.getImageData(0, 0, W, H), lut = tintLut(e.kind);
            px = id.data;
            for (let i = 0; i < px.length; i += 4) {
                const l = Math.round(0.213 * px[i] + 0.715 * px[i + 1] + 0.072 * px[i + 2]);
                px[i] = lut[0][l]; px[i + 1] = lut[1][l]; px[i + 2] = lut[2][l];
            }
            x.putImageData(id, 0, 0);
        } catch (err) {                                     // picture from another place (file:// in a normal browser)
            x.clearRect(0, 0, W, H);
            x.filter = e.kind === 'gold' ? 'grayscale(1) sepia(1) saturate(2.2) brightness(1.05)'          // gold: close enough
                : METAL[e.kind] ? 'url(#' + metalFilter(e.kind) + ')'                                       // medals: the exact colours
                : 'grayscale(1) contrast(0.63) brightness(1.35)';
            x.drawImage(im, 0, 0, W, H);
            x.filter = 'none';
        }
        const M = METAL[e.kind];
        if (M && M.tex) applyTex(x, im, W, H, M.tex);               // coal: its texture, the same on every page
        if (M && M.glints) {                                 // where Platinum's sparkles go: well inside the plushie
            const gl = [];
            let seed = 7;
            const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
            for (let tries = 0; tries < 4000 && gl.length < M.glints; tries++) {
                const gx = px ? 0.14 + rnd() * 0.72 : 0.3 + rnd() * 0.4, gy = px ? 0.08 + rnd() * 0.84 : 0.3 + rnd() * 0.55;
                const a = px ? px[(Math.floor(gy * H) * W + Math.floor(gx * W)) * 4 + 3] : 255;
                if (a > 230 && gl.every(g => Math.hypot(g.x - gx, (g.y - gy) * 1.3) > (px ? 0.2 : 0.14))) gl.push({ x: gx, y: gy, off: rnd() * 10 });
            }
            e.glints = gl;
        }
        const done = bm => { e.base = bm; e.dirty = true; };
        if (window.createImageBitmap) createImageBitmap(b).then(done, () => done(b)); else done(b);
    };
    im.src = e.c.src;
}
function tintLut(kind) {
    const T = METAL[kind] ? METAL[kind].lut : null;
    return [0, 1, 2].map(ch => {
        const out = new Uint8ClampedArray(256);
        for (let l = 0; l < 256; l++) {
            const v = l / 255;
            let r;
            if (!T) r = 0.85 * v + 0.25;                     // RGB glow: grey picture, a bit brighter
            else { const tv = T[ch], n = tv.length - 1, k = Math.min(n - 1, Math.floor(v * n)); r = tv[k] + (v * n - k) * (tv[k + 1] - tv[k]); }
            out[l] = Math.round(Math.max(0, Math.min(1, r)) * 255);
        }
        return out;
    });
}
// Fairy light glow (under the bulbs) and the 2027 glasses' stars (over everything), on canvases 12% bigger than the
// plushie on every side so glow near the edge isn't cut.
const HALO = {};
function haloSprite(col) {
    if (HALO[col]) return HALO[col];
    const s = document.createElement('canvas'); s.width = s.height = 64;
    const x = s.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32), c = BULBS[col];
    const rgb = [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16)).join(',');
    gr.addColorStop(0, `rgba(${rgb},0.85)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return (HALO[col] = s);
}
const STAR4 = typeof Path2D === 'function' ? new Path2D('M0 -1 L0.25 -0.25 L1 0 L0.25 0.25 L0 1 L-0.25 0.25 L-1 0 L-0.25 -0.25 Z') : null;
function twinkleFrame(cv, e, t, stars) {
    const x = cv.getContext('2d'), w = cv.width, h = cv.height;
    const bw = w / 1.24, bh = h / 1.24, ox = 0.12 * bw, oy = 0.12 * bh, sx = bw / e.c.g.A, sy = bh / U;
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
    x.clearRect(0, 0, w, h);
    if (!stars) {
        for (const q of e.c.halos) {
            const R = q.R * sy;
            x.globalAlpha = twOp(t + q.off);
            x.drawImage(haloSprite(q.col), ox + q.x * sx - R, oy + q.y * sy - R, 2 * R, 2 * R);
        }
    } else if (STAR4) {
        x.fillStyle = '#fff6b0'; x.strokeStyle = '#c99a1c'; x.lineWidth = 0.15;
        for (const s of e.c.stars) {
            const m = s.m;
            x.globalAlpha = twOp(t + s.off);
            x.setTransform(sx * m.a, sy * m.b, sx * m.c, sy * m.d, ox + sx * m.e, oy + sy * m.f);
            x.fill(STAR4); x.stroke(STAR4);
        }
    }
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
}
function placed(pl, a, id) {
    return `translate(${(pl.x + (a.dx || 0)).toFixed(1)} ${(pl.y + (a.dy || 0)).toFixed(1)}) rotate(${a.r || 0}) scale(${(pl.k * (a.s || defScale(id))).toFixed(3)})`;
}
// Edit mode while dragging: move the drawn accessory without drawing the whole outfit again
function moveItem(svg, id) {
    const grp = svg && svg.querySelector(`.xm-item[data-item="${id}"] > g[data-pl]`);
    if (!grp || !svg._c) return false;
    const [x, y, k] = grp.dataset.pl.split(',').map(Number);
    grp.setAttribute('transform', placed({ x, y, k }, itemAdj(svg._c.fn, id), id));
    return true;
}
const hasAny = o => o && Object.keys(ITEMS).some(id => o[ITEMS[id].slot] === id);

let PP = null;
function sync() {
    if (!PP) return;
    for (const b of PP.bodies.values()) {
        const o = enabled ? outfits[b.fn] : null;
        const sig = hasAny(o) ? JSON.stringify([o, adj[b.fn] || 0, (b.w / b.h).toFixed(3)]) : '';
        if (b._xmSig === sig && (!sig || (b._xmSvg && b._xmSvg.isConnected))) continue;
        if (b._xmSvg) b._xmSvg.remove();
        b._xmSvg = null; b._xmSig = sig;
        if (sig && b.img.src) b._xmSvg = render(b.el, { fn: b.fn, aspect: b.w / b.h, src: b.img.src, outfit: o });
    }
    if (zoomFn) follow();
}

// ------------------------------------------------------------------ talking: glitter, frosty breath, bells swing
function wa(el, frames, opt) { try { return el.animate(frames, opt); } catch (e) { return null; } }
const STAR = 'M0 -1 L0.12 -0.12 L1 0 L0.12 0.12 L0 1 L-0.12 0.12 L-1 0 L-0.12 -0.12 Z';   // 4-point star (collection page icon)

// Glitter and breath are particles on one see-through canvas over the whole page, in page pixels.
// So glitter that shakes off stays where it fell, and breath hangs in the air while the plushie hops away.
const PFX = { cv: null, cx: null, list: [], raf: 0, last: 0, puff: null };
function pfxStart() {
    if (!PFX.cv || !PFX.cv.isConnected) {
        const cv = document.createElement('canvas');
        cv.className = 'xm-pfx';
        cv.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:4200';
        document.body.appendChild(cv);
        PFX.cv = cv; PFX.cx = cv.getContext('2d');
    }
    if (!PFX.raf) { PFX.last = performance.now(); PFX.raf = requestAnimationFrame(pfxFrame); }
}
function pfxAdd(p) { if (PFX.list.length < 3000) { PFX.list.push(p); pfxStart(); } }
function pfxFrame(now) {
    let dt = (now - PFX.last) / 1000; PFX.last = now;
    if (dt > 0.5) PFX.list.length = 0;            // OBS stopped drawing this source for a while: drop them, don't play them late
    dt = Math.min(dt, 0.05);
    const cv = PFX.cv, x = PFX.cx, d = window.devicePixelRatio || 1;
    const w = Math.round(innerWidth * d), h = Math.round(innerHeight * d);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, cv.width, cv.height);   // wipe the whole canvas every frame
    x.setTransform(d, 0, 0, d, 0, 0);
    const L = PFX.list; let j = 0;
    for (let i = 0; i < L.length; i++) {
        const p = L[i];
        p.t += dt;
        if (p.t < 0) { L[j++] = p; continue; }       // waiting for its turn
        if (p.t >= p.life || p.done) continue;
        try { p.step(p, dt, x); L[j++] = p; } catch (e) { }   // a broken particle is dropped, the rest keep going
        x.setTransform(d, 0, 0, d, 0, 0);
    }
    L.length = j;
    x.globalAlpha = 1;
    PFX.raf = j ? requestAnimationFrame(pfxFrame) : 0;
    if (!j) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); }
}
// where the plushie's drawing is on the page right now (follows hops, squish, tilt and the test page zoom)
function pagePos(c) {
    const r = c.svg.isConnected && c.svg.getBoundingClientRect();
    if (!r || r.width < 2) return null;
    const m = c.svg.getScreenCTM(); if (!m) return null;
    const k = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));       // page px per drawing unit
    return { k, H: U * k, at: (ux, uy) => ({ x: m.a * ux + m.c * uy + m.e, y: m.b * ux + m.d * uy + m.f }) };
}
const R = Math.random, rr = (a, b) => a + R() * (b - a);

// ---- glitter ----
// gold and silver flakes with a few pastel ones; each flake turns as it falls and flashes when it faces you
const GLIT = ['#ffd75e', '#ffc93c', '#fff1a8', '#f4f6ff', '#dfe6f2', '#ffffff', '#f8b9dc', '#bfe6ff', '#d8c6ff'];
const GLIT_W = [6, 5, 3, 4, 3, 3, 0.8, 0.8, 0.6];
const GLIT_SUM = GLIT_W.reduce((a, b) => a + b, 0);
function glitCol() { let r = R() * GLIT_SUM; for (let i = 0; i < GLIT.length; i++) if ((r -= GLIT_W[i]) < 0) return GLIT[i]; return GLIT[0]; }
function flake(x, y, vx, vy, sc, floor, delay) {
    pfxAdd({ x, y, vx, vy, sc, floor, t: -(delay || 0), life: rr(3.4, 4.6), s: rr(1.7, 3.4) * sc, col: glitCol(), land: 0,
        ph: R() * 6.3, spin: rr(6, 13) * (R() < 0.5 ? -1 : 1), tilt: R() * 3.1, flut: R() * 6.3, glint: R() < 0.18, step: stepFlake });
}
function stepFlake(p, dt, x) {
    if (!p.land) {
        // a light pop, then the air catches it and it flutters down slowly
        p.vy += 300 * p.sc * dt;
        const drag = Math.exp(-3.5 * dt); p.vx *= drag; p.vy *= drag;
        p.flut += dt * 3.2;
        p.x += (p.vx + Math.sin(p.flut) * 22 * p.sc) * dt; p.y += p.vy * dt; p.ph += p.spin * dt;
        if (p.vy > 0 && p.y >= p.floor) { p.y = p.floor; p.land = p.t; }   // reached the plushie's feet: stops there and fades
    }
    if (p.land && p.t - p.land > 0.35) { p.done = true; return; }
    const face = Math.cos(p.ph);                         // 1 = flat towards you (catches the light), 0 = edge on
    const a = Math.min(1, (p.life - p.t) / 0.45) * Math.min(1, p.t / 0.06) * (p.land ? 1 - (p.t - p.land) / 0.35 : 1);
    const sx = Math.max(0.12, Math.abs(face)), s = p.s, ct = Math.cos(p.tilt), st = Math.sin(p.tilt), d = window.devicePixelRatio || 1;
    x.setTransform(d * ct * sx, d * st * sx, -d * st, d * ct, d * p.x, d * p.y);
    x.globalAlpha = a * (0.55 + 0.45 * Math.abs(face));
    x.fillStyle = p.col;
    x.fillRect(-s / 2, -s / 2, s, s);
    if (face > 0.86) {                                   // catching the light
        const g = (face - 0.86) / 0.14;
        x.globalAlpha = a * g * 0.9; x.fillStyle = '#fff';
        x.fillRect(-s * 0.3, -s * 0.3, s * 0.6, s * 0.6);
        if (p.glint) {                                   // a few flakes give a tiny star glint
            x.setTransform(d, 0, 0, d, d * p.x, d * p.y);
            x.globalAlpha = a * g * 0.85;
            const L = s * 2.2, w = Math.max(0.6, s * 0.16);
            x.fillRect(-L / 2, -w / 2, L, w); x.fillRect(-w / 2, -L / 2, w, L);
        }
    }
    x.setTransform(d, 0, 0, d, 0, 0);
}
// where a flake starts: mostly along the top of the head, some from the sides of the head and the body
function rimSpot(g, low) {
    const B = g.body || [{ y: g.neck + 0.2 * (g.feet - g.neck), l: g.cx - g.bodyW / 2, r: g.cx + g.bodyW / 2 }, { y: g.feet - 0.1 * (g.feet - g.neck), l: g.cx - g.bodyW / 2, r: g.cx + g.bodyW / 2 }];
    const roll = R();
    if (low ? roll < 0.55 : roll < 0.15) {               // body edge
        const from = low ? Math.max(0, B.length - 2) : 0, e = B[from + Math.floor(R() * (B.length - from))], side = R() < 0.5 ? -1 : 1;
        return { ux: side < 0 ? e.l : e.r, uy: e.y, nx: side, ny: low ? 0.1 : -0.2 };
    }
    // top of the head: an arc over the head, wider than tall (most flakes), or its sides
    const top = low ? roll < 0.8 : roll < 0.85;
    const a = top ? rr(-Math.PI * 0.85, -Math.PI * 0.15) : (R() < 0.5 ? rr(-Math.PI * 1.05, -Math.PI * 0.85) : rr(-Math.PI * 0.15, Math.PI * 0.05));
    const rx = g.headW * 0.46, ry = g.hh * 0.62, cy = g.head + g.hh * 0.5;
    return { ux: g.cx + Math.cos(a) * rx, uy: cy + Math.sin(a) * ry, nx: Math.cos(a), ny: Math.sin(a) };
}
function shakeGlitter(c, n, opt) {
    const P = pagePos(c); if (!P) return;
    const g = c.g, sc = Math.max(0.45, Math.min(2.4, P.H / 240));
    const floor = opt.floor != null ? opt.floor : P.at(g.cx, g.feet).y;
    for (let i = 0; i < n; i++) {
        const s = rimSpot(g, opt.low), p = P.at(s.ux, s.uy);
        const out = rr(opt.out[0], opt.out[1]) * sc;
        flake(p.x, p.y, s.nx * out + rr(-25, 25) * sc, s.ny * out * 0.5 - rr(opt.up[0], opt.up[1]) * sc, sc, floor, R() * (opt.spread || 0));
    }
}
// talking: glitter pops off the top of its head and keeps trickling for a few seconds, with a bigger puff each time it comes down
// loose: it's a real jump in the physics, so the landing puff comes from onLand instead of the timing here
// floor: where its feet are when it starts talking, kept for the whole talk (mid-hop its feet are higher)
// The trickle pauses while the plushie is far from that spot (a loose one flying through the air), so it leaves no trail of glitter behind it.
function glitterTalk(c, loose) {
    const P = pagePos(c); if (!P) return;
    const g = c.g, f0 = P.at(g.cx, g.feet), floor = f0.y;
    shakeGlitter(c, 48, { floor, out: [30, 120], up: [70, 170], spread: 0.1 });
    for (let k = 1; k <= 26; k++) setTimeout(() => {
        const Q = pagePos(c); if (!Q) return;
        const f = Q.at(g.cx, g.feet);
        if (Math.hypot(f.x - f0.x, f.y - f0.y) > 0.28 * Q.H) return;       // in the air: no trickle
        shakeGlitter(c, 10, { floor, out: [15, 70], up: [20, 90] });
    }, k * 100);
    if (!loose) for (const ms of [560, 1160]) setTimeout(() => shakeGlitter(c, 52, { floor, low: true, out: [60, 180], up: [80, 200], spread: 0.05 }), ms);
}
// landing after a fall: dusted off, glitter puffs out all around, most of it from the bottom
function glitterLand(c, power) {
    const n = Math.round(60 + 100 * power);
    shakeGlitter(c, n, { low: true, out: [90 + 100 * power, 180 + 220 * power], up: [110, 230 + 180 * power], spread: 0.06 });
    shakeGlitter(c, Math.round(n * 0.5), { out: [30, 120], up: [60, 180], spread: 0.15 });
}

// ---- frosty breath ----
// soft white mist with a faint cold-blue edge (so it still shows a little on bright scenes)
function puffSprite() {
    if (PFX.puff) return PFX.puff;
    const cv = document.createElement('canvas'); cv.width = cv.height = 96;
    const x = cv.getContext('2d'), gr = x.createRadialGradient(48, 48, 0, 48, 48, 48);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(243,249,255,0.85)');
    gr.addColorStop(0.68, 'rgba(196,216,236,0.4)');
    gr.addColorStop(1, 'rgba(180,205,230,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 96, 96);
    return (PFX.puff = cv);
}
function stepPuff(p, dt, x) {
    const drag = Math.exp(-2.6 * dt); p.vx *= drag; p.vy *= drag;
    p.vy -= 26 * p.sc * dt;                              // warm breath rises as it slows down
    p.x += (p.vx + Math.sin(p.t * 2.3 + p.ph) * 9 * p.sc) * dt; p.y += p.vy * dt;
    const u = p.t / p.life, r = p.r0 + (p.r1 - p.r0) * Math.pow(u, 0.7);
    const a = p.a * (u < 0.18 ? u / 0.18 : Math.pow(1 - (u - 0.18) / 0.82, 1.4));
    x.globalAlpha = a;
    x.drawImage(puffSprite(), p.x - r, p.y - r * 0.85, r * 2, r * 1.7);
}
// one breath out: a short stream of mist from the mouth, out to the side the plushie faces
function exhale(c, side) {
    const g = c.g;
    for (let i = 0; i < 20; i++) setTimeout(() => {
        const P = pagePos(c); if (!P) return;
        const m = P.at(g.cx + side * 0.08 * g.headW, g.head + 0.9 * g.hh), sc = Math.max(0.45, Math.min(2.4, P.H / 240)), hw = g.headW * P.k;
        const sp = rr(150, 230) * sc * (1 - i / 32);
        pfxAdd({ x: m.x, y: m.y, vx: side * sp, vy: rr(-8, 30) * sc, sc, t: 0, life: rr(1.4, 2.1), ph: R() * 6.3,
            r0: hw * rr(0.025, 0.045), r1: hw * rr(0.26, 0.4), a: rr(0.34, 0.46), step: stepPuff });
    }, i * 30);
}
function breath(c, side, seconds) {
    const n = Math.max(1, Math.min(5, Math.floor(seconds / 1.5)));
    for (let k = 0; k < n; k++) setTimeout(() => { if (c.svg.isConnected) exhale(c, side); }, k * rr(1350, 1650) + 120);
}

function onTalk(b) {
    if (!enabled) return;
    const o = outfits[b.fn];
    if (!hasAny(o)) return;
    sync();
    if (b._xmSvg) talkFx(b._xmSvg, o, (PP.S.bubbletime || 7), b.x > 960 ? -1 : 1, { loose: b.state === 'dynamic' });
}
// a loose plushie in the physics hit the floor (or another plushie) after falling; speed in px/s
function onLand(b, speed) {
    if (!enabled) return;
    const o = outfits[b.fn];
    if (!o || !o.sparkle || !b._xmSvg || !b._xmSvg._c) return;
    glitterLand(b._xmSvg._c, Math.max(0.25, Math.min(1, (speed - 420) / 1100)));
}
// glitter, frosty breath and swinging bells on one drawn outfit (physics room, seats room, jump overlay)
// opt.loose: the plushie jumps for real in the physics (its landing glitter comes from onLand)
function talkFx(svg, o, seconds, side, opt) {
    if (!svg || !svg._c || !o) return;
    const c = svg._c;
    if (o.sparkle) glitterTalk(c, opt && opt.loose);
    if (o.breath) breath(c, side || 1, seconds || 7);
    svg.querySelectorAll('.xm-swing').forEach(el => { el.style.transformBox = 'fill-box'; el.style.transformOrigin = '50% 0%'; wa(el, [0, 24, -18, 12, -6, 0].map(d => ({ transform: `rotate(${d}deg)` })), { duration: 1300, easing: 'ease-out' }); });
    svg.querySelectorAll('.xm-sway').forEach(el => { el.style.transformBox = 'fill-box'; el.style.transformOrigin = '30% 0%'; wa(el, [0, -10, 7, -4, 0].map(d => ({ transform: `rotate(${d}deg)` })), { duration: 1400, easing: 'ease-in-out' }); });
    svg.querySelectorAll('.xm-pom').forEach(el => { el.style.transformBox = 'fill-box'; el.style.transformOrigin = 'center'; wa(el, [{ transform: 'translate(0,0)' }, { transform: 'translate(0,-0.06px)' }, { transform: 'translate(0,0.03px)' }, { transform: 'translate(0,0)' }], { duration: 600 }); });
}

// ------------------------------------------------------------------ live mode (OBS physics pages, through gacha_live.js)
// Outfits come from Streamer.bot (Gacha_Outfits), keyed by plushie file name. Nothing is saved; an empty map draws nothing.
let liveTimer = 0;
function live(map) {
    outfits = map || {};
    enabled = true;
    if (!PP && window.PlushiePhysics) { PP = window.PlushiePhysics; PP.onTalk = onTalk; PP.onLand = onLand; }
    if (PP && !liveTimer) liveTimer = setInterval(sync, 300);
    sync();
}

// ------------------------------------------------------------------ "look closer" (zooms the test page on one plushie)
// Only moves when the plushie really moved: re-setting the zoom all the time kept Chrome drawing it from a small blurry copy.
let zoomFn = '', zoomT = '';
function follow() {
    const b = PP.bodies.get(zoomFn), st = document.getElementById('stage');
    if (!b) { unzoom(); return; }
    const panel = document.getElementById('pp');
    const Z = 3, vw = window.innerWidth - (panel && !panel.classList.contains('min') ? panel.offsetWidth + 12 : 0), vh = window.innerHeight;
    const y = b.y - b.h * 0.15, q = v => Math.round(v / 12) * 12;
    const t = `translate(${q(vw / 2 + window.scrollX - Z * b.x)}px, ${q(vh / 2 + window.scrollY - Z * y)}px) scale(${Z})`;
    if (t === zoomT) return;
    zoomT = t;
    st.style.transformOrigin = '0 0';
    st.style.transition = 'transform .25s ease-out';
    st.style.transform = t;
}
function unzoom() { zoomFn = ''; zoomT = ''; const st = document.getElementById('stage'); if (st) st.style.transform = ''; }

function svgPoint(svg, e) {
    const m = svg.getScreenCTM(); if (!m) return null;
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    return pt.matrixTransform(m.inverse());
}
function ensureItemAdj(fn, id) {
    const a = adj[fn] || (adj[fn] = {});
    const it = a.items || (a.items = {});
    return it[id] || (it[id] = {});
}

// ------------------------------------------------------------------ re-reading Physics/xmas_adjust.js (fixes made in edit mode)
function idbGet(k) {
    return new Promise(res => {
        try {
            const r = indexedDB.open('plushie-builder', 1);
            r.onupgradeneeded = () => r.result.createObjectStore('kv');
            r.onsuccess = () => { try { const q = r.result.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } };
            r.onerror = () => res(null);
        } catch (e) { res(null); }
    });
}
async function reloadAdj(ask) {
    for (const key of ['dir', 'physicsdir']) {
        const d = await idbGet(key); if (!d) continue;
        try {
            let p = await d.queryPermission({ mode: 'read' });
            if (p !== 'granted' && ask) p = await d.requestPermission({ mode: 'read' });
            if (p !== 'granted') continue;
            let pd = d; try { pd = await d.getDirectoryHandle('Physics'); } catch (e) { }
            const data = parseAdjFile(await (await (await pd.getFileHandle('xmas_adjust.js')).getFile()).text());
            if (data) { adj = data.plushies; return true; }
        } catch (e) { }
    }
    // Fallback when the page runs from a local server (http://): read the file next to the page.
    // On file:// Chrome blocks this, so the folder access above stays the main way.
    if (location.protocol.startsWith('http')) {
        try {
            const r = await fetch('xmas_adjust.js', { cache: 'no-store' });
            const data = r.ok && parseAdjFile(await r.text());
            if (data) { adj = data.plushies; return true; }
        } catch (e) { }
    }
    return false;
}

// ------------------------------------------------------------------ outfits
const RNG = Math.random;
function randomOutfit() {
    const o = { st: {} }, r = RNG;
    const pick = arr => arr[Math.floor(r() * arr.length)];
    if (r() < 0.75) o.head = r() < 0.6 ? 'hat' : 'antlers';
    if (r() < 0.35) o.clip = pick(['snowflake', 'holly']);
    if (r() < 0.7) o.neck = pick(['scarf', 'collar', 'bow']);
    if (r() < 0.18) o.wrap = 'gift';
    if (r() < 0.3) o.lights = 'lights';
    if (r() < 0.5) o.sparkle = 'sparkle';
    if (r() < 0.4) o.breath = 'breath';
    if (!hasAny(o)) o.head = 'hat';                    // "Random outfit" never comes out empty
    for (const id in ITEMS) if (ITEMS[id].styles) o.st[id] = Math.floor(r() * ITEMS[id].styles.length);
    return o;
}
function toggleItem(fn, id) {
    const o = outfits[fn] || (outfits[fn] = { st: {} });
    const slot = ITEMS[id].slot;
    if (o[slot] === id) delete o[slot]; else o[slot] = id;
    saveOutfits();
}

// ------------------------------------------------------------------ the 🎄 tab on the test page
const css = document.createElement('style');
css.textContent = `
.plush > svg.xm { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.xm-l { position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
canvas.xm-l.xm-lm { left: -12%; top: -12%; width: 124%; height: 124%; }
.xm .xm-tw { animation: xm-tw 1.7s ease-in-out infinite; }
.xm.xm-still .xm-tw { animation: none; }
@keyframes xm-tw { 0%, 100% { opacity: 1; } 50% { opacity: .15; } }
.xm .xm-sel { filter: drop-shadow(0 0 3px #7fe3ff) drop-shadow(0 0 1px #7fe3ff); }
.xm-items { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; }
.xm-items .btn { text-align: left; font-size: 12px; padding: 5px 7px; }
.xm-style { margin: 6px 0 2px; }
.xm-style .lbl { font-size: 12px; color: #c9c1e6; }`;
document.head.appendChild(css);

function mount(pane, tools) {
    PP = window.PlushiePhysics;
    PP.onTalk = onTalk; PP.onLand = onLand;
    const status = (tools && tools.status) || (() => { });
    const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    pane.innerHTML = `
      <div class="pp-sec"><h4>🎄 Christmas <span class="sp"></span></h4>
        <div class="pp-note">Only on this page: OBS doesn't load any of this yet, so nobody on stream can see it.</div>
        <div class="ctl sw" id="xm-on"><span class="lbl">Show Christmas stuff</span><i></i></div>
        <div class="row"><select class="pp-in" id="xm-who"></select><button class="btn small" data-x="rnd" title="Pick a random plushie">🎲</button></div>
        <div class="row"><button class="btn small" data-x="look" id="xm-look">🔍 Look closer</button><button class="btn small" data-x="talk">💬 Make it talk</button><button class="btn small" data-x="dress1">🎲 Random outfit</button></div>
        <button class="btn" data-x="fxtest" style="width:100%;margin-top:6px">✨💨 Test talk effects (glitter + frosty breath)</button>
        <button class="btn" data-x="droptest" style="width:100%;margin-top:6px">🪂 Test glitter landing (throws a loose plushie)</button></div>
      <div class="pp-sec"><h4>Wearing</h4><div class="xm-items" id="xm-items"></div><div id="xm-styles"></div></div>
      <div class="pp-sec"><h4>Everyone</h4><div class="grid">
          <button class="btn" data-x="dressall">🎄 Random outfits for all</button><button class="btn" data-x="copyall">👯 Everyone wears this</button>
          <button class="btn" data-x="undress">🧺 Take it all off</button><button class="btn" data-x="spam">💬 10 people chat</button></div></div>
      <div class="pp-sec"><h4>Fixing where things sit</h4>
        <div class="pp-note">Move, resize or tilt an accessory on one plushie, and paint the hair out of the gift wrap, in <b>edit mode → 📏 Sizes → 🎄 Christmas</b>. It saves into Physics/xmas_adjust.js, and this page picks the fixes up when you come back to it.</div>
        <button class="btn" data-x="reload" style="width:100%;margin-top:6px">🔄 Load the latest fixes</button>
        <div class="pp-note" id="xm-note"></div></div>`;
    const $ = id => pane.querySelector('#' + id);
    const who = () => $('xm-who').value;

    function fillWho() {
        const s = $('xm-who'), keep = s.value;
        const list = [...PP.bodies.keys()].sort();
        const sig = list.join('|');
        if (s.dataset.sig === sig) return;
        s.dataset.sig = sig;
        s.innerHTML = list.map(f => `<option value="${esc(f)}">${esc(f.replace(/\.png$/i, ''))}</option>`).join('');
        if (keep && PP.bodies.has(keep)) s.value = keep;
    }
    function refresh() {
        fillWho();
        const fn = who(), o = outfits[fn] || {};
        $('xm-on').classList.toggle('on', enabled);
        $('xm-look').classList.toggle('on', !!zoomFn);
        $('xm-items').innerHTML = Object.keys(ITEMS).map(id => `<button class="btn${o[ITEMS[id].slot] === id ? ' on' : ''}" data-item="${id}">${ITEMS[id].name}</button>`).join('');
        $('xm-styles').innerHTML = Object.keys(ITEMS).filter(id => ITEMS[id].styles && o[ITEMS[id].slot] === id).map(id =>
            `<div class="xm-style"><span class="lbl">${ITEMS[id].name}</span><div class="seg">${ITEMS[id].styles.map((s, i) => `<button data-style="${id}" data-v="${i}" class="${styleOf(o, id) === i ? 'on' : ''}">${s}</button>`).join('')}</div></div>`).join('');
    }
    async function reload(ask) {
        const ok = await reloadAdj(ask);
        if (ask) $('xm-note').textContent = ok ? 'Loaded the latest fixes ✓' : 'Couldn\'t read Physics/xmas_adjust.js (open the Plushies folder in edit mode once).';
        if (ok) sync();
    }

    pane.addEventListener('click', e => {
        const t = e.target.closest('button, .sw'); if (!t) return;
        const fn = who();
        if (t.id === 'xm-on') { enabled = !enabled; lsSet('xmas_on', enabled ? 1 : 0); }
        else if (t.dataset.item) toggleItem(fn, t.dataset.item);
        else if (t.dataset.style) { const o = outfits[fn] || (outfits[fn] = { st: {} }); (o.st || (o.st = {}))[t.dataset.style] = +t.dataset.v; saveOutfits(); }
        else {
            const x = t.dataset.x;
            if (x === 'rnd') { const k = [...PP.bodies.keys()]; $('xm-who').value = k[Math.floor(Math.random() * k.length)]; if (zoomFn) zoomFn = who(); }
            else if (x === 'look') { if (zoomFn) unzoom(); else zoomFn = fn; }
            else if (x === 'talk') PP.handle({ command: 'BOUNCE', filename: fn, message: 'Merry Christmas chat!! 🎄', user: fn.replace(/\.png$/i, '') });
            else if (x === 'dress1') { outfits[fn] = randomOutfit(); saveOutfits(); }
            else if (x === 'fxtest') {
                // glitter + frosty breath on this plushie (keeps what it wears), then it talks so both play
                const o = outfits[fn] || (outfits[fn] = { st: {} });
                o.sparkle = 'sparkle'; o.breath = 'breath'; enabled = true; lsSet('xmas_on', 1); saveOutfits(); sync(); refresh();
                setTimeout(() => PP.handle({ command: 'BOUNCE', filename: fn, message: 'Brrr, so cold!! ❄️', user: fn.replace(/\.png$/i, '') }), 80);
                status('Glitter + frosty breath on ' + fn.replace(/\.png$/i, '') + '. Press it again, or 🎲 another plushie on the other side of the screen.');
                return;
            }
            else if (x === 'droptest') {
                // glitter on a loose plushie, then throw it up so it lands (seated ones can't fall, so it picks a loose one)
                let b = PP.bodies.get(fn);
                if (!b || b.state !== 'dynamic') {
                    const loose = [...PP.bodies.values()].filter(q => q.state === 'dynamic' && q.el.style.visibility !== 'hidden');
                    if (!loose.length) { status('No loose plushie to throw. In the 🧸 Plushies tab, add extra plushies or press "Drop them again".'); return; }
                    b = loose[Math.floor(Math.random() * loose.length)];
                    $('xm-who').value = b.fn;
                }
                const o = outfits[b.fn] || (outfits[b.fn] = { st: {} });
                o.sparkle = 'sparkle'; enabled = true; lsSet('xmas_on', 1); saveOutfits(); sync(); refresh();
                setTimeout(() => PP.FX.yeet({ filename: b.fn, strength: 0.55 }), 80);
                status('Glitter on ' + b.fn.replace(/\.png$/i, '') + ', thrown up: watch it land.');
                return;
            }
            else if (x === 'dressall') { for (const f of PP.bodies.keys()) outfits[f] = randomOutfit(); saveOutfits(); status('Everyone got a random Christmas outfit (only on this page).'); }
            else if (x === 'copyall') { const o = JSON.stringify(outfits[fn] || {}); for (const f of PP.bodies.keys()) outfits[f] = JSON.parse(o); saveOutfits(); }
            else if (x === 'undress') { outfits = {}; saveOutfits(); }
            else if (x === 'spam') [...PP.bodies.keys()].sort(() => Math.random() - 0.5).slice(0, 10).forEach((f, i) => setTimeout(() => PP.handle({ command: 'BOUNCE', filename: f, message: ['ho ho ho', 'merry chrysler', 'jingle bells!', 'its cold 🥶', 'presents!!', 'snow!', '🎄🎄🎄', 'hot cocoa time', 'hii', 'gg'][i], user: f.replace(/\.png$/i, '') }), i * 250));
            else if (x === 'reload') { reload(true); return; }
            else return;
        }
        sync(); refresh();
    });
    pane.addEventListener('change', e => { if (e.target.id === 'xm-who') { if (zoomFn) zoomFn = who(); sync(); refresh(); } });
    window.addEventListener('focus', () => reload(false));

    setInterval(() => { const before = who(); fillWho(); if (before !== who()) refresh(); }, 700);
    setInterval(sync, 200);
    reload(false);
    refresh();
}

// ------------------------------------------------------------------ one accessory on its own, centred (collection page icons)
const ICON_VB = {
    hat: '-0.62 -0.84 1.48 1.02', antlers: '-0.76 -0.82 1.52 0.98', snowflake: '-0.54 -0.54 1.08 1.08', holly: '-0.62 -0.5 1.24 0.82',
    scarf: '-0.62 -0.2 1.24 1.02', collar: '-0.6 -0.2 1.2 0.62', bow: '-0.58 -0.4 1.16 0.95', gift: '-0.62 -0.72 1.24 1.34',
    lights: '-0.78 -0.62 1.56 1.02', sparkle: '-1.15 -1.15 2.3 2.3', breath: '-1.05 -0.8 2.1 1.6',
    glasses: '-0.66 -0.62 1.32 0.9', catears: '-0.58 -0.46 1.16 0.6', umaears: '-0.56 -0.7 1.12 0.84', rgb: '-0.62 -0.66 1.24 1.32', gold: '-0.62 -0.66 1.24 1.32',
    platinum: '-0.62 -0.66 1.24 1.32', silver: '-0.62 -0.66 1.24 1.32', bronze: '-0.62 -0.66 1.24 1.32', coal: '-0.62 -0.66 1.24 1.32'
};
// the little plushie shape's colours (light to dark, outline) for the trophy and coal plushies
const ICON_COLS = {
    platinum: () => METAL.platinum.icon || PLATINUM_LOOKS.now.icon,
    silver: () => ['#f4f4f4', '#c9ccd1', '#8a8e94', '#3a3d42', '#2a2c30'],
    bronze: () => ['#fdf0cd', '#e0b48c', '#a8744c', '#543622', '#3e2716'],
    coal: () => ['#4a4c52', '#2a2c31', '#17181c', '#0a0a0c', '#000000']
};
function icon(id, st) {
    const svg = document.createElementNS(NS, 'svg'), p = 'xi' + (++uid) + '_';
    svg.setAttribute('viewBox', ICON_VB[id] || '-0.6 -0.6 1.2 1.2');
    svg.setAttribute('class', 'xm-icon');
    const defs = add(svg, 'defs');
    baseDefs(defs, p);
    const c = { svg, defs, p, o: {}, fn: 'icon', layer: svg };
    const grp = add(svg, 'g');
    st = st | 0;
    if (id === 'gift') {                                   // a little wrapped box in that paper
        const P = PAPER[st] || PAPER[0];
        paperPattern(defs, p + 'pp', st);
        const box = add(grp, 'g', { transform: 'translate(-0.5 -0.25) scale(0.0125)' });
        add(box, 'rect', { width: 80, height: 64, rx: 5, fill: `url(#${p}pp)` });
        add(box, 'rect', { width: 80, height: 64, rx: 5, fill: `url(#${p}shade)` });
        add(grp, 'rect', { x: -0.06, y: -0.25, width: 0.12, height: 0.8, fill: P.ribbon[1] });
        add(grp, 'rect', { x: -0.5, y: 0.08, width: 1, height: 0.12, fill: P.ribbon[1] });
        const bw = add(grp, 'g', { transform: 'translate(0 -0.28) scale(0.62)' });
        bowShape(c, bw, P.ribbon, p + 'gbow');
    } else if (id === 'lights') {
        c.g = { neck: 0, feet: 1000, headW: 1000, bodyW: 1300 };
        DRAW.lights(c, add(grp, 'g', { transform: 'translate(0 0.12) scale(0.0013)' }));
    } else if (id === 'sparkle') {
        for (const [x, y, k, r] of [[0, 0, 0.75, 0], [0.62, -0.6, 0.38, 20], [-0.68, 0.55, 0.32, -15]]) {
            const g = add(grp, 'g', { transform: `translate(${x} ${y}) rotate(${r}) scale(${k})` });
            add(g, 'path', { d: STAR, fill: '#fff', stroke: '#f2a900', 'stroke-width': 0.14, 'paint-order': 'stroke' });
        }
    } else if (id === 'rgb' || id === 'gold' || ICON_COLS[id]) {        // a little plushie shape: rainbow, gold, a trophy metal or coal
        const sil = 'M-0.1 0.62 C-0.45 0.62 -0.5 0.3 -0.38 0.16 C-0.55 0.1 -0.52 -0.1 -0.36 -0.12 C-0.5 -0.5 -0.2 -0.62 0 -0.62 C0.2 -0.62 0.5 -0.5 0.36 -0.12 C0.52 -0.1 0.55 0.1 0.38 0.16 C0.5 0.3 0.45 0.62 0.1 0.62 Z';
        if (id === 'rgb') {
            const lg = add(defs, 'linearGradient', { id: p + 'irgb', gradientUnits: 'userSpaceOnUse', x1: -0.6, y1: 0, x2: 0.6, y2: 0, spreadMethod: 'repeat' });
            ['#ff2a2a', '#ff9a00', '#ffe600', '#2bff4a', '#00e5ff', '#2a5bff', '#c32aff', '#ff2a2a'].forEach((col, i, a) => add(lg, 'stop', { offset: i / (a.length - 1), 'stop-color': col }));
            add(lg, 'animateTransform', { attributeName: 'gradientTransform', type: 'translate', from: '0 0', to: '1.2 0', dur: '2.4s', repeatCount: 'indefinite' });
            add(grp, 'path', { d: sil, fill: `url(#${p}irgb)`, stroke: '#222', 'stroke-width': 0.04 });
        } else {
            const k = ICON_COLS[id] ? ICON_COLS[id]() : ['#fff3b0', '#f2c230', '#c08a10', '#7a4e05', '#6b4304'];
            grad(defs, p + 'igold', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [[0, k[0]], [0.4, k[1]], [0.75, k[2]], [1, k[3]]]);
            add(grp, 'path', { d: sil, fill: `url(#${p}igold)`, stroke: k[4], 'stroke-width': 0.04 });
            if (METAL[id] && METAL[id].glow)                // platinum: its glow
                add(grp, 'path', { d: sil, fill: 'none', stroke: METAL[id].glow, 'stroke-width': 0.08, 'stroke-opacity': 0.55, style: 'filter:blur(0.03px)' });
            if (id !== 'coal')                              // coal doesn't shine
                add(grp, 'path', { d: 'M-0.2 -0.42 Q-0.05 -0.5 0.08 -0.46', stroke: '#fff', 'stroke-opacity': 0.8, 'stroke-width': 0.05, fill: 'none', 'stroke-linecap': 'round' });
        }
        for (const x of [-0.13, 0.13]) add(grp, 'circle', { cx: x, cy: -0.28, r: 0.045, fill: id === 'coal' ? '#8a8d96' : '#222', 'fill-opacity': 0.75 });
    } else if (id === 'breath') {
        const f = add(defs, 'filter', { id: p + 'pb', x: '-1', y: '-1', width: '3', height: '3' });
        add(f, 'feGaussianBlur', { stdDeviation: 0.05 });
        for (const [x, y, r, o] of [[-0.55, 0.25, 0.26, 1], [0.05, 0, 0.34, 0.9], [0.62, -0.32, 0.28, 0.7]])
            add(grp, 'circle', { cx: x, cy: y, r, fill: '#cfeeff', 'fill-opacity': o, stroke: '#7fb9dd', 'stroke-width': 0.03, filter: `url(#${p}pb)` });
    } else if (DRAW[id]) DRAW[id](c, grp, {}, st);
    return svg;
}

window.PlushieXmas = {
    ITEMS, ORDER, U, mount, onTalk, talkFx, live, icon, randomOutfit, render, geom, svgPoint, ensureItemAdj, addCut, cutPath, parseAdjFile, adjFileText,
    defScale, moveItem,
    get outfits() { return outfits; },
    get adj() { return adj; }, set adj(v) { adj = v || {}; }
};
})();
