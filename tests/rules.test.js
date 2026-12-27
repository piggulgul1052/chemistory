// 실행: node tests/rules.test.js
const assert = require('assert');
const D = require('../js/data.js');
const R = require('../js/battle.js');

// 1. 반응식 양쪽 원자 수가 같은지 (물질 보존). n이 붙은 고분자 식은 n=1로 센다.
const SUB = '₀₁₂₃₄₅₆₇₈₉';
const plain = (s) => s.replace(/ₙ/g, '').replace(/[₀-₉]/g, (c) => SUB.indexOf(c)).replace(/[↓↑]/g, '');
function count(side) {
  const total = {};
  side.split('+').map((s) => s.trim().replace(/^n/, '')).forEach((term) => {
    const m = /^(\d*)(.*)$/.exec(term);
    const k = Number(m[1] || 1);
    const walk = (str, mul) => {
      const re = /\(([^()]*)\)(\d*)|([A-Z][a-z]?)(\d*)/g;
      let t;
      while ((t = re.exec(str))) {
        if (t[1] !== undefined) walk(t[1], mul * Number(t[2] || 1));
        else total[t[3]] = (total[t[3]] || 0) + mul * Number(t[4] || 1);
      }
    };
    walk(m[2], k);
  });
  return total;
}
let eqs = 0;
for (const [kind, table] of Object.entries(D.REACT)) for (const [id, r] of Object.entries(table)) {
  if (!r[2]) continue;
  const [a, b] = plain(r[2]).split(/→|⇌/);
  assert.deepStrictEqual(count(a), count(b), `${kind}/${id}: ${r[2]}`);
  eqs++;
}

// 2. 레시피는 남는 손이 0이거나, 짝수라서 이중 결합으로 맞잡을 수 있어야 한다
for (const [id, r] of Object.entries(D.RECIPES)) {
  const list = Object.entries(r.atoms).flatMap(([el, n]) => Array(n).fill(el));
  const x = R.inspect(list);
  assert.strictEqual(x.match, id);
  assert.ok(x.free === 0 || (id === 'o2' && x.free === 2), id + ' free ' + x.free);
}

// 3. 지도: 폭이 같고, 봉인 전까지 모든 것에 걸어갈 수 있고, 보스는 봉인 너머에 있다
const W = D.MAP[0].length;
D.MAP.forEach((r, i) => assert.strictEqual(r.length, W, 'row ' + i));
function reach(open) {
  const seen = new Set();
  const y = D.MAP.findIndex((r) => r.includes('S'));
  const q = [[D.MAP[y].indexOf('S'), y]];
  while (q.length) {
    const [a, b] = q.pop();
    const c = (D.MAP[b] || '')[a];
    if (!c || seen.has(a + ',' + b) || 'TwrF'.includes(c) || (c === 'G' && !open)) continue;
    seen.add(a + ',' + b);
    q.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
  }
  return seen;
}
const closed = reach(false), opened = reach(true);
D.MAP.forEach((r, y) => [...r].forEach((c, x) => {
  if ('mceayg1234n'.includes(c)) assert.ok(closed.has(x + ',' + y), `${c} at ${x},${y}`);
  if (c === 'B') { assert.ok(!closed.has(x + ',' + y)); assert.ok(opened.has(x + ',' + y)); }
}));

// 4. 난이도 모의실험: 약점을 아는 플레이어와 물만 쓰는 플레이어
function fight(p, kind, smart) {
  R.refill(p);
  const foe = R.newFoe(kind);
  for (let t = 1; t < 80; t++) {
    let ids = p.recipes.filter((id) => R.canMake(p, id));
    if (!smart) ids = ids.filter((id) => id === 'h2o');
    ids.sort((a, b) => D.REACT[kind][b][0] * D.RECIPES[b].power - D.REACT[kind][a][0] * D.RECIPES[a].power);
    let guard = false;
    if (smart && p.hp < p.maxHp * 0.35 && p.items.candy > 0) { p.items.candy--; p.hp = Math.min(p.maxHp, p.hp + 20); }
    else if (ids.length) { R.spend(p, ids[0]); R.attack(p, foe, ids[0]); } else guard = true;
    if (foe.hp <= 0) return t;
    if (R.foeTurn(p, foe, guard).some((e) => e.type === 'flee')) return t;
    if (p.hp <= 0) return -t;
    R.collect(p, guard);
  }
  return -99;
}
const N = 3000;
function trial(smart, kind, lv, all) {
  let win = 0, turns = 0;
  for (let i = 0; i < N; i++) {
    const p = R.newPlayer('t');
    p.recipes = all ? Object.keys(D.RECIPES) : ['h2o', 'o2'];
    if (all) p.unlocked = D.BAG_ORDER.slice();
    while (p.lv < lv) R.gainXp(p, R.xpNeed(p.lv));
    p.hp = p.maxHp;
    const r = fight(p, kind, smart);
    if (r > 0) win++;
    turns += Math.abs(r);
  }
  return [win / N, turns / N];
}
console.log('상대        약점 공략(승률/턴)   물만 쓰기(승률/턴)');
for (const kind of D.REGION_KINDS) {
  const lv = kind === 'cellulose' ? 3 : 1;
  const a = trial(true, kind, lv, true), b = trial(false, kind, lv, true);
  console.log(kind.padEnd(11), 'Lv' + lv, a[0].toFixed(2), a[1].toFixed(1), '   ', b[0].toFixed(2), b[1].toFixed(1));
  assert.ok(a[0] > 0.8, kind + ' 약점을 알아도 너무 어려움');
}
const boss = trial(false, 'cellulose', 3, true);
assert.ok(boss[0] < 0.2, '보스를 물만으로 이길 수 있으면 안 됨');
console.log('반응식', eqs, '개 원자 수 보존 확인. 모든 시험 통과');
