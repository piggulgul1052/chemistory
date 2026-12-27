// 화면과 조작: 제목, 숲 탐험, 전투 연출, 수첩
(function () {
  const $ = (id) => document.getElementById(id);
  const view = $('view'), ctx = view.getContext('2d');
  const SAVE = 'chemistory-save-v1';
  const TILE = 32, MW = MAP[0].length, MH = MAP.length;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  let mode = 'title', p = null, W = 400, H = 300, now = 0;
  let foes = [], bits = [], hero = null, carbo = null, busy = false, B = null, safeUntil = 0;

  // ---------- 글자 도우미 ----------
  function josa(word, a, b) {
    const s = word.replace(/[)\s]/g, ''), c = s.charCodeAt(s.length - 1);
    const has = c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 > 0;
    return word + (has ? a : b);
  }

  // ---------- 저장 ----------
  function load() {
    try { return JSON.parse(localStorage.getItem(SAVE)); } catch (e) { return null; }
  }
  function save() {
    if (!p) return;
    try { localStorage.setItem(SAVE, JSON.stringify({ p, hero: { x: hero.x, y: hero.y }, gone: foes.filter((f) => f.gone).map((f) => f.id), taken: bits.filter((b) => b.gone).map((b) => b.id) })); } catch (e) { /* 저장이 막힌 브라우저에서는 이번 판만 기억한다 */ }
  }

  // ---------- 소리 ----------
  let audio = null, sound = true;
  function beep(freqs, len = 0.08, type = 'square') {
    if (!sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      freqs.forEach((f, i) => {
        const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * len;
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + len * 1.4);
        o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + len * 1.5);
      });
    } catch (e) { /* 소리는 없어도 된다 */ }
  }
  const sfx = {
    pick: () => beep([520], 0.05), bond: () => beep([440, 660, 880]), hit: () => beep([180, 110], 0.07, 'sawtooth'), weak: () => beep([700, 300, 900, 200], 0.06, 'sawtooth'),
    hurt: () => beep([140, 90], 0.1), get: () => beep([660, 880, 1320]), win: () => beep([523, 659, 784, 1047], 0.12), no: () => beep([160], 0.12), meet: () => beep([300, 400, 300, 500], 0.07),
  };

  // ---------- 화면 크기 ----------
  function resize() {
    const cw = innerWidth, ch = innerHeight, dpr = window.devicePixelRatio || 1;
    const ideal = Math.max(1, Math.min(4, Math.min(cw / 270, ch / 330)));
    const s = Math.max(1, Math.round(ideal * dpr)) / dpr;
    W = Math.ceil(cw / s); H = Math.ceil(ch / s);
    view.width = W; view.height = H;
    view.style.width = W * s + 'px'; view.style.height = H * s + 'px';
    ctx.imageSmoothingEnabled = false;
    view.dataset.scale = s;
  }
  addEventListener('resize', resize);

  // ---------- 말상자 ----------
  let advance = null;
  function say(text, eq = '') {
    $('messageText').textContent = text;
    $('messageEq').textContent = eq;
    $('message').hidden = false;
    $('commands').hidden = true;
    $('message').focus({ preventScroll: true });
    return new Promise((res) => { advance = () => { advance = null; $('message').hidden = true; sfx.pick(); res(); }; });
  }
  $('message').addEventListener('click', () => advance && advance());

  // ---------- 새 판 / 이어하기 ----------
  function buildWorld() {
    foes = []; bits = [];
    let note = 0;
    MAP.forEach((row, y) => [...row].forEach((c, x) => {
      const o = { id: x + ',' + y, x: x * TILE + 16, y: y * TILE + 26, gone: false };
      if (MAP_MONSTERS[c]) foes.push({ ...o, kind: MAP_MONSTERS[c], hx: o.x, hy: o.y, ph: x * 1.7 + y });
      else if (MAP_CRYSTALS[c]) bits.push({ ...o, type: 'crystal', el: MAP_CRYSTALS[c] });
      else if (c === 'n') bits.push({ ...o, type: 'note', n: note++ });
      else if (c === 'S') hero = { x: o.x, y: o.y, dir: 'down', walk: 0, moving: false, home: { x: o.x, y: o.y } };
    }));
    carbo = { x: hero.x - 24, y: hero.y - 6 };
  }
  async function start(saved, name) {
    buildWorld();
    if (saved) {
      p = saved.p;
      hero.x = saved.hero.x; hero.y = saved.hero.y;
      carbo.x = hero.x - 24; carbo.y = hero.y - 6;
      foes.forEach((f) => { f.gone = saved.gone.includes(f.id); });
      bits.forEach((b) => { b.gone = saved.taken.includes(b.id); });
    } else {
      p = BattleRules.newPlayer(name);
    }
    $('title').hidden = true;
    enterField();
    if (!saved) {
      busy = true;
      await say(`카보: ${p.name}! 큰일이야. 주기율표에서 원소들이 사라지고, 화합물들이 몬스터가 됐어!`);
      await say('카보: 내가 수소와 산소는 지켜 냈어. 이 원자들을 맞잡게 해서 분자를 만들면 싸울 수 있어.');
      await say('카보: 숲에는 다른 원소의 결정도 떨어져 있어. 먼저 모아 두면 몬스터의 약점을 찌를 수 있을 거야!');
      busy = false;
    }
    save();
  }
  const saved = load();
  if (saved && saved.p) { $('btnContinue').hidden = false; $('nameInput').value = saved.p.name; }
  $('btnContinue').addEventListener('click', () => { sfx.bond(); start(load()); });
  let sure = !(saved && saved.p);
  $('nameForm').addEventListener('submit', (e) => {
    e.preventDefault();
    // 저장이 있으면 한 번 더 확인한다
    if (!sure) { sure = true; $('btnNew').textContent = '저장을 지우고 새로 시작'; return; }
    sfx.bond(); start(null, $('nameInput').value.trim() || '이름 없는 화학자');
  });

  function enterField() {
    mode = 'field'; B = null; keys.clear();
    $('battle').hidden = true; $('hud').hidden = false;
    $('pad').hidden = !touch;
    safeUntil = now + 1200;
    updateHud();
  }
  function bar(el, v, max) {
    const r = v / max;
    el.style.width = Math.max(0, r * 100) + '%';
    el.className = r <= 0.25 ? 'low' : r <= 0.5 ? 'mid' : '';
  }
  const beaten = () => REGION_KINDS.filter((k) => !MONSTERS[k].boss && p.codex[k] && p.codex[k].beat > 0).length;
  function updateHud() {
    $('hudName').textContent = p.name; $('hudLv').textContent = 'LV.' + p.lv;
    bar($('hudHp'), p.hp, p.maxHp); $('hudHpText').textContent = `HP ${p.hp}/${p.maxHp}`;
    $('goal').textContent = p.bossDown ? '탄소의 숲을 되찾았어요' : beaten() < GATE_NEED ? `몬스터 연구 ${beaten()}/${GATE_NEED}종` : '남쪽 봉인이 열렸어요';
  }

  // ---------- 탐험 조작 ----------
  const keys = new Set();
  let touch = matchMedia('(pointer: coarse)').matches;
  const KEY = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('book').hidden) return closeBook();
    if (mode !== 'field' || busy || !$('book').hidden || !KEY[e.code]) return;
    e.preventDefault(); keys.add(KEY[e.code]);
  });
  addEventListener('keyup', (e) => keys.delete(KEY[e.code]));
  addEventListener('blur', () => keys.clear());
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !touch) { touch = true; if (mode === 'field') $('pad').hidden = false; } });
  $('pad').addEventListener('contextmenu', (e) => e.preventDefault());
  // 손가락을 떼지 않고 미끄러뜨려도 방향이 바뀐다
  function padDir(e) {
    const r = $('pad').getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2;
    keys.clear();
    if (Math.hypot(dx, dy) > 14) keys.add(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  }
  $('pad').addEventListener('pointerdown', (e) => { if (busy) return; e.preventDefault(); $('pad').setPointerCapture(e.pointerId); padDir(e); });
  $('pad').addEventListener('pointermove', (e) => { if ($('pad').hasPointerCapture(e.pointerId) && !busy) padDir(e); });
  ['pointerup', 'pointercancel'].forEach((t) => $('pad').addEventListener(t, () => keys.clear()));

  const gateOpen = () => beaten() >= GATE_NEED;
  function solid(px, py) {
    const c = (MAP[Math.floor(py / TILE)] || '')[Math.floor(px / TILE)];
    return !c || 'TwrF'.includes(c) || (c === 'G' && !gateOpen());
  }
  const blocked = (x, y) => [[-8, -8], [8, -8], [-8, 2], [8, 2]].some(([a, b]) => solid(x + a, y + b));
  const near = (o, r) => Math.hypot(o.x - hero.x, o.y - hero.y) < r;

  function stepField(dt) {
    const d = [...keys].pop();
    hero.moving = !!d && !busy;
    if (hero.moving) {
      hero.dir = d;
      const v = 118 * dt, dx = d === 'left' ? -v : d === 'right' ? v : 0, dy = d === 'up' ? -v : d === 'down' ? v : 0;
      if (!blocked(hero.x + dx, hero.y + dy)) { hero.x += dx; hero.y += dy; }
      else {
        // 모서리에 살짝 걸리면 옆으로 비켜 준다
        for (const s of [6, -6, 12, -12]) {
          const ox = dy ? s : 0, oy = dx ? s : 0;
          if (!blocked(hero.x + ox + dx, hero.y + oy + dy) && !blocked(hero.x + Math.sign(ox), hero.y + Math.sign(oy))) { hero.x += Math.sign(ox) * v; hero.y += Math.sign(oy) * v; break; }
        }
      }
      hero.walk += dt;
      const tail = { left: [22, 0], right: [-22, 0], up: [0, 20], down: [0, -20] }[d];
      carbo.tx = hero.x + tail[0]; carbo.ty = hero.y + tail[1];
    }
    if (carbo.tx !== undefined) { const k = Math.min(1, dt * 5); carbo.x += (carbo.tx - carbo.x) * k; carbo.y += (carbo.ty - carbo.y) * k; }
    foes.forEach((f) => { if (!f.gone && !MONSTERS[f.kind].boss) { f.x = f.hx + Math.round(Math.sin(now / 1500 + f.ph) * 9); } });
    if (!busy) touchThings();
  }

  let benchReady = true, gateSaid = -1e9;
  async function touchThings() {
    const foe = foes.find((f) => !f.gone && near(f, MONSTERS[f.kind].boss ? 42 : 25));
    if (foe && now > safeUntil) return startBattle(foe);
    const bit = bits.find((b) => !b.gone && near(b, 20));
    if (bit) {
      busy = true; keys.clear(); bit.gone = true;
      if (bit.type === 'crystal') {
        const el = bit.el, r = RECIPES[CRYSTAL_RECIPE[el]];
        p.unlocked.push(el); p.restored.push(el); p.recipes.push(CRYSTAL_RECIPE[el]);
        BattleRules.refill(p); sfx.get();
        await say(`${ELEMENTS[el].name}(${el}) 결정을 찾았다! 주기율표 ${ELEMENTS[el].no}번이 돌아왔다.`);
        await say(`새 레시피: ${r.name} ${r.formula}. ${r.desc}`);
      } else {
        sfx.get(); p.notes.push(bit.n);
        await say(NOTES[bit.n]);
      }
      busy = false; save();
      return;
    }
    const c = (dx, dy) => (MAP[Math.floor((hero.y + dy) / TILE)] || '')[Math.floor((hero.x + dx) / TILE)];
    const around = [[-14, -3], [14, -3], [0, -14], [0, 8]].map(([a, b]) => c(a, b));
    if (around.includes('F')) {
      if (benchReady) {
        benchReady = false; busy = true; keys.clear();
        const back = foes.some((f) => f.gone && !MONSTERS[f.kind].boss);
        p.hp = p.maxHp; p.items.yeast = Math.max(p.items.yeast, 2); p.items.candy = Math.max(p.items.candy, 2);
        foes.forEach((f) => { if (!MONSTERS[f.kind].boss) f.gone = false; });
        sfx.win(); updateHud();
        await say('실험대에서 쉬었다. 체력과 효모, 사탕이 가득 찼다!' + (back ? ' 숲의 몬스터들도 다시 나타났다.' : ''));
        busy = false; save();
      }
    } else benchReady = true;
    if (around.includes('G') && !gateOpen() && now - gateSaid > 4000) {
      busy = true; keys.clear();
      await say(`카보: 봉인된 문이야. 서로 다른 몬스터를 ${GATE_NEED}종 이겨서 연구해 오면 열릴 것 같아. (지금 ${beaten()}종)`);
      busy = false; gateSaid = now;
    }
  }

  // ---------- 전투 ----------
  async function startBattle(target) {
    busy = true; keys.clear(); sfx.meet();
    const kind = target.kind, m = MONSTERS[kind];
    BattleRules.refill(p);
    if (!p.codex[kind]) p.codex[kind] = { beat: 0, tried: {} };
    B = { foe: BattleRules.newFoe(kind), target, pose: 0, posing: false, foeX: 0, foeFade: 1, heroX: 0, atoms: [], shot: null, puffs: [], nums: [], flash: 0, picked: [] };
    B.shownHp = B.foe.hp;
    mode = 'battle'; $('hud').hidden = true; $('pad').hidden = true; $('battle').hidden = false; $('commands').hidden = true;
    $('meName').textContent = p.name; $('foeName').textContent = m.name; $('foeFormula').textContent = m.formula;
    syncBars();
    await say(m.boss ? `숲의 주인 ${josa(m.name, '이', '가')} 길을 막아섰다!` : `${josa(m.name, '이', '가')} 나타났다!`);
    if (!p.fought) { p.fought = true; await say('카보: “합성”을 고르고 원자를 플라스크에 담아 봐. 산소 1개에 수소 2개면 물이 돼!'); }
    else if (m.boss) await say('카보: 사슬이 엄청 길어. 끊어도 다시 이어질 것 같은데, 뭘로 끊어야 할까?');
    menu();
  }
  function syncBars() {
    $('meLv').textContent = 'LV.' + p.lv;
    bar($('meHp'), p.hp, p.maxHp); $('meHpText').textContent = `HP ${p.hp}/${p.maxHp}`;
    bar($('foeHp'), B.foe.hp, B.foe.maxHp); $('foeHpText').textContent = `HP ${B.foe.hp}/${B.foe.maxHp}`;
  }
  function button(text, fn, cls, dis) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = text; b.disabled = !!dis; if (cls) b.className = cls;
    b.addEventListener('click', () => { sfx.pick(); fn(); });
    return b;
  }
  function box(cls, ...kids) { const d = document.createElement('div'); d.className = cls; d.append(...kids); return d; }
  function panel(...kids) { const c = $('commands'); c.replaceChildren(...kids); c.hidden = false; }
  function focusFirst(sel) { const b = $('commands').querySelector(sel || 'button:not(:disabled)'); if (b && !touch) b.focus({ preventScroll: true }); }

  function menu() {
    syncBars();
    B.picked = [];
    panel(box('menu',
      button('합성', synth, 'primary'),
      button('가방', bag),
      button('방어하며 원자 모으기', () => turn({ guard: true })),
      button('도망', () => turn({ run: true }), '', MONSTERS[B.foe.kind].boss)));
    focusFirst();
  }
  function bag() {
    const rows = Object.entries(ITEMS).map(([id, it]) => {
      const b = button('', () => turn({ item: id }), '', !p.items[id] || (id === 'candy' && p.hp >= p.maxHp));
      const s = document.createElement('small'); s.textContent = it.desc;
      b.append(`${it.name} ×${p.items[id]}`, s);
      return b;
    });
    panel(box('list', ...rows), box('acts', button('뒤로', menu)));
    focusFirst();
  }
  const el2canvas = (el) => Art.copy(Art.atom(el), 2);
  function synth() {
    const pick = B.picked, used = {};
    pick.forEach((el) => { used[el] = (used[el] || 0) + 1; });
    const { match, free } = BattleRules.inspect(pick);
    const known = match && p.recipes.includes(match);
    let hint = '원자를 눌러 플라스크에 담아요.';
    if (match) hint = `${RECIPES[match].name} ${RECIPES[match].formula}` + (free ? ` 완성! 남은 손 ${free}개도 서로 잡아 이중 결합.` : ' 완성! 남는 손이 없어요.');
    else if (pick.length) hint = free > 0 ? `아직 손이 ${free}개 남아요.` : free === 0 ? '손은 맞지만 지금 쓸 줄 아는 분자가 아니에요.' : '손이 모자라서 다 붙잡을 수 없어요.';
    const p1 = document.createElement('p'); p1.textContent = hint; p1.setAttribute('aria-live', 'polite');

    const flask = box('flask');
    if (!pick.length) { const s = document.createElement('span'); s.textContent = '빈 플라스크'; flask.append(s); }
    pick.forEach((el, i) => {
      const b = button('', () => { pick.splice(i, 1); synth(); });
      b.setAttribute('aria-label', ELEMENTS[el].name + ' 빼기'); b.append(el2canvas(el)); flask.append(b);
    });
    const atoms = box('atoms', ...BAG_ORDER.filter((el) => p.unlocked.includes(el)).map((el) => {
      const left = (p.atoms[el] || 0) - (used[el] || 0);
      const b = button('', () => { pick.push(el); synth(); focusFirst(`[data-el=${el}]:not(:disabled)`); }, '', left <= 0 || pick.length >= 6);
      b.dataset.el = el; b.setAttribute('aria-label', `${ELEMENTS[el].name} ${left}개 남음, 손 ${ELEMENTS[el].hands}개`);
      const s = document.createElement('span'); s.textContent = `${el} ${left}`;
      b.append(el2canvas(el), s);
      return b;
    }));
    const tried = p.codex[B.foe.kind].tried;
    const quick = box('known', ...p.recipes.map((id) => button(RECIPES[id].formula, () => {
      B.picked = Object.entries(RECIPES[id].atoms).flatMap(([el, n]) => Array(n).fill(el)); synth(); focusFirst('.acts .primary');
    }, tried[id] === undefined ? '' : tried[id] >= 1.5 ? 'good' : tried[id] < 1 ? 'bad' : '', !BattleRules.canMake(p, id))));
    panel(box('synthTop', p1), flask, atoms, quick,
      box('acts', button('뒤로', menu), button(match && !known ? '새 분자 발사!' : '발사!', () => turn({ shoot: match }), 'primary', !match)));
  }

  async function turn(act) {
    $('commands').hidden = true;
    const foe = B.foe, m = MONSTERS[foe.kind];
    if (act.run) {
      if (Math.random() < 0.7) { await say('무사히 도망쳤다!'); return leaveBattle(false); }
      await say('도망치지 못했다!');
    }
    if (act.guard) await say('몸을 웅크리고 흩어진 원자를 모은다.');
    if (act.item === 'candy') {
      p.items.candy--; const h = Math.min(ITEMS.candy.heal, p.maxHp - p.hp); p.hp += h;
      num(true, '+' + h, '#2A9A4B'); sfx.get(); syncBars();
      await say(`포도당 사탕을 먹었다. 체력을 ${h} 회복했다!`);
    }
    if (act.shoot || act.item === 'yeast') {
      const id = act.shoot || 'yeast';
      if (act.shoot) {
        BattleRules.spend(p, id);
        await bondShow(id);
        if (!p.recipes.includes(id)) { p.recipes.push(id); sfx.get(); await say(`새 분자 발견! ${RECIPES[id].name} ${RECIPES[id].formula}. ${RECIPES[id].desc}`); }
      } else p.items.yeast--;
      await throwShow(id);
      const r = BattleRules.attack(p, foe, id);
      if (r.dmg) { num(false, '-' + r.dmg, r.base >= 1.5 ? '#C8323C' : '#1D2A3A', r.base >= 1.5); r.base >= 1.5 ? sfx.weak() : sfx.hit(); if (!calm) shake(r.base >= 1.5 ? 7 : 3); burst(id); } else { sfx.no(); num(false, '0', '#46566B'); }
      syncBars();
      if (r.missed) await say(`${josa(m.name, '이', '가')} 투명해서 공격이 비껴갔다! 하지만 이제 위치를 알았다.`);
      await say((r.base >= 1.5 ? '효과가 굉장했다! ' : r.base === 0 ? '효과가 없다! ' : r.base < 1 ? '효과가 별로다. ' : '') + r.text, r.eq);
      if (r.blast) { num(true, '-' + r.blast, '#C8323C'); syncBars(); sfx.hurt(); await say(`메테인이 터지면서 불길이 튀었다! ${r.blast}의 피해.`); }
      if (foe.hp <= 0) return victory();
      if (foe.kind === 'methane' && id === 'h2o' && !p.recipes.includes('o2')) await say('카보: 메테인은 불에 잘 타는 기체야. 산소끼리도 손을 맞잡을 수 있지 않을까?');
    }
    for (const e of BattleRules.foeTurn(p, foe, act.guard)) {
      if (e.type === 'flee') { B.fleeing = true; await say(e.text); return leaveBattle(false, true); }
      if (e.type === 'hit') {
        await lunge(); num(true, '-' + e.dmg, '#C8323C'); sfx.hurt(); if (!calm) shake(4, true); syncBars();
        await say(`${m.name}의 공격. ${e.text} ${e.dmg}의 피해.`);
      } else {
        if (e.type === 'heal') { num(false, '+' + e.heal, '#2A9A4B'); syncBars(); }
        await say(e.text);
      }
    }
    if (p.hp <= 0) return defeat();
    const got = BattleRules.collect(p, act.guard);
    if (act.guard) { const t = Object.entries(got).map(([k, n]) => `${k} +${n}`).join(', '); await say(t ? `원자를 모았다: ${t}` : '원자 가방이 이미 가득하다.'); }
    menu();
  }
  function leaveBattle(won, fled) {
    if (won || fled) B.target.gone = true;
    enterField(); busy = false; save();
  }
  async function victory() {
    const kind = B.foe.kind, m = MONSTERS[kind], e = p.codex[kind];
    B.falling = now; sfx.win();
    const first = e.beat === 0, open = gateOpen();
    e.beat++;
    const ups = BattleRules.gainXp(p, m.xp);
    await say(`${josa(m.name, '을', '를')} 분해해서 원자로 돌려보냈다! 경험치 ${m.xp}.`);
    if (ups) { sfx.get(); syncBars(); await say(`레벨 업! 이제 레벨 ${p.lv}. 최대 체력과 공격력이 올랐다.`); }
    if (!p.restored.includes('C')) { p.restored.push('C'); sfx.get(); await say('몬스터 속에 갇혀 있던 탄소(C)를 되찾았다! 주기율표 6번이 돌아왔다.'); }
    if (first) await say(`수첩에 ${josa(m.name, '을', '를')} 기록했다.`);
    if (!open && gateOpen()) await say('카보: 남쪽에서 문이 열리는 소리가 났어! 숲의 주인을 만나러 가자.');
    if (m.boss && !p.bossDown) {
      p.bossDown = true;
      await say('사슬이 풀리며 숲에 바람이 분다. 탄소의 숲을 되찾았다!');
      await say(`카보: 대단해, ${p.name}! 다음은 질소 평원이야. (여기까지가 첫 번째 버전이에요.)`);
    }
    leaveBattle(true);
  }
  async function defeat() {
    await say(`${p.name}의 눈앞이 캄캄해졌다…`);
    p.hp = p.maxHp; hero.x = hero.home.x; hero.y = hero.home.y; carbo.x = hero.x - 24; carbo.y = hero.y - 6; carbo.tx = undefined;
    leaveBattle(false);
    busy = true;
    await say('카보: 괜찮아? 실험대로 데려왔어. 수첩의 도감을 보면 어떤 공격이 통했는지 알 수 있어.');
    busy = false;
  }

  // ---------- 전투 연출 ----------
  function place() {
    const s = Number(view.dataset.scale), panelH = (innerHeight <= 520 ? 190 : innerWidth > 720 ? 330 : 385) / s;
    // 합성 창이 열려도 발이 보이도록 바닥을 창 위에 둔다
    const ground = Math.round(Math.max(H - panelH, H * 0.46));
    const m = SPRITES.monsters[B.foe.kind].rows, room = ground - 84 / s;
    const fit = (n, max) => Math.max(1, Math.min(max, Math.floor(room / n)));
    const k = Math.min(W >= 560 ? 4 : W >= 330 ? 3 : 2, fit(34, 4));
    const mk = Math.max(1, Math.min(k, Math.floor(W * 0.46 / m[0].length), fit(m.length, 4)));
    return { ground, k, mk, hx: Math.round(W * 0.24), fx: Math.round(W * 0.73) };
  }
  const tween = (ms, fn) => new Promise((res) => {
    const t0 = performance.now(), dur = calm ? Math.min(ms, 160) : ms;
    const f = (t) => { const k = Math.min(1, (t - t0) / dur); fn(k); k < 1 ? requestAnimationFrame(f) : res(); };
    requestAnimationFrame(f);
  });
  async function bondShow(id) {
    const list = Object.entries(RECIPES[id].atoms).flatMap(([el, n]) => Array(n).fill(el));
    B.posing = true; B.pose = 2;
    B.atoms = list.map((el, i) => ({ el, a: (i / list.length) * Math.PI * 2 - 1.2, r: 1 }));
    await tween(520, (k) => B.atoms.forEach((a) => { a.r = 1 - k * 0.12; a.a += 0.02; }));
    B.pose = 3; sfx.bond();
    await tween(280, (k) => B.atoms.forEach((a) => { a.r = 0.88 * (1 - k); }));
    B.atoms = []; B.shot = { id, k: 0 };
    await wait(calm ? 60 : 260);
  }
  async function throwShow(id) {
    B.posing = true; B.pose = 4;
    B.shot = { id, k: 0 };
    await tween(380, (k) => { B.shot.k = k; });
    B.shot = null; B.posing = false; B.pose = 0;
  }
  async function lunge() {
    await tween(170, (k) => { B.foeX = -26 * k; });
    tween(200, (k) => { if (B) B.foeX = -26 * (1 - k); });
  }
  function shake(n, me) { tween(300, (k) => { if (!B) return; const v = k === 1 ? 0 : Math.round(Math.sin(k * 26) * n * (1 - k)); if (me) B.heroX = v; else B.foeX = v; }); }
  function num(me, text, col, big) { B.nums.push({ me, text, col, big, t: now }); }
  const FX = { h2o: ['#8FD3F4', '#4AA3D8', '#FFFFFF'], o2: ['#FFD84A', '#F58A2A', '#E2452C'], naoh: ['#C99BF2', '#FFFFFF', '#A866E8'], caoh2: ['#FFFFFF', '#DCE6EE', '#A8E79B'], hcl: ['#B8F08A', '#79DC8B', '#FFFFFF'], br2: ['#C9625C', '#A23A36', '#F0A070'], yeast: ['#F6E7C8', '#DDBF8C', '#FFFFFF'] };
  function burst(id) { for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, v = 28 + (i * 37 % 40); B.puffs.push({ a, v, c: FX[id][i % 3], t: now, up: id === 'o2' ? 34 : 0, s: 2 + (i % 3) }); } }

  function drawPair(sp, x, y, k, dy = 0) {
    const w = sp.body.width * k, h = sp.body.height * k, l = Math.round(x - w / 2), t = Math.round(y - h);
    if (sp.shadow) ctx.drawImage(sp.shadow, l, t, w, h);
    ctx.drawImage(sp.body, l, t + dy, w, h);
  }
  function drawBattle() {
    const g = place(), foe = B.foe;
    ctx.drawImage(Art.backdrop(W, H, Math.round(g.ground - Math.min(46, g.ground * 0.2))), 0, 0);
    // 서 있는 자리
    [[g.hx, 20 * g.k], [g.fx, Math.max(20 * g.mk, SPRITES.monsters[foe.kind].rows[0].length * g.mk * 0.62)]].forEach(([x, r]) => {
      ctx.fillStyle = '#A9DB8F'; ctx.beginPath(); ctx.ellipse(x, g.ground - 2, r, Math.max(6, r * 0.2), 0, 0, 7); ctx.fill();
    });
    const beat = Math.floor(now / 420) % 2;
    drawPair(Art.carbo(Math.floor(now / 150) % 16), Math.max(16 * Math.max(1, g.k - 1), g.hx - 25 * g.k + 6), g.ground - 5 * g.k, Math.max(1, g.k - 1));
    drawPair(Art.hero('battle', B.posing ? B.pose : beat, false), g.hx + B.heroX, g.ground + g.k, g.k);

    let alpha = foe.hidden ? 0.3 : 1, sink = 0;
    if (B.falling) { const k = Math.min(1, (now - B.falling) / 700); alpha = 1 - k; sink = k * 10; }
    if (B.fleeing) { B.up = (B.up || 0) + 1.4; alpha = Math.max(0, 1 - B.up / 70); }
    ctx.globalAlpha = alpha;
    drawPair(Art.monster(foe.kind), g.fx + B.foeX, g.ground + g.mk + sink - (B.up || 0), g.mk, beat ? -g.mk : 0);
    ctx.globalAlpha = 1;

    const cy = g.ground - 20 * g.k, reach = 25 * g.k, mx = g.hx + 14 * g.k, ak = Math.max(1, g.k - 1);
    B.atoms.forEach((a) => { const s = Art.atom(a.el), z = 16 * ak; ctx.drawImage(s, Math.round(mx + Math.cos(a.a) * reach * a.r - z / 2), Math.round(cy + Math.sin(a.a) * reach * 0.8 * a.r - z / 2), z, z); });
    if (B.shot) {
      const k = B.shot.k, x = mx + 10 + (g.fx - mx - 10) * k, y = cy - Math.sin(k * Math.PI) * 26;
      if (B.shot.id === 'yeast') { for (let i = 0; i < 4; i++) Art.ball(ctx, Math.round(x + (i % 2) * 9), Math.round(y + (i >> 1) * 8), 5, '#F0DDB4', '#FFF6DF', '#CFB37A', '#5C4A2A'); }
      else {
        const s = Art.molecule(B.shot.id), w = s.width * ak, h = s.height * ak;
        if (B.shot.id === 'o2' && k > 0) for (let i = 0; i < 9; i++) { ctx.fillStyle = FX.o2[i % 3]; const q = 3 + (i * 5 % 4); ctx.fillRect(Math.round(x - w / 2 - i * 3 + 6), Math.round(y - h / 2 + (i * 7 % h) + Math.sin(now / 60 + i) * 3), q * 2, q); }
        ctx.drawImage(s, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
      }
    }
    const fy = g.ground - SPRITES.monsters[foe.kind].rows.length * g.mk * 0.5;
    B.puffs = B.puffs.filter((q) => now - q.t < 520);
    B.puffs.forEach((q) => { const t = (now - q.t) / 520; ctx.fillStyle = q.c; const s = Math.ceil(q.s * (1 - t) * 1.6); ctx.fillRect(Math.round(g.fx + Math.cos(q.a) * q.v * t * 1.5), Math.round(fy + Math.sin(q.a) * q.v * t * 1.3 - q.up * t), s, s); });
    B.nums = B.nums.filter((q) => now - q.t < 1100);
    B.nums.forEach((q) => {
      const t = (now - q.t) / 1100, x = q.me ? g.hx : g.fx, y = (q.me ? g.ground - 34 * g.k : fy - 14) - t * 16;
      ctx.font = `700 ${q.big ? 28 : 20}px Silkscreen, monospace`; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
      ctx.lineWidth = 5; ctx.strokeStyle = '#fff'; ctx.strokeText(q.text, x, y); ctx.fillStyle = q.col; ctx.fillText(q.text, x, y);
    });
  }

  // ---------- 숲 그리기 ----------
  function drawField() {
    const mw = MW * TILE, mh = MH * TILE;
    const pad = (innerWidth > 720 ? 70 : 130) / Number(view.dataset.scale); // 상태 창과 방향 버튼이 가리는 만큼 더 보여 준다
    const cx = Math.round(mw <= W ? (mw - W) / 2 : Math.max(0, Math.min(mw - W, hero.x - W / 2)));
    const cy = Math.round(mh + pad * 2 <= H ? (mh - H) / 2 : Math.max(-pad, Math.min(mh - H + pad, hero.y - 16 - H / 2)));
    ctx.fillStyle = '#2B7541'; ctx.fillRect(0, 0, W, H);
    const T = Art.tiles, wf = Math.floor(now / 700) % 2, things = [];
    const x0 = Math.floor(cx / TILE) - 1, x1 = Math.ceil((cx + W) / TILE) + 1, y0 = Math.floor(cy / TILE) - 1, y1 = Math.ceil((cy + H) / TILE) + 2;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const c = (MAP[y] || '')[x] || 'T', v = Math.abs(x * 7 + y * 13 + x * y) % 5, sx = x * TILE - cx, sy = y * TILE - cy;
      ctx.drawImage(c === '=' || c === 'G' ? T.path : c === 'w' ? T['water' + wf] : c === ':' ? T.flower : v === 0 ? T.grass1 : v === 3 ? T.grass2 : T.grass0, sx, sy);
      if (c === 'w') { ctx.fillStyle = '#E8D3A2'; if ((MAP[y - 1] || '')[x] !== 'w') ctx.fillRect(sx, sy, 32, 3); if (MAP[y][x - 1] !== 'w') ctx.fillRect(sx, sy, 3, 32); if (MAP[y][x + 1] !== 'w') ctx.fillRect(sx + 29, sy, 3, 32); if ((MAP[y + 1] || '')[x] !== 'w') ctx.fillRect(sx, sy + 29, 32, 3); }
      const add = (img, ox, oy) => things.push({ z: (y + 1) * TILE, d: () => ctx.drawImage(img, sx + ox, sy + oy) });
      if (c === 'T') add(T['tree' + (v % 2)], -4, -20);
      if (c === 'r') add(T.rock, 0, 0);
      if (c === 'F') add(T.bench, -8, -8);
      if (c === 'G' && !gateOpen()) add(T.gate, 0, -12);
    }
    const bob = Math.round(Math.sin(now / 320) * 2);
    bits.forEach((b) => { if (b.gone) return; things.push({ z: b.y, d: () => {
      const x = Math.round(b.x - cx), y = Math.round(b.y - cy);
      if (b.type === 'note') ctx.drawImage(T.note, x - 8, y - 18 + bob);
      else {
        ctx.drawImage(T.pedestal, x - 12, y - 8); ctx.drawImage(Art.atom(b.el), x - 8, y - 27 + bob);
        ctx.fillStyle = '#fff'; const s = Math.floor(now / 260) % 4, q = [[-13, -26], [11, -32], [13, -16], [-11, -36]][s]; ctx.fillRect(x + q[0] - 1, y + q[1], 3, 1); ctx.fillRect(x + q[0], y + q[1] - 1, 1, 3);
      }
    } }); });
    foes.forEach((f) => { if (f.gone) return; things.push({ z: f.y, d: () => {
      ctx.globalAlpha = f.kind === 'methane' ? 0.5 : 1;
      drawPair(Art.monster(f.kind), f.x - cx, f.y - cy + 2, MONSTERS[f.kind].boss ? 2 : 1, Math.floor(now / 420 + f.ph) % 2 ? -1 : 0);
      ctx.globalAlpha = 1;
    } }); });
    things.push({ z: carbo.y, d: () => drawPair(Art.carbo(Math.floor(now / 150) % 16), carbo.x - cx, carbo.y - cy - 2, 1) });
    things.push({ z: hero.y + 0.5, d: () => {
      const d = hero.dir, set = d === 'left' ? 'right' : d, i = Math.floor(hero.walk / 0.14) % 4;
      const sp = hero.moving ? Art.hero(set, i, d === 'left') : d === 'down' ? Art.hero('idle', [0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 3, 2][Math.floor(now / 220) % 16]) : Art.hero(set, 0, d === 'left');
      drawPair(sp, hero.x - cx, hero.y - cy + 5, 1);
    } });
    things.sort((a, b) => a.z - b.z).forEach((o) => o.d());
  }

  function drawTitle() {
    const horizon = Math.round(H * 0.7);
    ctx.drawImage(Art.backdrop(W, H, horizon), 0, 0);
    const y = Math.round(H - Math.max(14, H * 0.05)), k = W >= 340 && H >= 380 ? 3 : 2, beat = Math.floor(now / 420) % 2;
    drawPair(Art.hero('idle', beat), W / 2, y, k);
    drawPair(Art.carbo(Math.floor(now / 150) % 16), W / 2 - 32 * k, y - 4, Math.max(1, k - 1));
    const row = W >= 560 ? [['methane', 0.09], ['ethanol', 0.24], ['co2', 0.74], ['ethylene', 0.9]] : [['methane', 0.13], ['co2', 0.84]];
    row.forEach(([m, x], i) => drawPair(Art.monster(m), W * x, y - (W >= 560 ? (i % 2) * 16 : 116 - i * 20), Math.max(1, k - 1), beat === i % 2 ? -1 : 0));
  }

  // ---------- 수첩 ----------
  let tab = 'codex', opener = null;
  function openBook() { if (busy || mode !== 'field') return; opener = document.activeElement; keys.clear(); $('book').hidden = false; showTab(tab); $('bookClose').focus(); }
  function closeBook() { $('book').hidden = true; if (opener) opener.focus({ preventScroll: true }); }
  $('btnBook').addEventListener('click', () => { sfx.pick(); openBook(); });
  $('bookClose').addEventListener('click', closeBook);
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { sfx.pick(); showTab(b.dataset.tab); }));
  $('btnSound').addEventListener('click', () => { sound = !sound; $('btnSound').textContent = sound ? '소리 켬' : '소리 끔'; $('btnSound').setAttribute('aria-pressed', sound); sfx.pick(); });
  function text(tag, s, cls) { const e = document.createElement(tag); e.textContent = s; if (cls) e.className = cls; return e; }
  function showTab(t) {
    tab = t;
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === t));
    const body = $('bookBody'); body.replaceChildren(); body.scrollTop = 0;
    if (t === 'codex') body.append(box('cards', ...REGION_KINDS.map((k) => {
      const m = MONSTERS[k], e = p.codex[k], done = e && e.beat > 0;
      const c = box('card' + (e ? '' : ' unknown'), box('pic', Art.copy(Art.monster(k).body, 2)));
      const h = text('h3', e ? m.name + ' ' : '???'); if (e) h.append(text('span', m.formula)); c.append(h);
      if (!e) c.append(text('p', '아직 만나지 못했어요.'));
      else {
        c.append(text('p', done ? m.trait : '한 번 이기면 특성이 기록돼요.'));
        const ul = document.createElement('ul');
        Object.entries(e.tried).sort((a, b) => b[1] - a[1]).forEach(([id, v]) => ul.append(text('li', `${id === 'yeast' ? '효모' : RECIPES[id].formula}: ${v >= 1.5 ? '굉장함' : v === 0 ? '효과 없음' : v < 1 ? '별로' : '보통'}`)));
        c.append(ul);
      }
      return c;
    })));
    if (t === 'recipes') body.append(box('cards', ...Object.entries(RECIPES).map(([id, r]) => {
      const know = p.recipes.includes(id), c = box('card' + (know ? '' : ' unknown'), box('pic', Art.copy(Art.molecule(id), 3)));
      const h = text('h3', know ? r.name + ' ' : '???'); if (know) h.append(text('span', r.formula)); c.append(h);
      c.append(text('p', know ? r.desc : '아직 만들어 보지 못한 분자예요.'));
      if (know) c.append(text('p', '재료: ' + Object.entries(r.atoms).map(([k, n]) => `${k} ${n}개`).join(', ')));
      return c;
    })));
    if (t === 'table') {
      body.append(text('p', `되찾은 원소 ${p.restored.length}개. 119번은 ${p.name}의 자리예요.`));
      const grid = box('ptable');
      const own = {}; p.restored.forEach((el) => { own[ELEMENTS[el].no] = el; });
      const cell = (n, col, row) => { const d = box(own[n] ? 'on' : ''); d.textContent = own[n] || n; d.style.gridArea = `${row} / ${col}`; if (own[n]) d.title = ELEMENTS[own[n]].name; grid.append(d); };
      const starts = [[1, 1], [3, 2], [11, 3], [19, 4], [37, 5], [55, 6], [87, 7]];
      for (let n = 1; n <= 118; n++) {
        if (n >= 57 && n <= 71) { cell(n, n - 57 + 3, 9); continue; }
        if (n >= 89 && n <= 103) { cell(n, n - 89 + 3, 10); continue; }
        const [s, row] = starts.filter((a) => a[0] <= n).pop(); let col = n - s + 1;
        if (n === 2) col = 18; else if ((n >= 5 && n <= 10) || (n >= 13 && n <= 18)) col += 10; else if (n >= 72 && row === 6) col -= 14; else if (n >= 104) col -= 14;
        cell(n, col, row);
      }
      const me = box('me'); me.textContent = '119'; me.style.gridArea = '8 / 1'; grid.append(me);
      body.append(box('scroll', grid));
    }
  }

  // ---------- 반복 ----------
  let last = performance.now();
  function loop(t) {
    const dt = Math.min(0.05, (t - last) / 1000); last = t; now = t;
    if (mode === 'field') { if ($('book').hidden) stepField(dt); if (mode === 'field') drawField(); }
    if (mode === 'battle') drawBattle();
    if (mode === 'title') drawTitle();
    requestAnimationFrame(loop);
  }
  resize();
  requestAnimationFrame(loop);

  // 자동 시험용 창구
  window.__game = { get state() { return { mode, busy, p, hero, foes, bits, B }; }, warp(x, y) { hero.x = x; hero.y = y; } };
})();
