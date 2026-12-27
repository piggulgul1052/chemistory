// 도트 그림: 스프라이트를 캔버스로 굽고, 숲 타일과 전투 배경을 그린다.
const Art = (function () {
  const INK = '#1F2B2A';
  const cache = new Map();

  function make(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  // part: 'body'는 몸만, 'shadow'는 그림자 글자(z)만
  function bake(key, rows, pal, part, flip) {
    const id = key + '|' + part + '|' + (flip ? 1 : 0);
    if (cache.has(id)) return cache.get(id);
    const W = rows[0].length, c = make(W, rows.length), g = c.getContext('2d');
    rows.forEach((r, y) => {
      for (let x = 0; x < W; x++) {
        const ch = r[x];
        if (ch === '.' || (ch === 'z') !== (part === 'shadow')) continue;
        g.fillStyle = part === 'shadow' ? 'rgba(20,45,35,.28)' : pal[ch];
        g.fillRect(flip ? W - 1 - x : x, y, 1, 1);
      }
    });
    cache.set(id, c);
    return c;
  }
  function hero(set, i, flip) {
    const h = SPRITES.hero;
    return { body: bake('hero' + set + i, h[set][i], h.pal, 'body', flip), shadow: bake('hero' + set + i, h[set][i], h.pal, 'shadow', flip) };
  }
  function carbo(i) {
    const c = SPRITES.carbo;
    return { body: bake('carbo' + i, c.float[i], c.pal, 'body'), shadow: bake('carbo' + i, c.float[i], c.pal, 'shadow') };
  }
  function monster(kind) {
    const m = SPRITES.monsters[kind];
    return { body: bake(kind, m.rows, m.pal, 'body'), shadow: bake(kind, m.rows, m.pal, 'shadow') };
  }
  const molecule = (id) => bake('mol' + id, SPRITES.molecules[id].rows, SPRITES.molecules[id].pal, 'body');
  const atom = (el) => bake('atom' + el, SPRITES.atoms[el].rows, SPRITES.atoms[el].pal, 'body');

  function copy(src, scale) {
    const c = make(src.width, src.height);
    c.getContext('2d').drawImage(src, 0, 0);
    c.style.width = src.width * scale + 'px';
    c.style.height = src.height * scale + 'px';
    return c;
  }

  // 명암이 있는 도트 공. 숲의 나뭇잎도 원자 공으로 만든다.
  function ball(g, cx, cy, r, col, light, dark, line) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
      if (d > r) continue;
      const k = (dx + dy) / r;
      g.fillStyle = d > r - 1.05 ? line : k < -0.62 ? light : k > 0.62 ? dark : col;
      g.fillRect(x, y, 1, 1);
    }
  }
  function px(g, col, list) { g.fillStyle = col; list.forEach((a) => g.fillRect(a[0], a[1], a[2] || 1, a[3] || 1)); }

  const tiles = {};
  function build() {
    const mk = (n, w, h, fn) => { const c = make(w, h); fn(c.getContext('2d')); tiles[n] = c; };
    const grass = (g) => { g.fillStyle = '#7FC56F'; g.fillRect(0, 0, 32, 32); };
    mk('grass0', 32, 32, grass);
    mk('grass1', 32, 32, (g) => { grass(g); px(g, '#62AC58', [[6, 9, 1, 3], [8, 8, 1, 4], [10, 10, 1, 2], [22, 22, 1, 3], [24, 21, 1, 4]]); });
    mk('grass2', 32, 32, (g) => { grass(g); px(g, '#96D584', [[14, 6, 6, 1], [16, 7, 6, 1], [4, 24, 5, 1]]); px(g, '#62AC58', [[25, 12, 1, 3], [27, 13, 1, 2]]); });
    mk('flower', 32, 32, (g) => {
      grass(g);
      [[7, 9, '#FFFFFF'], [21, 6, '#F9A7B0'], [14, 21, '#FFE07A'], [25, 23, '#FFFFFF']].forEach(([x, y, c]) => {
        px(g, '#4E9A4B', [[x, y + 2, 1, 4]]); px(g, c, [[x - 2, y, 5, 1], [x, y - 2, 1, 5], [x - 1, y - 1, 3, 3]]); px(g, '#E2952B', [[x, y]]);
      });
    });
    mk('path', 32, 32, (g) => { g.fillStyle = '#E8D3A2'; g.fillRect(0, 0, 32, 32); px(g, '#D4BA83', [[5, 7, 4, 2], [21, 4, 3, 2], [14, 17, 5, 2], [25, 24, 4, 2], [6, 26, 3, 2]]); px(g, '#F5E6C1', [[12, 9, 4, 1], [3, 18, 3, 1], [22, 14, 4, 1]]); });
    [0, 1].forEach((f) => mk('water' + f, 32, 32, (g) => {
      g.fillStyle = '#4FA8DC'; g.fillRect(0, 0, 32, 32);
      const o = f * 5;
      px(g, '#8CD0F0', [[4 + o, 8, 8, 1], [17 - o, 16, 9, 1], [6 + o, 25, 7, 1]]); px(g, '#FFFFFF', [[6 + o, 7, 3, 1], [20 - o, 15, 3, 1]]);
    }));
    mk('rock', 32, 32, (g) => { ball(g, 11, 19, 9, '#97A3AE', '#C5CED6', '#6E7A86', INK); ball(g, 22, 22, 7, '#87939F', '#B4BEC8', '#626E7A', INK); });
    // 나무: 숯빛 줄기 + 원자 공처럼 뭉친 잎
    [['tree0', '#3E9A55', '#6CC379', '#2B7541'], ['tree1', '#4DA84B', '#83CD74', '#347A36']].forEach(([n, c, l, d]) => mk(n, 40, 52, (g) => {
      px(g, INK, [[15, 32, 10, 18], [13, 48, 14, 2]]); px(g, '#5A616C', [[16, 32, 8, 17]]); px(g, '#7E8692', [[17, 34, 2, 14]]); px(g, '#3E444D', [[22, 34, 2, 15]]);
      ball(g, 11, 26, 10, c, l, d, INK); ball(g, 29, 26, 10, c, l, d, INK); ball(g, 20, 14, 13, c, l, d, INK);
    }));
    mk('bench', 48, 40, (g) => {
      px(g, INK, [[2, 20, 44, 8], [5, 28, 5, 11], [38, 28, 5, 11]]); px(g, '#B98455', [[3, 21, 42, 3]]); px(g, '#8A5A3C', [[3, 24, 42, 3], [6, 28, 3, 10], [39, 28, 3, 10]]);
      px(g, INK, [[9, 4, 6, 1], [10, 5, 4, 6]]); px(g, '#DDF3FB', [[11, 5, 2, 6]]); ball(g, 12, 15, 6, '#F2A900', '#FFE38A', '#C68B00', INK);
      px(g, INK, [[24, 9, 1, 11], [31, 9, 1, 11], [23, 8, 10, 1], [24, 19, 8, 1]]); px(g, '#C9ECFA', [[25, 9, 6, 5]]); px(g, '#4FA8DC', [[25, 14, 6, 5]]);
    });
    mk('note', 16, 18, (g) => { px(g, INK, [[2, 1, 12, 16]]); px(g, '#FFF4D6', [[3, 2, 10, 14]]); px(g, '#B59A62', [[5, 5, 6, 1], [5, 8, 6, 1], [5, 11, 4, 1]]); });
    mk('gate', 32, 44, (g) => {
      px(g, INK, [[0, 0, 32, 44]]); px(g, '#6E7A86', [[1, 1, 30, 42]]); px(g, '#97A3AE', [[2, 2, 28, 3], [2, 5, 3, 36]]);
      ball(g, 16, 22, 10, '#3E444D', '#5A616C', '#23272D', INK); px(g, '#F2A900', [[15, 16, 2, 9], [12, 19, 8, 2]]);
    });
    mk('pedestal', 24, 10, (g) => { px(g, INK, [[1, 0, 22, 10]]); px(g, '#DCE5EE', [[2, 1, 20, 4]]); px(g, '#9FB0C4', [[2, 5, 20, 4]]); });
  }

  // 전투·제목 배경: 하늘, 먼 숲, 풀밭
  const bg = new Map();
  function backdrop(w, h, horizon) {
    const id = w + 'x' + h + 'x' + horizon;
    if (bg.has(id)) return bg.get(id);
    bg.clear();
    const c = make(w, h), g = c.getContext('2d');
    const rnd = (n) => { const s = Math.sin(n * 91.7) * 43758.5; return s - Math.floor(s); };
    ['#8FD3EE', '#A5DDF0', '#BDE8F1', '#D6F1EE'].forEach((col, i) => { g.fillStyle = col; g.fillRect(0, Math.floor(horizon * i / 4), w, Math.ceil(horizon / 4) + 1); });
    g.fillStyle = '#F4FCFD';
    for (let i = 0; i < w / 110 + 1; i++) { const x = Math.floor(i * 120 + rnd(i) * 50), y = Math.floor(horizon * (0.16 + rnd(i + 9) * 0.3)); g.fillRect(x, y, 34, 5); g.fillRect(x + 7, y - 4, 18, 4); g.fillRect(x - 6, y + 3, 50, 3); }
    [['#8CCBA0', '#9BD6AC', '#7DBE92', 0.36, 17], ['#5BAF74', '#74C38A', '#469960', 0.19, 15]].forEach(([col, l, d, up, r], n) => {
      for (let x = -10, i = 0; x < w + 20; x += r * 1.15, i++) { const y = horizon - horizon * up * (0.55 + rnd(i + n * 40) * 0.6); g.fillStyle = col; g.fillRect(Math.floor(x - r * 0.7), Math.floor(y), Math.ceil(r * 1.5), Math.ceil(horizon - y)); ball(g, x, y, r, col, l, d, d); }
    });
    g.fillStyle = '#7FC56F'; g.fillRect(0, horizon, w, h - horizon);
    g.fillStyle = '#5DA653'; g.fillRect(0, horizon, w, 2);
    g.fillStyle = '#74BA65'; for (let y = horizon + 10, s = 9; y < h; y += s, s += 4) g.fillRect(0, y, w, Math.floor(s / 2));
    for (let i = 0; i < w * (h - horizon) / 1500; i++) { const x = Math.floor(rnd(i + 3) * w), y = Math.floor(horizon + 6 + rnd(i + 77) * (h - horizon - 8)); g.fillStyle = i % 5 ? '#5DA653' : '#FFF3B0'; g.fillRect(x, y, 1, 3); g.fillRect(x + 2, y + 1, 1, 2); }
    bg.set(id, c);
    return c;
  }

  build();
  return { hero, carbo, monster, molecule, atom, copy, tiles, backdrop, ball };
})();
