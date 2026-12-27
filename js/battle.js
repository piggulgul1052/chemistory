// 전투 규칙. 화면과 상관없는 순수 계산만 있어서 node로 시험할 수 있다.
const BattleRules = (function () {
  const D = typeof module !== 'undefined' ? require('./data.js') : { ELEMENTS, BAG_ORDER, RECIPES, ITEMS, MONSTERS, REACT, YEAST_DEFAULT };

  function newPlayer(name) {
    return {
      name, lv: 1, xp: 0, hp: 40, maxHp: 40,
      unlocked: ['H', 'O'], recipes: ['h2o'], restored: ['H', 'O'],
      atoms: { H: 6, O: 5 }, items: { yeast: 2, candy: 2 },
      codex: {}, notes: [], bossDown: false,
    };
  }
  const xpNeed = (lv) => 18 + lv * 10;

  function gainXp(p, n) {
    p.xp += n;
    let ups = 0;
    while (p.xp >= xpNeed(p.lv)) {
      p.xp -= xpNeed(p.lv);
      p.lv++; ups++;
      p.maxHp += 6;
      p.hp = Math.min(p.maxHp, p.hp + 14);
    }
    return ups;
  }

  function addAtoms(p, el, n) {
    const before = p.atoms[el] || 0;
    p.atoms[el] = Math.min(D.ELEMENTS[el].cap, before + n);
    return p.atoms[el] - before;
  }
  // 전투를 시작할 때 가방을 기본 수량까지 채운다
  function refill(p) {
    p.unlocked.forEach((el) => { p.atoms[el] = Math.max(p.atoms[el] || 0, D.ELEMENTS[el].base); });
  }

  // 고른 원자들이 어떤 레시피인지, 손이 몇 개 남는지
  function inspect(picked) {
    const count = {};
    picked.forEach((el) => { count[el] = (count[el] || 0) + 1; });
    const keys = Object.keys(count);
    const match = Object.keys(D.RECIPES).find((id) => {
      const need = D.RECIPES[id].atoms;
      return Object.keys(need).length === keys.length && keys.every((k) => need[k] === count[k]);
    }) || null;
    const hands = picked.reduce((s, el) => s + D.ELEMENTS[el].hands, 0);
    return { match, free: picked.length ? hands - 2 * (picked.length - 1) : 0 };
  }
  const canMake = (p, id) => Object.entries(D.RECIPES[id].atoms).every(([el, n]) => (p.atoms[el] || 0) >= n);
  function spend(p, id) { Object.entries(D.RECIPES[id].atoms).forEach(([el, n]) => { p.atoms[el] -= n; }); }

  function newFoe(kind) {
    const m = D.MONSTERS[kind];
    return { kind, hp: m.hp, maxHp: m.hp, atk: m.atk, turn: 0, hidden: kind === 'methane', cut: 0, corrode: 0 };
  }

  function attack(p, foe, id, rnd = Math.random) {
    const isItem = id === 'yeast';
    const react = D.REACT[foe.kind][id] || (isItem ? D.YEAST_DEFAULT : [1, '']);
    const power = (isItem ? D.ITEMS.yeast.power : D.RECIPES[id].power) + (p.lv - 1) * 1.5;
    const missed = foe.hidden;
    let mult = react[0];
    if (missed) mult *= 0.5;
    foe.hidden = false;
    const dmg = mult === 0 ? 0 : Math.max(1, Math.round(power * mult * (0.9 + rnd() * 0.2)));
    foe.hp = Math.max(0, foe.hp - dmg);
    if (foe.kind === 'cellulose' && (id === 'hcl' || id === 'o2')) foe.cut = 2;
    const entry = p.codex[foe.kind] || (p.codex[foe.kind] = { beat: 0, tried: {} });
    entry.tried[id] = react[0];
    let blast = 0;
    if (foe.hp === 0 && foe.kind === 'methane' && id === 'o2') {
      blast = Math.min(3, p.hp - 1);
      p.hp -= blast;
    }
    return { dmg, base: react[0], text: react[1], eq: react[2] || '', missed, blast };
  }

  // 몬스터의 차례. 화면에 보여 줄 일을 순서대로 돌려준다.
  function foeTurn(p, foe, guard, rnd = Math.random) {
    const m = D.MONSTERS[foe.kind];
    const ev = [];
    foe.turn++;
    if (foe.kind === 'ethanol' && foe.hp <= foe.maxHp * 0.3 && rnd() < 0.35) {
      ev.push({ type: 'flee', text: '에탄올이 증발해서 날아가 버렸다!' });
      return ev;
    }
    let atk = foe.atk + foe.corrode;
    if (foe.kind === 'ethylene') atk += foe.turn - 1;
    let dmg = Math.max(1, Math.round(atk * (0.85 + rnd() * 0.3)));
    if (guard) dmg = Math.max(1, Math.round(dmg * 0.4));
    p.hp = Math.max(0, p.hp - dmg);
    ev.push({ type: 'hit', dmg, text: m.move });
    if (foe.kind === 'acetic' && foe.corrode < 3) {
      foe.corrode++;
      ev.push({ type: 'note', text: '실험복이 산에 삭아서 방어가 약해졌다!' });
    }
    if (foe.kind === 'ethylene' && foe.turn === 2) ev.push({ type: 'note', text: '에틸렌이 익어 가며 점점 강해진다!' });
    let heal = 0;
    if (foe.kind === 'glucose') heal = 4;
    if (foe.kind === 'cellulose') {
      if (foe.cut > 0) foe.cut--;
      else heal = 10;
    }
    heal = Math.min(heal, foe.maxHp - foe.hp);
    if (heal > 0) {
      foe.hp += heal;
      ev.push({ type: 'heal', heal, text: foe.kind === 'glucose' ? '포도당이 저장한 에너지로 회복했다!' : '끊어진 사슬이 다시 이어졌다! 산이나 불로 끊어야 한다.' });
    }
    return ev;
  }

  // 턴이 끝날 때 원자를 조금 줍는다. 방어하면 더 많이 모은다.
  function collect(p, guard, rnd = Math.random) {
    const got = {};
    p.unlocked.forEach((el) => {
      const common = el === 'H' || el === 'O';
      const n = guard ? (common ? 2 : 1) : (common ? 1 : (rnd() < 0.5 ? 1 : 0));
      const real = n ? addAtoms(p, el, n) : 0;
      if (real) got[el] = real;
    });
    return got;
  }

  return { newPlayer, xpNeed, gainXp, addAtoms, refill, inspect, canMake, spend, newFoe, attack, foeTurn, collect };
})();
if (typeof module !== 'undefined') module.exports = BattleRules;
