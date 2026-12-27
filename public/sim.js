// Simulación del partido: sin DOM ni gráficos, para poder jugar partidos automáticos en test.js.
// Campo en metros (60 x 36, o 100 x 64 en fútbol 11): x a lo largo, y a lo ancho, z altura. El equipo 0 (tú) ataca hacia +x.
const Sim = (() => {
  let HX = 30, HZ = 18; // medidas del partido en curso: las fija use()
  const GH = 2.7, GW = 3.5, G = 18, R = 0.3;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const hyp = Math.hypot;

  // Trucos. max = veces que se puede acumular.
  const PERKS = {
    canon:    { n: 'Cañón de confeti', d: 'Tus tiros salen un 25 % más fuertes.', max: 2 },
    rosca:    { n: 'Ventilador', d: 'El doble de efecto en vuelo: el balón gira donde tú digas.', max: 2 },
    turbo:    { n: 'Coreografía', d: 'Tu equipo corre un 9 % más.', max: 3 },
    iman:     { n: 'Purpurina pegajosa', d: 'Es mucho más difícil quitarte el balón.', max: 2 },
    muro:     { n: 'Portero con plataformas', d: 'Tu portero llega más lejos.', max: 2 },
    porton:   { n: 'Pantalla gigante', d: 'La portería rival es más ancha.', max: 3 },
    lejos:    { n: 'Nota aguda', d: 'Los goles desde lejos valen doble.', max: 1 },
    fuego:    { n: 'Pirotecnia', d: 'Con el tiro cargado a tope, el balón arde y tumba rivales.', max: 1 },
    pared:    { n: 'Dúo', d: 'Quien recibe un pase sale disparado un par de segundos.', max: 1 },
    segada:   { n: 'Paso de baile', d: 'Tus entradas llegan más lejos y tumban al rival.', max: 1 },
    hielo:    { n: 'Hielo seco', d: 'Cuando marcas, los rivales se quedan congelados 3 segundos. Toca el balón y es tuyo.', max: 1 },
    fichaje:  { n: 'Corista', d: 'Un jugador más en tu equipo.', max: 2 },
    arbitro:  { n: 'Jurado comprado', d: 'El rival juega con uno menos los primeros 30 segundos.', max: 1 },
    revancha: { n: 'Repesca', d: 'Si pierdes, repites el partido. Se gasta al usarla.', max: 1 },
    bala:     { n: 'Balada lenta', d: 'El tiempo va a cámara lenta mientras cargas el tiro.', max: 1 },
    fantasma: { n: 'Cambio de vestuario', d: 'Al recibir, nadie puede quitarte el balón durante 1,5 segundos.', max: 1 },
    pinball:  { n: 'Escenario giratorio', d: 'Tus balones salen más rápido al rebotar en las bandas.', max: 1 },
    subida:   { n: 'Subida de tono', d: 'En los últimos 25 segundos tu equipo vuela.', max: 1 },
    kamikaze: { n: 'Sin red', d: 'Juegas sin portero, pero con dos jugadores más.', max: 1 },
    doble:    { n: 'Televoto', d: 'Todos los goles valen doble. Los del rival también.', max: 1 },
  };

  // Los ocho rivales: habilidad y trucos propios.
  const CUP = [
    [.15, {}], [.32, { muro: 1 }], [.46, { rosca: 1 }], [.58, { turbo: 2 }],
    [.68, { hielo: 1 }], [.78, { canon: 1, segada: 1 }], [.87, { pared: 1, fantasma: 1 }], [.96, { fuego: 1, turbo: 1, fichaje: 1 }],
  ];

  const FORM11 = [[-.55, -.22], [.5, 0], [-.42, -.68], [-.42, .68], [-.55, .22], [-.15, 0], [.02, -.36], [.02, .36], [.4, -.7], [.4, .7], [.25, 0], [-.3, 0], [.3, -.35], [-.3, .4]];
  const FORM = [[-.5, 0], [.45, 0], [-.08, -.55], [-.08, .55], [.15, 0], [-.35, .35], [.5, -.4], [-.35, -.35], [.5, .4]];

  const use = S => { HX = S.HX; HZ = S.HZ; }; // toda función pública empieza por aquí

  // cfg.f11: fútbol 11, con campo de 100 x 64, dos partes y saques de banda.
  function create(cfg) {
    let seed = cfg.seed || (Math.random() * 1e9) | 0;
    const f11 = !!cfg.f11, dur = cfg.dur || (f11 ? 180 : 75);
    const S = {
      f11, HX: f11 ? 50 : 30, HZ: f11 ? 32 : 18, form: f11 ? FORM11 : FORM, half: !f11, rush: false,
      rnd() { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; },
      human: cfg.human !== false, skill: [cfg.mate ?? .6, cfg.skill ?? .3], perks: cfg.perks || [{}, {}],
      clock: dur, dur, time: 0, goals: [], tm: [{ pos: 0, cor: 0 }, { pos: 0, cor: 0 }], shooter: -1, shotAt: -9, golden: 0, score: [0, 0], phase: 'kick', phaseT: 1.1, ts: 1, ctrl: 1,
      players: [], ball: null, ev: [], gw: [GW, GW], kickTeam: 0, prev: {}, switchCd: 0, en: 1, tired: false, run: false,
    };
    use(S);
    S.gw = [0, 1].map(t => GW + .9 * pk(S, 1 - t, 'porton'));
    for (const t of [0, 1]) {
      const kam = pk(S, t, 'kamikaze'), n = (f11 ? 10 : 4) + pk(S, t, 'fichaje') + (kam ? 2 : 0);
      for (let k = kam ? 0 : -1; k < n; k++) S.players.push({
        i: S.players.length, team: t, gk: k < 0, slot: k, x: 0, y: 0, vx: 0, vy: 0, fx: t ? -1 : 1, fy: 0,
        tack: 0, stun: 0, down: 0, frozen: 0, boost: 0, safe: 0, charge: 0, kickT: 0, out: 0, think: 0, dive: 0, hold: 0, run: S.rnd() * 6,
        from: -1, st: { g: 0, a: 0, t: 0, tp: 0, p: 0, pk: 0, r: 0, par: 0, f: 0 }, // goles, asistencias, tiros, a puerta, pases, completados, robos, paradas, faltas
      });
      if (pk(S, 1 - t, 'arbitro')) S.players.filter(p => p.team === t && p.slot === 3).forEach(p => p.out = 30);
    }
    kickoff(S);
    return S;
  }

  const pk = (S, t, id) => S.perks[t][id] || 0;
  const emit = (S, type, d) => S.ev.push({ type, ...d });
  const act = S => S.act || (S.act = S.players.filter(p => p.out <= 0)); // se recalcula en cada paso
  const curl = S => 15 * (1 + pk(S, 0, 'rosca'));
  const dirOf = t => t ? -1 : 1;
  const area = (S, t, x, y) => { const dep = HX + dirOf(t) * x; return S.f11 ? dep < 16.5 && Math.abs(y) < 20.2 : hyp(dep, y) < 8; }; // ¿está en el área del equipo t?
  const hands = (S, p) => p.gk && area(S, p.team, p.x, p.y); // fuera del área el portero es uno más

  function kickoff(S) {
    for (const p of S.players) {
      const d = dirOf(p.team);
      if (p.gk) { p.x = -d * (HX - 1); p.y = 0; }
      else { const f = S.form[p.slot]; p.x = d * Math.min(f[0] * HX - 5, -4); p.y = f[1] * HZ; }
      if (p.out > 0) { p.x = -d * 8; p.y = -HZ - 1.6; }
      Object.assign(p, { vx: 0, vy: 0, fx: d, fy: 0, tack: 0, stun: 0, down: 0, boost: 0, charge: 0, dive: 0, safe: 0, think: S.rnd() * .3 });
    }
    const k = S.players.find(p => p.team === S.kickTeam && p.slot === 1);
    k.x = -dirOf(k.team) * .8; k.y = 0;
    S.ball = { x: 0, y: 0, z: R, vx: 0, vy: 0, vz: 0, owner: k, last: k, lastT: 0, shot: null, passTo: -1 };
    if (S.kickTeam === 0) S.ctrl = k.i; else if (S.players[S.ctrl].gk) S.ctrl = S.players.find(p => !p.team && !p.gk).i;
    S.phase = 'kick'; S.phaseT = 1.1; S.queued = 0; S.set = null; S.view = 0;
  }

  // ---------- acciones ----------
  function release(S, p) {
    const b = S.ball; b.owner = null; b.last = p; b.lastT = 0; b.shot = null; b.passTo = -1; b.ay = 0;
    b.z = Math.max(b.z, R); p.kickT = .3; p.charge = 0; p.hold = 0;
  }

  function openness(S, m) {
    let d = 9; for (const o of act(S)) if (o.team !== m.team) d = Math.min(d, hyp(o.x - m.x, o.y - m.y)); return d;
  }

  function pick(S, p, dx, dy) { // compañero mejor colocado en la dirección del stick
      use(S);
      const l = hyp(dx, dy); if (l < .2) { dx = p.fx; dy = p.fy; } else { dx /= l; dy /= l; }
      let best = -1e9, mate;
      for (const m of act(S)) {
        if (m.team !== p.team || m === p || m.gk) continue;
        const ex = m.x - p.x, ey = m.y - p.y, d = hyp(ex, ey) || 1;
        const s = (ex * dx + ey * dy) / d * 3 - Math.abs(d - 11) * .04 + openness(S, m) * .06;
        if (s > best) { best = s; mate = m; }
      }
      return mate;
  }

  function pass(S, p, dx, dy, mate) {
    mate = mate || pick(S, p, dx, dy);
    if (!mate) return;
    const d0 = hyp(mate.x - p.x, mate.y - p.y), lead = Math.min(d0 / 17, 1.1) * .8;
    const tx = clamp(mate.x + mate.vx * lead, -HX + 1, HX - 1), ty = clamp(mate.y + mate.vy * lead, -HZ + 1, HZ - 1);
    release(S, p); p.st.p++;
    const b = S.ball, ex = tx - b.x, ey = ty - b.y, d = hyp(ex, ey) || 1, ux = ex / d, uy = ey / d;
    // Si hay un rival en medio, el pase sale por alto.
    const blocked = d > 7 && act(S).some(o => {
      if (o.team === p.team) return false;
      const a = (o.x - b.x) * ux + (o.y - b.y) * uy; return a > 1 && a < d - 2.5 && Math.abs((o.x - b.x) * uy - (o.y - b.y) * ux) < 1.3;
    });
    if (blocked) { const t = .5 + d * .028; b.vx = ex / t; b.vy = ey / t; b.vz = G * t / 2; }
    else { const v = clamp(d * .85 + 9, 11, 27); b.vx = ux * v; b.vy = uy * v; b.vz = 0; }
    b.passTo = mate.i;
    if (S.human && p.team === 0) S.ctrl = mate.i;
    emit(S, 'pass', { team: p.team });
  }

  function shotAim(S, p, charge, aim) { // punto de la portería al que va el tiro
    use(S); const w = S.gw[1 - p.team];
    return { x: dirOf(p.team) * HX, y: clamp(aim, -1, 1) * (w - .5), z: .45 + charge * 1.95 };
  }

  function launch(S, p, charge, aim) { // velocidad con la que sale el balón
    const a = shotAim(S, p, charge, aim), b = S.ball, dx = a.x - b.x, dy = a.y - b.y, d = hyp(dx, dy) || 1;
    const v = (15.5 + charge * 12.5) * (1 + .25 * pk(S, p.team, 'canon')), t = clamp(d / v, .22, 1.6); // a bocajarro no sale disparado hacia arriba; desde muy lejos se queda corto
    return { vx: dx / d * v, vy: dy / d * v, vz: (a.z - Math.max(b.z, R) + .5 * G * t * t) / t, t, d };
  }

  function shoot(S, p, charge, aim, err) {
    const b = S.ball, l = launch(S, p, charge, aim), human = S.human && p.team === 0, set = S.phase === 'set' ? S.set.type : '';
    release(S, p); p.st.t++; S.shooter = p.i; S.shotAt = S.time; S.onTarget = false;
    const over = human ? Math.max(0, charge - .7) : 0; // pasarse de potencia quita precisión
    const e = (S.rnd() + S.rnd() - 1) * (err + over * .75), c = Math.cos(e), s = Math.sin(e);
    b.vx = l.vx * c - l.vy * s; b.vy = l.vx * s + l.vy * c; b.vz = l.vz + over * S.rnd() * 3.5;
    b.shot = { team: p.team, t: 0, far: l.d > (S.f11 ? 20 : 15), fire: charge > .93 && !!pk(S, p.team, 'fuego'), hit: [], human, set, side: Math.sign(aim) };
    if (!human && l.d > 6 && (pk(S, p.team, 'rosca') || set === 'foul')) { // la IA también sabe darle efecto
      b.ay = (S.rnd() < .5 ? -1 : 1) * (set ? 13 : 9); b.vy -= b.ay * l.t / 2;
    }
    // Si mantienes el stick donde apuntabas, el balón se curva y llega ahí; moverlo lo corrige.
    if (human) b.vy -= (S.stick || 0) * curl(S) * l.t / 2;
    S.phase = 'play';
    emit(S, 'shot', { team: p.team, charge, fire: b.shot.fire });
  }

  function path(S, p, charge) { // trayectoria prevista si mantienes el stick
    const b = S.ball, l = launch(S, p, charge, S.aim || 0), a = (S.stick || 0) * curl(S), out = [];
    for (let i = 1; i <= 14; i++) { const t = l.t * i / 15; out.push([b.x + l.vx * t, b.y + (l.vy - a * l.t / 2) * t + a * t * t / 2, Math.max(R, b.z + l.vz * t - G * t * t / 2)]); }
    return out;
  }

  function cross(S, p, mate) { // centro por alto
    if (!mate) return;
    release(S, p); p.st.p++;
    const b = S.ball, ex = mate.x - b.x, ey = mate.y - b.y, t = .55 + hyp(ex, ey) * .026;
    b.vx = ex / t; b.vy = ey / t; b.vz = G * t / 2; b.passTo = mate.i; S.phase = 'play';
    if (S.human && p.team === 0) S.ctrl = mate.i;
    emit(S, 'pass', { team: p.team });
  }

  // ---------- balón parado ----------
  function startSet(S, type, team, x, y) {
    if (S.phase !== 'play') return;
    S.phase = 'out'; S.phaseT = type === 'gk' || type === 'throw' ? .5 : .75; S.set = { type, team, x, y, t: 0, armed: false, wall: [] }; S.queued = 0;
    for (const p of S.players) p.charge = 0;
  }

  function foul(S, p, o) { // p ha entrado por detrás a o sin tocar balón
    const d = dirOf(o.team), dist = hyp(d * HX - o.x, o.y), b = S.ball;
    p.st.f++;
    const kind = area(S, p.team, o.x, o.y) ? 'pen' : dist < 28 ? 'foul' : 'quick';
    emit(S, 'foul', { team: p.team, kind });
    if (kind === 'quick') { p.down = 1.2; o.safe = 1.4; return; } // lejos de la portería se saca rápido
    o.down = 1; b.owner = null; b.last = o; b.vx = b.vy = b.vz = 0; b.passTo = -1;
    startSet(S, kind, o.team, kind === 'pen' ? d * (HX - (S.f11 ? 11 : 9)) : clamp(o.x, -HX + 6, HX - 6), kind === 'pen' ? 0 : clamp(o.y, -HZ + 2, HZ - 2));
  }

  function placeSet(S) {
    const s = S.set, d = dirOf(s.team), b = S.ball, gx = d * HX, w = S.gw[1 - s.team], ps = act(S);
    for (const p of ps) Object.assign(p, { vx: 0, vy: 0, tack: 0, stun: 0, down: 0, charge: 0, dive: 0, boost: 0 });
    const gk = ps.find(p => p.gk && p.team !== s.team);
    if (s.type === 'gk') { // saque de puerta: lo saca el portero de s.team (o un defensa si no hay)
      const k = ps.find(p => p.gk && p.team === s.team) || ps.filter(p => p.team === s.team).sort((p, q) => (p.x - q.x) * d)[0];
      k.x = -d * (HX - 1.5); k.y = 0; k.fx = d; k.fy = 0; b.x = k.x + d * .8; b.y = 0; b.last = k; S.phase = 'play'; take(S, k); k.safe = 1.2; return;
    }
    if (s.type === 'throw') { // saque de banda: el más cercano lo pone en juego enseguida
      const k = ps.filter(p => p.team === s.team && !p.gk).sort((p, q) => hyp(p.x - s.x, p.y - s.y) - hyp(q.x - s.x, q.y - s.y))[0], sy = Math.sign(s.y);
      k.x = clamp(s.x, -HX + 1, HX - 1); k.y = sy * (HZ - .5); k.fx = 0; k.fy = -sy; k.frozen = 0; Object.assign(b, { x: k.x, y: k.y - sy * .5, last: k }); S.phase = 'play'; take(S, k); k.safe = 1.5; return;
    }
    if (s.type === 'corner') { s.x = d * (HX - .6); s.y = Math.sign(s.y || 1) * (HZ - .6); }
    const at = (p, dep, y) => { p.x = clamp(gx - d * dep, -HX + 1, HX - 1); p.y = clamp(y, -HZ + 1, HZ - 1); };
    const A = ps.filter(p => p.team === s.team && !p.gk).sort((p, q) => hyp(p.x - s.x, p.y - s.y) - hyp(q.x - s.x, q.y - s.y)), D = ps.filter(p => p.team !== s.team && !p.gk);
    const k = A.shift(), sy = Math.sign(s.y) || 1, dist = hyp(gx - s.x, s.y);
    if (gk) at(gk, .8, 0);
    if (s.type === 'corner') {
      const sp = [[6, -2.4], [8, 2.8], [11.5, -.5], [7.5, -6], [13, 5], [10, 7]];
      A.forEach((p, i) => i < 6 ? at(p, sp[i][0], sp[i][1] * sy) : at(p, 24 + (i - 6) * 9, (i % 2 ? 8 : -8) * sy));
      if (S.f11) D.forEach((p, i) => i < 6 && A[i] ? at(p, Math.max(1.5, sp[i][0] - 1.6), sp[i][1] * sy + .7) : at(p, [1, 5, 18, 40][i % 4], [sy * 3, 0, -sy * 3, sy * 4][i % 4]));
      else D.forEach((p, i) => i < 3 && A[i] ? at(p, Math.max(1.5, sp[i][0] - 1.6), sp[i][1] * sy + .7) : at(p, i === 3 ? 27 : 3 + i, i === 3 ? 0 : sy * (3 - i)));
    } else if (s.type === 'pen') {
      const o = S.f11 ? 4 : 0; A.forEach((p, i) => at(p, 14 + o + i % 2 * 2, (i - A.length / 2 + .5) * 4.4)); D.forEach((p, i) => at(p, 13.5 + o, (i - D.length / 2 + .5) * 4.4 + 2));
    } else {
      const n = Math.max(1, Math.min(dist < 18 ? 3 : 2, D.length - 1)), ty = sy * w * .5, ux = (gx - s.x) / hyp(gx - s.x, ty - s.y), uy = (ty - s.y) / hyp(gx - s.x, ty - s.y);
      s.wall = D.slice(0, n).map((p, i) => { const o = (i - (n - 1) / 2) * .95; p.x = s.x + ux * 5 - uy * o; p.y = s.y + uy * 5 + ux * o; return [p.i, p.y]; }); s.off = 0;
      if (gk) gk.y = -sy * w * .3; // la barrera tapa un palo y el portero el otro
      const sp = [[6.5, -sy * 6], [7.5, sy * 6.5], [dist + 5, -sy * 5], [12, -sy * 9], [dist + 4, sy * 6]];
      A.forEach((p, i) => i < 5 ? at(p, ...sp[i]) : at(p, dist + 9 + (i - 5) * 6, (i % 2 ? 11 : -11))); D.slice(n).forEach((p, i) => A[i] ? (p.x = clamp(A[i].x + d * 1.5, -HX + 1, HX - 1), p.y = A[i].y) : at(p, 10 + i, i * 2));
    }
    const fx = (s.type === 'corner' ? gx - d * 8 : gx) - s.x, fy = -s.y, l = hyp(fx, fy) || 1;
    k.x = clamp(s.x - fx / l, -HX + .4, HX - .4); k.y = clamp(s.y - fy / l, -HZ + .4, HZ - .4); k.frozen = 0;
    for (const p of ps) { const ex = s.x - p.x, ey = s.y - p.y, m = hyp(ex, ey) || 1; p.fx = ex / m; p.fy = ey / m; }
    Object.assign(b, { x: s.x, y: s.y, z: R, vx: 0, vy: 0, vz: 0, ay: 0, owner: k, last: k, shot: null, passTo: -1 });
    if (s.type === 'corner') S.tm[s.team].cor++;
    S.phase = 'set'; S.view = s.type === 'corner' ? 0 : d; s.taker = k.i;
    if (S.human) S.ctrl = s.team === 0 ? k.i : (D.find(p => !s.wall.some(q => q[0] === p.i)) || D[0]).i;
    emit(S, 'set', { team: s.team, kind: s.type });
  }

  function setStep(S, inp, dt, pressP) {
    const s = S.set, k = S.players[s.taker], sk = S.skill[s.team]; s.t += dt;
    if (S.human && s.team === 0) {
      const m = hyp(inp.x, inp.y); S.aim = m > .15 ? clamp(inp.y, -1, 1) : 0;
      if (!inp.shoot) s.armed = true;
      if (pressP && s.type !== 'pen') { S.phase = 'play'; pass(S, k, inp.x, inp.y); return; }
      if (!s.armed) return;
      if (s.type === 'corner') { if (inp.shoot) cross(S, k, pick(S, k, inp.x, inp.y)); return; }
      if (inp.shoot) k.charge = Math.min(1, k.charge + dt / .9); else if (k.charge > 0) shoot(S, k, Math.max(k.charge, .12), S.aim, .02);
      return;
    }
    if (S.human && s.type === 'foul') { // defiendes: mueves la barrera
      s.off = clamp(s.off + inp.y * 4 * dt, -2.5, 2.5);
      for (const [i, y] of s.wall) S.players[i].y = clamp(y + s.off, -HZ + .5, HZ - .5);
    }
    if (s.t < (S.human ? 1.7 : .8)) return;
    if (s.type === 'corner') {
      const m = act(S).filter(p => p.team === s.team && !p.gk && p !== k).sort((p, q) => hyp(p.x - dirOf(s.team) * HX, p.y) - hyp(q.x - dirOf(s.team) * HX, q.y)); cross(S, k, m[Math.floor(S.rnd() * Math.min(3, m.length))]);
    } else shoot(S, k, .3 + S.rnd() * .4, (S.rnd() < .5 ? -1 : 1) * (.5 + .45 * S.rnd()), .2 - .13 * sk);
  }

  function tackle(S, p) {
    if (p.tack > 0 || p.stun > 0) return;
    const b = S.ball, dx = b.x - p.x, dy = b.y - p.y, d = hyp(dx, dy);
    if (d < 5 && d > .01) { p.fx = dx / d; p.fy = dy / d; }
    p.tack = .32; p.tried = false;
  }

  function take(S, p) {
    const b = S.ball, passed = b.passTo === p.i || (b.last && b.last.team === p.team && b.last !== p && b.passTo >= 0);
    p.from = passed ? b.last.i : -1; if (passed) b.last.st.pk++;
    b.owner = p; b.shot = null; b.passTo = -1; b.vx = b.vy = b.vz = 0; b.ay = 0; b.z = R;
    p.safe = pk(S, p.team, 'fantasma') ? 1.5 : .35;
    p.hold = p.gk ? .9 : 0; p.led = false; p.think = .15 + S.rnd() * .2;
    if (passed && pk(S, p.team, 'pared')) p.boost = 1.8;
    if (S.human && p.team === 0) {
      S.ctrl = p.i;
      if (S.queued && passed && !p.gk) { shoot(S, p, S.queued, S.aim || 0, .03); emit(S, 'volley'); }
    }
    S.queued = 0;
  }

  function goal(S, t) {
    const b = S.ball, far = b.shot && b.shot.far;
    const n = 1 + (pk(S, t, 'lejos') && far ? 1 : 0) + (pk(S, 0, 'doble') || pk(S, 1, 'doble') ? 1 : 0);
    // Autor: el último de su equipo en tocarla; si la desvía un rival, quien chutó; si no chutó nadie, en propia puerta.
    const sh = S.players[S.shooter], who = b.last && b.last.team === t ? b.last : sh && sh.team === t && S.time - S.shotAt < 3 ? sh : null, as = who && who.from >= 0 ? S.players[who.from] : null;
    if (who) { who.st.g++; if (S.shooter === who.i && !S.onTarget) { S.onTarget = true; who.st.tp++; } if (as) as.st.a++; }
    const g = { team: t, n, far, i: who ? who.i : b.last.i, own: !who, as: as ? as.i : -1, min: S.golden ? 0 : clamp(Math.ceil((S.dur - S.clock) / S.dur * 90), 1, 90) };
    S.goals.push(g); S.score[t] += n; S.phase = 'goal'; S.phaseT = 2.4; S.kickTeam = 1 - t; S.scorer = who ? who.i : -1;
    emit(S, 'goal', g);
  }

  // ---------- velocidad ----------
  function speed(S, p, sprint) {
    const sk = S.skill[p.team], own = S.ball.owner === p;
    let v = (sprint ? 8.5 : 6.3) * (p.team === 0 && S.human ? 1 : .84 + .16 * sk) * (1 + .09 * pk(S, p.team, 'turbo'));
    if (own) v *= .92; if (p.boost > 0) v *= 1.28; if (p.charge > 0 && own) v *= .65;
    if (pk(S, p.team, 'subida') && (S.clock < 25 || S.golden)) v *= 1.18;
    return v;
  }
  const go = (S, p, tx, ty, sprint) => {
    const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy);
    if (d < .15) return [0, 0];
    const v = Math.min(speed(S, p, sprint), d * 5); return [dx / d * v, dy / d * v];
  };
  function chase(S, p) { // a dónde ir para cortar un balón suelto
    const b = S.ball, sp = 8;
    for (let t = 0; t < 1.6; t += .1) {
      const f = b.z > .6 ? 1 : 1 - .25 * t, x = clamp(b.x + b.vx * t * f, -HX + .5, HX - .5), y = clamp(b.y + b.vy * t * f, -HZ + .5, HZ - .5);
      if (hyp(x - p.x, y - p.y) < sp * t + .5) return [x, y];
    }
    return [clamp(b.x + b.vx, -HX + .5, HX - .5), clamp(b.y + b.vy, -HZ + .5, HZ - .5)];
  }

  // ---------- IA ----------
  function gkPass(S, p) { // saca con el compañero más libre
    pass(S, p, dirOf(p.team), 0, act(S).filter(m => m.team === p.team && m !== p).sort((a, c) => openness(S, c) - openness(S, a))[0]);
  }
  function gkAI(S, p, dt) {
    const b = S.ball, d = dirOf(p.team), gx = -d * HX, sk = p.team === 0 && S.human ? .55 : S.skill[p.team], w = S.gw[p.team];
    if (b.owner === p) {
      p.hold -= dt; if (p.hold <= 0) gkPass(S, p);
      return [0, 0];
    }
    const sh = b.shot && b.shot.team !== p.team && b.vx * -d > 4;
    if (sh && b.shot.set === 'pen' && S.human && p.team === 0) { // en los penaltis el portero lo llevas tú
      p.dive = Math.abs(S.stick) > .3 ? Math.sign(S.stick) : 0; return [0, Math.abs(p.y) > w && p.y * S.stick > 0 ? 0 : S.stick * 7 * (1 + .15 * pk(S, 0, 'muro'))];
    }
    if (sh && b.shot.set === 'pen') { // el portero rival se la juega a un lado
      if (b.shot.t < .06) { p.guess = 0; return [0, 0]; }
      if (!p.guess) p.guess = (S.rnd() < .22 + .28 * sk ? 1 : -1) * (b.shot.side || 1); // lado al que se apunta: con efecto, el balón sale hacia el otro
      p.dive = p.guess; return [0, Math.abs(p.y) > w * .75 ? 0 : p.guess * 7];
    }
    if (sh) {
      if (b.shot.t < .26 - .14 * sk) return [0, 0];
      const t = Math.max((p.x - b.x) / b.vx, 0), y = clamp(b.y + b.vy * t, -w, w); // no ve venir el efecto
      const v = (3.2 + 3.4 * sk) * (S.f11 ? .68 : .9) * (1 + .15 * pk(S, p.team, 'muro')), dy = y - p.y;
      if (Math.abs(dy) > .7 && t < .45) p.dive = Math.sign(dy);
      const over = (p.x - gx) * d > 1 && b.z + b.vz * t - G * t * t / 2 > 2.3; // vaselina: recula hacia la portería
      return [over ? -d * v : 0, clamp(dy * 9, -v, v)];
    }
    p.dive = 0;
    const bd = hyp(b.x - gx, b.y), o = b.owner, foe = o && o.team !== p.team;
    if (S.rush && p.team === 0 && !(o && !foe)) return foe ? go(S, p, b.x, b.y, true) : go(S, p, ...chase(S, p), true); // sales tú con el botón, hasta donde haga falta
    if (!o && bd < 7 && hyp(b.vx, b.vy) < 12) return go(S, p, b.x, b.y, true);
    if (!o && hands(S, { ...p, x: b.x, y: b.y }) && b.z < 2.5) { // balón suelto en el área: sale si llega antes que nadie
      const me = hyp(b.x - p.x, b.y - p.y); if (!act(S).some(q => q !== p && hyp(b.x - q.x, b.y - q.y) < me + .5)) return go(S, p, ...chase(S, p), true);
    }
    if (foe && bd < 5.5) return go(S, p, b.x, b.y, true); // sale a achicar
    if (foe && bd < (S.f11 ? 15 : 9) && !act(S).some(q => q.team === p.team && q !== p && hyp(q.x - gx, q.y) < bd && hyp(q.x - b.x, q.y - b.y) < 5)) return go(S, p, gx + (b.x - gx) * .55, b.y * .55, true); // mano a mano: tapa ángulo
    const out = clamp(bd * .15, .8, S.f11 ? 6 : 4), l = bd || 1; // se adelanta cuando el balón está lejos y se mueve con él
    return go(S, p, gx + (b.x - gx) / l * out, clamp(b.y / l * out * 1.4, -w + .6, w - .6), false);
  }

  function holderAI(S, p, dt) {
    const d = dirOf(p.team), sk = S.skill[p.team], gx = d * HX, dist = hyp(gx - p.x, p.y);
    const opp = act(S).filter(o => o.team !== p.team && o.down <= 0), press = Math.min(9, ...opp.map(o => hyp(o.x - p.x, o.y - p.y)));
    p.think -= dt;
    if (p.think <= 0) {
      p.think = .42 - .22 * sk;
      const noGk = !opp.some(o => o.gk);
      if (dist < 11 + sk * 7 + (noGk ? 5 : 0) && S.rnd() < .25 + .4 * sk + (dist < 8 ? .3 : 0)) {
        const gk = opp.find(o => o.gk), side = gk && S.rnd() < .4 + .5 * sk ? (gk.y > p.y * .1 ? -1 : 1) : S.rnd() < .5 ? -1 : 1;
        shoot(S, p, .25 + S.rnd() * .55, side * (.45 + .5 * S.rnd()), .3 - .2 * sk); return [0, 0];
      }
      if (S.rnd() < (press < 2.6 ? .3 + .4 * sk : .1)) {
        let best = -1e9, bm;
        for (const m of act(S)) {
          if (m.team !== p.team || m === p || m.gk) continue;
          const l = hyp(m.x - p.x, m.y - p.y), s = openness(S, m) + (m.x - p.x) * d * .25 - Math.abs(l - 11) * .15 + S.rnd() * 2;
          if (s > best) { best = s; bm = m; }
        }
        if (bm) { pass(S, p, 0, 0, bm); return [0, 0]; }
      }
    }
    let ax = gx - p.x, ay = -p.y * .8; const l = hyp(ax, ay) || 1; ax /= l; ay /= l;
    for (const o of opp) { // rodea a quien tenga delante
      const ex = o.x - p.x, ey = o.y - p.y, r = hyp(ex, ey);
      if (r < 4.5 && ex * d > -1) ay -= (Math.sign(ey) || 1) * (4.5 - r) * .28;
    }
    if (Math.abs(p.y) > HZ - 2) ay = -Math.sign(p.y) * .6;
    const m = hyp(ax, ay) || 1; return go(S, p, p.x + ax / m * 5, p.y + ay / m * 5, press > 2.5);
  }

  function fieldAI(S, p, dt, rank) {
    const b = S.ball, d = dirOf(p.team), sk = S.skill[p.team], o = b.owner;
    if (o === p) return holderAI(S, p, dt);
    if (!o) {
      if (b.passTo === p.i || (rank === 0 && !(b.passTo >= 0 && S.players[b.passTo].team === p.team))) return go(S, p, ...chase(S, p), true);
    } else if (o.team !== p.team && !hands(S, o)) {
      const mine = S.human && p.team === 0, c = S.players[S.ctrl];
      const far = !mine || hyp(c.x - b.x, c.y - b.y) > 6;
      if (rank === 0 && far) { // presiona al que lleva el balón
        const r = hyp(b.x - p.x, b.y - p.y);
        if (r < 2 && S.rnd() < (.35 + 1.5 * sk) * dt) tackle(S, p);
        const stand = r > 2.5 ? 1.2 : .2;
        return go(S, p, b.x - d * stand, b.y, r > 3 || sk > .6);
      }
    }
    const att = o ? o.team === p.team : b.last && b.last.team === p.team, f = S.form[p.slot];
    let tx = f[0] * HX * d * (att ? .85 : .75) + b.x * .5 + (att ? 5 : -4) * d, ty = f[1] * HZ * (att ? 1 : .7) + b.y * .25;
    if (att) { p.run += dt; tx += Math.sin(p.run * 1.1) * 3; ty += Math.cos(p.run * .8) * 2.5; }
    let near = null, nd = 5;
    for (const q of act(S)) if (q.team !== p.team && !q.gk) { const r = hyp(q.x - tx, q.y - ty); if (r < nd) { nd = r; near = q; } }
    if (near) {
      if (att) { const l = nd || 1; tx += (tx - near.x) / l * (5 - nd) * .7; ty += (ty - near.y) / l * (5 - nd) * .7; } // se desmarca
      else { tx = tx * .4 + (near.x - d * 1.8) * .6; ty = ty * .4 + near.y * .6; } // marca
    }
    return go(S, p, clamp(tx, -HX + 2, HX - 2), clamp(ty, -HZ + 1.5, HZ - 1.5), hyp(tx - p.x, ty - p.y) > 5);
  }

  function human(S, p, inp, dt, pressP, pressS, upS) {
    const b = S.ball, m = hyp(inp.x, inp.y), own = b.owner === p;
    S.aim = m > .25 ? inp.y / m * (m > .5 ? 1 : .6) : 0;
    const toMe = !b.owner && b.passTo === p.i;
    if (own && p.gk) { // si no tocas nada, saca él; si te mueves, lo llevas tú unos segundos
      p.hold -= dt; if (m > .12 || inp.shoot || p.charge > 0) { p.dive = 0; p.led = true; }
      if (p.hold <= (p.led ? -5 : 0)) { gkPass(S, p); return [0, 0]; }
    }
    if (own) {
      if (pressP) { pass(S, p, inp.x, inp.y); return [p.vx, p.vy]; }
      if (inp.shoot) p.charge = Math.min(1, p.charge + dt / .7 / Math.max(S.ts, .4));
      else if (upS || p.charge > 0) { shoot(S, p, Math.max(p.charge, .12), S.aim, .035); return [p.vx, p.vy]; }
    } else if (toMe) { // tiro de primeras: se carga antes de recibir
      if (inp.shoot) p.charge = Math.min(1, p.charge + dt / .7);
      else if (p.charge > 0) { S.queued = p.charge; p.charge = 0; }
    } else { p.charge = 0; if (pressS && !(b.shot && b.shot.human)) tackle(S, p); }
    let v = [0, 0];
    if (m > .12) { const s = speed(S, p, m > .85 || inp.sprint) * Math.min(1, m / .6); v = [inp.x / m * s, inp.y / m * s]; }
    if (toMe) { const c = go(S, p, ...chase(S, p), true); v = [c[0] * .8 + v[0] * .2, c[1] * .8 + v[1] * .2]; }
    else if (!b.owner && m <= .12) v = go(S, p, ...chase(S, p), true);
    if (S.run) v = [v[0] * 1.25, v[1] * 1.25];
    if (b.shot && b.shot.human) v = [v[0] * .3, v[1] * .3]; // el stick está dirigiendo el balón
    return v;
  }

  // ---------- balón ----------
  function ballStep(S, dt, inp) {
    const b = S.ball;
    b.lastT += dt;
    if (b.owner) {
      const p = b.owner, sp = hyp(p.vx, p.vy), held = hands(S, p), off = held ? .5 : .8 + (S.run && p.i === S.ctrl && p.team === 0 ? .8 : sp > 7 ? .5 : 0), k = Math.min(1, dt * 20);
      b.x += (clamp(p.x + p.fx * off, -HX + R, HX - R) - b.x) * k; b.y += (clamp(p.y + p.fy * off, -HZ + R, HZ - R) - b.y) * k; b.z = held ? 1.1 : R;
      return;
    }
    if (b.shot) {
      b.shot.t += dt;
      if (b.shot.human && b.shot.t < 1.6) b.ay = inp.y * curl(S);
      if (b.shot.t > 2.2) { b.shot = null; b.ay = 0; }
    }
    b.vy += (b.ay || 0) * dt;
    b.vz -= G * dt;
    const px = b.x; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (b.z < R) { b.z = R; if (b.vz < -2) { b.vz *= -.5; b.vx *= .88; b.vy *= .88; } else b.vz = 0; }
    if (b.z <= R + .01) { const v = hyp(b.vx, b.vy), k = v > .01 ? Math.max(0, v - (1.5 + v * .45) * dt) / v : 0; b.vx *= k; b.vy *= k; }
    if (S.f11) {
      if (S.phase !== 'play') { if (Math.abs(b.y) > HZ + 2) { b.y = Math.sign(b.y) * (HZ + 2); b.vy = 0; } }
      else if (Math.abs(b.y) > HZ + R && Math.abs(b.x) < HX + R) { const t = 1 - b.last.team; b.shot = null; b.ay = 0; emit(S, 'throw', { team: t }); startSet(S, 'throw', t, b.x, b.y); return; }
    } else if (Math.abs(b.y) > HZ - R) {
      const k = b.last && pk(S, b.last.team, 'pinball') ? 1.25 : .7;
      b.y = Math.sign(b.y) * (HZ - R); b.vy *= -k; if (k > 1) b.vx *= 1.15; b.ay = 0; emit(S, 'wall');
    }
    if (Math.abs(b.x) > HX - R && S.phase === 'play') {
      const s = Math.sign(b.x), w = S.gw[s > 0 ? 1 : 0], ay = Math.abs(b.y);
      if (ay < w - .1 && b.z < GH - .1) { if (Math.abs(b.x) > HX + .25) goal(S, s > 0 ? 0 : 1); return; }
      const post = (ay < w + .35 && b.z < GH + .3);
      if (post) { if (Math.abs(px) <= HX + .3) { b.x = s * (HX - R); b.vx *= -.7; b.shot = null; b.ay = 0; emit(S, 'post'); } }
      else if (Math.abs(b.x) > HX + R) { // sale por la línea de fondo
        const def = s > 0 ? 1 : 0; b.shot = null; b.ay = 0;
        if (b.last && b.last.team === def) startSet(S, 'corner', 1 - def, b.x, b.y); else startSet(S, 'gk', def, 0, 0);
      }
    } else if (S.phase === 'out') { if (Math.abs(b.x) > HX + 2.5) { b.x = Math.sign(b.x) * (HX + 2.5); b.vx = 0; }
    } else if (S.phase === 'goal') { // dentro de la red
      const s = Math.sign(b.x); if (Math.abs(b.x) > HX + 1.6) { b.x = s * (HX + 1.6); b.vx *= -.1; b.vy *= .3; }
    }
  }

  function contacts(S, dt) {
    const b = S.ball, ps = act(S);
    if (b.owner) {
      const o = b.owner;
      if (o.down > 0) { release(S, o); return; }
      for (const p of ps) {
        if (p.team === o.team || p.stun > 0 || p.down > 0 || p.frozen > 0) continue;
        if (hands(S, o)) continue; // con el balón en las manos no se le puede quitar
        const d = hyp(p.x - b.x, p.y - b.y), seg = pk(S, p.team, 'segada'), glue = Math.pow(.45, pk(S, o.team, 'iman'));
        const sk = p.team === 0 && S.human ? .8 : S.skill[p.team];
        let win = false;
        if (o.frozen > 0) win = d < 1.3 || hyp(p.x - o.x, p.y - o.y) < 1.3; // helado: basta con tocarlo, y nunca es falta
        else if (p.tack > 0 && !p.tried && d < (seg ? 1.9 : 1.25)) {
          p.tried = true; win = o.safe <= 0 && S.rnd() < (.55 + .4 * sk) * (glue < 1 ? glue + .2 : 1);
          if (!win && p.fx * o.fx + p.fy * o.fy > .3 && ((p.team === 0 && S.human) || S.rnd() < .9)) { foul(S, p, o); return; } // por detrás y sin balón: falta
        } else if (d < (p.gk ? 1.3 : .8) && o.safe <= 0) win = S.rnd() < (p.gk ? 5 : 1.2 + 2 * sk) * glue * dt;
        if (win) {
          o.stun = .5; o.charge = 0; if (seg) o.down = 1.3;
          b.last = o; b.passTo = -1; take(S, p); p.st.r++; emit(S, 'steal', { team: p.team }); return;
        }
      }
      return;
    }
    const v = hyp(b.vx, b.vy);
    for (const p of ps) {
      if (p.stun > 0 || p.down > 0 || p.frozen > 0 || (p === b.last && b.lastT < .35)) continue;
      const d = hyp(p.x - b.x, p.y - b.y), sh = b.shot, enemy = sh && sh.team !== p.team;
      if (hands(S, p)) {
        let r = .95 * (1 + .28 * pk(S, p.team, 'muro')) + (p.dive ? .35 : 0); if (sh && sh.fire) r *= .6;
        if (d > r || b.z > 2.5) continue;
        if (enemy) { p.st.par++; const sh = S.players[S.shooter]; if (sh && sh.team !== p.team && !S.onTarget) { S.onTarget = true; sh.st.tp++; } }
        if (enemy && v > 15 && (v > 23 || d > .8 || S.rnd() < .4)) { // despeja
          const s = Math.sign(b.y - p.y) || 1; b.vx = dirOf(p.team) * v * .25; b.vy = s * v * .4; b.vz = 4; b.shot = null; b.ay = 0;
          b.last = p; b.lastT = 0; b.passTo = -1; emit(S, 'save', { team: p.team });
          if (S.rnd() < .4) { b.vx = -dirOf(p.team) * 3; b.vy = s * 13; b.vz = 6; startSet(S, 'corner', 1 - p.team, b.x, s); } // la saca a córner
          return;
        }
        if (enemy) emit(S, 'save', { team: p.team });
        take(S, p); return;
      }
      if (sh && v > 11) { // un tiro no se controla: se bloquea
        if (!enemy || d > .7 || b.z > 1.8 || sh.hit.includes(p.i)) continue;
        sh.hit.push(p.i);
        if (sh.fire) { p.down = 1.5; emit(S, 'burn'); continue; }
        b.vx *= -.3; b.vy = b.vy * .3 + (S.rnd() - .5) * 8; b.vz = 3; b.shot = null; b.ay = 0; b.last = p; b.lastT = .2; emit(S, 'block'); return;
      }
      if (d < (b.passTo === p.i ? 1.15 : .85) && b.z < 1.5) { take(S, p); return; }
    }
  }

  // ---------- paso ----------
  const IDLE = { x: 0, y: 0 };
  function step(S, inp, dt) {
    use(S); inp = inp || IDLE; S.ev.length = 0; S.act = null; S.rush = S.human && !!inp.rush;
    if (S.view) inp = { ...inp, x: -inp.y * S.view, y: inp.x * S.view }; // cámara detrás del balón: el stick gira con ella
    S.stick = inp.y;
    const b = S.ball;
    // cámara lenta cuando tu tiro se acerca a la portería: es cuando se decide el efecto
    const near = S.phase === 'play' && b.shot && b.shot.human && b.vx > 4 && b.x > HX - 13 && b.x < HX;
    const slow = near ? .45 : S.phase === 'play' && S.human && pk(S, 0, 'bala') && S.players[S.ctrl].charge > 0 ? .4 : S.phase === 'goal' && S.phaseT > 1.9 ? .35 : 1;
    S.ts += (slow - S.ts) * Math.min(1, dt * 18);
    dt *= S.ts;
    const pressP = inp.pass && !S.prev.pass, pressS = inp.shoot && !S.prev.shoot, upS = !inp.shoot && S.prev.shoot;
    S.prev = { pass: inp.pass, shoot: inp.shoot };

    if (S.phase === 'end') return;
    if (S.phase === 'kick') { S.phaseT -= dt; if (S.phaseT <= 0) { S.phase = 'play'; emit(S, 'start'); } return; }
    if (S.phase === 'out') {
      S.phaseT -= dt; ballStep(S, dt, IDLE);
      for (const p of S.players) { p.vx *= .92; p.vy *= .92; p.x = clamp(p.x + p.vx * dt, -HX + .4, HX - .4); if (p.out <= 0) p.y = clamp(p.y + p.vy * dt, -HZ + .4, HZ - .4); if (p.tack > 0) p.tack -= dt; }
      if (S.phaseT <= 0) placeSet(S);
      return;
    }
    if (S.phase === 'set') { setStep(S, inp, dt, pressP); return; }
    if (S.view && !(b.shot && b.shot.set) && S.phase === 'play') S.view = 0;
    if (S.phase === 'goal') {
      S.phaseT -= dt; ballStep(S, dt, IDLE);
      for (const p of S.players) { p.vx *= .93; p.vy *= .93; p.x += p.vx * dt; p.y += p.vy * dt; }
      if (S.phaseT <= 0) {
        if (S.golden || S.clock <= 0 && S.score[0] !== S.score[1]) { S.phase = 'end'; emit(S, 'end'); return; }
        const t = 1 - S.kickTeam; kickoff(S);
        if (pk(S, t, 'hielo')) S.players.forEach(p => { if (p.team !== t && !(S.human && !p.team && (p.gk || p.i === S.ctrl))) p.frozen = 3; }); // a ti y a tu portero no: si no, solo podrías mirar
      }
      return;
    }

    S.run = !!inp.sprint && !S.tired; // acelerón: 2,5 s de energía (4 en el campo grande), 5 s en recargarse
    S.en = clamp(S.en + dt * (S.run ? -12 / HX : .2), 0, 1); S.tired = !!inp.sprint && (S.tired || S.en <= 0);
    S.clock -= dt; S.time += dt; if (b.owner) S.tm[b.owner.team].pos += dt;
    if (!S.half && S.clock <= S.dur / 2 && !b.shot && Math.abs(b.x) < HX * .6) { S.half = true; S.kickTeam = 1; kickoff(S); S.phaseT = 2; emit(S, 'half'); return; } // descanso
    if (S.clock <= 0 && !S.golden) {
      if (S.score[0] !== S.score[1]) { S.phase = 'end'; emit(S, 'end'); return; }
      S.golden = .001; emit(S, 'golden');
    }
    if (S.golden) { S.golden += dt; S.gw = S.gw.map(w => Math.min(w + dt * .07, 9)); } // gol de oro: las porterías crecen

    // qué jugador llevas
    if (S.human) {
      S.switchCd -= dt;
      const c = S.players[S.ctrl], mine = act(S).filter(p => p.team === 0 && !p.gk && p.frozen <= 0);
      const dd = p => hyp(p.x - b.x - b.vx * .25, p.y - b.y - b.vy * .25) - (p.x < b.x ? 1.5 : 0);
      if (b.owner && b.owner.team === 0) S.ctrl = b.owner.i;
      else if (!(b.passTo >= 0 && S.players[b.passTo].team === 0)) {
        const s = mine.slice().sort((p, q) => dd(p) - dd(q));
        if (pressP && b.owner !== c) { S.ctrl = ((s[0] === c ? s[1] : s[0]) || c).i; S.switchCd = 1.2; }
        else if ((c.out > 0 || c.gk && !(b.shot && b.shot.human)) && s[0] || S.switchCd <= 0 && s[0] && s[0] !== c && dd(c) - dd(s[0]) > 4 && !(b.shot && b.shot.human)) { S.ctrl = s[0].i; S.switchCd = .7; }
      }
    }

    const rank = [{}, {}];
    for (const t of [0, 1]) act(S).filter(p => p.team === t && !p.gk && p.stun <= 0 && p.down <= 0 && p.frozen <= 0 && !(S.human && t === 0 && p.i === S.ctrl && b.owner))
      .sort((p, q) => hyp(p.x - b.x, p.y - b.y) - hyp(q.x - b.x, q.y - b.y)).forEach((p, i) => rank[t][p.i] = i);

    for (const p of S.players) {
      if (p.out > 0) { p.out -= dt; if (p.out <= 0) { p.y = -HZ + 1; emit(S, 'back'); } continue; }
      for (const k of ['stun', 'down', 'frozen', 'boost', 'safe', 'kickT']) if (p[k] > 0) p[k] -= dt;
      let v;
      const free = p.stun <= 0 && p.down <= 0 && p.frozen <= 0;
      if (p.tack > 0) {
        p.tack -= dt; p.vx = p.fx * 11.5; p.vy = p.fy * 11.5; if (p.tack <= 0) p.stun = .3;
      } else {
        if (!free) v = [0, 0];
        else if (p.gk && !(S.human && p.i === S.ctrl && b.owner === p)) v = gkAI(S, p, dt);
        else if (S.human && p.i === S.ctrl) v = human(S, p, inp, dt, pressP && b.owner === p, pressS, upS);
        else v = fieldAI(S, p, dt, rank[p.team][p.i]);
        if (p.tack <= 0) {
          const ax = v[0] - p.vx, ay = v[1] - p.vy, a = hyp(ax, ay), m = 42 * dt, k = a > m ? m / a : 1;
          p.vx += ax * k; p.vy += ay * k;
        }
      }
      const s = hyp(p.vx, p.vy);
      if (p.gk && b.owner !== p) { const l = hyp(b.x - p.x, b.y - p.y) || 1; p.fx = (b.x - p.x) / l; p.fy = (b.y - p.y) / l; }
      else if (s > .6 && p.tack <= 0) {
        const k = Math.min(1, dt * 14); let fx = p.fx + (p.vx / s - p.fx) * k, fy = p.fy + (p.vy / s - p.fy) * k; const l = hyp(fx, fy);
        if (l < .1) { fx = p.vx / s; fy = p.vy / s; p.fx = fx; p.fy = fy; } else { p.fx = fx / l; p.fy = fy / l; }
      }
      p.x = clamp(p.x + p.vx * dt, -HX + .4, HX - .4); p.y = clamp(p.y + p.vy * dt, -HZ + .4, HZ - .4);
    }
    const ps = act(S);
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const p = ps[i], q = ps[j], dx = q.x - p.x, dy = q.y - p.y, d = hyp(dx, dy);
      if (d < .9 && d > .001 && p.down <= 0 && q.down <= 0) { const k = (.9 - d) / d / 2; p.x -= dx * k; p.y -= dy * k; q.x += dx * k; q.y += dy * k; }
    }
    ballStep(S, dt, inp);
    if (S.phase === 'play') contacts(S, dt);
  }

  // Tres trucos al azar que aún se puedan acumular.
  function offer(have, rnd = Math.random, f11) {
    const ids = Object.keys(PERKS).filter(id => !(f11 && id === 'pinball') && (have[id] || 0) < PERKS[id].max);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    return ids.slice(0, 3);
  }
  function star(S) { // estrella del partido
    const w = S.score[0] > S.score[1] ? 0 : 1, v = p => p.st.g * 3 + p.st.a * 2 + p.st.r * .4 + p.st.par * .8 + p.st.pk * .07 + p.st.tp * .3 - p.st.f * .3 + (p.team === w ? 1 : 0);
    return S.players.reduce((a, b) => v(b) > v(a) ? b : a);
  }
  function summary(S) { // totales por equipo
    const pos = S.tm[0].pos + S.tm[1].pos || 1;
    return [0, 1].map(t => { const o = { pos: Math.round(S.tm[0].pos / pos * 100), cor: S.tm[t].cor }; if (t) o.pos = 100 - o.pos; for (const p of S.players) if (p.team === t) for (const k in p.st) o[k] = (o[k] || 0) + p.st[k]; return o; });
  }
  const points = (a, b) => a <= b ? 0 : a - b >= 3 ? 12 : a - b === 2 ? 10 : 8;

  return { create, step, pick, path, star, summary, PERKS, CUP, offer, points, shotAim, GH, GW, R };
})();
if (typeof module !== 'undefined') module.exports = Sim;
