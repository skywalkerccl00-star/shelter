  // ==================== UI ====================
  function renderQuests() {
    const list = document.getElementById('qmList');
    if (questCollapsed) { list.innerHTML = ''; return; }
    list.innerHTML = state.quests.map((q, idx) => {
      const pct = clamp(q.prog / q.target * 100, 0, 100);
      return `<div class="qm-item ${q.done ? 'done' : ''}" data-qidx="${idx}">
        <div style="display:flex;justify-content:space-between;gap:4px">
          <span>${q.done ? '✅ ' : ''}${q.text}</span>
          <span style="color:var(--amber);font-weight:700">${q.done ? '领奖' : `${q.prog}/${q.target}`}</span>
        </div>
        <div class="qm-bar"><div class="qm-fill" style="width:${pct}%"></div></div>
      </div>`;
    }).join('');
    list.querySelectorAll('.qm-item.done').forEach(el => {
      el.addEventListener('click', () => claimQuest(Number(el.dataset.qidx)));
    });
  }

  function updateUI() {
    if (typeof state.radaway !== 'number') state.radaway = 3;
    const raEl = document.getElementById('txtRadAway'); if (raEl) raEl.textContent = state.radaway;
    if (typeof updateCodexBadge === 'function') updateCodexBadge();
    const m = getMaxResources();
    const curPop = state.dwellers.filter(d => d.status !== 'door').length;
    const vaultDs = state.dwellers.filter(d => d.status === 'vault');
    const avgHappy = vaultDs.length ? Math.round(vaultDs.reduce((s, d) => s + d.happy, 0) / vaultDs.length) : 85;

    document.getElementById('txtPower').textContent = `${Math.floor(state.power)}/${m.power}`;
    document.getElementById('txtFood').textContent  = `${Math.floor(state.food)}/${m.food}`;
    document.getElementById('txtWater').textContent = `${Math.floor(state.water)}/${m.water}`;
    document.getElementById('barPower').style.width = `${clamp(state.power / m.power * 100, 0, 100)}%`;
    document.getElementById('barFood').style.width  = `${clamp(state.food / m.food * 100, 0, 100)}%`;
    document.getElementById('barWater').style.width = `${clamp(state.water / m.water * 100, 0, 100)}%`;
    document.getElementById('pillPower').classList.toggle('low', state.power < m.power * 0.15);
    document.getElementById('pillFood').classList.toggle('low',  state.food < m.food * 0.15);
    document.getElementById('pillWater').classList.toggle('low', state.water < m.water * 0.15);
    if (typeof getNetResourceRates === 'function') {
      const nr = getNetResourceRates();
      const setRate = (id, val) => {
        const el = document.getElementById(id);
        if (!el) return;
        const r = Math.round(val * 10) / 10;
        el.textContent = `${r > 0 ? '+' : ''}${r.toFixed(1)}/s`;
        el.className = 'res-rate ' + (r > 0.05 ? 'pos' : (r < -0.05 ? 'neg' : 'flat'));
      };
      setRate('ratePower', nr.power);
      setRate('rateFood', nr.food);
      setRate('rateWater', nr.water);
    }

    document.getElementById('txtCaps').textContent = state.caps;
    document.getElementById('txtPop').textContent = `${curPop}/${m.pop}`;
    document.getElementById('txtHappy').textContent = `${avgHappy}%`;
    document.getElementById('txtStim').textContent = state.stim;
    document.getElementById('boxBadge').textContent = state.lunchboxes > 0 ? `(${state.lunchboxes})` : '';

    const wasteCount = state.dwellers.filter(d => d.status === 'wasteland').length;
    document.getElementById('wasteBadge').textContent = wasteCount ? `(${wasteCount})` : '';

    const doorCount = state.dwellers.filter(d => d.status === 'door').length;
    const da = document.getElementById('doorAlert');
    da.style.display = doorCount > 0 ? 'inline' : 'none';
    da.textContent = `🚪 ${doorCount} 位新幸存者等候接收`;

    const hint = document.getElementById('hintBanner');
    const cancelBtn = document.getElementById('btnCancelMode');
    if (buildType) {
      hint.textContent = `建造模式：点击发光空位建造「${ROOM_TYPES[buildType].name}」`;
      hint.classList.add('show'); cancelBtn.style.display = 'inline-flex';
    } else if (selectedDwellerId) {
      const d = state.dwellers.find(x => x.id === selectedDwellerId);
      hint.textContent = d ? `已选中 ${d.name}：点击任意房间调派` : '';
      hint.classList.add('show'); cancelBtn.style.display = 'inline-flex';
    } else {
      hint.classList.remove('show'); cancelBtn.style.display = 'none';
    }
    renderQuests();
  }

  function renderBuildGrid() {
    const grid = document.getElementById('buildGrid');
    grid.innerHTML = '';
    for (const id of Object.keys(ROOM_TYPES)) {
      const cfg = ROOM_TYPES[id];
      if (!cfg.buildable) continue;
      const cost = getBuildCost(id);
      const card = document.createElement('button');
      card.className = 'build-card' + (buildType === id ? ' selected' : '') + (state.caps < cost ? ' cant-afford' : '');
      card.innerHTML = `<div class="bc-title"><span>${cfg.icon} ${cfg.name}</span></div><div class="bc-cost">💰 ${cost}</div><div class="bc-desc">${cfg.desc}</div>`;
      card.addEventListener('click', () => {
        sfx.click();
        buildType = (buildType === id) ? null : id;
        selectedRoomId = null; selectedDwellerId = null; closeInspector();
        if (buildType) {
          document.getElementById('buildDrawer').classList.remove('show');
          toast(`已选择「${cfg.name}」，点击画面发光空位即可建造`, 'warn');
        }
        renderBuildGrid(); updateUI();
      });
      grid.appendChild(card);
    }
  }

  function closeInspector() { selectedRoomId = null; document.getElementById('inspector').classList.remove('show'); }

  function renderInspector() {
    const panel = document.getElementById('inspector'), body = document.getElementById('inspBody');
    const room = getRoomById(selectedRoomId);
    if (!room) { panel.classList.remove('show'); return; }
    const cfg = ROOM_TYPES[room.type];
    document.getElementById('inspTitle').textContent = `${cfg.icon} ${cfg.name} ${room.level > 1 ? 'Lv.' + room.level : ''}`;
    const workers = getDwellersInRoom(room.id), maxW = getRoomMaxWorkers(room);

    let html = `<div class="insp-desc">${cfg.desc}</div>`;
    if (cfg.produces) {
      const upCost = room.level < 3 ? Math.round(cfg.cost * room.width * (room.level === 1 ? 1.4 : 2.3)) : null;
      html += `<div class="insp-stats">
        <div class="insp-stat">单次产出<b>${getRoomYield(room)} ${cfg.icon}</b></div>
        <div class="insp-stat">人员 / 上限<b>${workers.length} / ${maxW}</b></div>
        <div class="insp-stat">房间规模<b>${room.width} 格 · Lv.${room.level}</b></div>
        <div class="insp-stat">极速风险<b>${Math.round(room.rushRisk)}%</b></div>
      </div>`;
      if (workers.length) html += `<div class="dweller-chips">` + workers.map(d => `<div class="dw-chip" data-dw="${d.id}">${d.gender==='M'?'👨':'👩'} ${d.name} (${effStat(d, cfg.stat)})</div>`).join('') + `</div>`;
      html += `<div class="insp-btns">`;
      html += `<button class="insp-btn warn" id="btnInspElev3D">🧊 3D 检视</button>`;
      if (room.ready) html += `<button class="insp-btn" id="btnInspCollect">✨ 收集</button>`;
      html += `<button class="insp-btn warn" id="btnInspRush">⚡ 极速生产</button>`;
      if (upCost) html += `<button class="insp-btn" id="btnInspUpgrade" ${state.caps < upCost ? 'disabled' : ''}>⬆ 升级 (${upCost}💰)</button>`;
      html += `<button class="insp-btn danger" id="btnInspDestroy">拆除</button></div>`;
    } else if (room.type === 'door') {
      const visitors = state.dwellers.filter(d => d.status === 'door');
      html += `<div class="insp-stats"><div class="insp-stat">门口等待<b>${visitors.length} 人</b></div><div class="insp-stat">废土探险<b>${state.dwellers.filter(d=>d.status==='wasteland').length} 人</b></div></div>`;
      if (visitors.length) html += `<div class="insp-btns">` + visitors.map(v => `<button class="insp-btn" data-accept="${v.id}">接收 ${v.name}</button>`).join('') + `</div>`;
      html += `<div class="insp-btns" style="margin-top:6px"><button class="insp-btn warn" id="btnOpenWaste">🏜 派遣废土探险</button><button class="insp-btn warn" id="btnInspElev3D">🧊 3D 检视</button></div>`;
    } else {
      const upCost = (room.type !== 'elevator' && room.level < 3) ? Math.round(cfg.cost * room.width * (room.level === 1 ? 1.4 : 2.3)) : null;
      html += `<div class="insp-stats"><div class="insp-stat">规模<b>${room.width} 格 · Lv.${room.level}</b></div><div class="insp-stat">人员<b>${workers.length} / ${maxW}</b></div></div>`;
      if (workers.length) html += `<div class="dweller-chips">` + workers.map(d => `<div class="dw-chip" data-dw="${d.id}">${d.gender==='M'?'👨':'👩'} ${d.name}</div>`).join('') + `</div>`;
      html += `<div class="insp-btns"><button class="insp-btn warn" id="btnInspElev3D">🧊 3D 检视</button>${upCost ? `<button class="insp-btn" id="btnInspUpgrade" ${state.caps < upCost ? 'disabled' : ''}>⬆ 升级 (${upCost}💰)</button>` : ''}<button class="insp-btn danger" id="btnInspDestroy">拆除</button></div>`;
    }

    body.innerHTML = html; panel.classList.add('show');
    const bC = document.getElementById('btnInspCollect'); if (bC) bC.onclick = () => { collectRoom(room); renderInspector(); };
    const bR = document.getElementById('btnInspRush'); if (bR) bR.onclick = () => rushRoom(room);
    const bU = document.getElementById('btnInspUpgrade'); if (bU) bU.onclick = () => upgradeRoom(room);
    const bD = document.getElementById('btnInspDestroy'); if (bD) bD.onclick = () => destroyRoom(room);
    const bW = document.getElementById('btnOpenWaste'); if (bW) bW.onclick = () => { closeInspector(); openWasteModal(); };
    const bE3D = document.getElementById('btnInspElev3D'); if (bE3D) bE3D.onclick = () => { closeInspector(); openElev3DModal(room.id); };
    body.querySelectorAll('[data-accept]').forEach(b => b.onclick = () => { const v = state.dwellers.find(x => x.id === Number(b.dataset.accept)); if (v) acceptVisitor(v); renderInspector(); });
    body.querySelectorAll('[data-dw]').forEach(c => c.onclick = () => {
      const d = state.dwellers.find(x => x.id === Number(c.dataset.dw));
      if (!d) return;
      sfx.click(); closeInspector(); openDwellerCard(d.id);
    });
  }

  function openDwellerModal() {
    const list = document.getElementById('dwellerList'); list.innerHTML = '';
    for (const d of state.dwellers) {
      const r = getRoomById(d.roomId);
      const w = getWeapon(d.weapon), o = getOutfit(d.outfit);
      const loc = d.status === 'door' ? '🚪 门口' : d.status === 'wasteland' ? '🏜 废土' : (r ? `${ROOM_TYPES[r.type].icon}${ROOM_TYPES[r.type].name}` : '闲置');
      const row = document.createElement('div'); row.className = 'list-row';
      row.innerHTML = `
        <div>
          <b style="color:${d.legend ? '#facc15' : (d.gender==='M' ? '#93c5fd' : '#f9a8d4')}">${d.legend ? '★' : (d.gender==='M' ? '♂' : '♀')} ${d.name}</b>
          <span style="color:var(--muted);margin-left:5px">Lv.${d.level} · HP ${Math.round(d.hp)} · ${loc}</span>
          <div style="font-size:11px;color:var(--muted);margin-top:2px">
            S:${effStat(d,'S')} P:${effStat(d,'P')} E:${effStat(d,'E')} C:${effStat(d,'C')} I:${effStat(d,'I')} A:${effStat(d,'A')} · ${w.icon}${w.name} / ${o.icon}${o.name}
          </div>
        </div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end">
          ${d.status === 'door' ? `<button class="insp-btn" data-act="accept">接收</button>` : ''}
          ${d.status === 'vault' ? `<button class="insp-btn warn" data-act="gear">装备</button>` : ''}
          ${d.status === 'vault' && (d.hp < 95 || d.rad > 5) ? `<button class="insp-btn" data-act="heal">治疗</button>` : ''}
          ${d.status === 'vault' ? `<button class="insp-btn" data-act="pick">调派</button>` : ''}
        </div>
      `;
      const bA = row.querySelector('[data-act="accept"]'); if (bA) bA.onclick = () => { acceptVisitor(d); openDwellerModal(); };
      const bG = row.querySelector('[data-act="gear"]'); if (bG) bG.onclick = () => openDwellerCard(d.id);
      const bH = row.querySelector('[data-act="heal"]'); if (bH) bH.onclick = () => { healDweller(d); openDwellerModal(); };
      const bP = row.querySelector('[data-act="pick"]'); if (bP) bP.onclick = () => {
        selectedDwellerId = d.id; buildType = null;
        document.getElementById('buildDrawer').classList.remove('show');
        document.getElementById('dwellerModal').classList.remove('show');
        closeInspector(); toast(`已选中 ${d.name}，点击任意房间调派`); updateUI();
      };
      list.appendChild(row);
    }
    document.getElementById('dwellerModal').classList.add('show');
  }

  let wasteTab = 'active';
  const wasteLoadout = {};

  function renderWasteModal() {
    const body = document.getElementById('wasteBody');
    const explorers = state.dwellers.filter(d => d.status === 'wasteland');
    const candidates = state.dwellers.filter(d => d.status === 'vault');
    if (wasteTab === 'active' && !explorers.length) wasteTab = 'dispatch';

    let html = `
      <div class="w-tabs">
        <button class="w-tab ${wasteTab === 'active' ? 'active' : ''}" data-wtab="active">探索中 (${explorers.length})</button>
        <button class="w-tab ${wasteTab === 'dispatch' ? 'active' : ''}" data-wtab="dispatch">派遣居民 (${candidates.length})</button>
        <div style="margin-left:auto;font-size:11px;color:#cbd5e1;display:flex;gap:8px;align-items:center;">
          <span>库存 💉<b style="color:#f87171">${state.stim}</b></span>
          <span>☢<b style="color:#a3e635">${state.radaway || 0}</b></span>
        </div>
      </div>`;

    if (wasteTab === 'active') {
      if (!explorers.length) {
        html += `<div class="insp-desc">目前没有居民在废土探险，切到「派遣居民」出发吧！</div>`;
      }
      for (const d of explorers) {
        const w = d.waste;
        const hpPct = clamp((d.hp / d.maxHp) * 100, 0, 100);
        const radPct = clamp(d.rad || 0, 0, 75);
        const gearHtml = (w.gear || []).map(g => `<span class="w-pill w-gear-tag">${g}</span>`).join('');
        html += `<div class="w-card">
          <div class="w-card-head">
            <div>
              <b style="font-size:13px;color:#f8fafc">${d.legend ? '⭐' : ''}${d.name}</b>
              <span style="font-size:11px;color:#94a3b8;margin-left:6px">📍 ${(w.dist || 0).toFixed(1)} km · ${Math.round(w.time || 0)}s</span>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap">
              <button class="insp-btn" style="padding:3px 7px;font-size:10.5px" data-wstim="${d.id}" ${d.hp >= d.maxHp || ((w.carryStim || 0) <= 0 && state.stim <= 0) ? 'disabled' : ''}>💉 ${w.carryStim || 0}</button>
              <button class="insp-btn" style="padding:3px 7px;font-size:10.5px;border-color:#a3e635;color:#bef264" data-wrad="${d.id}" ${(d.rad || 0) <= 0 || ((w.carryRad || 0) <= 0 && (state.radaway || 0) <= 0) ? 'disabled' : ''}>☢ ${w.carryRad || 0}</button>
              <button class="insp-btn warn" style="padding:3px 8px;font-size:10.5px" data-recall="${d.id}" ${w.returning ? 'disabled' : ''}>${w.returning ? `返程 ${Math.ceil(w.returnTime)}s` : '召回'}</button>
            </div>
          </div>
          <div class="w-bar" title="HP ${Math.round(d.hp)}/${d.maxHp} · 辐射 ${Math.round(d.rad || 0)}%">
            <div class="w-hp-fill" style="width:${hpPct}%"></div>
            ${radPct > 0 ? `<div class="w-rad-fill" style="width:${radPct}%"></div>` : ''}
          </div>
          <div class="w-pills">
            <span class="w-pill">HP ${Math.round(d.hp)}/${d.maxHp}</span>
            <span class="w-pill" style="color:#a3e635">辐射 ${Math.round(d.rad || 0)}%</span>
            <span class="w-pill">💰 +${w.caps || 0}</span>
            <span class="w-pill">💉 +${w.stim || 0}</span>
            <span class="w-pill">☢ +${w.radaway || 0}</span>
            ${gearHtml}
          </div>
          <div class="w-log">${(w.logs || []).slice(0, 10).join('<br>')}</div>
        </div>`;
      }
    } else {
      html += `<div class="insp-desc" style="margin-bottom:6px">耐力（E）降低辐射累积，双防降低受伤；携带的 💉/☢ 会在危急时自动使用，返程时退回未用物资。</div>`;
      for (const d of candidates) {
        if (!wasteLoadout[d.id]) wasteLoadout[d.id] = { stim: Math.min(1, state.stim), rad: Math.min(1, state.radaway || 0) };
        const lo = wasteLoadout[d.id];
        lo.stim = Math.min(lo.stim, state.stim);
        lo.rad = Math.min(lo.rad, state.radaway || 0);
        const cs = getCombatStats(d);
        const wp = getWeapon(d.weapon);
        html += `<div class="w-card">
          <div class="w-card-head">
            <div>
              <b style="font-size:12.5px;color:#f8fafc">${d.legend ? '⭐' : ''}${d.name}</b>
              <span style="font-size:10.5px;color:#94a3b8;margin-left:5px">Lv.${d.level} · E:${effStat(d,'E')} · 攻${cs.atk} 物${cs.pdef}/魔${cs.mdef}</span>
              <div style="font-size:10.5px;color:#cbd5e1;margin-top:2px">${wp.icon}${wp.name} · HP ${Math.round(d.hp)}/${d.maxHp} · <span style="color:#a3e635">辐射 ${Math.round(d.rad || 0)}%</span></div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="w-stepper">💉<button class="w-step-btn" data-los="${d.id}" data-d="-1">−</button><b>${lo.stim}</b><button class="w-step-btn" data-los="${d.id}" data-d="1">+</button></span>
              <span class="w-stepper">☢<button class="w-step-btn" data-lor="${d.id}" data-d="-1">−</button><b>${lo.rad}</b><button class="w-step-btn" data-lor="${d.id}" data-d="1">+</button></span>
              <button class="insp-btn" style="padding:4px 10px" data-send="${d.id}">出发</button>
            </div>
          </div>
        </div>`;
      }
    }

    body.innerHTML = html;
    body.querySelectorAll('[data-wtab]').forEach(b => b.onclick = () => { sfx.click(); wasteTab = b.dataset.wtab; renderWasteModal(); });
    body.querySelectorAll('[data-los]').forEach(b => b.onclick = () => {
      const id = Number(b.dataset.los), delta = Number(b.dataset.d);
      if (!wasteLoadout[id]) wasteLoadout[id] = { stim: 0, rad: 0 };
      wasteLoadout[id].stim = clamp(wasteLoadout[id].stim + delta, 0, Math.min(5, state.stim));
      renderWasteModal();
    });
    body.querySelectorAll('[data-lor]').forEach(b => b.onclick = () => {
      const id = Number(b.dataset.lor), delta = Number(b.dataset.d);
      if (!wasteLoadout[id]) wasteLoadout[id] = { stim: 0, rad: 0 };
      wasteLoadout[id].rad = clamp(wasteLoadout[id].rad + delta, 0, Math.min(5, state.radaway || 0));
      renderWasteModal();
    });
    body.querySelectorAll('[data-recall]').forEach(b => b.onclick = () => {
      const d = state.dwellers.find(x => x.id === Number(b.dataset.recall));
      if (d) recallFromWasteland(d);
    });
    body.querySelectorAll('[data-wstim]').forEach(b => b.onclick = () => {
      const d = state.dwellers.find(x => x.id === Number(b.dataset.wstim));
      if (!d || !d.waste || d.hp >= d.maxHp) return;
      if ((d.waste.carryStim || 0) > 0) d.waste.carryStim--;
      else if (state.stim > 0) state.stim--;
      else return;
      d.hp = d.maxHp; sfx.collect();
      d.waste.logs.unshift(`[现场补给] 💉 注射治疗针，生命值已满`);
      updateUI(); renderWasteModal(); saveGame();
    });
    body.querySelectorAll('[data-wrad]').forEach(b => b.onclick = () => {
      const d = state.dwellers.find(x => x.id === Number(b.dataset.wrad));
      if (!d || !d.waste || (d.rad || 0) <= 0) return;
      if ((d.waste.carryRad || 0) > 0) d.waste.carryRad--;
      else if ((state.radaway || 0) > 0) state.radaway--;
      else return;
      d.rad = 0; sfx.collect();
      d.waste.logs.unshift(`[现场补给] ☢ 使用消辐宁，辐射已清零`);
      updateUI(); renderWasteModal(); saveGame();
    });
    body.querySelectorAll('[data-send]').forEach(b => b.onclick = () => {
      const id = Number(b.dataset.send);
      const d = state.dwellers.find(x => x.id === id);
      if (!d) return;
      const lo = wasteLoadout[id] || { stim: 0, rad: 0 };
      sendToWasteland(d, lo.stim, lo.rad);
      wasteTab = 'active';
      renderWasteModal();
    });
  }
  function openWasteModal() { renderWasteModal(); document.getElementById('wasteModal').classList.add('show'); }

  // ==================== INPUT ====================
  let isRotated = false;
  const getCanvasPos = e => {
    if (isRotated) {
      const vw = window.innerWidth;
      const topH = document.getElementById('topbar').offsetHeight || 0;
      return { x: e.clientY, y: (vw - e.clientX) - topH };
    }
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function setLandscapeMode(enable) {
    const app = document.getElementById('app');
    isRotated = !!enable;
    app.classList.toggle('force-landscape', isRotated);
    const btn = document.getElementById('btnRotate');
    if (btn) {
      btn.classList.toggle('active', isRotated);
      btn.textContent = isRotated ? '↻ 竖屏' : '↻ 横屏';
    }
    if (enable && document.documentElement.requestFullscreen) {
      // Optional native fullscreen + orientation lock (ignored if blocked)
      try {
        const sc = screen.orientation;
        if (sc && sc.lock) sc.lock('landscape').catch(() => {});
      } catch (e) {}
    }
    requestAnimationFrame(() => resize());
  }

  function autoLandscapeCheck() {
    const portrait = window.innerHeight > window.innerWidth;
    setLandscapeMode(portrait);
  }

  const activePointers = new Map();
  let isPanning = false;
  let panLastPos = { x: 0, y: 0 };
  let pinchLastDist = 0;

  function getPinchInfo() {
    const pts = [...activePointers.values()];
    if (pts.length < 2) return null;
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    return {
      dist: Math.hypot(dx, dy),
      cx: (pts[0].x + pts[1].x) * 0.5,
      cy: (pts[0].y + pts[1].y) * 0.5
    };
  }

  canvas.addEventListener('pointerdown', e => {
    if (!started) return;
    sfx.unlock();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    const pos = getCanvasPos(e);
    activePointers.set(e.pointerId, pos);

    if (activePointers.size === 2) {
      const pi = getPinchInfo();
      pinchLastDist = pi ? pi.dist : 0;
      draggingDwellerId = null;
      isPanning = false;
      return;
    }

    const wpos = screenToWorld(pos.x, pos.y);
    pointerX = wpos.x; pointerY = wpos.y;
    dragStartPos = pos;
    panLastPos = pos;
    isPanning = false;

    if (!buildType && !selectedDwellerId) {
      for (const d of state.dwellers) {
        if (d.status !== 'vault') continue;
        const hitH = getDwellerVisualHeight() * getDwellerHeightScale(d);
        if (Math.hypot(wpos.x - d.x, wpos.y - (d.y - hitH * 0.5)) < Math.max(20, hitH * 0.58)) {
          draggingDwellerId = d.id;
          return;
        }
      }
    }
  });

  canvas.addEventListener('pointermove', e => {
    const pos = getCanvasPos(e);
    if (activePointers.has(e.pointerId)) activePointers.set(e.pointerId, pos);

    // 2-finger pinch zoom + pan
    if (activePointers.size >= 2) {
      const pi = getPinchInfo();
      if (pi && pinchLastDist > 10) {
        const ratio = pi.dist / pinchLastDist;
        setZoom(cam.zoom * ratio, pi.cx, pi.cy);
      }
      pinchLastDist = pi ? pi.dist : 0;
      return;
    }

    const wpos = screenToWorld(pos.x, pos.y);
    pointerX = wpos.x; pointerY = wpos.y;
    hoverCell = screenToCell(wpos.x, wpos.y);

    // 1-finger / mouse pan when not dragging a dweller
    if (activePointers.size === 1 && !draggingDwellerId && started) {
      const moved = Math.hypot(pos.x - dragStartPos.x, pos.y - dragStartPos.y);
      if (moved > 8) {
        isPanning = true;
        document.getElementById('stage').classList.add('panning');
      }
      if (isPanning) {
        const dx = pos.x - panLastPos.x;
        const dy = pos.y - panLastPos.y;
        cam.x -= dx / cam.zoom;
        cam.y -= dy / cam.zoom;
        clampCam();
      }
      panLastPos = pos;
    }
  });

  function handlePointerEnd(e) {
    const pos = getCanvasPos(e);
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) pinchLastDist = 0;
    if (!started) return;

    if (isPanning) {
      if (activePointers.size === 0) {
        isPanning = false;
        document.getElementById('stage').classList.remove('panning');
      }
      return;
    }

    const moved = Math.hypot(pos.x - dragStartPos.x, pos.y - dragStartPos.y);
    const wpos = screenToWorld(pos.x, pos.y);
    const cell = screenToCell(wpos.x, wpos.y);
    const isDoorZone = wpos.y < layout.groundY && wpos.x >= layout.x0 && wpos.x <= layout.x0 + layout.cellW;
    const clickedRoom = isDoorZone ? state.rooms.find(r => r.type === 'door') : getRoomAt(cell.row, cell.col);

    if (draggingDwellerId && moved > 12) {
      const did = draggingDwellerId; draggingDwellerId = null;
      if (clickedRoom && clickedRoom.type !== 'elevator') assignDwellerToRoom(did, clickedRoom.id);
      return;
    }
    const tappedDwellerId = draggingDwellerId;
    draggingDwellerId = null;

    if (moved > 12) return;
    if (tappedDwellerId && !buildType && !selectedDwellerId) {
      sfx.click();
      openDwellerCard(tappedDwellerId);
      return;
    }
    if (buildType) { tryBuildRoom(cell.row, cell.col, buildType); return; }
    if (selectedDwellerId) {
      if (clickedRoom && clickedRoom.type !== 'elevator') assignDwellerToRoom(selectedDwellerId, clickedRoom.id);
      else { selectedDwellerId = null; updateUI(); }
      return;
    }
    for (const d of state.dwellers) {
      const vHitH = getDwellerVisualHeight() * getDwellerHeightScale(d);
      if (d.status === 'door' && Math.hypot(wpos.x - d.x, wpos.y - (d.y - vHitH * 0.5)) < Math.max(28, vHitH * 0.65)) { acceptVisitor(d); return; }
    }
    if (clickedRoom) {
      if (clickedRoom.ready && !clickedRoom.incident) collectRoom(clickedRoom);
      else { sfx.click(); selectedRoomId = clickedRoom.id; renderInspector(); }
    } else closeInspector();
  }

  canvas.addEventListener('pointerup', handlePointerEnd);
  canvas.addEventListener('pointercancel', handlePointerEnd);

  // Mouse wheel zoom
  canvas.addEventListener('wheel', e => {
    if (!started) return;
    e.preventDefault();
    const pos = getCanvasPos(e);
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom(cam.zoom * factor, pos.x, pos.y);
  }, { passive: false });

  // On-screen zoom buttons
  document.getElementById('btnZoomIn').addEventListener('click', () => { sfx.click(); setZoom(cam.zoom * 1.2); });
  document.getElementById('btnZoomOut').addEventListener('click', () => { sfx.click(); setZoom(cam.zoom / 1.2); });
  document.getElementById('btnZoomReset').addEventListener('click', () => { sfx.click(); resetCamera(); });

  window.addEventListener('keydown', e => {
    if (!started) return;
    if (e.key === 'Escape') { buildType = null; selectedDwellerId = null; document.getElementById('buildDrawer').classList.remove('show'); closeInspector(); updateUI(); }
    else if (e.key === ' ') { e.preventDefault(); collectAll(); }
  });

  function formatOfflineDur(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (h > 0 && m > 0) return `${h} 小时 ${m} 分钟`;
    if (h > 0) return `${h} 小时`;
    return `${Math.max(1, m)} 分钟`;
  }

  function closeOfflineModal() {
    const el = document.getElementById('offlineModal');
    if (el) el.classList.remove('show');
    pendingOfflineReport = null;
    saveGame();
  }

  function showOfflineReportModal(report) {
    if (!report) return;
    const modal = document.getElementById('offlineModal');
    const title = document.getElementById('offlineTitle');
    const body = document.getElementById('offlineBody');
    if (!modal || !body) return;
    const durStr = formatOfflineDur(report.elapsedSec) + (report.capped ? '（已达 8 小时上限）' : '');
    if (title) title.textContent = `⏱ 欢迎回来 · 离线 ${durStr}`;

    const g = report.gains;
    const pills = [];
    if (g.power > 0) pills.push(`<span class="stat-chip" style="color:var(--amber)">⚡ +${g.power}</span>`);
    if (g.food > 0) pills.push(`<span class="stat-chip" style="color:var(--food)">🍖 +${g.food}</span>`);
    if (g.water > 0) pills.push(`<span class="stat-chip" style="color:var(--water)">💧 +${g.water}</span>`);
    if (g.stim > 0) pills.push(`<span class="stat-chip" style="color:#f87171">💉 +${g.stim}</span>`);
    if (g.radaway > 0) pills.push(`<span class="stat-chip" style="color:#a3e635">☢ +${g.radaway}</span>`);
    if (g.caps > 0) pills.push(`<span class="stat-chip" style="color:var(--amber)">💰 +${g.caps}</span>`);

    const w = report.wasteSummary;
    const parts = [];
    if (pills.length) {
      parts.push(`<div style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 10px">${pills.join('')}</div>`);
    } else {
      parts.push(`<div style="margin:6px 0 10px;color:var(--muted)">避难所仓库已满，未产生额外资源增量。</div>`);
    }

    const wLines = [];
    if (w.returned.length) wLines.push(`🏠 平安归来：${w.returned.join('、')}`);
    if (w.distanceKm > 0.05) wLines.push(`🏜 废土推进 +${w.distanceKm.toFixed(1)} km（触发 ${w.events} 次事件${w.caps > 0 ? `，探索暂存 +${w.caps} 💰` : ''}）`);
    if (w.gearDrops.length) wLines.push(`🎒 发现装备：${w.gearDrops.slice(0, 6).join('、')}${w.gearDrops.length > 6 ? ` 等 ${w.gearDrops.length} 件` : ''}`);
    if (wLines.length) {
      parts.push(`<div style="border-top:1px solid rgba(148,163,184,0.22);padding-top:8px;display:flex;flex-direction:column;gap:4px;font-size:12px;color:#e2e8f0">${wLines.map(x => `<div>${x}</div>`).join('')}</div>`);
    }
    parts.push(`<div style="margin-top:8px;font-size:11px;color:var(--muted)">离线期间不会发生突袭、饥饿或掉血，物资已安全入库。</div>`);
    body.innerHTML = parts.join('');
    modal.classList.add('show');

    const toastBits = [];
    if (g.power > 0) toastBits.push(`⚡+${g.power}`);
    if (g.food > 0) toastBits.push(`🍖+${g.food}`);
    if (g.water > 0) toastBits.push(`💧+${g.water}`);
    if (g.stim > 0) toastBits.push(`💉+${g.stim}`);
    if (g.radaway > 0) toastBits.push(`☢+${g.radaway}`);
    if (g.caps > 0) toastBits.push(`💰+${g.caps}`);
    if (w.distanceKm > 0.05) toastBits.push(`废土+${w.distanceKm.toFixed(1)}km`);
    toast(`⏱ 离线 ${formatOfflineDur(report.elapsedSec)} 结算：${toastBits.join(' ') || '已同步'}`, 'ok');
  }

  const _btnCloseOffline = document.getElementById('btnCloseOffline');
  if (_btnCloseOffline) _btnCloseOffline.addEventListener('click', () => { sfx.click(); closeOfflineModal(); });
  const _btnClaimOffline = document.getElementById('btnClaimOffline');
  if (_btnClaimOffline) _btnClaimOffline.addEventListener('click', () => { sfx.collect(); closeOfflineModal(); });

  document.getElementById('btnStart').addEventListener('click', () => {
    sfx.unlock(); sfx.upgrade(); started = true;
    document.getElementById('titleOverlay').style.display = 'none';
    if (pendingOfflineReport) {
      showOfflineReportModal(pendingOfflineReport);
    } else if (state.lunchboxes > 0) {
      toast(`🎁 还有 ${state.lunchboxes} 个免费「午餐盒」等你开启！`, 'warn');
    }
  });
  document.getElementById('questToggle').addEventListener('click', () => {
    questCollapsed = !questCollapsed;
    document.getElementById('qmArrow').textContent = questCollapsed ? '▸' : '▾';
    renderQuests();
  });
  document.getElementById('btnBuild').addEventListener('click', () => {
    sfx.unlock(); sfx.click();
    const d = document.getElementById('buildDrawer'), show = !d.classList.contains('show');
    d.classList.toggle('show', show); closeInspector();
    if (show) renderBuildGrid(); else { buildType = null; updateUI(); }
  });
  document.getElementById('btnCloseBuild').addEventListener('click', () => { buildType = null; document.getElementById('buildDrawer').classList.remove('show'); updateUI(); });
  document.getElementById('btnCloseInsp').addEventListener('click', closeInspector);
  document.getElementById('btnDwellers').addEventListener('click', () => { sfx.click(); openDwellerModal(); });
  document.getElementById('btnCloseDwellers').addEventListener('click', () => document.getElementById('dwellerModal').classList.remove('show'));
  document.getElementById('btnWaste').addEventListener('click', () => { sfx.click(); openWasteModal(); });
  document.getElementById('btnCloseWaste').addEventListener('click', () => document.getElementById('wasteModal').classList.remove('show'));
  document.getElementById('btnCloseDC').addEventListener('click', () => document.getElementById('dwellerCardModal').classList.remove('show'));
  document.getElementById('btnCloseGear').addEventListener('click', () => { document.getElementById('gearModal').classList.remove('show'); if (document.getElementById('dwellerCardModal').classList.contains('show') && gearTargetDwellerId) openDwellerCard(gearTargetDwellerId); });

  const _btnViewMenu = document.getElementById('btnViewMenu');
  const _viewMenu = document.getElementById('viewMenu');
  if (_btnViewMenu && _viewMenu) {
    _btnViewMenu.addEventListener('click', e => {
      e.stopPropagation();
      sfx.click();
      const open = _viewMenu.classList.toggle('show');
      _btnViewMenu.classList.toggle('active', open);
      _btnViewMenu.textContent = open ? '⚙ 视角 ▾' : '⚙ 视角 ▴';
      if (open) {
        const bRect = _btnViewMenu.getBoundingClientRect();
        const barRect = document.getElementById('bottombar').getBoundingClientRect();
        if (!isRotated) {
          const menuW = _viewMenu.offsetWidth || 140;
          const maxLeft = Math.max(8, Math.round(barRect.width - menuW - 8));
          const rawLeft = Math.max(8, Math.round(bRect.left - barRect.left));
          _viewMenu.style.left = `${Math.min(rawLeft, maxLeft)}px`;
        } else {
          _viewMenu.style.left = '';
        }
      }
    });
    _viewMenu.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.id === 'btnCamMode') return; // allow rapid toggle inside menu
        _viewMenu.classList.remove('show');
        _btnViewMenu.classList.remove('active');
        _btnViewMenu.textContent = '⚙ 视角 ▴';
      });
    });
    document.addEventListener('click', e => {
      if (_viewMenu.classList.contains('show') && !_viewMenu.contains(e.target) && e.target !== _btnViewMenu) {
        _viewMenu.classList.remove('show');
        _btnViewMenu.classList.remove('active');
        _btnViewMenu.textContent = '⚙ 视角 ▴';
      }
    });
  }

