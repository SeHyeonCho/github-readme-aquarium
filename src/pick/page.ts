// /pick: an HTML page to choose pinned fish. No storage: the choice lives only in the URL it builds.
import { FISH_SLOTS } from '../content/thresholds';
import { SPECIES as ART, EVENT_FISH } from '../assets/generated/species';
import { BUDDY } from '../assets/generated/buddy';
import { esc } from '../render/svg';
import { buddyLuckyLook } from '../render/fish';
import { sha256 } from '../lib/sha256';
import { TEXT, fill, type Lang } from './i18n';
import { COUNTING, SECRET_FISH } from '../content/achievements';
import { EVENTS, EVENT_EMOJI } from '../content/events';
import { FISH_NAME } from '../content/names';
import { commas } from '../render/aquarium';
import { dayNum, parts } from '../lib/date';
import type { AquariumState } from '../engine/state';
import type { AchievementProgress } from '../engine/achievements';

export interface PickCell { id: string; ref: string; img: [number, number, string]; rar: number; count: number; lucky: number; kind: 'buddy' | 'gacha' | 'achievement' | 'event'; emoji?: string }
const ICON = new Map<string, readonly [number, number, string]>([...ART.map((s) => [s.id as string, s.icon] as const), ...EVENT_FISH.map((s) => [s.id as string, s.icon] as const)]);
/** Lucky fish show in their lucky colours, as in the tank and the collection card. */
const LUCKY_ICON = new Map<string, readonly [number, number, string]>(ART.map((s) => [s.id as string, s.dexLucky] as const));

export function pickCells(state: AquariumState): PickCell[] {
  const b = state.buddy;
  const [w, h] = b.stage === 'fry' ? BUDDY.fryWH : b.stage === 'young' ? BUDDY.youngWH : BUDDY.adultWH;
  const strip = b.stage === 'fry' ? BUDDY.fry[b.pair] : (BUDDY[b.stage] as Record<string, string>)[b.stage === 'adult' && b.lucky > 0 ? buddyLuckyLook(b.look) : b.look];
  const cells: PickCell[] = [{ id: 'buddy', ref: '0', img: [w, h, strip], rar: 1, count: 1, lucky: b.lucky, kind: 'buddy' }];
  const rows = [...state.collection].sort((a, c) => {
    const ka = a.ref.startsWith('H') ? 1000 + Number(a.ref.slice(1)) : Number(a.ref);
    const kc = c.ref.startsWith('H') ? 1000 + Number(c.ref.slice(1)) : Number(c.ref);
    return ka - kc;
  });
  for (const f of rows) {
    const ic = (f.lucky > 0 ? LUCKY_ICON.get(f.id) : undefined) ?? ICON.get(f.id);
    if (ic) cells.push({ id: f.id, ref: f.ref, img: [ic[0], ic[1], ic[2]], rar: f.rar, count: f.count, lucky: f.lucky, kind: f.kind, emoji: EVENT_EMOJI.get(f.id) });
  }
  return cells;
}

// Layout C (picked 12-20): the tank's spaces sit on top like an inventory, the collection below fills them,
// and a side column holds the preview button, style options and the README line.
const CSS = `*{box-sizing:border-box}
body{font:15px/1.55 system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;margin:0;background:#eef5f8;color:#17324a;font-variant-numeric:tabular-nums}
a{color:#1f5f8b}main{max-width:1180px;margin:0 auto;padding:28px 20px 56px}
:focus-visible{outline:3px solid #f07f1f;outline-offset:2px}
.top{display:flex;align-items:flex-start;gap:16px;margin-bottom:16px}.top h1{margin:0;font-size:28px;font-weight:800;line-height:1.25}
.top .sub{margin:4px 0 0;color:#46607a;font-weight:600}.top .intro{margin:6px 0 0;color:#46607a;max-width:60ch;font-weight:400}.top .lang{margin-left:auto;white-space:nowrap;padding-top:6px}
form.user{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px;align-items:center}form.user label{flex-basis:100%;font-weight:700;font-size:14px}
form.user input{flex:1 1 220px;max-width:360px;min-height:44px;padding:8px 12px;border:2px solid #9db4c4;border-radius:10px;font:inherit;background:#fff;color:inherit}
form.user input[aria-invalid=true]{border-color:#c0392b}
button{font:inherit;color:inherit;cursor:pointer}
.btn{min-height:44px;border:2px solid #9db4c4;background:#fff;border-radius:10px;padding:0 16px;font-weight:700}.btn.go{background:#17324a;border-color:#17324a;color:#fff}
.err{background:#fff1f0;border:1px solid #f3c2bd;border-radius:10px;padding:10px 14px;margin:-6px 0 18px;max-width:560px;color:#8a1f17;font-weight:600}
.tank{background:#cfe9f4;border:4px solid #4a6a85;border-radius:18px;padding:16px 18px 14px}
.tank-head{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin-bottom:12px}.tank-head h2{margin:0;font-size:17px}
.cnt{font-weight:800;font-size:17px}.tank-head .btn{margin-left:auto;min-height:36px;padding:0 12px;font-size:14px;background:rgba(255,255,255,.7)}
.slots{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(68px,1fr));gap:8px}
@media (min-width:900px){.slots{grid-template-columns:repeat(var(--n),minmax(0,1fr))}}
.slot{position:relative;height:92px;border-radius:10px;background:rgba(255,255,255,.55);border:2px dashed #7fa3bb;display:flex;align-items:center;justify-content:center}
.slot.auto{border-style:dotted;color:#3e5a72;font-size:12px}.slot.on{background:#fff;border:2px solid #17324a}.slot.wide{grid-column:span 3}
.slot .ord{position:absolute;left:6px;top:3px;font-size:12px;font-weight:800}.slot .lab{position:absolute;left:2px;right:2px;bottom:3px;height:28px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:11px;font-weight:600;line-height:13px;word-break:keep-all;color:#46607a}.slot.on .art{margin-bottom:12px}
.slot .x{position:absolute;right:3px;top:3px;width:26px;height:26px;border-radius:7px;border:0;background:#e3eef4;font-size:14px;font-weight:800;line-height:1;padding:0}
.fest{display:flex;align-items:center;gap:12px;margin:0 0 18px;background:#fff;border:2px solid #c9dae5;border-radius:14px;padding:10px 16px;word-break:keep-all}.fest[hidden]{display:none}
.fest .bowl{width:68px;height:54px}.fest .what{min-width:0}.fest b{display:block;line-height:1.35}.fest .what span{display:block;font-size:14px;line-height:1.45;color:#46607a}
.fest .dday{flex:none;margin-left:auto;border-radius:999px;padding:4px 12px;font-size:14px;font-weight:700;background:#e3eef4}.fest[data-s=on]{border-color:#f07f1f}.fest[data-s=on] .dday{background:#f07f1f;color:#17324a}
.fest [data-v]{display:none}.fest[data-s=before] [data-v=before],.fest[data-s=on] [data-v=on],.fest[data-s=got] [data-v=got]{display:block}
.sand{height:10px;margin-top:12px;border-radius:6px;background:#e9d8a6}
.hint{font-size:13px;color:#46607a;margin:8px 0 0}.msg{margin:6px 0 0;font-weight:700;color:#8a4a00;min-height:1.2em;font-size:14px}
.row{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:22px;margin-top:22px;align-items:start}
@media (max-width:900px){.row{grid-template-columns:1fr}.top{flex-wrap:wrap}}
.card{background:#fff;border:2px solid #c9dae5;border-radius:14px;padding:16px}.card h2{margin:0;font-size:18px}
.dex-head{display:flex;align-items:baseline;gap:10px}.dex-head span{color:#46607a;font-size:14px}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 12px}
.chip{font-size:14px;font-weight:600;border:2px solid #c9dae5;background:#fff;border-radius:999px;padding:4px 14px;min-height:36px}
.chip[aria-pressed=true]{background:#17324a;border-color:#17324a;color:#fff}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:8px}
.df{position:relative;min-width:0;background:#f6fafc;border:2px solid #d6e3eb;border-radius:10px;min-height:104px;display:flex;flex-direction:column;align-items:center;gap:4px;padding:22px 4px 6px}
.df:hover{border-color:#9db4c4}.df[hidden]{display:none}
.df .no{position:absolute;left:7px;top:4px;font-size:12px;font-weight:700;color:#46607a}
.df .chk{position:absolute;right:4px;top:4px;display:none;height:20px;min-width:20px;padding:0 6px;border-radius:10px;background:#17324a;color:#fff;font-size:11px;font-weight:800;line-height:20px}
.df[aria-pressed=true]{border:3px solid #dd6a00;background:#fff1e0;padding:21px 3px 5px}.df[aria-pressed=true] .no{left:6px;top:3px}.df[aria-pressed=true] .chk{display:block;right:3px;top:3px}
.art{height:40px;display:flex;align-items:center;justify-content:center}.spr{display:block;image-rendering:pixelated;background-repeat:no-repeat}
.meta{flex:1;width:100%;display:flex;flex-wrap:wrap;justify-content:center;align-content:space-between;gap:1px 5px;font-size:12px;line-height:1.35;color:#46607a}.meta>span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.meta b{flex-basis:100%;text-align:center;line-height:1.25;word-break:keep-all;color:#17324a}.lucky{color:#8a6500;font-weight:700}
.side{display:grid;gap:14px}
.big{width:100%;font-weight:800;font-size:16px;border-radius:12px;min-height:52px;border:2px solid #9db4c4;background:#fff;margin-top:12px}.big.stale{border-color:#f07f1f;background:#f07f1f;color:#17324a}
.pv{display:block;width:100%;height:auto;border-radius:8px;margin-top:12px;image-rendering:pixelated;background:#cfe9f4}
fieldset{border:0;padding:0;margin:12px 0 0;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}legend{float:left;font-weight:600;padding:0}
.seg{display:flex;border:2px solid #9db4c4;border-radius:10px;overflow:hidden}
.seg label{position:relative}.seg input{position:absolute;opacity:0;inset:0;margin:0}
.seg span{display:block;font-size:14px;padding:7px 11px;min-height:38px;line-height:24px}.seg label+label span{border-left:2px solid #9db4c4}
.seg.long{display:grid;grid-template-columns:repeat(3,1fr);width:100%;text-align:center}.seg.long label:nth-child(n+4) span{border-top:2px solid #9db4c4}.seg.long label:nth-child(4) span{border-left:0}
@media (max-width:480px){.seg.six{display:grid;grid-template-columns:repeat(3,1fr);width:100%;text-align:center}.seg.six label:nth-child(n+4) span{border-top:2px solid #9db4c4}.seg.six label:nth-child(4) span{border-left:0}}
.seg input:checked+span{background:#17324a;color:#fff;font-weight:700}.seg input:focus-visible+span{outline:3px solid #f07f1f;outline-offset:-3px}
textarea{width:100%;height:132px;resize:vertical;margin:10px 0;background:#17324a;color:#dbeaf3;border:0;border-radius:10px;padding:10px 12px;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}
#mdhint{word-break:keep-all}.copyrow{display:flex;align-items:center;gap:10px}.copyrow span{font-size:13px;color:#46607a}
.empty{color:#46607a;margin:12px 0 0}
.to-ach{margin-left:auto;font-size:14px}
.ach{margin-top:22px;word-break:keep-all}.ach .dex-head h2{scroll-margin-top:16px}.goals{list-style:none;margin:16px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(310px,100%),1fr));gap:18px 26px}
.goal{display:flex;gap:14px;align-items:center;min-width:0}
.bowl{position:relative;flex:none;width:84px;height:66px;border:3px solid #4a6a85;border-top:0;border-radius:0 0 10px 10px;background:#f2f9fc;overflow:hidden;display:flex;align-items:center;justify-content:center;padding-bottom:6px}
.bowl::after{content:"";position:absolute;inset:auto 0 0;height:6px;background:#e9d8a6}
.lv{position:absolute;inset:auto 0 0;background:#9fd6ec}.lv::before{content:"";position:absolute;left:0;right:0;top:-3px;height:3px;background:repeating-linear-gradient(90deg,#9fd6ec 0 9px,transparent 9px 18px)}
.bowl .spr,.bowl .q{position:relative}.bowl .shade{filter:brightness(0);opacity:.42}.bowl .q{font-size:26px;font-weight:800;color:#17324a;opacity:.6}
.goal .what{min-width:0}.goal .what b{display:block;font-size:15px;line-height:1.35}.num{display:block;font-size:14px;color:#46607a}.num strong{font-size:18px;color:#17324a}.goal .note{display:block;font-size:13px;line-height:1.4;color:#46607a}
.done{margin-top:20px;border-top:2px solid #e3eef4;padding-top:12px}.done summary{cursor:pointer;font-weight:700;padding:6px 0}
.dock{display:none;gap:8px;align-items:center;position:fixed;left:calc(50% - 201px);bottom:14px;transform:translateX(-50%);background:#17324a;color:#fff;border-radius:999px;padding:10px 18px;font-weight:700;text-decoration:none;box-shadow:0 2px 0 #0b1a27;white-space:nowrap;z-index:5}
.dock.note{flex-wrap:wrap;justify-content:center;gap:4px 8px;width:calc(100% - 28px);max-width:420px;border-radius:16px;padding:12px 14px}.dock.note.away{display:flex}
.dock span.say{display:none}.dock.note span.say{display:block;flex-basis:100%;text-align:center;white-space:pre-line;word-break:keep-all;text-wrap:balance;font-size:14px;line-height:1.45;color:#ffc48a}
@media (max-width:900px){main{padding-bottom:96px}.dock{display:flex;left:50%}}main:has(.dock.note){padding-bottom:120px}
@media (prefers-color-scheme:dark){.err{background:#3a1c1c;border-color:#7a3a36;color:#ffd7d2}.dock{background:#e3eef5;color:#0f1b26;box-shadow:none}.dock.note span.say{color:#8a4a00}
body{background:#0f1b26;color:#e3eef5}a{color:#8cc4ea}.top .sub,.top .intro,.hint,.meta,.dex-head span,.slot .lab,.copyrow span,.empty,.num,.goal .note,.fest .what span{color:#a9bfcf}
.bowl{background:#12283a;border-color:#6f93ad}.bowl::after{background:#8a7544}.lv{background:#2c6a8f}.lv::before{background:repeating-linear-gradient(90deg,#2c6a8f 0 9px,transparent 9px 18px)}.bowl .shade{filter:brightness(0) invert(1);opacity:.5}.bowl .q,.num strong{color:#e3eef5}.done{border-color:#2c4254}
form.user input,.btn,.chip,.big,.seg span{background:#162430;border-color:#3b5568;color:#e3eef5}.btn.go{background:#e3eef5;border-color:#e3eef5;color:#0f1b26}
.tank{background:#12324a;border-color:#6f93ad}.slot{background:rgba(255,255,255,.05);border-color:#4d6d85}.slot.auto{color:#9db7c9}.slot.on{background:#1d3040;border-color:#cfe3ef}
.meta b{color:#e3eef5}.slot .x{background:#2a4053}.tank-head .btn{background:#162430}.sand{background:#6b5a33}.msg{color:#ffc27a}
.card,.fest{background:#162430;border-color:#2c4254}.fest .dday{background:#2a4053}.fest[data-s=on]{border-color:#ff9d4a}.fest[data-s=on] .dday{background:#ff9d4a;color:#0f1b26}.df{background:#1b2c3a;border-color:#2c4254}.df .no{color:#a9bfcf}.df[aria-pressed=true]{background:#3a2716;border-color:#ff9d4a}.df .chk{background:#ff9d4a;color:#0f1b26}.big.stale{background:#ff9d4a;border-color:#ff9d4a;color:#0f1b26}.chip[aria-pressed=true],.seg input:checked+span{background:#e3eef5;border-color:#e3eef5;color:#0f1b26}
.seg,.seg label+label span,.seg.six label:nth-child(n) span{border-color:#3b5568}.lucky{color:#f0c64a}textarea{background:#0a141c}.pv{background:#12324a}}`;

const ART_BY_ID = new Map(ART.map((s) => [s.id as string, s]));
/** The achievements under the collection: a little tank for each one that fills up as it gets closer, its fish a shadow
 *  until it's done. Secret ones only say how many are done. */
export function achievementSection(list: AchievementProgress[], lang: Lang): string {
  const T = TEXT[lang];
  const sprite = (img: readonly [number, number, string], shade: boolean) => {
    const [w, h, b64] = img, k = Math.max(1, Math.min(3, Math.floor(Math.min(66 / w, 48 / h))));
    return `<span class="spr${shade ? ' shade' : ''}" style="width:${w * k}px;height:${h * k}px;background-image:url(data:image/png;base64,${b64});background-size:auto ${h * k}px"></span>`;
  };
  const bowl = (ratio: number, inside: string) => `<span class="bowl" aria-hidden="true">${ratio > 0 ? `<span class="lv" style="height:${6 + Math.max(3, Math.round((ratio * 54) / 3) * 3)}px"></span>` : ''}${inside}</span>`;
  const goal = (pic: string, name: string, lines: string) => `<li class="goal">${pic}<span class="what"><b>${name}</b>${lines}</span></li>`;
  const num = (have: string, rest: string) => `<span class="num"><strong>${have}</strong>${rest}</span>`;
  const note = (t: string) => `<span class="note">${t}</span>`;
  const name = (p: AchievementProgress) => (lang === 'ko' ? p.achievement.ko : p.achievement.label);
  const isSecret = (p: AchievementProgress) => SECRET_FISH.has(p.achievement.fish);
  const done = list.filter((p) => p.doneOn), secrets = list.filter(isSecret), secretsDone = secrets.filter((p) => p.doneOn).length;
  const ratio = (p: AchievementProgress) => Math.min(p.have, p.need) / p.need;
  const open = list.filter((p) => !p.doneOn && !isSecret(p)).sort((a, b) => ratio(b) - ratio(a));   // a stable sort keeps the list order on ties
  const goals = open.map((p) => {
    const { id, fish } = p.achievement, c = COUNTING[id], art = ART_BY_ID.get(fish)!, u = T.unit[c.unit];
    const base = p.missed ? T.note.missed : c.note ? T.note[c.note] : '';
    const say = !p.missed && p.best !== undefined && p.best > p.have ? fill(T.best, { note: base, n: commas(p.best), unit: u }) : base;
    return goal(bowl(ratio(p), sprite([art.dex[0], art.dex[1], art.dexSil.day], true)), name(p),
      num(commas(Math.min(p.have, p.need)), ` / ${commas(p.need)}${u}`) + (say ? note(say) : ''));
  });
  if (secretsDone < secrets.length) goals.push(goal(bowl(secretsDone / secrets.length, '<span class="q">?</span>'), T.secret, num(String(secretsDone), ` / ${secrets.length}${T.unit.item}`) + note(T.secretHint)));
  const finished = [...done].sort((a, b) => (a.doneOn! < b.doneOn! ? 1 : a.doneOn! > b.doneOn! ? -1 : 0)).map((p) => {
    const art = ART_BY_ID.get(p.achievement.fish)!;
    // other-repos-5 only knows the year (the day is fixed to January 1)
    const date = p.doneOn!;
    const when = p.achievement.id === 'other-repos-5' ? fill(T.achIn, { year: date.slice(0, 4) }) : p.times > 1 ? fill(T.achTimes, { date, n: p.times }) : fill(T.achOn, { date });
    return goal(bowl(1, sprite([art.dex[0], art.dex[1], art.dex[2]], false)), name(p), note(when));
  });
  return `<section class="card ach" aria-labelledby="ach-h"><div class="dex-head"><h2 id="ach-h">${T.ach}</h2><span>${fill(T.achCount, { done: done.length, all: list.length })}</span></div>`
    + (goals.length ? `<p class="hint">${T.achHint}</p><ul class="goals">${goals.join('')}</ul>` : `<p class="hint">${T.achAll}</p>`)
    + (finished.length ? `<details class="done"><summary>${fill(T.achDone, { n: finished.length })}</summary><ul class="goals">${finished.join('')}</ul></details>` : '') + `</section>`;
}

const EVENT_ART = new Map(EVENT_FISH.map((s) => [s.id as string, s]));
const FEST_AHEAD = 60;   // days before a holiday that /pick starts to announce it
/** The next holiday fish, above the tank: when it comes, how long is left, and whether this year's is already in. The server
 *  only knows the date in UTC, so the script goes over it again with the visitor's own date. That date can be a day ahead,
 *  which is why the round after this one is in the page too. */
export function holidayNotice(state: AquariumState, today: string, lang: Lang): string {
  const T = TEXT[lang].fest, now = dayNum(today);
  const day = (ymd: string, short = false) => {
    const { m, d } = parts(dayNum(ymd));
    return lang === 'ko' ? `${short ? '' : `${m}월 `}${d}일` : `${short ? '' : `${MONTHS[m - 1]} `}${d}`;
  };
  const rounds = EVENTS.flatMap((e) => e.rounds.map((r) => ({ ...r, h: e.name[lang] }))).filter((r) => dayNum(r.to) >= now - 1).sort((a, b) => (a.from < b.from ? -1 : 1)).slice(0, 2);
  let shown = false;
  return rounds.map((r) => {
    const art = EVENT_ART.get(r.fish)!, got = state.collection.some((f) => f.id === r.fish);
    const from = dayNum(r.from) - now, to = dayNum(r.to) - now;
    const s = got ? 'got' : from > 0 ? 'before' : 'on';
    const visible = !shown && to >= 0 && from <= FEST_AHEAD; if (to >= 0) shown = true;
    const badge = s === 'got' ? T.have : s === 'before' ? (from === 1 ? T.in1 : fill(T.in, { n: from })) : to < 2 ? [T.left0, T.left1][Math.max(0, to)] : fill(T.left, { n: to });
    const when = `${day(r.from)}${lang === 'ko' ? '~' : ' to '}${day(r.to, r.from.slice(0, 7) === r.to.slice(0, 7))}`;
    const pic = (img: readonly [number, number, string], shade: boolean) => `<span class="spr${shade ? ' shade' : ''}" style="width:${img[0] * 2}px;height:${img[1] * 2}px;background-image:url(data:image/png;base64,${img[2]});background-size:auto ${img[1] * 2}px"></span>`;
    const line = (v: string, title: string, text: string) => `<div data-v="${v}"><b>${title}</b><span>${text}</span></div>`;
    const title = fill(T.title, { h: r.h });
    return `<section class="fest" aria-label="${T.label}" data-s="${s}" data-from="${r.from}" data-to="${r.to}"${visible ? '' : ' hidden'}>`
      + `<span class="bowl" aria-hidden="true"><span class="lv" style="height:${got ? 51 : 24}px"></span>${pic(got ? [art.dex[0], art.dex[1], art.dex[2]] : [art.dex[0], art.dex[1], art.dexSil.day], !got)}</span>`
      + `<div class="what">${got ? line('got', FISH_NAME[lang].get(r.fish)!, fill(T.got, { h: r.h })) : line('before', title, fill(T.before, { when })) + line('on', title, fill(T.on, { to: day(r.to) }))}</div>`
      + `<span class="dday">${badge}</span></section>`;
  }).join('');
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Link preview tags (Open Graph + Twitter card), so a pasted /pick link shows the picture and a short line.
 *  og:url leaves the username out: the preview is the same page for everyone. */
function metaTags(lang: Lang, origin: string): string {
  const T = TEXT[lang]; const o = esc(origin);
  const url = `${o}/pick${lang === 'en' ? '?lang=en' : ''}`;
  const alt = lang === 'en' ? 'ko_KR' : 'en_US';
  return `<meta name="description" content="${esc(T.ogDesc)}">`
    + `<meta property="og:type" content="website"><meta property="og:site_name" content="GitHub Aquarium">`
    + `<meta property="og:title" content="${esc(T.ogTitle)}"><meta property="og:description" content="${esc(T.ogDesc)}">`
    + `<meta property="og:url" content="${url}"><meta property="og:locale" content="${T.locale}"><meta property="og:locale:alternate" content="${alt}">`
    + `<meta property="og:image" content="${o}/social.png"><meta property="og:image:type" content="image/png">`
    + `<meta property="og:image:width" content="1280"><meta property="og:image:height" content="640"><meta property="og:image:alt" content="${esc(T.ogAlt)}">`
    + `<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(T.ogTitle)}">`
    + `<meta name="twitter:description" content="${esc(T.ogDesc)}"><meta name="twitter:image" content="${o}/social.png"><meta name="twitter:image:alt" content="${esc(T.ogAlt)}">`
    + `<link rel="alternate" hreflang="ko" href="${o}/pick"><link rel="alternate" hreflang="en" href="${o}/pick?lang=en">`;
}

export function renderPickPage(opts: { lang: Lang; origin: string; login: string | null; typed?: string; state: AquariumState | null; today?: string; progress?: AchievementProgress[]; error: 'notFound' | 'outage' | null }): string {
  const T = TEXT[opts.lang];
  const other = opts.lang === 'ko' ? 'en' : 'ko';
  const loginAttr = opts.login ? esc(opts.login) : '';
  const typedAttr = loginAttr || esc(opts.typed ?? '');   // what they typed stays in the box when it isn't a username
  const loaded = !!(opts.state && opts.login);
  const tier = opts.state ? opts.state.tank.tier : 0;
  const slots = opts.state ? FISH_SLOTS[tier as keyof typeof FISH_SLOTS][0] : 0;
  const langHref = `/pick?${opts.login ? `username=${loginAttr}&amp;` : ''}lang=${other}`;
  let body = `<header class="top"><div><h1>${T.title}</h1>`
    + (loaded ? `<p class="sub">${fill(T.sub, { login: loginAttr, tier })}</p>` : `<p class="intro">${T.intro}</p>`)
    + `</div><a class="lang" href="${langHref}">${other === 'ko' ? '한국어' : 'English'}</a></header>`;
  body += `<form class="user" method="get" action="/pick"><label for="username">${T.user}</label>`
    + `<input id="username" name="username" value="${typedAttr}" placeholder="${T.placeholder}" autocomplete="off" autocapitalize="off" spellcheck="false" required`
    + (opts.error ? ' aria-invalid="true" aria-describedby="err"' : '') + '>'
    + (opts.lang === 'en' ? '<input type="hidden" name="lang" value="en">' : '') + `<button class="btn go">${T.go}</button></form>`;
  if (opts.error) body += `<p class="err" id="err" role="alert">${opts.error === 'notFound' ? fill(T.notFound, { login: typedAttr }) : T.outage}</p>`;
  if (loaded) {
    const state = opts.state!;
    const cells = pickCells(state);
    const star = (r: number, emoji?: string) => (emoji ? emoji : r === 4 ? '👑' : '★'.repeat(Math.max(1, r)));
    const group = (c: PickCell) => (c.kind === 'achievement' || c.kind === 'event' ? 'special' : c.kind === 'buddy' || c.rar === 1 ? 'r1' : c.rar === 2 ? 'r2' : 'other');
    const dex = cells.map((c) => {
      const [w, h, b64] = c.img;
      const k = Math.max(1, Math.min(3, Math.floor(Math.min(76 / w, 36 / h))));
      const name = esc(c.kind === 'buddy' ? state.buddy.name : FISH_NAME[opts.lang].get(c.id) ?? `#${c.ref}`);
      const rarity = c.kind === 'buddy' ? `♥ ${T.buddy}` : `${c.kind === 'achievement' ? '🏆' : ''}${star(c.rar, c.emoji)}`;
      const what = c.kind === 'buddy' ? T.buddy : c.kind === 'achievement' ? T.trophy : c.kind === 'event' ? T.event : '';
      const title = `#${c.ref} ${name}${what ? ` (${what})` : ''}`;
      return `<button type="button" class="df" aria-pressed="false" data-ref="${c.ref}" data-cost="${c.rar === 4 ? 3 : 1}" data-g="${group(c)}" data-lucky="${c.lucky}" data-label="${name}" title="${title}" aria-label="${title}, ${rarity} ×${c.count}${c.lucky ? `, ✦${c.lucky}` : ''}">`
        + `<span class="no">#${c.ref}</span><span class="chk" aria-hidden="true"></span><span class="art"><span class="spr" style="width:${w * k}px;height:${h * k}px;background-image:url(data:image/png;base64,${b64});background-size:auto ${h * k}px"></span></span>`
        + `<span class="meta"><b>${name}</b><span>${rarity}</span><span>×${c.count}${c.lucky ? ` <span class="lucky">✦${c.lucky}</span>` : ''}</span></span></button>`;
    }).join('');
    const counts = { r1: 0, r2: 0, special: 0, lucky: 0 };
    for (const c of cells) { const g = group(c); if (g in counts) counts[g as 'r1']++; if (c.lucky) counts.lucky++; }
    const chip = (f: string, text: string, aria = '') => `<button type="button" class="chip" data-f="${f}" aria-pressed="${f === 'all'}"${aria ? ` aria-label="${aria}"` : ''}>${text}</button>`;
    const chips = chip('all', T.fAll) + (counts.r1 ? chip('r1', '★', T.fR1) : '') + (counts.r2 ? chip('r2', '★★', T.fR2) : '')
      + (counts.special ? chip('special', T.fSpecial) : '') + (counts.lucky ? chip('lucky', T.fLucky) : '');
    const autoSlots = Array.from({ length: slots }, () => `<li class="slot auto">${T.auto}</li>`).join('');
    const seg = (name: string, legend: string, items: [string, string][], cls = '') => `<fieldset><legend>${legend}</legend><div class="seg${cls}">`
      + items.map(([v, t], i) => `<label><input type="radio" name="${name}" value="${v}"${i === 0 ? ' checked' : ''}><span>${t}</span></label>`).join('') + `</div></fieldset>`;
    if (opts.today) body += holidayNotice(state, opts.today, opts.lang);
    body += `<section class="tank" id="tank" aria-labelledby="tank-h"><div class="tank-head"><h2 id="tank-h">${T.tank}</h2>`
      + `<span class="cnt" id="count" aria-live="polite">${fill(T.count, { used: 0, n: slots })}</span><button type="button" class="btn" id="clear">${T.clear}</button></div>`
      + `<ol class="slots" id="slots" style="--n:${slots}">${autoSlots}</ol><div class="sand"></div>`
      + `<p class="hint">${T.tankHint}</p><p class="msg" id="msg" role="status" aria-live="polite"></p></section>`
      + `<div class="row"><section class="card" aria-labelledby="dex-h"><div class="dex-head"><h2 id="dex-h">${T.dex}</h2><span>${fill(T.dexCount, { n: cells.length })}</span>${opts.progress ? `<a class="to-ach" href="#ach-h">${T.achLink}</a>` : ''}</div>`
      + `<p class="hint">${T.dexHint}</p>`
      + (cells.length > 1 ? `<div class="chips" role="group" aria-label="${T.filter}">${chips}</div>` : '')
      + `<div class="grid" id="grid">${dex}</div>`
      + (cells.length <= 1 ? `<p class="empty">${T.none}</p>` : `<p class="empty" id="nomatch" hidden>${T.noMatch}</p>`) + `</section>`
      + `<aside class="side"><section class="card" aria-labelledby="pv-h"><h2 id="pv-h">${T.preview}</h2>`
      + `<img class="pv" id="preview" alt="${fill(T.alt, { login: loginAttr })}" width="496" height="272">`
      + `<button type="button" class="big" id="refresh">${T.previewBtn}</button><p class="hint" id="pvhint" aria-live="polite" data-stale="${T.stale}" data-fresh="${T.previewHint}">${T.previewHint}</p></section>`
      + `<section class="card" aria-labelledby="st-h"><h2 id="st-h">${T.style}</h2>`
      + seg('theme', T.theme, [['auto', T.themeAuto], ['day', T.day], ['night', T.night]])
      + `<p class="hint" id="tzhint" data-t="${T.tzHint}"></p>`
      + seg('season', T.season, [['', T.seasonOn], ['spring', T.spring], ['summer', T.summer], ['autumn', T.autumn], ['winter', T.winter], ['off', T.seasonOff]], opts.lang === 'en' ? ' six long' : ' six')
      + seg('scale', T.size, [['2', '2×'], ['3', '3×'], ['4', '4×']])
      + seg('lucky', T.luckyCap, [['', T.luckyAll], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']]) + `</section>`
      + `<section class="card"><h2><label for="md">${T.markdown}</label></h2>`
      + seg('what', T.what, [['aquarium', T.whatTank], ['collection', T.whatDex]]) + seg('dark', T.dark, [['', T.darkOff], ['on', T.darkOn]])
      + `<p class="hint" id="mdhint" aria-live="polite" data-dark="${T.darkHint}" data-dex="${T.dexMdHint}" hidden></p><textarea id="md" readonly></textarea>`
      + `<div class="copyrow"><button type="button" class="btn go" id="copy">${T.copy}</button><span id="copymsg" role="status" aria-live="polite"></span></div></section></aside></div>`
      + (opts.progress ? achievementSection(opts.progress, opts.lang) : '')
      + `<a class="dock" id="dock" href="#tank"><span class="say" id="docksay" aria-hidden="true"></span>${T.tank} <span id="dockn">${fill(T.count, { used: 0, n: slots })}</span></a>`;
  }
  const data = loaded
    ? ` data-origin="${esc(opts.origin)}" data-login="${loginAttr}" data-slots="${slots}" data-lang="${opts.lang}" data-t="${esc(JSON.stringify({ count: T.count, auto: T.auto, remove: T.remove, full: T.full, noRoom: T.noRoom, copied: T.copied, copyFail: T.copyFail, mdAlt: T.mdAlt, mdDexAlt: T.mdDexAlt, fest: T.fest }))}"`
    : '';
  return `<!doctype html><html lang="${opts.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`
    + `<title>${T.title}</title>${metaTags(opts.lang, opts.origin)}<style>${CSS}</style></head><body><main${data}>${body}</main>`
    + `<script src="/pick.js?v=${PICK_JS_V}" defer></script></body></html>`;
}

/** Served at /pick.js. Fills the tank spaces (legendary = 3), filters the collection, builds the README line,
 *  and fetches the tank picture only when the preview button is pressed. */
export const PICK_JS = `(() => {
  const main = document.querySelector('main'); const grid = document.getElementById('grid'); if (!grid) return;
  const $ = (id) => document.getElementById(id);
  const T = JSON.parse(main.dataset.t); const fill = (s, v) => s.replace(/\\{(\\w+)\\}/g, (m, k) => (k in v ? String(v[k]) : m));
  const origin = main.dataset.origin, login = main.dataset.login, slots = Number(main.dataset.slots) || 8;
  const cellOf = (r) => grid.querySelector('.df[data-ref="' + r + '"]');
  const cost = (r) => Number(cellOf(r)?.dataset.cost || 1);
  const pins = []; const used = () => pins.reduce((s, r) => s + cost(r), 0);
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch {}
  const val = (n) => (document.querySelector('input[name="' + n + '"]:checked') || {}).value || '';
  // The tank may have scrolled away by the time you tap a fish, so the floating bar repeats the message, a sentence per line.
  // Phones always show the bar; wide screens only while there is a message and the one in the tank is out of sight (.away).
  const say = (t) => { $('msg').textContent = t; if ($('docksay')) { $('docksay').textContent = t.replace('. ', '.\\n'); $('dock').classList.toggle('note', !!t); } };
  if ($('docksay')) new IntersectionObserver((e) => $('dock').classList.toggle('away', e[e.length - 1].intersectionRatio < 0.9), { threshold: 0.9 }).observe($('msg'));
  function url(base, what = 'aquarium', theme = val('theme')) {
    const p = new URLSearchParams({ username: login });
    const sc = val('scale'), lk = val('lucky'), se = val('season'), tank = what === 'aquarium';   // /collection has no season, pin or lucky
    if (tz && tz !== 'UTC') p.set('tz', tz);
    if (theme && theme !== 'auto') p.set('theme', theme);
    if (se && tank) p.set('season', se);
    if (sc && sc !== '2') p.set('scale', sc);
    if (pins.length && tank) p.set('pin', pins.join(','));
    if (lk && tank) p.set('lucky', lk);
    return base + '/' + what + '?' + p.toString().replace(/%2C/g, ',').replace(/%2F/g, '/');
  }
  let shown = '';
  function drawSlots() {
    const ol = $('slots'); ol.textContent = '';
    pins.forEach((r, i) => {
      const c = cellOf(r); const li = document.createElement('li');
      li.className = 'slot on' + (cost(r) === 3 ? ' wide' : '');
      const ord = document.createElement('span'); ord.className = 'ord'; ord.textContent = String(i + 1);
      const art = c.querySelector('.art').cloneNode(true);
      const lab = document.createElement('span'); lab.className = 'lab'; lab.textContent = c.dataset.label;
      const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '×';
      x.setAttribute('aria-label', fill(T.remove, { n: i + 1 })); x.dataset.ref = r;
      li.append(ord, art, lab, x); ol.append(li);
    });
    for (let i = used(); i < slots; i++) { const li = document.createElement('li'); li.className = 'slot auto'; li.textContent = T.auto; ol.append(li); }
  }
  function update() {
    grid.querySelectorAll('.df').forEach((c) => { const i = pins.indexOf(c.dataset.ref); c.setAttribute('aria-pressed', i >= 0 ? 'true' : 'false'); c.querySelector('.chk').textContent = i >= 0 ? '✓' + (i + 1) : ''; });
    drawSlots();
    $('count').textContent = $('dockn').textContent = fill(T.count, { used: used(), n: slots });
    const back = origin + '/pick?username=' + login + (main.dataset.lang === 'en' ? '&lang=en' : '');
    const what = val('what'), dark = val('dark') === 'on', alt = what === 'collection' ? T.mdDexAlt : T.mdAlt, h = $('mdhint');
    $('md').value = dark
      ? '<a href="' + back + '">\\n  <picture>\\n    <source media="(prefers-color-scheme: dark)" srcset="' + url(origin, what, 'night') + '">\\n    <img alt="' + alt + '" src="' + url(origin, what, 'day') + '">\\n  </picture>\\n</a>'
      : '[![' + alt + '](' + url(origin, what) + ')](' + back + ')';
    h.textContent = [dark && h.dataset.dark, what === 'collection' && h.dataset.dex].filter(Boolean).join(' '); h.hidden = !h.textContent;
    $('md').style.height = ''; $('md').style.height = Math.min(232, Math.max(132, $('md').scrollHeight)) + 'px';
    const stale = url('') !== shown;
    $('refresh').classList.toggle('stale', stale);
    $('pvhint').textContent = stale ? $('pvhint').dataset.stale : $('pvhint').dataset.fresh;
    $('copymsg').textContent = '';
  }
  function toggle(r) {
    const i = pins.indexOf(r);
    if (i >= 0) { pins.splice(i, 1); say(''); }
    else if (used() + cost(r) <= slots) { pins.push(r); say(''); }
    else say(cost(r) === 3 && used() < slots ? T.noRoom : T.full);
    update();
  }
  grid.addEventListener('click', (e) => { const c = e.target.closest('.df'); if (c) toggle(c.dataset.ref); });
  $('slots').addEventListener('click', (e) => {
    const x = e.target.closest('.x'); if (!x) return;
    const i = pins.indexOf(x.dataset.ref); toggle(x.dataset.ref);
    const next = $('slots').querySelectorAll('.x')[Math.min(i, pins.length - 1)];
    (next || $('grid').querySelector('.df')).focus();
  });
  document.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.chip').forEach((o) => o.setAttribute('aria-pressed', o === b ? 'true' : 'false'));
    const f = b.dataset.f; let n = 0;
    grid.querySelectorAll('.df').forEach((c) => {
      const ok = f === 'all' || (f === 'lucky' ? Number(c.dataset.lucky) > 0 : c.dataset.g === f);
      c.hidden = !ok; if (ok) n++;
    });
    if ($('nomatch')) $('nomatch').hidden = n > 0;
  }));
  document.querySelectorAll('.seg input').forEach((i) => i.addEventListener('change', update));
  $('clear').addEventListener('click', () => { pins.length = 0; say(''); update(); });
  $('refresh').addEventListener('click', () => { shown = url(''); $('preview').src = shown; update(); });
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('md').value); $('copymsg').textContent = T.copied; }
    catch { $('md').select(); $('copymsg').textContent = T.copyFail; }
  });
  // The holiday notice, by the date on this device. The server wrote it for the date in UTC.
  const d = new Date(), today = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()), days = (s) => Math.round((Date.parse(s) - today) / 864e5);
  let next = true;
  document.querySelectorAll('.fest').forEach((f) => {
    const from = days(f.dataset.from), to = days(f.dataset.to), F = T.fest;
    f.hidden = !next || to < 0 || from > ${FEST_AHEAD}; if (to >= 0) next = false;
    if (f.dataset.s === 'got') return;
    f.dataset.s = from > 0 ? 'before' : 'on';
    f.querySelector('.dday').textContent = from > 0 ? (from === 1 ? F.in1 : fill(F.in, { n: from })) : to < 2 ? (to > 0 ? F.left1 : F.left0) : fill(F.left, { n: to });
  });
  if ($('tzhint')) $('tzhint').textContent = fill($('tzhint').dataset.t, { tz: tz || 'UTC' });
  shown = url(''); $('preview').src = shown;
  update();
})();`;
export const PICK_JS_V = Array.from(sha256(PICK_JS).slice(0, 5), (b) => b.toString(16).padStart(2, '0')).join('');
