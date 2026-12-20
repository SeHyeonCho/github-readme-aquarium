// /pick: an HTML page to choose pinned fish. No storage: the choice lives only in the URL it builds.
import { FISH_SLOTS } from '../content/thresholds';
import { SPECIES as ART, EVENT_FISH } from '../assets/generated/species';
import { BUDDY } from '../assets/generated/buddy';
import { esc } from '../render/svg';
import { TEXT, type Lang } from './i18n';
import type { AquariumState } from '../engine/state';

export interface PickCell { ref: string; img: [number, number, string]; rar: number; count: number; lucky: number; kind: 'buddy' | 'gacha' | 'achievement' | 'event' }
const ICON = new Map<string, readonly [number, number, string]>([...ART.map((s) => [s.id as string, s.icon] as const), ...EVENT_FISH.map((s) => [s.id as string, s.icon] as const)]);

export function pickCells(state: AquariumState): PickCell[] {
  const b = state.buddy;
  const [w, h] = b.stage === 'fry' ? BUDDY.fryWH : b.stage === 'young' ? BUDDY.youngWH : BUDDY.adultWH;
  const strip = b.stage === 'fry' ? BUDDY.fry[b.pair] : (BUDDY[b.stage] as Record<string, string>)[b.look];
  const cells: PickCell[] = [{ ref: '0', img: [w, h, strip], rar: 1, count: 1, lucky: b.lucky, kind: 'buddy' }];
  const rows = [...state.collection].sort((a, c) => {
    const ka = a.ref.startsWith('H') ? 1000 + Number(a.ref.slice(1)) : Number(a.ref);
    const kc = c.ref.startsWith('H') ? 1000 + Number(c.ref.slice(1)) : Number(c.ref);
    return ka - kc;
  });
  for (const f of rows) {
    const ic = ICON.get(f.id);
    if (ic) cells.push({ ref: f.ref, img: [ic[0], ic[1], ic[2]], rar: f.rar, count: f.count, lucky: f.lucky, kind: f.kind });
  }
  return cells;
}

const CSS = `body{font:15px/1.5 system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;margin:0;background:#f6fafc;color:#1e2c36}
main{max-width:760px;margin:0 auto;padding:20px 16px 48px}h1{font-size:22px;margin:0 0 4px}p.lead{color:#5a6e7c;margin:0 0 16px}
form.user{display:flex;gap:8px;margin:0 0 16px}form.user input{flex:1;padding:8px 10px;border:1px solid #c6d6e0;border-radius:8px;font:inherit}
button{font:inherit;border:1px solid #c6d6e0;background:#fff;border-radius:8px;padding:7px 12px;cursor:pointer}button.primary{background:#38a4d6;border-color:#38a4d6;color:#fff}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:8px;margin:12px 0}
.cell{position:relative;background:#eaf2f7;border:2px solid transparent;border-radius:10px;padding:8px 4px 6px;text-align:center}
.cell[aria-pressed=true]{border-color:#d6961e;background:#fff7e6}.cell .no{position:absolute;left:6px;top:4px;font-size:11px;color:#708492}
.cell .order{position:absolute;right:6px;top:4px;font-size:11px;font-weight:700;color:#d6961e}
.cell .art{height:42px;display:flex;align-items:center;justify-content:center}.cell .art span{display:block;image-rendering:pixelated;background-repeat:no-repeat}
.cell .meta{font-size:12px;color:#465664;margin-top:4px;white-space:nowrap}.lucky{color:#e2a01e}
.opts{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:8px 0 16px}.opts label{display:flex;gap:6px;align-items:center}
select{font:inherit;padding:4px 6px;border-radius:6px;border:1px solid #c6d6e0}
.preview{background:#fff;border:1px solid #e2ecf2;border-radius:10px;padding:10px;text-align:center}.preview img{max-width:100%;image-rendering:pixelated}
textarea{width:100%;box-sizing:border-box;font:13px ui-monospace,SFMono-Regular,Menlo,monospace;padding:8px;border-radius:8px;border:1px solid #c6d6e0;height:64px}
.err{background:#fff1f0;border:1px solid #f3c2bd;border-radius:8px;padding:10px;color:#8a1f17;font-weight:600}
@media (prefers-color-scheme:dark){body{background:#101a24;color:#e6eef4}.err{background:#3a1c1c;border-color:#7a3a36;color:#ffd7d2}.cell{background:#1c2a38}.cell[aria-pressed=true]{background:#2c2614}
button,form.user input,select,textarea{background:#16222e;color:#e6eef4;border-color:#34485a}.preview{background:#16222e;border-color:#34485a}.cell .meta{color:#b8c8d4}}`;

export function renderPickPage(opts: { lang: Lang; origin: string; login: string | null; state: AquariumState | null; error: 'notFound' | 'outage' | null }): string {
  const T = TEXT[opts.lang];
  const other = opts.lang === 'ko' ? 'en' : 'ko';
  const loginAttr = opts.login ? esc(opts.login) : '';
  let body = `<form class="user" method="get" action="/pick"><input name="username" value="${loginAttr}" placeholder="${T.user}" aria-label="${T.user}" autocomplete="off" required>`
    + (opts.lang === 'en' ? '<input type="hidden" name="lang" value="en">' : '') + `<button class="primary">${T.go}</button></form>`;
  if (opts.error) body += `<p class="err" role="alert">${opts.error === 'notFound' ? T.notFound : T.outage}</p>`;
  const slots = opts.state ? FISH_SLOTS[opts.state.tank.tier as keyof typeof FISH_SLOTS][0] : 0;
  if (opts.state && opts.login) {
    const cells = pickCells(opts.state);
    const star = (r: number, kind: string) => (kind === 'event' ? '🎄' : r === 4 ? '👑' : '★'.repeat(Math.max(1, r)));
    body += `<div class="grid" id="grid">` + cells.map((c) => {
      const [w, h, b64] = c.img;
      const k = Math.max(1, Math.min(3, Math.floor(Math.min(64 / w, 36 / h))));
      const frameW = w * k;
      const meta = c.kind === 'buddy' ? `♥ ×1` : `${c.kind === 'achievement' ? '🏆 ' : ''}${star(c.rar, c.kind)} ×${c.count}`;
      const title = c.kind === 'buddy' ? `${T.buddy} ${esc(opts.state!.buddy.name)}` : c.kind === 'achievement' ? T.trophy : c.kind === 'event' ? T.event : '';
      return `<button type="button" class="cell" aria-pressed="false" data-ref="${c.ref}" data-lucky="${c.lucky}" data-cost="${c.rar === 4 ? 3 : 1}" title="${title}">`
        + `<span class="no">${c.ref === '0' ? '#0' : '#' + c.ref}</span><span class="order"></span>`
        + `<div class="art"><span style="width:${frameW}px;height:${h * k}px;background-image:url(data:image/png;base64,${b64});background-size:auto ${h * k}px"></span></div>`
        + `<div class="meta">${meta}${c.lucky ? ` <span class="lucky">✦${c.lucky}</span>` : ''}</div></button>`;
    }).join('') + `</div>`;
    if (cells.length <= 1) body += `<p>${T.none}</p>`;
    body += `<div class="opts"><span>${T.picked}: <b id="count">0</b>/${slots}</span><button type="button" id="clear">${T.clear}</button>`
      + `<label>${T.theme} <select id="theme"><option value="auto">${T.auto}</option><option value="day">${T.day}</option><option value="night">${T.night}</option></select></label>`
      + `<label>${T.size} <select id="scale"><option value="2">2×</option><option value="3">3×</option><option value="4">4×</option></select></label>`
      + `<label>${T.luckyCap} <select id="lucky"><option value="">${T.luckyAll}</option><option>1</option><option>2</option><option>3</option><option>4</option></select></label></div>`
      + `<div class="preview"><div>${T.preview} <button type="button" id="refresh">${T.previewBtn}</button></div><img id="preview" alt="" width="496" height="272" src="/aquarium?username=${loginAttr}"></div>`
      + `<p>${T.markdown}</p><textarea id="md" readonly></textarea><p><button type="button" id="copy" data-done="${T.copied}">${T.copy}</button></p>`;
  }
  return `<!doctype html><html lang="${opts.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`
    + `<title>${T.title}</title><style>${CSS}</style></head><body><main data-origin="${esc(opts.origin)}" data-login="${loginAttr}" data-slots="${slots}">`
    + `<h1>${T.title}</h1><p class="lead">${slots ? T.leadN.replace('{n}', String(slots)) : T.lead} <a href="/pick?${opts.login ? `username=${loginAttr}&amp;` : ''}lang=${other}">${other === 'ko' ? '한국어' : 'English'}</a></p>${body}</main>`
    + `<script src="/pick.js" defer></script></body></html>`;
}

/** Served at /pick.js. Builds the pin list (up to the tank's spaces), the README line, and the preview on Update preview only. */
export const PICK_JS = `(() => {
  const main = document.querySelector('main'); const grid = document.getElementById('grid'); if (!grid) return;
  const origin = main.dataset.origin, login = main.dataset.login;
  const pins = []; const $ = (id) => document.getElementById(id);
  const slots = Number(main.dataset.slots) || 14;
  const cost = (r) => Number((grid.querySelector('.cell[data-ref="' + r + '"]') || {}).dataset?.cost || 1);
  const used = () => pins.reduce((s, r) => s + cost(r), 0);
  function url(base) {
    const p = new URLSearchParams({ username: login });
    const th = $('theme').value, sc = $('scale').value, lk = $('lucky').value;
    if (th !== 'auto') p.set('theme', th);
    if (sc !== '2') p.set('scale', sc);
    if (pins.length) p.set('pin', pins.join(','));
    if (lk) p.set('lucky', lk);
    return base + '/aquarium?' + p.toString().replace(/%2C/g, ',');
  }
  let shown = '';
  function refresh() { const u = url(''); shown = u; $('preview').src = u; $('refresh').classList.remove('primary'); }
  function update() {
    grid.querySelectorAll('.cell').forEach((c) => {
      const i = pins.indexOf(c.dataset.ref);
      c.setAttribute('aria-pressed', i >= 0 ? 'true' : 'false');
      c.querySelector('.order').textContent = i >= 0 ? String(i + 1) : '';
    });
    $('count').textContent = String(used());
    $('md').value = '[![My GitHub aquarium](' + url(origin) + ')](' + origin + '/pick?username=' + login + ')';
    // The tank picture is only fetched on Update preview, so picking costs no requests; the button lights up when stale.
    $('refresh').classList.toggle('primary', url('') !== shown);
  }
  grid.addEventListener('click', (e) => {
    const c = e.target.closest('.cell'); if (!c) return;
    const r = c.dataset.ref, i = pins.indexOf(r);
    if (i >= 0) pins.splice(i, 1); else if (used() + Number(c.dataset.cost || 1) <= slots) pins.push(r);
    update();
  });
  ['theme', 'scale', 'lucky'].forEach((id) => $(id).addEventListener('change', update));
  $('clear').addEventListener('click', () => { pins.length = 0; update(); });
  $('refresh').addEventListener('click', refresh);
  $('copy').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText($('md').value); e.target.textContent = e.target.dataset.done; } catch { $('md').select(); }
  });
  shown = url('');
  update();
})();`;
