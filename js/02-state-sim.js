  // ==================== STATE ====================
  let state = null;
  let nextId = 1;
  let started = false;
  let speed = 1;
  let timeAcc = 0;
  let globalT = 0;
  let incidentTimer = 50;
  let visitorTimer = 34;
  let saveTimer = 0;
  let questCollapsed = false;
  let powerOnline = true;
  let pendingOfflineReport = null;
  let loadedFromSave = false;
  const OFFLINE_MAX_SEC = 8 * 3600;
  const OFFLINE_MIN_SEC = 60;

  // UI Interaction
  let buildType = null;
  let selectedRoomId = null;
  let selectedDwellerId = null;
  let draggingDwellerId = null;
  let gearTargetDwellerId = null;
  let pointerX = 0, pointerY = 0;
  let hoverCell = null;
  let dragStartPos = { x: 0, y: 0 };

  // VFX
  let floaters = [];
  let particles = [];
  let tracers = []; // bullet laser lines
  let dust = [];
  let cameraShake = 0;
  const cam = { x: 0, y: 0, zoom: 1, minZ: 0.55, maxZ: 2.5 };

  function clampCam() {
    const maxPanX = Math.max(layout.canvasW * 0.65, layout.cellW * COLS * 0.65);
    const maxR = (typeof state !== 'undefined' && state.rooms && state.rooms.length) ? Math.max(ROWS - 1, ...state.rooms.map(r => r.row)) : ROWS - 1;
    const maxPanY = Math.max(layout.canvasH * 0.55, layout.cellH * (maxR + 1.5) * 0.85);
    cam.x = clamp(cam.x, -maxPanX, maxPanX);
    cam.y = clamp(cam.y, -maxPanY, maxPanY);
  }

  function setZoom(nextZ, anchorSX = layout.canvasW * 0.5, anchorSY = layout.canvasH * 0.5) {
    const prevZ = cam.zoom;
    const z = clamp(nextZ, cam.minZ, cam.maxZ);
    if (Math.abs(z - prevZ) < 0.0001) return;
    // Keep world point under (anchorSX, anchorSY) stationary
    const wx = (anchorSX - layout.canvasW * 0.5) / prevZ + layout.canvasW * 0.5 + cam.x;
    const wy = (anchorSY - layout.canvasH * 0.5) / prevZ + layout.canvasH * 0.5 + cam.y;
    cam.zoom = z;
    cam.x = wx - layout.canvasW * 0.5 - (anchorSX - layout.canvasW * 0.5) / z;
    cam.y = wy - layout.canvasH * 0.5 - (anchorSY - layout.canvasH * 0.5) / z;
    clampCam();
    const el = document.getElementById('zoomPct');
    if (el) el.textContent = Math.round(cam.zoom * 100) + '%';
  }

  function resetCamera() {
    cam.x = 0; cam.y = 0; cam.zoom = 1;
    const el = document.getElementById('zoomPct');
    if (el) el.textContent = '100%';
  }

  function screenToWorld(sx, sy) {
    return {
      x: (sx - layout.canvasW * 0.5) / cam.zoom + layout.canvasW * 0.5 + cam.x,
      y: (sy - layout.canvasH * 0.5) / cam.zoom + layout.canvasH * 0.5 + cam.y
    };
  }
  let doorOpenAnim = 0; // 0 closed -> 1 open
  let mergeShockwaves = []; // { x, y, r, maxR, life }

  let layout = { x0:0, y0:0, cellW:110, cellH:76, groundY:110, canvasW:800, canvasH:600 };

  // ==================== HELPERS ====================
  const rand = (a, b) => a + Math.random() * (b - a);
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const getWeapon = id => WEAPONS.find(w => w.id === id) || WEAPONS[0];
  const getOutfit = id => OUTFITS.find(o => o.id === id) || OUTFITS[0];
  const getPet = id => PETS.find(p => p.id === id) || PETS[0];
  const getOther = id => OTHERS.find(x => x.id === id) || OTHERS[0];

  function toast(msg, kind = '') {
    const box = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.25s'; }, 2400);
    setTimeout(() => el.remove(), 2700);
  }

  function getCombatStats(d) {
    const w = getWeapon(d.weapon);
    const o = getOutfit(d.outfit);
    const pt = getPet(d.pet);
    const ot = getOther(d.other);
    const atkType = w.atkType || '物理';
    const atkStat = atkType === '能量' ? effStat(d, 'I') : effStat(d, 'S');
    const atk = Math.round((w.dmg || 3) + (pt.dmg || 0) + (ot.dmg || 0) + atkStat * 1.2 + (d.level - 1));
    const pdef = Math.round(effStat(d, 'E') * 2 + (d.level - 1) * 1.5 + (o.pdef || 0));
    const mdef = Math.round(effStat(d, 'I') * 2 + (d.level - 1) * 1.5 + (o.mdef || 0));
    const critRate = Math.min(75, Math.round(5 + effStat(d, 'L') * 3 + (w.crit || 0)));
    const critDmg = Math.round(150 + effStat(d, 'A') * 5 + effStat(d, 'L') * 3 + (w.cdmg || 0));
    return { atk, atkType, pdef, mdef, critRate, critDmg };
  }

  function getTypeCounterMult(atkType, incidentType) {
    if (incidentType === 'raider') {
      if (atkType === '量子') return 1.35;
      if (atkType === '能量') return 1.25;
      return 1.0;
    }
    if (incidentType === 'roach') {
      if (atkType === '量子') return 1.25;
      if (atkType === '物理') return 1.2;
      return 1.05;
    }
    // fire
    if (atkType === '量子') return 1.3;
    if (atkType === '能量') return 1.15;
    return 0.9;
  }

  const WASTELAND_OUTPOSTS = [
    { id: 'shop',   name: '废弃便利店',   dist: 0.8, icon: '🏪', loot: '瓶盖与基础物资' },
    { id: 'gas',    name: '红火箭加油站', dist: 1.8, icon: '⛽', loot: '宠物与补给线索' },
    { id: 'relay',  name: '核能中继站',   dist: 3.2, icon: '📡', loot: '稀有能量武器' },
    { id: 'armory', name: '旧城军火库',   dist: 5.0, icon: '🪖', loot: '传说级装备掉落' }
  ];

  function checkUnlockOutposts(distKm, notify = true) {
    if (!state.unlockedOutposts) state.unlockedOutposts = [];
    const newly = [];
    for (const op of WASTELAND_OUTPOSTS) {
      if (distKm >= op.dist && !state.unlockedOutposts.includes(op.id)) {
        state.unlockedOutposts.push(op.id);
        newly.push(op);
      }
    }
    if (notify && newly.length) {
      newly.forEach(op => toast(`🗺 区域地图已解锁新据点：${op.icon} ${op.name}（${op.dist}km）`, 'warn'));
    }
    return newly;
  }

  function downDweller(d, reason) {
    if (!d || d.downed) return;
    d.downed = true;
    d.hp = 0;
    d.downedTimer = 0;
    d.happy = Math.max(12, d.happy - 12);
    d.say = '需要急救…';
    d.sayTimer = 4;
    if (d.x) addFloater(d.x, d.y - 30, '🚑 昏迷!', '#f87171');
    toast(`🚑 ${d.name} 因${reason}陷入昏迷！使用治疗针可立即救起`, 'danger');
  }

    function effStat(d, key) {
    const outfit = getOutfit(d.outfit);
    return Math.min(10, (d.special[key] || 1) + (outfit.bonus[key] || 0));
  }

  function makeDweller(opts = {}) {
    const gender = opts.gender || (Math.random() < 0.5 ? 'M' : 'F');
    const name = opts.name || pick(gender === 'M' ? MALE_NAMES : FEMALE_NAMES);
    const special = opts.special || {
      S: randInt(1, 5), P: randInt(1, 5), E: randInt(1, 5),
      C: randInt(1, 5), I: randInt(1, 5), A: randInt(1, 5), L: randInt(1, 5)
    };
    return {
      id: nextId++, name, gender,
      level: opts.level || 1, xp: 0,
      hp: 100, maxHp: 100, rad: 0,
      happy: randInt(74, 94),
      hair: pick(HAIR_COLORS),
      skin: pick(SKIN_COLORS),
      special,
      weapon: opts.weapon || 'fist',
      outfit: opts.outfit || 'vault',
      pet: opts.pet || 'none',
      other: opts.other || 'none',
      roomId: opts.roomId || null,
      status: opts.status || 'vault',
      x: 0, y: 0, targetX: 0,
      walkPhase: Math.random() * 6,
      moodTick: Math.random() * 4,
      say: '', sayTimer: 0,
      trainProg: 0,
      downed: false, downedTimer: 0,
      waste: null,
      legend: !!opts.legend
    };
  }

  function makeQuests() {
    const pool = [
      { id:'collect', text:'收集任意房间资源', target:4, prog:0, rewardCaps:120, rewardBox:1 },
      { id:'build',   text:'建造或合并任意房间', target:2, prog:0, rewardCaps:150, rewardBox:1 },
      { id:'upgrade', text:'升级任意房间至更高', target:1, prog:0, rewardCaps:140, rewardBox:0 },
      { id:'rush',    text:'完成极速生产挑战', target:1, prog:0, rewardCaps:110, rewardBox:1 },
      { id:'waste',   text:'派遣居民探索废土', target:1, prog:0, rewardCaps:100, rewardBox:0 },
      { id:'pop',     text:'避难所居民达到目标', target:8, prog:0, rewardCaps:200, rewardBox:1 }
    ];
    return [
      { ...pool[0], done:false },
      { ...pool[1], done:false },
      { ...pool[3], done:false }
    ];
  }

  function progressQuest(kind, amount = 1) {
    if (!state || !state.quests) return;
    for (const q of state.quests) {
      if (q.done) continue;
      if (q.id === kind) {
        if (kind === 'pop') q.prog = state.dwellers.filter(d => d.status !== 'door').length;
        else q.prog += amount;
        if (q.prog >= q.target) {
          q.prog = q.target;
          q.done = true;
          toast(`🏆 目标完成：${q.text}！（点击左上角领奖）`, 'warn');
          sfx.upgrade();
        }
      }
    }
    renderQuests();
  }

  function claimQuest(idx) {
    const q = state.quests[idx];
    if (!q || !q.done) return;
    state.caps += q.rewardCaps;
    if (q.rewardBox) state.lunchboxes += q.rewardBox;
    sfx.boxOpen();
    toast(`💰 获得 ${q.rewardCaps} 瓶盖${q.rewardBox ? ` + ${q.rewardBox} 个午餐盒！` : ''}`, 'warn');

    // Roll replacement quest
    const templates = [
      { id:'collect', text:'收集 6 次房间资源', target:6, prog:0, rewardCaps:150, rewardBox:0 },
      { id:'rush',    text:'成功极速生产 2 次', target:2, prog:0, rewardCaps:160, rewardBox:1 },
      { id:'build',   text:'扩建 1 间新房间', target:1, prog:0, rewardCaps:120, rewardBox:0 },
      { id:'upgrade', text:'升级 1 间房间', target:1, prog:0, rewardCaps:180, rewardBox:1 },
      { id:'waste',   text:'派遣 1 人探索废土', target:1, prog:0, rewardCaps:140, rewardBox:0 },
      { id:'pop',     text:`居民达到 ${Math.min(24, state.dwellers.filter(d=>d.status!=='door').length + 2)} 人`, target:Math.min(24, state.dwellers.filter(d=>d.status!=='door').length + 2), prog:state.dwellers.filter(d=>d.status!=='door').length, rewardCaps:220, rewardBox:1 }
    ];
    const next = { ...pick(templates), done:false };
    state.quests[idx] = next;
    renderQuests();
    updateUI();
    saveGame();
  }

  function createInitialState() {
    nextId = 1;
    const rooms = [
      { id:nextId++, type:'door',     row:0, col:0, width:1, level:1, progress:0, ready:false, incident:null, rushRisk:16, rushCool:0 },
      { id:nextId++, type:'elevator', row:0, col:1, width:1, level:1, progress:0, ready:false, incident:null, rushRisk:0, rushCool:0 },
      { id:nextId++, type:'elevator', row:1, col:1, width:1, level:1, progress:0, ready:false, incident:null, rushRisk:0, rushCool:0 },
      { id:nextId++, type:'power',    row:1, col:2, width:2, level:1, progress:5, ready:false, incident:null, rushRisk:18, rushCool:0 },
      { id:nextId++, type:'water',    row:1, col:4, width:1, level:1, progress:4, ready:false, incident:null, rushRisk:20, rushCool:0 },
      { id:nextId++, type:'diner',    row:1, col:5, width:1, level:1, progress:6, ready:false, incident:null, rushRisk:20, rushCool:0 },
      { id:nextId++, type:'elevator', row:2, col:1, width:1, level:1, progress:0, ready:false, incident:null, rushRisk:0, rushCool:0 },
      { id:nextId++, type:'quarters', row:2, col:2, width:2, level:1, progress:0, ready:false, incident:null, rushRisk:0, rushCool:0 },
      { id:nextId++, type:'medbay',   row:2, col:4, width:1, level:1, progress:7, ready:false, incident:null, rushRisk:22, rushCool:0 },
      { id:nextId++, type:'radio',    row:2, col:5, width:1, level:1, progress:0, ready:false, incident:null, rushRisk:0, rushCool:0 }
    ];
    const powerR = rooms.find(r => r.type === 'power');
    const waterR = rooms.find(r => r.type === 'water');
    const dinerR = rooms.find(r => r.type === 'diner');
    const qR = rooms.find(r => r.type === 'quarters');

    const dwellers = [
      makeDweller({ name:'林默', gender:'M', roomId:powerR.id, weapon:'pistol', outfit:'eng', pet:'dog', special:{ S:5,P:2,E:3,C:2,I:2,A:2,L:3 } }),
      makeDweller({ name:'赵凯', gender:'M', roomId:powerR.id, weapon:'fist', outfit:'vault', special:{ S:4,P:2,E:4,C:1,I:2,A:2,L:2 } }),
      makeDweller({ name:'苏晴', gender:'F', roomId:waterR.id, weapon:'pistol', outfit:'lab', special:{ S:2,P:5,E:2,C:3,I:3,A:2,L:2 } }),
      makeDweller({ name:'顾瑶', gender:'F', roomId:dinerR.id, weapon:'fist', outfit:'chef', special:{ S:2,P:3,E:2,C:2,I:2,A:5,L:3 } }),
      makeDweller({ name:'陆远', gender:'M', roomId:qR.id, weapon:'fist', outfit:'vault', special:{ S:2,P:2,E:3,C:5,I:3,A:2,L:3 } }),
      makeDweller({ name:'白露', gender:'F', roomId:qR.id, weapon:'fist', outfit:'vault', special:{ S:2,P:2,E:2,C:5,I:3,A:3,L:2 } }),
      makeDweller({ name:'周铭', gender:'M', status:'door', roomId:null, weapon:'shotgun', special:{ S:4,P:4,E:4,C:2,I:3,A:3,L:3 } })
    ];

    state = {
      power: 88, food: 78, water: 78, caps: 480, stim: 4, radaway: 3,
      lunchboxes: 1,
      invWeapons: ['pistol'],
      invOutfits: ['eng'],
      invPets: ['cat', 'parrot'],
      invOthers: ['coin', 'watch'],
      unlockedOutposts: [],
      quests: makeQuests(),
      rooms, dwellers, nextId,
      day: 1, dayTime: 0, elevatorY: 1,
      raidersActive: false
    };
    computeCaps();
    powerOnline = state.power > 0.5;
    loadedFromSave = false;
    pendingOfflineReport = null;
  }

  function saveGame() {
    try {
      state.nextId = nextId;
      state.lastSaveTime = Date.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function loadGame() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (data && Array.isArray(data.rooms) && Array.isArray(data.dwellers)) {
        state = data;
        state.lunchboxes = state.lunchboxes ?? 1;
        state.invWeapons = state.invWeapons || [];
        state.invOutfits = state.invOutfits || [];
        state.invPets = state.invPets || ['dog', 'cat'];
        state.invOthers = state.invOthers || ['coin', 'watch'];
        state.unlockedOutposts = state.unlockedOutposts || [];
        state.quests = state.quests || makeQuests();
        if (typeof state.radaway !== 'number') state.radaway = 3;
        nextId = data.nextId || (Math.max(10, ...data.rooms.map(r => r.id), ...data.dwellers.map(d => d.id)) + 1);
        computeCaps();
        powerOnline = state.power > 0.5;
        loadedFromSave = true;
        return true;
      }
    } catch (e) {}
    return false;
  }

  function isPowerOnline() {
    if (!state) return false;
    if (powerOnline && state.power <= 0.5) powerOnline = false;
    else if (!powerOnline && state.power >= 5) powerOnline = true;
    return powerOnline;
  }

  function runOfflineProgressIfNeeded() {
    if (!loadedFromSave || !state || !state.lastSaveTime) return null;
    const rawElapsed = (Date.now() - state.lastSaveTime) / 1000;
    if (!Number.isFinite(rawElapsed) || rawElapsed < OFFLINE_MIN_SEC) return null;
    const elapsed = Math.min(OFFLINE_MAX_SEC, rawElapsed);
    const maxR = getMaxResources();
    const gains = { power: 0, food: 0, water: 0, stim: 0, radaway: 0, caps: 0 };
    const wasteSummary = { distanceKm: 0, events: 0, caps: 0, returned: [], gearDrops: [] };

    // 1. Safe offline resource production (no negative raids, starvation, or HP loss)
    for (const r of state.rooms) {
      const cfg = ROOM_TYPES[r.type];
      if (!cfg || !cfg.produces) continue;
      const rate = getRoomRate(r);
      if (rate <= 0) continue;
      const yieldPerCycle = getRoomYield(r);
      const totalProgress = (r.progress || 0) + rate * elapsed;
      const cycles = Math.floor(totalProgress / cfg.baseTime);
      r.progress = Math.min(cfg.baseTime, totalProgress - cycles * cfg.baseTime);
      if (cycles <= 0) {
        if (r.progress >= cfg.baseTime) r.ready = true;
        continue;
      }
      const produced = cycles * yieldPerCycle;
      if (cfg.produces === 'power') {
        const prev = state.power;
        state.power = Math.min(maxR.power, state.power + produced);
        gains.power += Math.round(state.power - prev);
      } else if (cfg.produces === 'food') {
        const prev = state.food;
        state.food = Math.min(maxR.food, state.food + produced);
        gains.food += Math.round(state.food - prev);
      } else if (cfg.produces === 'water') {
        const prev = state.water;
        state.water = Math.min(maxR.water, state.water + produced);
        gains.water += Math.round(state.water - prev);
      } else if (cfg.produces === 'stim') {
        const prev = state.stim;
        state.stim = Math.min(maxR.stim, state.stim + produced);
        gains.stim += Math.round(state.stim - prev);
      } else if (cfg.produces === 'radaway') {
        const prev = state.radaway || 0;
        state.radaway = Math.min(maxR.radaway, prev + produced);
        gains.radaway += Math.round(state.radaway - prev);
      }
      // Keep one batch ready only if cap wasn't filled and progress reached completion
      if (r.progress >= cfg.baseTime) r.ready = true;
    }

    // 2. Safe wasteland progression (finish returning explorers + advance active explorers)
    for (const d of state.dwellers) {
      if (d.status !== 'wasteland' || !d.waste) continue;
      if (d.waste.returning) {
        d.waste.returnTime -= elapsed;
        if (d.waste.returnTime <= 0) {
          const c = d.waste.caps || 0;
          const st = d.waste.stim || 0;
          const ra = d.waste.radaway || 0;
          state.caps += c;
          gains.caps += c;
          const prevSt = state.stim;
          state.stim = Math.min(maxR.stim, state.stim + st);
          gains.stim += Math.round(state.stim - prevSt);
          const prevRa = state.radaway || 0;
          state.radaway = Math.min(maxR.radaway, prevRa + ra);
          gains.radaway += Math.round(state.radaway - prevRa);
          d.status = 'vault';
          const home = state.rooms.find(r => r.type === 'quarters') || state.rooms.find(r => r.type === 'power');
          d.roomId = home ? home.id : null;
          d.waste = null;
          wasteSummary.returned.push(d.name);
        }
        continue;
      }

      const prevDist = d.waste.dist || 0;
      const distGain = elapsed * (0.04 + effStat(d, 'A') * 0.004);
      d.waste.time = (d.waste.time || 0) + elapsed;
      d.waste.dist = prevDist + distGain;
      wasteSummary.distanceKm += distGain;
      checkUnlockOutposts(d.waste.dist, false);
      d.waste.gear = d.waste.gear || [];
      d.waste.logs = d.waste.logs || [];

      // Cap simulated offline events so huge offline spans stay balanced and snappy
      const eventCount = Math.min(24, Math.floor(elapsed / 120));
      if (eventCount > 0) {
        for (let i = 0; i < eventCount; i++) {
          const ev = pick(WASTE_EVENTS);
          const evDist = prevDist + distGain * ((i + 1) / eventCount);
          const c = randInt(ev.caps[0], ev.caps[1]) + Math.round(evDist * 4);
          d.waste.caps = (d.waste.caps || 0) + c;
          wasteSummary.caps += c;
          if (ev.stim) d.waste.stim = (d.waste.stim || 0) + ev.stim;
          let gotRad = 0;
          if (Math.random() < 0.28) { gotRad = 1; d.waste.radaway = (d.waste.radaway || 0) + 1; }
          let dropTxt = '';
          if (ev.gearChance && Math.random() < ev.gearChance) {
            const rRoll = Math.random();
            if (evDist >= 1.5 && rRoll < 0.22) {
              const pt = pick(PETS.filter(x => x.id !== 'none'));
              if (!state.invPets) state.invPets = [];
              state.invPets.push(pt.id);
              d.waste.gear.push(pt.icon + pt.name);
              wasteSummary.gearDrops.push(pt.icon + pt.name);
              dropTxt = ` +${pt.name}`;
            } else if (rRoll < 0.50) {
              const w = pick(WEAPONS.filter(x => x.id !== 'fist' && x.id !== 'ellen_shears' && x.id !== 'seele_scythe'));
              state.invWeapons.push(w.id);
              d.waste.gear.push(w.icon + w.name);
              wasteSummary.gearDrops.push(w.icon + w.name);
              dropTxt = ` +${w.name}`;
            } else if (rRoll < 0.80) {
              const o = pick(OUTFITS.slice(1));
              state.invOutfits.push(o.id);
              d.waste.gear.push(o.icon + o.name);
              wasteSummary.gearDrops.push(o.icon + o.name);
              dropTxt = ` +${o.name}`;
            } else {
              const ot = pick(OTHERS.filter(x => x.id !== 'none'));
              if (!state.invOthers) state.invOthers = [];
              state.invOthers.push(ot.id);
              d.waste.gear.push(ot.icon + ot.name);
              wasteSummary.gearDrops.push(ot.icon + ot.name);
              dropTxt = ` +${ot.name}`;
            }
          }
          d.waste.logs.unshift(`[离线 ${evDist.toFixed(1)}km] ${ev.txt} (+${c}💰${ev.stim ? ` +${ev.stim}💉` : ''}${gotRad ? ' +1☢' : ''}${dropTxt})`);
          if (d.waste.logs.length > 30) d.waste.logs.pop();
          wasteSummary.events++;
        }
      }
      d.waste.eventTimer = rand(4.5, 7.5);
    }

    powerOnline = state.power > 0.5;
    if (typeof ensureCodex === 'function') ensureCodex();
    // Advance timestamp immediately so refreshing again won't double-claim
    state.lastSaveTime = Date.now();
    saveGame();

    const hasAnyGain = gains.power > 0 || gains.food > 0 || gains.water > 0 || gains.stim > 0 || gains.radaway > 0 || gains.caps > 0 || wasteSummary.events > 0 || wasteSummary.returned.length > 0 || wasteSummary.distanceKm > 0.05;
    if (!hasAnyGain) return null;

    pendingOfflineReport = {
      elapsedSec: Math.round(elapsed),
      capped: rawElapsed > OFFLINE_MAX_SEC,
      gains,
      wasteSummary
    };
    return pendingOfflineReport;
  }

  window.addEventListener('pagehide', () => { if (state && started) saveGame(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && state && started) saveGame();
  });

  // ==================== DERIVED ====================
  function getMaxResources() {
    let power = 60, food = 50, water = 50, pop = 4, stim = 6, radaway = 6;
    for (const r of state.rooms) {
      const cfg = ROOM_TYPES[r.type];
      if (!cfg) continue;
      if (r.type === 'power')    power += 60 * r.width * (1 + 0.28 * (r.level - 1));
      if (r.type === 'diner')    food  += 50 * r.width * (1 + 0.28 * (r.level - 1));
      if (r.type === 'water')    water += 50 * r.width * (1 + 0.28 * (r.level - 1));
      if (r.type === 'quarters') pop   += cfg.popBonus * r.width * (r.level === 1 ? 1 : r.level === 2 ? 1.5 : 2);
      if (r.type === 'medbay')   stim  += 4 * r.width;
      if (r.type === 'science')  radaway += 4 * r.width;
      if (r.type === 'storage') {
        power += cfg.capBonus * r.width;
        food  += cfg.capBonus * r.width;
        water += cfg.capBonus * r.width;
      }
    }
    return { power:Math.round(power), food:Math.round(food), water:Math.round(water), pop:Math.round(pop), stim:Math.round(stim), radaway:Math.round(radaway) };
  }

  function computeCaps() {
    const m = getMaxResources();
    state.power = clamp(state.power, 0, m.power);
    state.food  = clamp(state.food,  0, m.food);
    state.water = clamp(state.water, 0, m.water);
    state.stim  = clamp(state.stim,  0, m.stim);
    state.radaway = clamp(state.radaway || 0, 0, m.radaway);
    return m;
  }

  const getRoomById = id => state.rooms.find(r => r.id === id) || null;
  const getRoomAt = (row, col) => state.rooms.find(r => r.row === row && col >= r.col && col < r.col + r.width) || null;
  const getDwellersInRoom = roomId => state.dwellers.filter(d => d.status === 'vault' && d.roomId === roomId);
  const getRoomMaxWorkers = room => (room.type === 'elevator' || room.type === 'door') ? 0 : room.width * 2;

  function getRoomYield(room) {
    const cfg = ROOM_TYPES[room.type];
    if (!cfg || !cfg.baseYield) return 0;
    const workers = getDwellersInRoom(room.id);
    const statSum = workers.reduce((s, d) => s + effStat(d, cfg.stat), 0);
    const widthMult = 1 + (room.width - 1) * 0.9;
    const lvlMult = 1 + (room.level - 1) * 0.55;
    if (room.type === 'medbay') return Math.max(1, Math.round(room.width * (room.level >= 2 ? 2 : 1)));
    if (room.type === 'science') return Math.max(1, Math.round(room.width * (room.level >= 2 ? 2 : 1)));
    return Math.round(cfg.baseYield * widthMult * lvlMult * (1 + statSum * 0.045));
  }

  function getRoomRate(room) {
    const cfg = ROOM_TYPES[room.type];
    if (!cfg || !cfg.baseTime) return 0;
    const workers = getDwellersInRoom(room.id).filter(w => !w.downed);
    if (!workers.length) return 0;
    const statSum = workers.reduce((s, d) => s + effStat(d, cfg.stat), 0);
    const petBonus = workers.reduce((s, d) => s + (getPet(d.pet).prod || 0) + (getOther(d.other).prod || 0), 0);
    return (0.55 + statSum * 0.14 + (room.level - 1) * 0.2) * (1 + petBonus);
  }

  function getNetResourceRates() {
    const activePop = state.dwellers.filter(d => d.status === 'vault').length;
    const hasPower = isPowerOnline();
    const drainPower = state.rooms.reduce((s, r) => s + (ROOM_TYPES[r.type].powerUse || 0) * r.width, 0) * 0.34;
    const drainFood = activePop * 0.22;
    const drainWater = activePop * 0.22;
    let prodPower = 0, prodFood = 0, prodWater = 0;
    for (const r of state.rooms) {
      const cfg = ROOM_TYPES[r.type];
      if (!cfg || !cfg.produces || !cfg.baseTime || r.incident) continue;
      if (!hasPower && r.type !== 'power') continue;
      const rate = getRoomRate(r);
      if (rate <= 0) continue;
      const perSec = (getRoomYield(r) * rate) / cfg.baseTime;
      if (cfg.produces === 'power') prodPower += perSec;
      else if (cfg.produces === 'food') prodFood += perSec;
      else if (cfg.produces === 'water') prodWater += perSec;
    }
    return {
      power: prodPower - drainPower,
      food: prodFood - drainFood,
      water: prodWater - drainWater
    };
  }

  function getBuildCost(typeId) {
    const cfg = ROOM_TYPES[typeId];
    if (!cfg) return 9999;
    const count = state.rooms.filter(r => r.type === typeId).length;
    return Math.round(cfg.cost * (1 + Math.max(0, count - 1) * 0.2));
  }

  function canBuildAt(row, col, typeId) {
    if (row < 1 || row > ROWS || col < 0 || col >= COLS) return false;
    if (getRoomAt(row, col)) return false;
    const left = getRoomAt(row, col - 1), right = getRoomAt(row, col + 1);
    const up = getRoomAt(row - 1, col), down = getRoomAt(row + 1, col);
    if (typeId === 'elevator') return (up && up.type === 'elevator') || (down && down.type === 'elevator') || !!left || !!right;
    return !!left || !!right || (up && up.type === 'elevator') || (down && down.type === 'elevator');
  }

  function roomCenterWorld(room) {
    return {
      x: layout.x0 + (room.col + room.width * 0.5) * layout.cellW,
      y: room.row === 0 ? layout.groundY - layout.cellH * 0.42 : layout.groundY + (room.row - 0.5) * layout.cellH
    };
  }

  function mergeAdjacentRooms(row) {
    let changed = true;
    while (changed) {
      changed = false;
      const rowRooms = state.rooms.filter(r => r.row === row).sort((a, b) => a.col - b.col);
      for (let i = 0; i < rowRooms.length - 1; i++) {
        const a = rowRooms[i], b = rowRooms[i + 1];
        if (a.type === b.type && a.type !== 'elevator' && a.type !== 'door' &&
            a.col + a.width === b.col && a.width + b.width <= 3) {
          a.width += b.width;
          a.level = Math.max(a.level, b.level);
          a.ready = a.ready || b.ready;
          a.progress = Math.max(a.progress, b.progress);
          for (const d of state.dwellers) if (d.roomId === b.id) d.roomId = a.id;
          state.rooms = state.rooms.filter(r => r.id !== b.id);
          if (selectedRoomId === b.id) selectedRoomId = a.id;
          const c = roomCenterWorld(a);
          mergeShockwaves.push({ x:c.x, y:c.y, r:12, maxR:a.width * layout.cellW * 0.65, life:0 });
          addBurst(c.x, c.y, '#facc15', 22);
          toast(`✨ ${ROOM_TYPES[a.type].name}已合并为 ${a.width} 格超级房间！`, 'warn');
          cameraShake = 5;
          changed = true;
          break;
        }
      }
    }
  }

  // ==================== VFX ====================
  function addFloater(x, y, text, color = '#facc15') {
    floaters.push({ x, y, text, color, life: 0, maxLife: 1.25 });
  }
  function addBurst(x, y, color = '#4ade80', n = 12) {
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2, spd = rand(35, 130);
      particles.push({ x, y, vx:Math.cos(ang)*spd, vy:Math.sin(ang)*spd - 25, color, life:0, maxLife:rand(0.32,0.75), size:rand(2.5,5) });
    }
  }
  function addTracer(x1, y1, x2, y2, color = '#fde047') {
    tracers.push({ x1, y1, x2, y2, color, life: 0, maxLife: 0.14 });
  }

  // ==================== ACTIONS ====================
  function collectRoom(room) {
    if (!room || !room.ready) return false;
    const cfg = ROOM_TYPES[room.type];
    const amt = getRoomYield(room);
    const maxR = computeCaps();
    const c = roomCenterWorld(room);
    if (cfg.produces === 'power') { state.power = Math.min(maxR.power, state.power + amt); addFloater(c.x, c.y - 16, `+${amt} ⚡`, '#facc15'); }
    else if (cfg.produces === 'food') { state.food = Math.min(maxR.food, state.food + amt); addFloater(c.x, c.y - 16, `+${amt} 🍖`, '#fb923c'); }
    else if (cfg.produces === 'water') { state.water = Math.min(maxR.water, state.water + amt); addFloater(c.x, c.y - 16, `+${amt} 💧`, '#38bdf8'); }
    else if (cfg.produces === 'stim') { state.stim = Math.min(maxR.stim, state.stim + amt); addFloater(c.x, c.y - 16, `+${amt} 💉`, '#34d399'); }
    else if (cfg.produces === 'radaway') { state.radaway = Math.min(maxR.radaway, (state.radaway || 0) + amt); addFloater(c.x, c.y - 16, `+${amt} ☢`, '#a3e635'); }

    const bonusCaps = randInt(5, 12) * room.width * room.level;
    state.caps += bonusCaps;
    addFloater(c.x + 20, c.y - 2, `+${bonusCaps} 💰`, '#fde047');
    addBurst(c.x, c.y, cfg.color, 14);

    for (const d of getDwellersInRoom(room.id)) {
      d.xp += 20;
      if (d.xp >= d.level * 50) {
        d.xp = 0; d.level++; d.maxHp += 10; d.hp = d.maxHp;
        d.happy = Math.min(100, d.happy + 8);
        addFloater(c.x, c.y - 30, `⬆ ${d.name} Lv.${d.level}`, '#4ade80');
      }
    }
    room.ready = false; room.progress = 0;
    sfx.collect();
    progressQuest('collect', 1);
    updateUI();
    return true;
  }

  function collectAll() {
    let n = 0;
    for (const r of state.rooms) if (r.ready && collectRoom(r)) n++;
    if (n === 0) toast('当前没有可收集的资源哦');
    else toast(`✨ 一键收集了 ${n} 个房间`);
  }

  function tryBuildRoom(row, col, typeId) {
    if (!canBuildAt(row, col, typeId)) { sfx.error(); toast('需紧邻已有房间或电梯建造', 'warn'); return; }
    const cost = getBuildCost(typeId);
    if (state.caps < cost) { sfx.error(); toast(`瓶盖不足！需要 ${cost} 💰`, 'danger'); return; }
    state.caps -= cost;
    const room = { id:nextId++, type:typeId, row, col, width:1, level:1, progress:0, ready:false, incident:null, rushRisk:18, rushCool:0 };
    state.rooms.push(room);
    mergeAdjacentRooms(row);
    const placed = getRoomAt(row, col);
    const c = roomCenterWorld(placed);
    addBurst(c.x, c.y, '#facc15', 16);
    addFloater(c.x, c.y - 12, `-${cost} 💰`, '#fca5a5');
    sfx.build();
    computeCaps();
    progressQuest('build', 1);
    saveGame();
    renderBuildGrid();
    updateUI();
  }

  function upgradeRoom(room) {
    if (!room || room.level >= 3 || room.type === 'elevator' || room.type === 'door') return;
    const cost = Math.round(ROOM_TYPES[room.type].cost * room.width * (room.level === 1 ? 1.4 : 2.3));
    if (state.caps < cost) { sfx.error(); toast(`升级需要 ${cost} 💰`, 'danger'); return; }
    state.caps -= cost;
    room.level++;
    const c = roomCenterWorld(room);
    mergeShockwaves.push({ x:c.x, y:c.y, r:10, maxR:room.width * layout.cellW * 0.55, life:0 });
    addBurst(c.x, c.y, '#facc15', 20);
    addFloater(c.x, c.y - 16, `Lv.${room.level}!`, '#facc15');
    sfx.upgrade();
    computeCaps();
    progressQuest('upgrade', 1);
    renderInspector();
    updateUI();
    saveGame();
  }

  function triggerIncident(room, kind) {
    const day = Math.max(1, state.day || 1);
    let t = kind;
    if (!t) {
      // Weighted incident table scaling raid frequency gently with vault day
      const wRaider = Math.min(38, 18 + (day - 1) * 2.5);
      const wFire = 38;
      const wRoach = Math.max(24, 100 - wRaider - wFire);
      const roll = Math.random() * (wRaider + wFire + wRoach);
      t = roll < wRaider ? 'raider' : (roll < wRaider + wFire ? 'fire' : 'roach');
    }
    const targetRoom = t === 'raider' ? (state.rooms.find(r => r.type === 'door') || room) : room;
    if (targetRoom.incident) return;

    const vaultDs = state.dwellers.filter(d => d.status === 'vault');
    const avgAtk = vaultDs.length ? vaultDs.reduce((s, d) => s + getCombatStats(d).atk, 0) / vaultDs.length : 8;
    const scaleFactor = 1 + (day - 1) * 0.08 + Math.max(0, vaultDs.length - 6) * 0.04 + Math.max(0, avgAtk - 10) * 0.018;
    const elite = t === 'raider' && day >= 4 && Math.random() < 0.30;
    const baseHp = t === 'raider' ? (95 * (elite ? 1.55 : 1)) : (70 + targetRoom.width * 25 + targetRoom.level * 15);
    const maxHp = Math.round(baseHp * scaleFactor);

    targetRoom.incident = {
      type: t,
      elite,
      hp: maxHp,
      maxHp,
      shotT: 0.4
    };
    if (t === 'raider') doorOpenAnim = 1;
    cameraShake = elite ? 12 : 9;
    sfx.alarm();
    const label = t === 'fire' ? '🔥 火灾' : (t === 'roach' ? '🪳 辐射蟑螂' : (elite ? '☠️ 精英掠夺者突袭' : '🔫 废土掠夺者突袭'));
    toast(`警报！${ROOM_TYPES[targetRoom.type].name}发生${label}（HP ${maxHp}）！`, 'danger');
  }

  function rushRoom(room) {
    const cfg = ROOM_TYPES[room.type];
    if (!cfg || !cfg.produces) return;
    if (room.incident) { toast('正在处理危机，无法极速生产', 'danger'); return; }
    if (getDwellersInRoom(room.id).length === 0) { sfx.error(); toast('请先指派至少 1 名居民', 'warn'); return; }
    if (Math.random() * 100 < room.rushRisk) {
      triggerIncident(room, Math.random() < 0.5 ? 'fire' : 'roach');
      room.rushRisk = Math.min(85, room.rushRisk + 12);
    } else {
      room.ready = true;
      collectRoom(room);
      const bonus = 18 * room.width * room.level;
      state.caps += bonus;
      const c = roomCenterWorld(room);
      addFloater(c.x, c.y - 34, `极速成功 +${bonus}💰`, '#4ade80');
      sfx.upgrade();
      room.rushRisk = Math.min(85, room.rushRisk + 10);
      room.rushCool = 22;
      progressQuest('rush', 1);
    }
    renderInspector();
    updateUI();
  }

  function destroyRoom(room) {
    if (!room || room.type === 'door') return;
    if (room.type === 'elevator' && state.rooms.some(r => r.row === room.row && r.id !== room.id)) {
      toast('该楼层仍有其他房间，无法拆除电梯', 'warn'); return;
    }
    const refund = Math.round(ROOM_TYPES[room.type].cost * room.width * 0.4);
    state.caps += refund;
    const fb = state.rooms.find(r => r.type === 'quarters' && r.id !== room.id) || state.rooms.find(r => r.type === 'power' && r.id !== room.id);
    for (const d of state.dwellers) if (d.roomId === room.id) d.roomId = fb ? fb.id : null;
    state.rooms = state.rooms.filter(r => r.id !== room.id);
    selectedRoomId = null; closeInspector();
    toast(`已拆除房间，返还 ${refund} 💰`);
    sfx.click(); computeCaps(); updateUI(); saveGame();
  }

  function assignDwellerToRoom(dwellerId, roomId) {
    const d = state.dwellers.find(x => x.id === dwellerId);
    const room = getRoomById(roomId);
    if (!d || !room) return;
    if (room.type === 'elevator') { toast('不能指派到电梯井', 'warn'); return; }
    if (room.type === 'door') {
      // Allow moving to vault door to guard against raiders!
      d.roomId = room.id; d.status = 'vault';
      toast(`🛡️ ${d.name} 前往避难所大门执勤警戒！`);
      selectedDwellerId = null; draggingDwellerId = null; sfx.click(); updateUI(); return;
    }
    const workers = getDwellersInRoom(room.id);
    const maxW = getRoomMaxWorkers(room);
    if (d.roomId !== room.id && workers.length >= maxW) {
      const old = d.roomId;
      const swapped = workers[0];
      swapped.roomId = old; d.roomId = room.id;
      toast(`🔄 ${d.name} 与 ${swapped.name} 互换岗位`);
    } else {
      d.roomId = room.id;
      toast(`✅ ${d.name} 已前往 ${ROOM_TYPES[room.type].name}`);
    }
    d.status = 'vault';
    d.say = pick(SPEECH_LINES[room.type] || ['收到！']);
    d.sayTimer = 2.6;
    sfx.click();
    selectedDwellerId = null; draggingDwellerId = null;
    updateUI();
    if (selectedRoomId) renderInspector();
    saveGame();
  }

  function acceptVisitor(d) {
    const maxR = getMaxResources();
    const curPop = state.dwellers.filter(x => x.status !== 'door').length;
    if (curPop >= maxR.pop) { sfx.error(); toast(`人口已满 (${curPop}/${maxR.pop})！请扩建宿舍`, 'danger'); return; }
    const target = state.rooms.find(r => r.type !== 'door' && r.type !== 'elevator' && getDwellersInRoom(r.id).length < getRoomMaxWorkers(r))
      || state.rooms.find(r => r.type === 'quarters') || state.rooms.find(r => r.type === 'power');
    d.status = 'vault';
    d.roomId = target ? target.id : null;
    d.x = layout.x0 + 0.5 * layout.cellW;
    d.y = layout.groundY - 6;
    d.say = '太好了！这里好安全！';
    d.sayTimer = 3.5;
    doorOpenAnim = 1;
    sfx.upgrade();
    progressQuest('pop', 1);
    toast(`🎉 欢迎 ${d.name} 加入避难所！`, 'warn');
    updateUI(); saveGame();
  }

  function healDweller(d) {
    if (state.stim <= 0) { sfx.error(); toast('没有治疗针了！建造医务室可生产', 'danger'); return; }
    if (!d.downed && d.hp >= d.maxHp) { toast(`${d.name} 生命值已满`); return; }
    const wasDowned = !!d.downed;
    state.stim--;
    d.downed = false;
    d.downedTimer = 0;
    d.hp = d.maxHp;
    d.happy = Math.min(100, d.happy + (wasDowned ? 14 : 10));
    sfx.collect();
    toast(wasDowned ? `🚑 ${d.name} 已成功急救并满血恢复！` : `💉 ${d.name} 已恢复满血！`);
    renderInspector(); updateUI(); saveGame();
  }

  function useRadAway(d) {
    if ((state.radaway || 0) <= 0) { sfx.error(); toast('没有消辐宁了！收集科学实验室或废土可获得', 'danger'); return; }
    if ((d.rad || 0) <= 0) { toast(`${d.name} 没有受到辐射`); return; }
    state.radaway--; d.rad = 0; d.happy = Math.min(100, d.happy + 8);
    sfx.collect();
    toast(`☢ ${d.name} 的辐射已全部清除！`);
    renderInspector(); updateUI(); saveGame();
  }

  function sendToWasteland(d, carryStim = 0, carryRad = 0) {
    const cS = Math.min(state.stim || 0, Math.max(0, carryStim));
    const cR = Math.min(state.radaway || 0, Math.max(0, carryRad));
    state.stim -= cS;
    state.radaway = (state.radaway || 0) - cR;
    d.status = 'wasteland'; d.roomId = null; doorOpenAnim = 1;
    d.waste = {
      time: 0, dist: 0, eventTimer: 4, caps: 0, stim: 0, radaway: 0,
      carryStim: cS, carryRad: cR, gear: [],
      returning: false, returnTime: 0,
      logs: [`${d.name} 推开大门踏入废土（携带 ${cS}💉 ${cR}☢）`]
    };
    sfx.build();
    progressQuest('waste', 1);
    toast(`🏜 ${d.name} 已出发探索废土！`);
    renderWasteModal(); updateUI(); saveGame();
  }

  function recallFromWasteland(d) {
    if (!d.waste || d.waste.returning) return;
    d.waste.returning = true;
    d.waste.returnTime = Math.max(4, Math.min(10, Math.round(d.waste.time * 0.2)));
    d.waste.logs.unshift(`📡 收到召回信号，返程预计 ${d.waste.returnTime} 秒。`);
    sfx.click(); renderWasteModal();
  }

  // ==================== LUNCHBOX ====================
  function openLunchboxModal() {
    const modal = document.getElementById('lunchboxModal');
    const grid = document.getElementById('lbGrid');
    const btn = document.getElementById('btnLBAction');
    grid.innerHTML = '';
    if (state.lunchboxes <= 0) {
      grid.innerHTML = `<div style="grid-column:1/-1;padding:24px;color:var(--muted)">暂无午餐盒，完成左上角「避难所目标」即可免费获取！</div>`;
      btn.textContent = '关闭';
      btn.onclick = () => modal.classList.remove('show');
    } else {
      grid.innerHTML = `<div style="grid-column:1/-1;padding:26px 10px;font-size:48px">🎁</div>`;
      btn.textContent = `✨ 打开午餐盒 (剩余 ${state.lunchboxes})`;
      btn.onclick = crackLunchbox;
    }
    modal.classList.add('show');
  }

  function crackLunchbox() {
    if (state.lunchboxes <= 0) return;
    state.lunchboxes--;
    sfx.boxOpen();
    cameraShake = 6;
    const maxR = getMaxResources();
    const capsAmt = randInt(120, 260);
    state.caps += capsAmt;
    state.stim = Math.min(maxR.stim, state.stim + 2);
    state.power = Math.min(maxR.power, state.power + 35);
    state.food = Math.min(maxR.food, state.food + 30);

    const cards = [
      { icon:'💰', name:`+${capsAmt} 瓶盖`, sub:'战前硬通货', rarity:'rare' },
      { icon:'💉', name:'+2 治疗针', sub:'紧急医疗补给', rarity:'common' }
    ];

    // Roll weapon or outfit
    if (Math.random() < 0.7) {
      const w = pick(WEAPONS.slice(2));
      state.invWeapons.push(w.id);
      cards.push({ icon:w.icon, name:w.name, sub:`武器 · 伤害 ${w.dmg}`, rarity:w.rarity });
    } else {
      const o = pick(OUTFITS.slice(1));
      state.invOutfits.push(o.id);
      cards.push({ icon:o.icon, name:o.name, sub:'属性加成服装', rarity:o.rarity });
    }

    // Roll pet or legend dweller
    if (Math.random() < 0.55) {
      const pet = pick(PETS.slice(1));
      state.invPets.push(pet.id);
      cards.push({ icon:pet.icon, name:pet.name, sub:`宠物 · ${pet.desc}`, rarity:pet.rarity });
    } else if (Math.random() < 0.5 && state.dwellers.filter(d => d.status === 'door').length < 3) {
      const hero = makeDweller({
        name: pick(LEGEND_NAMES),
        status: 'door', roomId: null, legend: true, level: 3,
        weapon: 'laser', outfit: 'ranger',
        special: { S:7, P:6, E:7, C:6, I:6, A:6, L:7 }
      });
      state.dwellers.push(hero);
      cards.push({ icon:'⭐', name:hero.name, sub:'传说居民 · 已在门口等候', rarity:'legend' });
    } else {
      const o = pick(OUTFITS.slice(1));
      state.invOutfits.push(o.id);
      cards.push({ icon:o.icon, name:o.name, sub:'服装 · 放入背包', rarity:o.rarity });
    }

    const grid = document.getElementById('lbGrid');
    grid.innerHTML = cards.map((c, i) => `
      <div class="lb-card ${c.rarity}" style="animation-delay:${i * 90}ms">
        <div class="lb-icon">${c.icon}</div>
        <div class="lb-name">${c.name}</div>
        <div class="lb-sub">${c.sub}</div>
      </div>
    `).join('');

    const btn = document.getElementById('btnLBAction');
    if (state.lunchboxes > 0) {
      btn.textContent = `✨ 再开一个 (剩余 ${state.lunchboxes})`;
      btn.onclick = crackLunchbox;
    } else {
      btn.textContent = '收下奖励';
      btn.onclick = () => document.getElementById('lunchboxModal').classList.remove('show');
    }
    updateUI(); saveGame();
  }

  // ==================== DWELLER PROFILE CARD ====================
  function renderSeeleFullBodySVG(d) {
    return `<svg viewBox="0 0 110 135" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;display:block;overflow:visible">
      <defs>
        <linearGradient id="seHair" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stop-color="#312e81"/>
          <stop offset="55%" stop-color="#1e1b4b"/>
          <stop offset="100%" stop-color="#0f172a"/>
        </linearGradient>
        <linearGradient id="seDress" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#1e3a8a"/>
          <stop offset="60%" stop-color="#172554"/>
          <stop offset="100%" stop-color="#0f172a"/>
        </linearGradient>
        <linearGradient id="seBlade" x1="0" y1="0" x2="1" y2="0.6">
          <stop offset="0%" stop-color="#e0f2fe"/>
          <stop offset="45%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#6366f1"/>
        </linearGradient>
        <radialGradient id="seGlow" cx="50%" cy="45%" r="50%">
          <stop offset="0%" stop-color="rgba(56,189,248,0.45)"/>
          <stop offset="100%" stop-color="rgba(56,189,248,0)"/>
        </radialGradient>
      </defs>
      <!-- Ambient quantum glow -->
      <circle cx="55" cy="64" r="46" fill="url(#seGlow)"/>
      <!-- Iconic Blue Butterfly Scythe behind Seele -->
      <g>
        <line x1="22" y1="126" x2="88" y2="20" stroke="#475569" stroke-width="3.6" stroke-linecap="round"/>
        <line x1="22" y1="126" x2="88" y2="20" stroke="#93c5fd" stroke-width="1" stroke-linecap="round" opacity="0.65"/>
        <path d="M88 20 C68 6, 36 8, 18 28 C38 22, 60 22, 76 34 Z" fill="url(#seBlade)" stroke="#bae6fd" stroke-width="1.2"/>
        <circle cx="88" cy="20" r="4" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1.2"/>
      </g>
      <!-- Flowing back indigo hair -->
      <path d="M31 44 C26 68, 22 92, 29 108 C35 96, 38 78, 40 66 Z" fill="url(#seHair)"/>
      <path d="M79 44 C84 68, 88 92, 81 108 C75 96, 72 78, 70 66 Z" fill="url(#seHair)"/>
      <!-- Boots & Legs -->
      <rect x="44" y="96" width="8" height="24" rx="3" fill="#fde6d8"/>
      <rect x="58" y="96" width="8" height="24" rx="3" fill="#fde6d8"/>
      <path d="M43 108 h10 v17 c0 3 -2 4 -5 4 s-5 -1 -5 -4 z" fill="#1e293b"/>
      <path d="M57 108 h10 v17 c0 3 -2 4 -5 4 s-5 -1 -5 -4 z" fill="#1e293b"/>
      <rect x="43" y="109" width="10" height="2.4" fill="#38bdf8"/>
      <rect x="57" y="109" width="10" height="2.4" fill="#38bdf8"/>
      <!-- Navy & Cyan Layered Dress -->
      <path d="M40 72 L70 72 L81 101 Q55 108 29 101 Z" fill="url(#seDress)" stroke="#60a5fa" stroke-width="1.1"/>
      <path d="M36 97 Q55 105 74 97 L77 102 Q55 110 33 102 Z" fill="#e0f2fe" opacity="0.82"/>
      <!-- Torso & Collar -->
      <path d="M43 56 L67 56 L70 75 L40 75 Z" fill="#1e3a8a"/>
      <path d="M47 56 L55 68 L63 56 Z" fill="#f8fafc"/>
      <!-- Ribbon bow at chest -->
      <path d="M55 63 L48 59 L48 67 Z M55 63 L62 59 L62 67 Z" fill="#38bdf8"/>
      <circle cx="55" cy="63" r="2.2" fill="#e0f2fe"/>
      <!-- Arms -->
      <path d="M43 58 L33 76 L39 79 L46 65 Z" fill="#1e3a8a"/>
      <path d="M67 58 L77 76 L71 79 L64 65 Z" fill="#1e3a8a"/>
      <circle cx="35.5" cy="78" r="3.4" fill="#fde6d8"/>
      <circle cx="74.5" cy="78" r="3.4" fill="#fde6d8"/>
      <!-- Neck & Face -->
      <rect x="51.5" y="48" width="7" height="10" fill="#fde6d8"/>
      <ellipse cx="55" cy="39" rx="14.5" ry="15.5" fill="#fff0e6"/>
      <!-- Soft blush -->
      <ellipse cx="46" cy="43" rx="3" ry="1.6" fill="#fda4af" opacity="0.45"/>
      <ellipse cx="64" cy="43" rx="3" ry="1.6" fill="#fda4af" opacity="0.45"/>
      <!-- Luminous Cerulean Eyes -->
      <ellipse cx="49" cy="40" rx="2.9" ry="3.7" fill="#0f172a"/>
      <ellipse cx="61" cy="40" rx="2.9" ry="3.7" fill="#0f172a"/>
      <ellipse cx="49" cy="41.2" rx="2.1" ry="2.2" fill="#38bdf8"/>
      <ellipse cx="61" cy="41.2" rx="2.1" ry="2.2" fill="#38bdf8"/>
      <circle cx="48" cy="38.2" r="1.2" fill="#ffffff"/>
      <circle cx="60" cy="38.2" r="1.2" fill="#ffffff"/>
      <!-- Subtle smile -->
      <path d="M52.5 47 Q55 49 57.5 47" stroke="#9f1239" stroke-width="1.2" fill="none" stroke-linecap="round"/>
      <!-- Front bangs & bob hair -->
      <path d="M36 42 C34 25, 44 17, 55 17 C66 17, 76 25, 74 42 C72 34, 67 28, 63 27 L61 36 L55 28 L49 36 L47 27 C42 29, 38 35, 36 42 Z" fill="url(#seHair)"/>
      <path d="M40 24 Q55 18 70 24" stroke="#6366f1" stroke-width="1.4" fill="none" opacity="0.55"/>
      <!-- Glowing Blue Butterfly Hairclip -->
      <g transform="translate(69,24) rotate(18)">
        <path d="M0 0 C-7 -7, -11 1, -2 2 Z M0 0 C7 -7, 11 1, 2 2 Z M0 1 C-6 3, -7 9, -1 5 Z M0 1 C6 3, 7 9, 1 5 Z" fill="#38bdf8" stroke="#e0f2fe" stroke-width="0.6"/>
      </g>
      <!-- Floating mini blue butterflies -->
      <g transform="translate(22,48) rotate(-18) scale(0.75)" opacity="0.9">
        <path d="M0 0 C-7 -6, -9 2, -1 2 Z M0 0 C7 -6, 9 2, 1 2 Z" fill="#7dd3fc"/>
      </g>
      <g transform="translate(88,68) rotate(22) scale(0.65)" opacity="0.85">
        <path d="M0 0 C-7 -6, -9 2, -1 2 Z M0 0 C7 -6, 9 2, 1 2 Z" fill="#38bdf8"/>
      </g>
    </svg>`;
  }

  function renderEllenFullBodySVG(d) {
    return `
    <svg viewBox="0 0 112 138" width="100%" height="100%" style="overflow:visible;display:block;">
      <defs>
        <linearGradient id="elHair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2c2f36"/><stop offset="100%" stop-color="#14161a"/>
        </linearGradient>
        <linearGradient id="elTailTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#45414b"/><stop offset="100%" stop-color="#26232a"/>
        </linearGradient>
        <linearGradient id="elSteel" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#94a3b8"/><stop offset="50%" stop-color="#e2e8f0"/><stop offset="100%" stop-color="#475569"/>
        </linearGradient>
        <linearGradient id="elDress" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2a2830"/><stop offset="100%" stop-color="#121116"/>
        </linearGradient>
        <radialGradient id="elAura" cx="50%" cy="62%" r="48%">
          <stop offset="0%" stop-color="#ef4444" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#0f172a" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="56" cy="84" rx="48" ry="48" fill="url(#elAura)"/>
      <ellipse cx="54" cy="128" rx="28" ry="5.5" fill="rgba(0,0,0,0.48)"/>

      <!-- Giant mechanical shears / polearm behind back -->
      <g transform="translate(56,64) rotate(-32)">
        <rect x="-3" y="-60" width="5.5" height="92" rx="2" fill="url(#elSteel)" stroke="#0f172a" stroke-width="0.9"/>
        <rect x="4" y="-44" width="4.2" height="76" rx="1.6" fill="#64748b" stroke="#0f172a" stroke-width="0.8"/>
        <path d="M-3,-46 L-9,-58 L2,-54 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width="0.7"/>
        <circle cx="1.5" cy="12" r="4.5" fill="#1e293b" stroke="#cbd5e1" stroke-width="1"/>
        <path d="M-6,-22 L-1,-36 L1,-20 Z" fill="#e2e8f0" stroke="#334155" stroke-width="0.6"/>
        <path d="M6,-12 L12,-28 L9,-10 Z" fill="#cbd5e1" stroke="#334155" stroke-width="0.6"/>
      </g>

      <!-- Big animated shark tail with belly, gill marks, fishbone patch & bandage -->
      <g class="ellen-tail">
        <path d="M52,92 C78,86 102,94 98,113 C95,124 79,126 67,120 C76,114 82,107 78,101 C72,96 60,99 50,101 Z"
              fill="url(#elTailTop)" stroke="#0f172a" stroke-width="1.2"/>
        <path d="M56,98 C74,94 91,100 90,111 C88,118 78,120 71,117 C79,112 83,106 78,101 C73,98 63,100 56,102 Z"
              fill="#8b8891" opacity="0.75"/>
        <!-- Gill stripes -->
        <path d="M67,92 L65,97 M71,92 L69,97 M75,93 L73,98" stroke="#18181b" stroke-width="1.1" stroke-linecap="round"/>
        <!-- Red fishbone sticker -->
        <g transform="translate(76,104) rotate(18)">
          <rect x="-7" y="-3.2" width="14" height="6.4" rx="1.2" fill="#dc2626" stroke="#fee2e2" stroke-width="0.5"/>
          <line x1="-5" y1="0" x2="5" y2="0" stroke="#fff" stroke-width="0.8"/>
          <line x1="-2.5" y1="-1.8" x2="-2.5" y2="1.8" stroke="#fff" stroke-width="0.7"/>
          <line x1="0.5" y1="-1.8" x2="0.5" y2="1.8" stroke="#fff" stroke-width="0.7"/>
          <circle cx="4" cy="0" r="1.2" fill="none" stroke="#fff" stroke-width="0.6"/>
        </g>
        <!-- White cross bandage -->
        <g transform="translate(90,104) rotate(-25)">
          <rect x="-3.4" y="-1.3" width="6.8" height="2.6" rx="0.6" fill="#f8fafc"/>
          <rect x="-1.3" y="-3.4" width="2.6" height="6.8" rx="0.6" fill="#f8fafc"/>
        </g>
        <!-- Tail dorsal fin notch -->
        <path d="M97,112 L106,106 L101,116 Z" fill="#27242c" stroke="#0f172a" stroke-width="0.9"/>
      </g>

      <g class="ellen-body">
        <!-- Legs & dark diamond-edge tights + boots -->
        <rect x="42" y="96" width="9" height="24" rx="4" fill="#26232c" stroke="#0f172a" stroke-width="0.9"/>
        <rect x="55" y="96" width="9" height="24" rx="4" fill="#1e1b24" stroke="#0f172a" stroke-width="0.9"/>
        <polygon points="42,96 46,101 51,96 51,102 46,107 42,102" fill="#0f0e13" opacity="0.7"/>
        <path d="M40,118 L52,118 L52,126 C52,128 39,128 39,125 Z" fill="#111115" stroke="#475569" stroke-width="0.8"/>
        <path d="M54,118 L66,118 L67,125 C67,128 54,128 54,126 Z" fill="#111115" stroke="#475569" stroke-width="0.8"/>
        <rect x="40" y="121" width="11" height="2" fill="#dc2626" opacity="0.85"/>
        <rect x="55" y="121" width="11" height="2" fill="#dc2626" opacity="0.85"/>

        <!-- Layered gothic maid ruffled skirt -->
        <path d="M35,76 L72,76 L83,103 Q73,108 64,104 Q54,110 44,104 Q34,108 26,102 Z" fill="url(#elDress)" stroke="#0f172a" stroke-width="1.2"/>
        <!-- White pleated ruffle underhem -->
        <path d="M27,100 Q32,107 37,101 Q43,108 49,102 Q55,109 61,102 Q67,108 73,101 Q78,107 82,100 L80,106 Q72,112 64,107 Q54,113 44,107 Q35,112 28,105 Z"
              fill="#e2e8f0" stroke="#475569" stroke-width="0.7"/>
        <!-- White maid front apron & waist belt + chain -->
        <path d="M45,74 L63,74 L65,94 Q54,98 43,94 Z" fill="#f1f5f9" stroke="#64748b" stroke-width="0.8"/>
        <rect x="37" y="72" width="33" height="6" rx="1.8" fill="#18181b" stroke="#cbd5e1" stroke-width="0.8"/>
        <rect x="50" y="71.5" width="7" height="7" rx="1" fill="#94a3b8" stroke="#0f172a" stroke-width="0.6"/>
        <path d="M39,78 Q53,86 67,78" fill="none" stroke="#cbd5e1" stroke-width="1.1" stroke-dasharray="2.2,1.6"/>
        <!-- Red waist bow accent -->
        <path d="M66,73 L74,70 L72,77 Z" fill="#dc2626"/>

        <!-- Torso & gothic maid bodice + puffed sleeves -->
        <path d="M40,51 Q54,48 67,51 L68,74 L39,74 Z" fill="url(#elDress)" stroke="#0f172a" stroke-width="1"/>
        <!-- White frilled shoulder collar -->
        <path d="M38,50 Q45,58 53,53 Q61,58 69,50 L66,46 Q53,48 41,46 Z" fill="#f8fafc" stroke="#64748b" stroke-width="0.8"/>
        <!-- Black choker collar with silver spikes -->
        <rect x="47" y="45" width="13" height="4.5" rx="1.5" fill="#111827" stroke="#94a3b8" stroke-width="0.6"/>
        <polygon points="48,45 50,42 52,45" fill="#cbd5e1"/>
        <polygon points="55,45 57,42 59,45" fill="#cbd5e1"/>
        <!-- Puffed short sleeves with red ribbon trim -->
        <ellipse cx="37" cy="57" rx="7" ry="8" fill="#25232b" stroke="#0f172a" stroke-width="0.9"/>
        <ellipse cx="70" cy="57" rx="7" ry="8" fill="#25232b" stroke="#0f172a" stroke-width="0.9"/>
        <rect x="31.5" y="61" width="10.5" height="2.4" fill="#dc2626"/>
        <rect x="65" y="61" width="10.5" height="2.4" fill="#dc2626"/>
        <!-- Arms -->
        <path d="M33,62 L29,76 L35,78 L39,65 Z" fill="#fde2c8" stroke="#c2957a" stroke-width="0.7"/>
        <path d="M72,62 L76,77 L68,81 L65,67 Z" fill="#fde2c8" stroke="#c2957a" stroke-width="0.7"/>
        <!-- Black spiked wrist cuffs -->
        <rect x="28" y="74" width="7" height="3.2" rx="1" fill="#18181b" stroke="#cbd5e1" stroke-width="0.6"/>
        <rect x="68" y="75" width="7.5" height="3.2" rx="1" fill="#18181b" stroke="#cbd5e1" stroke-width="0.6"/>

        <!-- Head & crimson inner-highlight bob hair -->
        <!-- Back dark bob hair -->
        <path d="M33,31 C30,17 44,10 55,10 C67,10 78,19 75,34 C74,43 69,48 63,49 L41,49 C35,47 32,40 33,31 Z"
              fill="url(#elHair)" stroke="#09090b" stroke-width="1"/>
        <!-- Crimson inner hair highlights peeking out -->
        <path d="M34,34 L30,45 L39,46 L40,36 Z" fill="#dc2626"/>
        <path d="M72,34 L77,45 L67,46 L67,36 Z" fill="#b91c1c"/>

        <!-- White ruffled spiked maid headband -->
        <path d="M34,25 Q39,14 45,19 Q53,9 61,19 Q68,14 73,25 L69,28 Q53,21 38,28 Z"
              fill="#f8fafc" stroke="#475569" stroke-width="0.9"/>
        <!-- Silver shark-tooth spikes on headband -->
        <polygon points="39,23 41,15 44,21" fill="#94a3b8" stroke="#0f172a" stroke-width="0.6"/>
        <polygon points="50,19 53,10 56,19" fill="#cbd5e1" stroke="#0f172a" stroke-width="0.6"/>
        <polygon points="62,21 65,15 68,23" fill="#94a3b8" stroke="#0f172a" stroke-width="0.6"/>
        <path d="M40,24 Q53,18 67,24" fill="none" stroke="#dc2626" stroke-width="1.3"/>

        <!-- Face -->
        <path d="M39,28 C39,21 68,21 68,28 C68,40 62,46 53.5,46 C45,46 39,40 39,28 Z"
              fill="#fde6d2" stroke="#c89e82" stroke-width="0.7"/>
        <!-- Subtle cheek blush -->
        <ellipse cx="44" cy="38.5" rx="3" ry="1.4" fill="#fca5a5" opacity="0.45"/>
        <ellipse cx="63" cy="38.5" rx="3" ry="1.4" fill="#fca5a5" opacity="0.45"/>
        <!-- Sharp ruby-red eyes -->
        <g>
          <path d="M42.5,33.2 Q46.5,30.6 50.2,33.4 Q46.5,36.8 42.5,33.2 Z" fill="#fff"/>
          <ellipse cx="46.7" cy="33.8" rx="2.4" ry="2.5" fill="#dc2626"/>
          <circle cx="46.7" cy="34.1" r="1.15" fill="#18181b"/>
          <circle cx="45.8" cy="32.9" r="0.8" fill="#fff"/>
          <path d="M42,32.8 Q46.5,30.1 50.8,33.2" fill="none" stroke="#18181b" stroke-width="1.6" stroke-linecap="round"/>

          <path d="M56.8,33.4 Q60.5,30.6 64.5,33.2 Q60.5,36.8 56.8,33.4 Z" fill="#fff"/>
          <ellipse cx="60.3" cy="33.8" rx="2.4" ry="2.5" fill="#dc2626"/>
          <circle cx="60.3" cy="34.1" r="1.15" fill="#18181b"/>
          <circle cx="59.4" cy="32.9" r="0.8" fill="#fff"/>
          <path d="M56.2,33.2 Q60.5,30.1 65,32.8" fill="none" stroke="#18181b" stroke-width="1.6" stroke-linecap="round"/>
        </g>
        <!-- Cool neutral slight smirk -->
        <path d="M51,41.2 Q54,42.3 56.6,41.0" fill="none" stroke="#7f1d1d" stroke-width="1" stroke-linecap="round"/>

        <!-- Front choppy bob bangs & crossed hairpins -->
        <path d="M36,27 C39,19 67,19 71,28 L68,35 L64,28 L60,33 L56,26 L51,34 L46,27 L41,34 L38,29 Z"
              fill="url(#elHair)" stroke="#09090b" stroke-width="0.8"/>
        <path d="M64,31 L71,36 M70,31 L63,36" stroke="#94a3b8" stroke-width="1.1" stroke-linecap="round"/>
      </g>
    </svg>`;
  }

  function renderDwellerFullBodySVG(d) {
    if (d && (d.uniqueLook === 'seele' || d.name === '希儿')) return renderSeeleFullBodySVG(d);
    if (d && (d.uniqueLook === 'ellen' || d.name === '艾莲')) return renderEllenFullBodySVG(d);
    const o = getOutfit(d.outfit);
    const pt = getPet(d.pet);
    const ot = getOther(d.other);
    const wColor = d.weapon === 'laser' ? '#38bdf8' : d.weapon === 'plasma' ? '#4ade80' : d.weapon === 'hammer' ? '#f59e0b' : '#cbd5e1';
    const hasGun = d.weapon && d.weapon !== 'fist';
    const petSvg = (d.pet && d.pet !== 'none')
      ? `<text x="18" y="96" font-size="20" text-anchor="middle">${pt.icon}</text>`
      : '';
    const otherBadge = (d.other && d.other !== 'none')
      ? `<g><circle cx="76" cy="20" r="10" fill="rgba(12,22,14,0.88)" stroke="#38bdf8" stroke-width="1.2"/><text x="76" y="24" font-size="11" text-anchor="middle">${ot.icon}</text></g>`
      : '';
    const weaponSvg = hasGun
      ? (d.weapon === 'hammer'
          ? `<g transform="translate(64,52)"><rect x="0" y="-14" width="4.5" height="34" rx="2" fill="#78350f"/><rect x="-6" y="-19" width="16" height="10" rx="2" fill="#94a3b8" stroke="#334155" stroke-width="1"/></g>`
          : `<g transform="translate(60,59)"><rect x="0" y="0" width="22" height="7" rx="2" fill="${wColor}" stroke="#0f172a" stroke-width="0.8"/><rect x="2" y="6" width="5.5" height="8" rx="1.5" fill="#1e293b"/>${d.weapon==='laser'||d.weapon==='plasma'?'<circle cx="21" cy="3.5" r="2.6" fill="#ffffff"/>':''}</g>`)
      : '';
    const starSvg = d.legend ? `<text x="45" y="13" font-size="12" fill="#facc15" text-anchor="middle">★</text>` : '';
    const isFemale = d.gender === 'F';
    const hairBack = isFemale
      ? `<path d="M29,28 Q26,45 33,49 L57,49 Q64,45 61,28 Z" fill="${d.hair}"/>`
      : '';
    return `<svg class="dc-portrait-svg" viewBox="0 0 92 110" aria-label="${d.name}">
      ${starSvg}
      <!-- Subtle pedestal ring -->
      <ellipse cx="46" cy="99" rx="26" ry="5" fill="rgba(74,222,128,0.12)" stroke="rgba(74,222,128,0.35)" stroke-width="1"/>
      ${hairBack}
      <!-- Legs -->
      <rect x="34" y="72" width="10" height="22" rx="3.5" fill="#172554"/>
      <rect x="48" y="72" width="10" height="22" rx="3.5" fill="#172554"/>
      <!-- Boots -->
      <rect x="31" y="90" width="13" height="7" rx="2.5" fill="#0f172a"/>
      <rect x="48" y="90" width="13" height="7" rx="2.5" fill="#0f172a"/>
      <rect x="33" y="92" width="5" height="1.8" rx="1" fill="#334155"/>
      <rect x="54" y="92" width="5" height="1.8" rx="1" fill="#334155"/>
      <!-- Left & Right Arms -->
      <rect x="23" y="44" width="9" height="24" rx="4.5" fill="${o.color}"/>
      <rect x="60" y="44" width="9" height="22" rx="4.5" fill="${o.color}"/>
      <circle cx="27.5" cy="69" r="4.5" fill="${d.skin}"/>
      <circle cx="64.5" cy="67" r="4.5" fill="${d.skin}"/>
      <!-- Torso / Equipped Outfit -->
      <rect x="30" y="42" width="32" height="33" rx="7" fill="${o.color}"/>
      <rect x="42.5" y="42" width="7" height="33" fill="${o.stripe}"/>
      <!-- Collar / Subtle shading -->
      <path d="M36,42 L46,49 L56,42" fill="none" stroke="${o.stripe}" stroke-width="2" stroke-linejoin="round"/>
      <rect x="52" y="42" width="10" height="33" rx="5" fill="rgba(0,0,0,0.14)"/>
      <!-- Belt & Buckle -->
      <rect x="30" y="65" width="32" height="4.5" fill="#0f172a"/>
      <rect x="41.5" y="64" width="9" height="6.5" rx="1.5" fill="#eab308"/>
      <!-- Head -->
      <circle cx="46" cy="28" r="15" fill="${d.skin}"/>
      <!-- Rosy cheeks -->
      <ellipse cx="37.5" cy="31.5" rx="2.6" ry="1.5" fill="rgba(244,114,182,0.28)"/>
      <ellipse cx="54.5" cy="31.5" rx="2.6" ry="1.5" fill="rgba(244,114,182,0.28)"/>
      <!-- Hair bangs -->
      <path d="M30.5,27 A15.5,15.5 0 0,1 61.5,27 L61.5,21 Q46,9 30.5,21 Z" fill="${d.hair}"/>
      <!-- Eyes & Smile -->
      <circle cx="41" cy="28.5" r="2.1" fill="#0f172a"/>
      <circle cx="51" cy="28.5" r="2.1" fill="#0f172a"/>
      <circle cx="41.7" cy="27.8" r="0.7" fill="#ffffff"/>
      <circle cx="51.7" cy="27.8" r="0.7" fill="#ffffff"/>
      <path d="M42,35.5 Q46,38.8 50,35.5" stroke="#7c2d12" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      ${weaponSvg}
      ${petSvg}
      ${otherBadge}
    </svg>`;
  }

  function openDwellerCard(dwellerId) {
    const d = state.dwellers.find(x => x.id === dwellerId);
    if (!d) return;
    const room = getRoomById(d.roomId);
    const w = getWeapon(d.weapon), o = getOutfit(d.outfit), pt = getPet(d.pet), ot = getOther(d.other);
    const loc = d.status === 'door' ? '🚪 避难所门口' : d.status === 'wasteland' ? '🏜 废土探险中' : (room ? `${ROOM_TYPES[room.type].icon} ${ROOM_TYPES[room.type].name}` : '闲置');
    const xpPct = clamp((d.xp / (d.level * 50)) * 100, 0, 100);
    const hpPct = clamp((d.hp / d.maxHp) * 100, 0, 100);
    const radPct = clamp(d.rad, 0, 75);
    const spKeys = ['S','P','E','C','I','A','L'];
    const spNames = { S:'力量', P:'感知', E:'耐力', C:'魅力', I:'智力', A:'敏捷', L:'幸运' };

    document.getElementById('dcTitle').textContent = `${d.legend ? '⭐ ' : ''}${d.name} · 居民档案`;
    const body = document.getElementById('dcBody');
    body.innerHTML = `
      <div class="dc-split-row">
        <div class="dc-top" style="flex-direction:row;align-items:stretch;gap:8px;padding:7px 8px;">
          <div class="dc-portrait-stage" style="flex:0 0 112px;height:100%;border-color:${d.legend ? '#facc15' : (d.gender==='M' ? '#60a5fa' : '#f472b6')}">
            ${renderDwellerFullBodySVG(d)}
          </div>
          <div class="dc-meta" style="display:flex;flex-direction:column;justify-content:center;gap:5px;min-width:0;overflow:hidden;">
            <div class="dc-name-row" style="flex-wrap:nowrap;">
              <span class="dc-name" style="font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${d.name}</span>
              <span style="font-size:11px;font-weight:800;color:var(--pip);flex-shrink:0;">😊${Math.round(d.happy)}%</span>
            </div>
              <div style="font-size:11px;color:var(--muted)">${d.gender==='M'?'♂':'♀'} Lv.${d.level} · ${loc}</div>
              <div class="dc-hp-bar">
                <div class="dc-hp-fill" style="width:${hpPct}%"></div>
                ${radPct > 0 ? `<div class="dc-rad-fill" style="width:${radPct}%"></div>` : ''}
              </div>
              <div class="dc-xp-bar" title="升级经验进度">
                <div class="dc-xp-fill" style="width:${xpPct}%"></div>
              </div>
              <div style="font-size:10px;color:#b7d7bc;">HP ${Math.round(d.hp)}/${d.maxHp}${d.rad > 0 ? ` · 辐${Math.round(d.rad)}%` : ''}</div>
            <div style="font-size:10px;color:var(--amber);">EXP ${Math.round(d.xp)}/${d.level * 50}</div>
            ${(() => {
              const cs = getCombatStats(d);
              const tColor = cs.atkType === '能量' ? '#38bdf8' : '#fbbf24';
              return `<div class="dc-combat-grid">
                <div class="dc-cbox"><span>⚔️ 攻击</span><b style="color:var(--amber)">${cs.atk}</b></div>
                <div class="dc-cbox"><span>✨ 属性</span><b style="color:${tColor}">${cs.atkType}</b></div>
                <div class="dc-cbox"><span>🛡️ 物防</span><b style="color:#86efac">${cs.pdef}</b></div>
                <div class="dc-cbox"><span>🔮 魔防</span><b style="color:#93c5fd">${cs.mdef}</b></div>
                <div class="dc-cbox"><span>🎯 暴击</span><b style="color:#f472b6">${cs.critRate}%</b></div>
                <div class="dc-cbox"><span>💥 暴伤</span><b style="color:#fb923c">${cs.critDmg}%</b></div>
              </div>`;
            })()}
          </div>
        </div>

        <div class="dc-right-col">
          <div class="dc-special" style="align-items:center;">
            ${spKeys.map(k => {
              const base = d.special[k] || 1;
              const eff = effStat(d, k);
              const boosted = eff > base;
              return `<div class="dc-sp-col" title="${spNames[k]}：基础 ${base} / 含装备 ${eff}">
                <div class="dc-sp-track"><div class="dc-sp-fill ${boosted ? 'boosted' : ''}" style="height:${eff * 10}%"></div></div>
                <div class="dc-sp-lbl">${k}</div>
                <div class="dc-sp-val" style="color:${boosted ? 'var(--amber)' : 'var(--pip)'}">${eff}</div>
              </div>`;
            }).join('')}
          </div>

          <div class="dc-gear-row">
            <div class="dc-gear-slot" id="dcGearW">
              <span style="font-size:18px;flex-shrink:0">${w.icon}</span>
              <div style="min-width:0">
                <div style="font-size:9.5px;color:var(--muted)">武器</div>
                <div style="font-size:11px;font-weight:800;color:var(--amber);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${w.name}</div>
              </div>
            </div>
            <div class="dc-gear-slot" id="dcGearO">
              <span style="font-size:18px;flex-shrink:0">${o.icon}</span>
              <div style="min-width:0">
                <div style="font-size:9.5px;color:var(--muted)">服装</div>
                <div style="font-size:11px;font-weight:800;color:var(--pip);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${o.name}</div>
              </div>
            </div>
            <div class="dc-gear-slot" id="dcGearP">
              <span style="font-size:18px;flex-shrink:0">${pt.icon}</span>
              <div style="min-width:0">
                <div style="font-size:9.5px;color:var(--muted)">宠物</div>
                <div style="font-size:11px;font-weight:800;color:#f472b6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${pt.name}</div>
              </div>
            </div>
            <div class="dc-gear-slot" id="dcGearX">
              <span style="font-size:18px;flex-shrink:0">${ot.icon}</span>
              <div style="min-width:0">
                <div style="font-size:9.5px;color:var(--muted)">其他</div>
                <div style="font-size:11px;font-weight:800;color:#38bdf8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${ot.name}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="insp-btns">
        <button class="insp-btn" id="dcBtnHeal" ${state.stim <= 0 || (!d.downed && d.hp >= d.maxHp) ? 'disabled' : ''} ${d.downed ? 'style="border-color:#ef4444;color:#fca5a5;"' : ''}>${d.downed ? '🚑 急救' : '💉 治疗针'} (${state.stim})</button>
        <button class="insp-btn" id="dcBtnRad" ${(state.radaway || 0) <= 0 || (d.rad || 0) <= 0 ? 'disabled' : ''} style="border-color:#a3e635;color:#bef264;">☢ 消辐宁 (${state.radaway || 0})</button>
        ${d.status === 'vault' ? `<button class="insp-btn warn" id="dcBtnAssign">🔄 调派岗位</button>` : ''}
        ${d.status === 'vault' ? `<button class="insp-btn" id="dcBtnWaste">🏜 派去废土</button>` : ''}
        ${d.status === 'door' ? `<button class="insp-btn" id="dcBtnAccept">✅ 接收居民</button>` : ''}
      </div>
    `;

    document.getElementById('dcGearW').onclick = () => openGearModal(d.id, 'weapon');
    document.getElementById('dcGearO').onclick = () => openGearModal(d.id, 'outfit');
    document.getElementById('dcGearP').onclick = () => openGearModal(d.id, 'pet');
    document.getElementById('dcGearX').onclick = () => openGearModal(d.id, 'other');
    document.getElementById('dcBtnHeal').onclick = () => { healDweller(d); openDwellerCard(d.id); };
    const bRad = document.getElementById('dcBtnRad');
    if (bRad) bRad.onclick = () => { useRadAway(d); openDwellerCard(d.id); };
    const bAs = document.getElementById('dcBtnAssign');
    if (bAs) bAs.onclick = () => {
      selectedDwellerId = d.id; buildType = null;
      document.getElementById('dwellerCardModal').classList.remove('show');
      document.getElementById('buildDrawer').classList.remove('show');
      closeInspector(); toast(`已选中 ${d.name}，点击任意房间调派`); updateUI();
    };
    const bWs = document.getElementById('dcBtnWaste');
    if (bWs) bWs.onclick = () => {
      document.getElementById('dwellerCardModal').classList.remove('show');
      sendToWasteland(d);
    };
    const bAc = document.getElementById('dcBtnAccept');
    if (bAc) bAc.onclick = () => {
      acceptVisitor(d);
      document.getElementById('dwellerCardModal').classList.remove('show');
    };

    document.getElementById('dwellerCardModal').classList.add('show');
  }

  // ==================== GEAR MODAL ====================
  let gearTargetCategory = 'weapon';
  function openGearModal(dwellerId, category = 'weapon') {
    gearTargetDwellerId = dwellerId;
    gearTargetCategory = category;
    const d = state.dwellers.find(x => x.id === dwellerId);
    if (!d) return;
    const list = document.getElementById('gearList');
    let html = '';

    if (category === 'weapon') {
      const cur = getWeapon(d.weapon);
      document.getElementById('gearTitle').textContent = `🔫 ${d.name} · 选择武器`;
      html += `<div class="list-row" style="border-color:var(--amber)">
        <span>${cur.icon} <b>当前：${cur.name}</b> <span style="color:var(--muted)">伤害 ${cur.dmg}</span></span>
        ${d.weapon !== 'fist' ? `<button class="insp-btn danger" style="flex:0 0 auto" data-unw="1">卸下</button>` : `<span style="font-size:11px;color:var(--muted)">默认</span>`}
      </div>`;
      const uniqueW = [...new Set(state.invWeapons)];
      for (const wid of uniqueW) {
        const w = getWeapon(wid);
        const cnt = state.invWeapons.filter(x => x === wid).length;
        html += `<div class="list-row"><span>${w.icon} <b>${w.name}</b> <span style="color:var(--muted)">${w.atkType} · 攻${w.dmg} 暴+${w.crit}% 暴伤+${w.cdmg}% · 库存 ${cnt}</span></span><button class="insp-btn" style="flex:0 0 auto" data-eqw="${wid}">装备</button></div>`;
      }
      if (!uniqueW.length) {
        html += `<div class="insp-desc" style="padding:14px 0;text-align:center">背包里暂时没有其他武器，开启「午餐盒」或派居民去「废土」可掉落新武器！</div>`;
      }
    } else if (category === 'outfit') {
      const cur = getOutfit(d.outfit);
      const curB = Object.entries(cur.bonus).map(([k,v])=>`${k}+${v}`).join(' ') || '无加成';
      document.getElementById('gearTitle').textContent = `👕 ${d.name} · 选择服装`;
      html += `<div class="list-row" style="border-color:var(--pip)">
        <span>${cur.icon} <b>当前：${cur.name}</b> <span style="color:var(--muted)">${curB}</span></span>
        ${d.outfit !== 'vault' ? `<button class="insp-btn danger" style="flex:0 0 auto" data-uno="1">卸下</button>` : `<span style="font-size:11px;color:var(--muted)">默认</span>`}
      </div>`;
      const uniqueO = [...new Set(state.invOutfits)];
      for (const oid of uniqueO) {
        const o = getOutfit(oid);
        const cnt = state.invOutfits.filter(x => x === oid).length;
        const bstr = Object.entries(o.bonus).map(([k,v])=>`${k}+${v}`).join(' ') || '无加成';
        html += `<div class="list-row"><span>${o.icon} <b>${o.name}</b> <span style="color:var(--muted)">${bstr} · 物防+${o.pdef} 魔防+${o.mdef} · 库存 ${cnt}</span></span><button class="insp-btn" style="flex:0 0 auto" data-eqo="${oid}">穿戴</button></div>`;
      }
      if (!uniqueO.length) {
        html += `<div class="insp-desc" style="padding:14px 0;text-align:center">背包里暂时没有其他服装，开启「午餐盒」或派居民去「废土」可掉落新服装！</div>`;
      }
    } else if (category === 'pet') {
      const cur = getPet(d.pet);
      document.getElementById('gearTitle').textContent = `🐾 ${d.name} · 选择宠物`;
      html += `<div class="list-row" style="border-color:#f472b6">
        <span>${cur.icon} <b>当前：${cur.name}</b> <span style="color:var(--muted)">${cur.desc}</span></span>
        ${d.pet && d.pet !== 'none' ? `<button class="insp-btn danger" style="flex:0 0 auto" data-unp="1">放回背包</button>` : `<span style="font-size:11px;color:var(--muted)">未携带</span>`}
      </div>`;
      const uniqueP = [...new Set(state.invPets || [])];
      for (const pid of uniqueP) {
        const pt = getPet(pid);
        const cnt = state.invPets.filter(x => x === pid).length;
        html += `<div class="list-row"><span>${pt.icon} <b>${pt.name}</b> <span style="color:var(--muted)">${pt.desc} · 库存 ${cnt}</span></span><button class="insp-btn" style="flex:0 0 auto" data-eqp="${pid}">携带</button></div>`;
      }
      if (!uniqueP.length) {
        html += `<div class="insp-desc" style="padding:14px 0;text-align:center">背包里暂时没有其他宠物，开启「午餐盒」有机会抽出稀有与传说宠物！</div>`;
      }
    } else if (category === 'other') {
      const cur = getOther(d.other);
      document.getElementById('gearTitle').textContent = `🎒 ${d.name} · 选择其他饰品`;
      html += `<div class="list-row" style="border-color:#38bdf8">
        <span>${cur.icon} <b>当前：${cur.name}</b> <span style="color:var(--muted)">${cur.desc}</span></span>
        ${d.other && d.other !== 'none' ? `<button class="insp-btn danger" style="flex:0 0 auto" data-unx="1">卸下</button>` : `<span style="font-size:11px;color:var(--muted)">未佩戴</span>`}
      </div>`;
      const uniqueX = [...new Set(state.invOthers || [])];
      for (const xid of uniqueX) {
        const ox = getOther(xid);
        const cnt = state.invOthers.filter(x => x === xid).length;
        html += `<div class="list-row"><span>${ox.icon} <b>${ox.name}</b> <span style="color:var(--muted)">${ox.desc} · 库存 ${cnt}</span></span><button class="insp-btn" style="flex:0 0 auto" data-eqx="${xid}">佩戴</button></div>`;
      }
      if (!uniqueX.length) {
        html += `<div class="insp-desc" style="padding:14px 0;text-align:center">背包里暂时没有其他饰品，开启「午餐盒」或探索「废土」可获取！</div>`;
      }
    }

    list.innerHTML = html;

    const unw = list.querySelector('[data-unw]');
    if (unw) unw.addEventListener('click', () => {
      state.invWeapons.push(d.weapon); d.weapon = 'fist';
      sfx.click(); toast('已卸下武器并放回背包'); openGearModal(dwellerId, 'weapon'); saveGame();
    });
    const uno = list.querySelector('[data-uno]');
    if (uno) uno.addEventListener('click', () => {
      state.invOutfits.push(d.outfit); d.outfit = 'vault';
      sfx.click(); toast('已卸下服装并放回背包'); openGearModal(dwellerId, 'outfit'); saveGame();
    });
    const unp = list.querySelector('[data-unp]');
    if (unp) unp.addEventListener('click', () => {
      state.invPets.push(d.pet); d.pet = 'none';
      d.maxHp = 100 + (d.level - 1) * 10; d.hp = Math.min(d.maxHp, d.hp);
      sfx.click(); toast('已将宠物放回背包'); openGearModal(dwellerId, 'pet'); saveGame();
    });

    list.querySelectorAll('[data-eqw]').forEach(b => b.addEventListener('click', () => {
      const wid = b.dataset.eqw;
      const idx = state.invWeapons.indexOf(wid);
      if (idx === -1) return;
      state.invWeapons.splice(idx, 1);
      if (d.weapon && d.weapon !== 'fist') state.invWeapons.push(d.weapon);
      d.weapon = wid; sfx.click(); toast(`已装备 ${getWeapon(wid).name}`);
      openGearModal(dwellerId, 'weapon'); saveGame();
    }));
    list.querySelectorAll('[data-eqo]').forEach(b => b.addEventListener('click', () => {
      const oid = b.dataset.eqo;
      const idx = state.invOutfits.indexOf(oid);
      if (idx === -1) return;
      state.invOutfits.splice(idx, 1);
      if (d.outfit && d.outfit !== 'vault') state.invOutfits.push(d.outfit);
      d.outfit = oid; sfx.click(); toast(`已穿戴 ${getOutfit(oid).name}`);
      openGearModal(dwellerId, 'outfit'); saveGame();
    }));
    list.querySelectorAll('[data-eqp]').forEach(b => b.addEventListener('click', () => {
      const pid = b.dataset.eqp;
      const idx = state.invPets.indexOf(pid);
      if (idx === -1) return;
      state.invPets.splice(idx, 1);
      if (d.pet && d.pet !== 'none') state.invPets.push(d.pet);
      d.pet = pid;
      const np = getPet(pid);
      d.maxHp = 100 + (d.level - 1) * 10 + (np.hp || 0);
      d.hp = Math.min(d.maxHp, d.hp + (np.hp || 0));
      d.happy = Math.min(100, d.happy + (np.happy || 0));
      sfx.collect(); toast(`🐾 ${d.name} 已携带 ${np.name}！`);
      openGearModal(dwellerId, 'pet'); saveGame();
    }));

    const unx = list.querySelector('[data-unx]');
    if (unx) unx.addEventListener('click', () => {
      state.invOthers.push(d.other); d.other = 'none';
      sfx.click(); toast('已卸下饰品并放回背包'); openGearModal(dwellerId, 'other'); saveGame();
    });
    list.querySelectorAll('[data-eqx]').forEach(b => b.addEventListener('click', () => {
      const xid = b.dataset.eqx;
      const idx = state.invOthers.indexOf(xid);
      if (idx === -1) return;
      state.invOthers.splice(idx, 1);
      if (d.other && d.other !== 'none') state.invOthers.push(d.other);
      d.other = xid;
      const no = getOther(xid);
      d.maxHp = 100 + (d.level - 1) * 10 + (getPet(d.pet).hp || 0) + (no.hp || 0);
      d.hp = Math.min(d.maxHp, d.hp + (no.hp || 0));
      d.happy = Math.min(100, d.happy + (no.happy || 0));
      sfx.collect(); toast(`🎒 ${d.name} 已佩戴 ${no.name}！`);
      openGearModal(dwellerId, 'other'); saveGame();
    }));
    document.getElementById('gearModal').classList.add('show');
  }

  // ==================== SIM ====================
  function stepSim(dt) {
    globalT += dt;
    if (cameraShake > 0) cameraShake = Math.max(0, cameraShake - dt * 26);
    if (doorOpenAnim > 0) doorOpenAnim = Math.max(0, doorOpenAnim - dt * 0.45);

    // ambient desert dust
    if (dust.length < 28) {
      dust.push({ x: rand(0, layout.canvasW), y: rand(12, layout.groundY - 4), vx: rand(14, 34), s: rand(1, 2.6), a: rand(0.2, 0.55) });
    }
    for (const d of dust) {
      d.x += d.vx * dt;
      if (d.x > layout.canvasW + 10) { d.x = -10; d.y = rand(12, layout.groundY - 4); }
    }

    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i]; f.life += dt; f.y -= dt * 28;
      if (f.life >= f.maxLife) floaters.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 190 * dt;
      if (p.life >= p.maxLife) particles.splice(i, 1);
    }
    for (let i = tracers.length - 1; i >= 0; i--) {
      tracers[i].life += dt;
      if (tracers[i].life >= tracers[i].maxLife) tracers.splice(i, 1);
    }
    for (let i = mergeShockwaves.length - 1; i >= 0; i--) {
      const s = mergeShockwaves[i]; s.life += dt; s.r += (s.maxR - s.r) * dt * 8;
      if (s.life >= 0.45) mergeShockwaves.splice(i, 1);
    }

    if (!started || speed === 0) return;
    const sdt = dt * speed;
    timeAcc += sdt;

    state.dayTime += sdt;
    if (state.dayTime >= 95) { state.dayTime = 0; state.day++; toast(`🌅 第 ${state.day} 天到来`); }

    const activePop = state.dwellers.filter(d => d.status === 'vault').length;
    const maxR = getMaxResources();

    const powerDrain = state.rooms.reduce((s, r) => s + (ROOM_TYPES[r.type].powerUse || 0) * r.width, 0) * 0.34;
    state.power = Math.max(0, state.power - powerDrain * sdt);
    state.food  = Math.max(0, state.food  - activePop * 0.22 * sdt);
    state.water = Math.max(0, state.water - activePop * 0.22 * sdt);

    const hasPower = isPowerOnline();
    const hasRadio = state.rooms.some(r => r.type === 'radio' && getDwellersInRoom(r.id).length > 0 && hasPower);

    for (const r of state.rooms) {
      const cfg = ROOM_TYPES[r.type];
      if (r.rushCool > 0) { r.rushCool -= sdt; if (r.rushCool <= 0) r.rushRisk = Math.max(16, r.rushRisk - 5); }

      if (r.incident) {
        const workers = getDwellersInRoom(r.id).filter(d => !d.downed);
        const dps = workers.reduce((s, d) => {
          const cs = getCombatStats(d);
          return s + cs.atk * getTypeCounterMult(cs.atkType, r.incident.type) * 1.8;
        }, 0) || 4;
        r.incident.hp -= dps * sdt;
        r.incident.shotT -= sdt;
        if (r.incident.shotT <= 0 && workers.length > 0) {
          r.incident.shotT = rand(0.28, 0.55);
          const shooter = pick(workers);
          const scs = getCombatStats(shooter);
          const counter = getTypeCounterMult(scs.atkType, r.incident.type);
          const isCrit = Math.random() * 100 < scs.critRate;
          const c = roomCenterWorld(r);
          if (isCrit) {
            const bonusDmg = scs.atk * counter * (scs.critDmg / 100 - 1) * 1.2;
            r.incident.hp -= bonusDmg;
            addFloater(c.x + rand(-14, 14), c.y - 24, `暴击! -${Math.round(scs.atk * counter * scs.critDmg / 100)}`, '#facc15');
          } else if (counter >= 1.2) {
            addFloater(c.x + rand(-14, 14), c.y - 22, `克制 ×${counter.toFixed(2)}`, '#38bdf8');
          }
          addTracer(shooter.x, shooter.y - 14, c.x + rand(-18, 18), c.y + rand(-8, 10), isCrit ? '#facc15' : (scs.atkType === '量子' ? '#a855f7' : scs.atkType === '能量' ? '#38bdf8' : '#fde047'));
          if (r.incident.type === 'raider' || shooter.weapon !== 'fist') sfx.shot();
        }
        const rawBase = r.incident.type === 'raider' ? (r.incident.elite ? 4.4 : 3.2) : 2.1;
        const incScale = 1 + Math.max(0, (state.day || 1) - 1) * 0.05;
        for (const d of workers) {
          const cs = getCombatStats(d);
          const raw = rawBase * incScale;
          const defVal = r.incident.type === 'raider' ? cs.pdef : cs.mdef;
          d.hp = Math.max(0, d.hp - Math.max(0.5, raw * 100 / (100 + defVal * 4)) * sdt);
          d.happy = Math.max(15, d.happy - 1.2 * sdt);
          if (d.hp <= 0) downDweller(d, r.incident.type === 'raider' ? '掠夺者袭击' : '危机');
        }
        if (r.incident.hp <= 0) {
          const c = roomCenterWorld(r);
          const isRaider = r.incident.type === 'raider';
          const isElite = !!r.incident.elite;
          addBurst(c.x, c.y, isElite ? '#a855f7' : '#4ade80', isElite ? 26 : 18);
          const dayMult = 1 + Math.max(0, (state.day || 1) - 1) * 0.08;
          const reward = Math.round((isRaider ? (isElite ? 160 : 80) : 30) * dayMult);
          state.caps += reward;
          let extra = '';
          if (isElite) {
            if (Math.random() < 0.5) {
              const rareW = pick(WEAPONS.filter(x => x.rarity === 'rare' || x.rarity === 'legend').filter(x => x.id !== 'ellen_shears' && x.id !== 'seele_scythe'));
              state.invWeapons.push(rareW.id);
              extra = ` + ${rareW.icon}${rareW.name}`;
            } else {
              const rareP = pick(PETS.filter(x => x.rarity !== 'common' && x.id !== 'none'));
              if (!state.invPets) state.invPets = [];
              state.invPets.push(rareP.id);
              extra = ` + ${rareP.icon}${rareP.name}`;
            }
          } else if (isRaider && Math.random() < 0.7) {
            const drop = pick(WEAPONS.slice(1, 5));
            state.invWeapons.push(drop.id);
            extra = ` + ${drop.name}`;
          }
          if (typeof ensureCodex === 'function') ensureCodex();
          addFloater(c.x, c.y - 14, `${isElite ? '精英击破' : '危机解除'} +${reward}💰${extra}`, isElite ? '#c084fc' : '#4ade80');
          r.incident = null; sfx.upgrade();
          toast(`✅ ${cfg.name} 的危机已解除！+${reward}💰${extra ? '，缴获 ' + extra : ''}`, 'warn');
        }
        continue;
      }

      if (cfg.produces && !r.ready && (hasPower || r.type === 'power')) {
        const rate = getRoomRate(r);
        if (rate > 0) {
          r.progress += rate * sdt;
          if (r.progress >= cfg.baseTime) { r.progress = cfg.baseTime; r.ready = true; }
        }
      }

      // Gym stat training
      if (r.type === 'gym' && hasPower) {
        for (const d of getDwellersInRoom(r.id)) {
          d.trainProg += sdt;
          if (d.trainProg >= 22) {
            d.trainProg = 0;
            const stat = Math.random() < 0.6 ? 'S' : 'E';
            if ((d.special[stat] || 1) < 10) {
              d.special[stat] = (d.special[stat] || 1) + 1;
              d.say = `${stat} 提升到 ${d.special[stat]}!`;
              d.sayTimer = 2.8;
              addFloater(d.x, d.y - 30, `💪 ${d.name} ${stat}+1`, '#f472b6');
              sfx.collect();
            }
          }
        }
      }
    }

    // Dwellers
    for (const d of state.dwellers) {
      if (d.sayTimer > 0) d.sayTimer -= dt;
      if (d.status === 'vault') {
        if (d.downed) {
          const rCur = getRoomById(d.roomId);
          if ((!rCur || !rCur.incident) && state.food > 5 && state.water > 5) {
            d.downedTimer = (d.downedTimer || 0) + sdt;
            if (d.downedTimer >= 35) {
              d.downed = false;
              d.downedTimer = 0;
              d.hp = Math.round(d.maxHp * 0.35);
              toast(`🩺 ${d.name} 已自主苏醒（生命 35%）`, 'ok');
            }
          }
        } else {
          if (state.food <= 0.1) {
            d.hp = Math.max(0, d.hp - 1.4 * sdt);
            if (d.hp <= 0) downDweller(d, '饥饿');
          }
          if (state.water <= 0.1) d.rad = Math.min(50, d.rad + 1.1 * sdt);
          else if (d.rad > 0) d.rad = Math.max(0, d.rad - 0.5 * sdt);
          const targetH = (state.food > 8 && state.water > 8 && hasPower) ? (hasRadio ? 99 : 92) : 42;
          d.happy += (targetH - d.happy) * Math.min(1, sdt * 0.06);
          d.walkPhase += sdt * 2.3;
        }

        const r = getRoomById(d.roomId);
        if (r) {
          const rx = layout.x0 + r.col * layout.cellW + 18;
          const rw = Math.max(10, r.width * layout.cellW - 36);
          const ty = r.row === 0 ? layout.groundY - 6 : layout.groundY + r.row * layout.cellH - 6;
          if (!d.downed) {
            d.moodTick -= sdt;
            if (d.moodTick <= 0) {
              d.moodTick = rand(4.5, 9.5);
              d.targetX = rx + Math.random() * rw;
              if (Math.random() < 0.14 && !d.sayTimer) {
                d.say = pick(r.incident ? SPEECH_LINES.incident : (SPEECH_LINES[r.type] || ['真不错']));
                d.sayTimer = 2.8;
              }
            }
          }
          if (!d.x) { d.x = d.targetX || rx + rw * 0.5; d.y = ty; }
          if (!d.downed) d.x += (d.targetX - d.x) * Math.min(1, sdt * 0.85);
          d.y += (ty - d.y) * Math.min(1, sdt * 2.0);
        }
      } else if (d.status === 'wasteland' && d.waste) {
        if (d.waste.returning) {
          d.waste.returnTime -= sdt;
          if (d.waste.returnTime <= 0) {
            const c = d.waste.caps || 0, st = d.waste.stim || 0, ra = d.waste.radaway || 0;
            state.caps += c;
            state.stim = Math.min(maxR.stim, state.stim + st);
            state.radaway = Math.min(maxR.radaway, (state.radaway || 0) + ra);
            d.status = 'vault';
            const home = state.rooms.find(r => r.type === 'quarters') || state.rooms.find(r => r.type === 'power');
            d.roomId = home ? home.id : null;
            d.waste = null; doorOpenAnim = 1;
            sfx.upgrade();
            toast(`🏠 ${d.name} 平安归来！带回 ${c} 💰${st ? `、${st} 💉` : ''}${ra ? `、${ra} ☢` : ''}`, 'warn');
            if (document.getElementById('wasteModal').classList.contains('show')) renderWasteModal();
          }
        } else {
          d.waste.time += sdt;
          d.waste.dist = (d.waste.dist || 0) + sdt * (0.04 + effStat(d, 'A') * 0.004);
          checkUnlockOutposts(d.waste.dist, true);
          d.waste.eventTimer -= sdt;
          if (d.waste.eventTimer <= 0) {
            d.waste.eventTimer = rand(4.5, 7.5);
            const ev = pick(WASTE_EVENTS);
            const c = randInt(ev.caps[0], ev.caps[1]) + Math.round((d.waste.dist || 0) * 4);
            const cs = getCombatStats(d);
            const rawD = randInt(ev.dmg[0], ev.dmg[1]);
            const defAvg = (cs.pdef + cs.mdef) * 0.5;
            const dmg = Math.max(0, Math.round(rawD * 100 / (100 + defAvg * 3.5)));
            const radGain = Math.max(2, Math.round(rand(4, 11) * Math.max(0.35, 1.15 - effStat(d, 'E') * 0.08)));
            d.waste.caps += c;
            d.waste.gear = d.waste.gear || [];
            if (ev.stim) d.waste.stim = (d.waste.stim || 0) + ev.stim;
            let gotRad = 0;
            if (Math.random() < 0.28) { gotRad = 1; d.waste.radaway = (d.waste.radaway || 0) + 1; }
            let dropTxt = '';
            if (ev.gearChance && Math.random() < ev.gearChance) {
              const rRoll = Math.random();
              if ((d.waste.dist || 0) >= 1.5 && rRoll < 0.22) {
                const pt = pick(PETS.filter(x => x.id !== 'none'));
                if (!state.invPets) state.invPets = [];
                state.invPets.push(pt.id);
                d.waste.gear.push(pt.icon + pt.name);
                dropTxt = ` +${pt.name}`;
              } else if (rRoll < 0.50) {
                const w = pick(WEAPONS.filter(x => x.id !== 'fist' && x.id !== 'ellen_shears' && x.id !== 'seele_scythe'));
                state.invWeapons.push(w.id);
                d.waste.gear.push(w.icon + w.name);
                dropTxt = ` +${w.name}`;
              } else if (rRoll < 0.80) {
                const o = pick(OUTFITS.slice(1));
                state.invOutfits.push(o.id);
                d.waste.gear.push(o.icon + o.name);
                dropTxt = ` +${o.name}`;
              } else {
                const ot = pick(OTHERS.filter(x => x.id !== 'none'));
                if (!state.invOthers) state.invOthers = [];
                state.invOthers.push(ot.id);
                d.waste.gear.push(ot.icon + ot.name);
                dropTxt = ` +${ot.name}`;
              }
            }
            d.hp = Math.max(10, d.hp - dmg);
            d.rad = clamp((d.rad || 0) + radGain, 0, 75);
            let autoTxt = '';
            if (d.hp < d.maxHp * 0.4 && (d.waste.carryStim || 0) > 0) {
              d.waste.carryStim--; d.hp = d.maxHp; autoTxt += ' · 自动注射💉';
            }
            if (d.rad >= 35 && (d.waste.carryRad || 0) > 0) {
              d.waste.carryRad--; d.rad = 0; autoTxt += ' · 自动清除辐射☢';
            }
            d.waste.logs.unshift(`[${d.waste.dist.toFixed(1)}km] ${ev.txt} (+${c}💰${ev.stim ? ` +${ev.stim}💉` : ''}${gotRad ? ' +1☢' : ''}${dropTxt}${dmg ? ` -${dmg}HP` : ''} +${radGain}辐射${autoTxt})`);
            if (d.waste.logs.length > 30) d.waste.logs.pop();
            if (typeof ensureCodex === 'function') ensureCodex();
            if (document.getElementById('wasteModal').classList.contains('show')) renderWasteModal();
          }
        }
      }
    }

    // Elevator movement (honors manual floor selection from 3D inspector!)
    const maxElevRow = Math.max(1, ...state.rooms.filter(r => r.type === 'elevator').map(r => r.row));
    const targetE = 1 + (Math.sin(globalT * 0.45) * 0.5 + 0.5) * (maxElevRow - 0.5);
    const desiredE = (state.elevatorTargetRow != null) ? state.elevatorTargetRow : targetE;
    state.elevatorY += (desiredE - state.elevatorY) * Math.min(1, sdt * 1.85);

    // Random incidents (including raiders!)
    incidentTimer -= sdt;
    if (incidentTimer <= 0) {
      incidentTimer = rand(52, 92);
      const candidates = state.rooms.filter(r => r.type !== 'elevator' && !r.incident);
      if (candidates.length) triggerIncident(pick(candidates));
    }

    // Visitors (boosted by Radio Studio!)
    visitorTimer -= sdt * (hasRadio ? 1.85 : 1);
    if (visitorTimer <= 0) {
      visitorTimer = rand(42, 70);
      if (state.dwellers.filter(d => d.status === 'door').length < 3) {
        const v = makeDweller({ status:'door', roomId:null });
        state.dwellers.push(v);
        sfx.tone(480, 0.14, 'triangle', 0.08, 120);
        toast(`🚪 新幸存者 ${v.name} 在门口敲门！`, 'warn');
      }
    }

    if (Math.floor(timeAcc * 4) !== Math.floor((timeAcc - sdt) * 4)) updateUI();
    saveTimer += dt;
    if (saveTimer >= 12) { saveTimer = 0; saveGame(); }
  }

