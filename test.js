// node test.js  → comprueba las reglas y juega partidos automáticos para medir la dificultad.
const assert = require('assert');
const Sim = require('./public/sim.js');
const DT = 1 / 60;

assert.deepStrictEqual([Sim.points(0, 0), Sim.points(1, 0), Sim.points(3, 1), Sim.points(5, 1)], [0, 8, 10, 12]);
assert(!Sim.offer({ fuego: 1 }).includes('fuego') && new Set(Sim.offer({})).size === 3);

// Hielo: a ti y a tu portero no os congela; a un rival helado se le quita el balón con tocarlo, sin falta. Esprint: corre más y se agota.
for (let seed = 1; seed <= 40; seed++) for (const t of [0, 1]) {
  const S = Sim.create({ seed, perks: [{ hielo: 1 }, { hielo: 1 }] }); S.kickTeam = 1 - t; S.phase = 'goal'; S.phaseT = 0; Sim.step(S, null, DT);
  const ice = S.players.filter(p => p.frozen > 0);
  assert(ice.length && ice.every(p => p.team !== t && (t === 0 || (!p.gk && p.i !== S.ctrl))), 'congelados incorrectos');
  if (t) continue;
  let k = 0; while (S.phase === 'kick') Sim.step(S, null, DT);
  const o = S.ball.owner, c = S.players[S.ctrl]; assert(o.team === 1 && o.frozen > 0); Object.assign(c, { x: o.x + 2.2, y: o.y }); // le entra por la espalda
  for (; k < 60 && S.ball.owner === o; k++) Sim.step(S, { x: -1, y: 0, shoot: k > 5 && k % 10 < 5, pass: false }, DT);
  assert(S.ball.owner && S.ball.owner.team === 0 && S.phase === 'play', 'no se pudo quitar el balón a un helado');
}
{
  const run = sprint => { const S = Sim.create({ seed: 5 }); while (S.phase === 'kick') Sim.step(S, null, DT); const c = S.players[S.ctrl]; S.players.forEach(p => { if (p !== c) p.out = 99; }); c.x = -28; for (let k = 0; k < 120; k++) Sim.step(S, { x: 1, y: 0, shoot: false, pass: false, sprint }, DT); const x = c.x; for (let k = 0; k < 60; k++) Sim.step(S, { x: 0, y: 1, shoot: false, pass: false, sprint }, DT); return [x, S.tired]; };
  const a = run(false), b = run(true); assert(b[0] - a[0] > 2 && b[1] && !a[1], 'esprint: ' + a + ' / ' + b);
}

// Portero: con el botón sale fuera del área a por el balón y sin él se queda; con el balón en las manos lo llevas tú, y si no tocas nada saca solo.
for (const f11 of [false, true]) {
  const out = rush => {
    const S = Sim.create({ seed: 3, f11 }); while (S.phase === 'kick') Sim.step(S, null, DT);
    const gk = S.players.find(p => p.gk && !p.team); S.players.forEach(p => { if (p !== gk && p.i !== S.ctrl) p.out = 99; }); S.players[S.ctrl].x = S.HX - 2;
    Object.assign(S.ball, { owner: null, x: -S.HX + 20, y: 3, vx: 0, vy: 0, passTo: -1 }); let k = 0, far = -99;
    for (; k < 300 && S.ball.owner !== gk; k++) { Sim.step(S, { x: 0, y: 0, rush }, DT); far = Math.max(far, gk.x + S.HX); }
    return { S, gk, far };
  };
  const a = out(false), b = out(true); assert(a.far < 10 && b.far > 17 && b.S.ball.owner === b.gk && b.S.ctrl === b.gk.i, 'el portero no sale bien: ' + a.far + ' / ' + b.far);
  const x0 = b.gk.x; for (let k = 0; k < 40; k++) Sim.step(b.S, { x: 1, y: 0 }, DT); assert(b.S.ball.owner === b.gk && b.gk.x > x0 + 2, 'no puedes llevar al portero');
  b.S.players.forEach(p => p.out = 0); for (let k = 0; k < 500 && b.S.ball.owner === b.gk; k++) Sim.step(b.S, { x: 0, y: 0 }, DT); Sim.step(b.S, null, DT); assert(b.S.ball.owner !== b.gk && !b.S.players[b.S.ctrl].gk, 'el portero no suelta el balón');
}
{ // fútbol 11: once por equipo, y si el balón sale por la banda saca el otro
  const S = Sim.create({ seed: 1, f11: true }); assert.strictEqual(S.players.length, 22); while (S.phase === 'kick') Sim.step(S, null, DT);
  Object.assign(S.ball, { owner: null, y: 31, vy: 15, vx: 0, passTo: -1 }); S.players.forEach(p => p.y = Math.min(p.y, 20)); let t; for (let k = 0; k < 90; k++) { Sim.step(S, null, DT); if (S.ev.some(e => e.type === 'throw')) t = S.ev.find(e => e.type === 'throw').team; if (t !== undefined && S.phase === 'play') break; }
  assert(t === 1 && S.ball.owner && S.ball.owner.team === 1 && S.ball.owner.y > 31, 'saque de banda');
  assert(!Sim.offer({}, Math.random, true).includes('pinball'));
}

// Bot que juega como una persona sencilla: corre a portería, pasa si le aprietan, chuta cerca.
function bot(S, m) {
  const c = S.players[S.ctrl], b = S.ball, own = b.owner === c, opp = S.players.filter(p => p.team === 1 && p.out <= 0);
  const near = Math.min(...opp.map(o => Math.hypot(o.x - c.x, o.y - c.y)));
  let x, y, shoot = false, pass = false;
  if (S.phase === 'set' || S.view) { // balón parado: con la cámara detrás se apunta con el eje x
    const k = S.players[S.set.taker]; if (S.set.t < .02) m.side = S.rnd() < .5 ? -1 : 1;
    return { x: S.view ? m.side * .9 : 0, y: 0, shoot: S.phase === 'set' && S.set.team === 0 && S.set.t > .1 && k.charge < .5, pass };
  }
  if (b.shot && b.shot.human) { x = 1; y = m.side; }
  else if (own) {
    if (c.gk) return { x: 1, y: 0, shoot, pass: near < 5 || c.hold < 0 };
    x = 1; y = -c.y / 20;
    const d = Math.hypot(S.HX - c.x, c.y);
    if (d < 13 || c.charge > 0) { shoot = c.charge < (m.ch || .45); y = m.side; if (c.charge === 0) m.side = S.rnd() < .5 ? -1 : 1; }
    else if (near < 2.2 && S.rnd() < .04) pass = true;
  } else { x = b.x - c.x; y = b.y - c.y; if (b.owner && b.owner.team === 1 && Math.hypot(x, y) < 1.9 && S.rnd() < .05) shoot = true; }
  const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l, shoot, pass, sprint: !process.env.NOSPRINT && (own ? near < 4 && !c.charge : l > 3), rush: !!process.env.RUSH && !own && b.x < -S.HX + 14 };
}

function play(cfg, useBot) {
  const S = Sim.create(cfg), m = { side: 1, ch: cfg.ch }, n = { shot: 0, save: 0, steal: 0, post: 0, foul: 0, corner: 0, fk: 0, 'gol fk': 0, 'fk rival': 0, 'gol fk rival': 0, pen: 0, 'gol pen': 0, 'pen rival': 0, 'gol pen rival': 0, 'gol corner': 0, 'gol corner rival': 0, throw: 0, half: 0 }; let t = 0, last = ['', -1, -99];
  while (S.phase !== 'end') {
    Sim.step(S, useBot ? bot(S, m) : null, DT); t += DT;
    for (const e of S.ev) {
      if (e.type in n) n[e.type]++;
      if (e.type === 'set') { last = [e.kind, e.team, t]; if (e.kind === 'corner') n.corner++; else n[(e.kind === 'pen' ? 'pen' : 'fk') + (e.team ? ' rival' : '')]++; }
      if (e.type === 'goal' && last[1] === e.team && t - last[2] < (last[0] === 'corner' ? 6 : 4)) { const k = `gol ${last[0] === 'foul' ? 'fk' : last[0]}${e.team ? ' rival' : ''}`; if (k in n) n[k]++; }
    }
    const b = S.ball;
    assert([b.x, b.y, b.z, ...S.players.flatMap(p => [p.x, p.y])].every(Number.isFinite), 'NaN');
    assert(Math.abs(b.x) < S.HX + 3 && Math.abs(b.y) < S.HZ + (S.f11 ? 2.1 : .1) && b.z < 40, `balón fuera: ${b.x},${b.y},${b.z}`);
    assert(t < 700, 'partido infinito');
  }
  assert(S.score[0] !== S.score[1], 'no puede acabar en empate');
  // las estadísticas tienen que cuadrar con el marcador
  const m2 = Sim.summary(S), own = S.goals.filter(g => g.own).length;
  for (const k of [0, 1]) {
    assert.strictEqual(S.goals.filter(g => g.team === k).reduce((a, g) => a + g.n, 0), S.score[k], 'goles != marcador');
    assert(m2[k].pk <= m2[k].p && m2[k].tp <= m2[k].t && m2[k].a <= m2[k].g, 'estadística imposible: ' + JSON.stringify(m2[k]));
  }
  assert.strictEqual(m2[0].g + m2[1].g + own, S.goals.length); assert.strictEqual(m2[0].pos + m2[1].pos, 100);
  for (const g of S.goals) assert((S.players[g.i].team === g.team) !== g.own && g.as !== g.i, 'autor incorrecto');
  assert(Sim.star(S)); n.propia = own; n.asist = m2[0].a + m2[1].a; n['a puerta'] = m2[0].tp + m2[1].tp; n.star = Sim.star(S).team === (S.score[0] > S.score[1] ? 0 : 1) ? 1 : 0;
  return { S, n, t };
}
// Cada medición se parte en bloques de semillas [desde, hasta] que se reparten entre procesos; sum() los junta.
const sum = rs => rs.reduce((o, r) => { for (const k in r) o[k] = Array.isArray(r[k]) ? r[k].map((v, i) => v + (o[k] ? o[k][i] : 0)) : typeof r[k] === 'object' ? sum([o[k] || {}, r[k]]) : (o[k] || 0) + r[k]; return o; }, {});
function many(cfg, useBot, from, to) {
  const o = { N: 0, w: 0, a: 0, b: 0, t: 0, n: {} };
  for (let i = from; i <= to; i++) {
    const r = play({ ...cfg, seed: i * 7919 }, useBot); o.N++; o.w += r.S.score[0] > r.S.score[1]; o.a += r.S.score[0]; o.b += r.S.score[1]; o.t += r.t;
    for (const k in r.n) o.n[k] = (o.n[k] || 0) + r.n[k];
  }
  return o;
}
const manyText = (label, { N, w, a, b, t, n }) => [label.padEnd(26), `gana ${(w / N * 100).toFixed(0)}%`.padEnd(11), `${(a / N).toFixed(1)}-${(b / N).toFixed(1)}`.padEnd(9), `${(t / N).toFixed(0)}s`, Object.entries(n).map(([k, v]) => `${k} ${(v / N).toFixed(/gol|pen|fk|propia|star/.test(k) ? 2 : 1)}`).join('  ')].join(' ');

// Festivales completos: un truco al azar antes de cada partido, hasta perder.
function cups(ch, f11, from, to) {
  const at = Array(9).fill(0);
  for (let n = from; n <= to; n++) {
    const have = {}; let i = 0, k = n * 101; const rnd = () => (k = k * 16807 % 2147483647) / 2147483647;
    for (; i < 8; i++) {
      const id = Sim.offer(have, rnd, f11)[0]; have[id] = (have[id] || 0) + 1; const [skill, pk] = Sim.CUP[i];
      const go = s => { const r = play({ f11, skill, perks: [have, pk], seed: s, ch }, true).S.score; return r[0] > r[1]; };
      if (!go(n * 31 + i)) { if (!have.revancha) break; delete have.revancha; if (!go(n * 57 + i)) break; }
    }
    at[i]++;
  }
  return { at };
}
const cupText = (label, { at }) => `${label}: gana ${at[8]} de ${at.reduce((a, b) => a + b)}, cae en el partido 1-8: ${at.slice(0, 8).join(' ')}`;

// Tanda de penaltis: porcentaje que entra, a favor.
function pens(perks, skill, from, to) {
  let g = 0;
  for (let i = from; i <= to; i++) {
    const S = Sim.create({ skill, perks: [perks, {}], seed: i * 37 }), m = { side: 1 }; let t = 0;
    Object.assign(S, { phase: 'out', phaseT: .01, set: { type: 'pen', team: 0, x: 21, y: 0, t: 0, armed: false, wall: [] } }); S.ball.owner = null;
    while (t < 3 && S.phase !== 'goal') { Sim.step(S, bot(S, m), DT); t += DT; if (S.ball.last && S.ball.last.team === 1) break; }
    g += S.score[0] > 0;
  }
  return { g, N: to - from + 1 };
}

// Cada línea: [nombre, partidos, bloque, función, texto]. `node test.js bot` ejecuta solo las que contienen "bot".
const M = (label, cfg, useBot = true, N = 36) => [label, N, cfg.f11 ? 1 : 4, (a, b) => many(cfg, useBot, a, b), manyText];
const F = (ch, f11, N) => [`festival${f11 ? ' once' : ''}, tiro al ${ch * 100}%`, N, 1, (a, b) => cups(ch, f11, a, b), cupText];
const jobs = [
  M('IA .5 contra IA .5', { human: false, mate: .5, skill: .5 }, false),
  ...[.1, .4, .7, 1].map(k => M('bot, rival ' + k, { skill: k })),
  ...[.6, .8, .97].flatMap(ch => [.1, .5, .9].map(k => M(`tiro al ${ch * 100}%, rival ${k}`, { skill: k, ch }))),
  M('rival .55, sin trucos', { skill: .55 }),
  ...Object.keys(Sim.PERKS).map(id => M('  + ' + id, { skill: .55, perks: [{ [id]: 1 }, {}] })),
  ...[.5, .7, .97].map(ch => F(ch, false, 30)),
  ...[{}, { rosca: 1 }, { rosca: 2 }].flatMap(k => [.2, .9].map(s => [`penaltis ${JSON.stringify(k)} rival ${s}`, 150, 50, (a, b) => pens(k, s, a, b), (l, { g, N }) => `${l}: entran ${(g / N * 100).toFixed(0)}%`])),
  M('rival .9 con trucos', { skill: .9, perks: [{}, { fuego: 1, turbo: 1, rosca: 1, kamikaze: 1, fichaje: 2, hielo: 1, arbitro: 1 }] }),
  ...[.1, .5, .9].map(k => M('once, rival ' + k, { f11: true, skill: k }, true, 24)),
  M('once con trucos', { f11: true, skill: .9, perks: [{ kamikaze: 1, fichaje: 2, porton: 1 }, { fuego: 1, kamikaze: 1, fichaje: 2, arbitro: 1 }] }, true, 8),
  F(.7, true, 8),
];
const only = process.argv[2], units = jobs.flatMap(([label, N, size], j) => only && !label.includes(only) ? [] : Array.from({ length: Math.ceil(N / size) }, (_, i) => [j, i * size + 1, Math.min(N, (i + 1) * size)]));
const { Worker, isMainThread, parentPort } = require('worker_threads');
if (!isMainThread) parentPort.on('message', u => u ? parentPort.postMessage([u[0], jobs[u[0]][3](u[1], u[2])]) : process.exit());
else {
  const W = Math.max(1, Math.min(8, require('os').cpus().length - 2)), res = {}; let left = W;
  units.sort((a, b) => jobs[b[0]][0].startsWith('festival') - jobs[a[0]][0].startsWith('festival')); // lo más lento, primero
  for (let w = 0; w < W; w++) {
    const k = new Worker(__filename, { argv: process.argv.slice(2) }), next = () => k.postMessage(units.shift());
    k.on('message', ([j, r]) => { (res[j] = res[j] || []).push(r); next(); }).on('error', e => { throw e; }).on('exit', () => {
      if (--left) return;
      const tot = jobs.map((_, j) => res[j] && sum(res[j])); jobs.forEach((j, i) => tot[i] && console.log(j[4](j[0], tot[i])));
      if (!only) assert(tot[1].w > tot[4].w, 'la dificultad no sube'); console.log('ok');
    });
    next();
  }
}
