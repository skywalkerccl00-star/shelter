  // ==================== LOOP ====================
  let lastT = 0, rafId = null;
  function loop(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
    lastT = t; stepSim(dt); if (fpsState.open) renderFPSFrame(dt); else render();
    rafId = requestAnimationFrame(loop);
  }
  window.addEventListener('resize', () => {
    if (window.innerHeight > window.innerWidth && !userManuallySetOrientation) setLandscapeMode(true);
    else if (window.innerWidth >= window.innerHeight && isRotated) setLandscapeMode(false);
    resize();
  });
  let userManuallySetOrientation = false;

  // ==================== CODEX / 图鉴系统 ====================
  let codexTab = 'weapon';
  function ensureCodex() {
    if (!state.codex) {
      state.codex = { weapon: [], outfit: [], pet: [], other: [], room: [], dweller: [] };
    }
    if (!state.codex.dweller) state.codex.dweller = [];
    const add = (cat, id) => {
      if (!id || id === 'none') return;
      if (!state.codex[cat].includes(id)) state.codex[cat].push(id);
    };
    // Sync from built rooms, equipped dwellers, and inventory
    state.rooms.forEach(r => add('room', r.type));
    state.dwellers.forEach(d => {
      add('dweller', d.name);
      add('weapon', d.weapon);
      add('outfit', d.outfit);
      add('pet', d.pet);
      add('other', d.other);
    });
    (state.invWeapons || []).forEach(id => add('weapon', id));
    (state.invOutfits || []).forEach(id => add('outfit', id));
    (state.invPets || []).forEach(id => add('pet', id));
    (state.invOthers || []).forEach(id => add('other', id));
    if (state.inventory) {
      (state.inventory.weapons || []).forEach(id => add('weapon', id));
      (state.inventory.outfits || []).forEach(id => add('outfit', id));
      (state.inventory.pets || []).forEach(id => add('pet', id));
      (state.inventory.others || []).forEach(id => add('other', id));
    }
    return state.codex;
  }

  function getCodexCatalogs() {
    return {
      weapon: { label: '武器', items: WEAPONS },
      outfit: { label: '服装', items: OUTFITS },
      pet:    { label: '宠物', items: PETS.filter(x => x.id !== 'none') },
      other:  { label: '其他', items: OTHERS.filter(x => x.id !== 'none') },
      room:   { label: '房间', items: Object.values(ROOM_TYPES) },
      dweller:{
        label: '角色',
        items: [
          ...LEGEND_NAMES.map(n => ({ id: n, name: n, icon: '⭐', gender: '传说', rarity: 'legend', isLegend: true })),
          ...MALE_NAMES.map(n => ({ id: n, name: n, icon: '👨', gender: '男', rarity: 'common', isLegend: false })),
          ...FEMALE_NAMES.map(n => ({ id: n, name: n, icon: '👩', gender: '女', rarity: 'common', isLegend: false }))
        ]
      }
    };
  }

  function updateCodexBadge() {
    const cdx = ensureCodex();
    const cats = getCodexCatalogs();
    let got = 0, total = 0;
    Object.keys(cats).forEach(k => {
      total += cats[k].items.length;
      got += cats[k].items.filter(it => cdx[k].includes(it.id)).length;
    });
    const el = document.getElementById('codexBadge');
    if (el) el.textContent = `${got}/${total}`;
  }

  function openCodexModal() {
    ensureCodex();
    document.getElementById('codexModal').classList.add('show');
    renderCodexModal();
  }

  function closeCodexModal() {
    document.getElementById('codexModal').classList.remove('show');
  }

  function renderCodexModal() {
    const cdx = ensureCodex();
    const cats = getCodexCatalogs();
    let totalGot = 0, totalAll = 0;
    Object.keys(cats).forEach(k => {
      totalAll += cats[k].items.length;
      totalGot += cats[k].items.filter(it => cdx[k].includes(it.id)).length;
    });
    const pct = totalAll ? Math.round((totalGot / totalAll) * 100) : 0;
    document.getElementById('codexProgFill').style.width = `${pct}%`;
    document.getElementById('codexProgTxt').textContent = `总收集进度：${totalGot} / ${totalAll} (${pct}%)`;

    const tabsEl = document.getElementById('codexTabs');
    tabsEl.innerHTML = '';
    Object.keys(cats).forEach(k => {
      const got = cats[k].items.filter(it => cdx[k].includes(it.id)).length;
      const btn = document.createElement('button');
      btn.className = 'codex-tab' + (codexTab === k ? ' active' : '');
      btn.textContent = `${cats[k].label} ${got}/${cats[k].items.length}`;
      btn.onclick = () => { sfx.click(); codexTab = k; renderCodexModal(); };
      tabsEl.appendChild(btn);
    });

    const grid = document.getElementById('codexGrid');
    grid.innerHTML = '';
    const rarityLabel = { common: '普通', rare: '稀有', legend: '传说' };
    cats[codexTab].items.forEach(item => {
      const unlocked = cdx[codexTab].includes(item.id);
      const card = document.createElement('div');
      card.className = 'cdx-card' + (unlocked ? ` rarity-${item.rarity || 'common'}` : ' locked');

      let meta = '';
      if (!unlocked) {
        meta = codexTab === 'room' ? '在避难所中建造后解锁' : (codexTab === 'dweller' ? (item.isLegend ? '开启午餐盒或传说招募解锁' : '避难所招募或门口接收解锁') : '废土探险或开启午餐盒解锁');
      } else if (codexTab === 'weapon') {
        meta = `攻击 ${item.dmg} · ${item.atkType || '物理'}<br>暴击 ${item.crit || 0}% · 暴伤 +${item.cdmg || 0}%`;
      } else if (codexTab === 'outfit') {
        const b = Object.entries(item.bonus || {}).map(([k, v]) => `${k}+${v}`).join(' ');
        meta = `物防 ${item.pdef || 0} · 魔防 ${item.mdef || 0}` + (b ? `<br>${b}` : '');
      } else if (codexTab === 'pet' || codexTab === 'other') {
        meta = item.desc || '特殊加成装备';
      } else if (codexTab === 'room') {
        meta = `造价 ${item.cost || 0} 💰 · 耗电 ${item.powerUse || 0}` + (item.stat ? `<br>主属性：${item.stat}` : '');
      } else if (codexTab === 'dweller') {
        const cur = state.dwellers.find(d => d.name === item.name);
        if (cur) {
          const rm = getRoomById(cur.roomId);
          const loc = cur.status === 'door' ? '门口等待' : cur.status === 'wasteland' ? '废土探险' : (rm ? ROOM_TYPES[rm.type].name : '避难所内');
          meta = `${item.gender} · Lv.${cur.level || 1} · ${loc}<br>HP ${Math.round(cur.hp)}/${cur.maxHp} · 开心 ${Math.round(cur.happy)}%`;
        } else {
          meta = `${item.gender} · 已收录档案`;
        }
      }

      const rKey = item.rarity || 'common';
      card.innerHTML = `
        <div class="cdx-top">
          ${unlocked && item.id === '艾莲' ? `<div class="cdx-ellen-thumb">${renderEllenFullBodySVG({})}</div>` : unlocked && item.id === '希儿' ? `<div class="cdx-ellen-thumb">${renderSeeleFullBodySVG({})}</div>` : `<span class="cdx-icon">${unlocked ? item.icon : '❓'}</span>`}
          <span>${unlocked ? item.name : '未发现'}</span>
          <span class="cdx-rarity ${rKey}">${rarityLabel[rKey] || '普通'}</span>
        </div>
        <div class="cdx-meta">${meta}</div>
      `;
      grid.appendChild(card);
    });
    grid.scrollTop = 0;
    requestAnimationFrame(updateCodexScrollbar);
  }

  function updateCodexScrollbar() {
    const grid = document.getElementById('codexGrid');
    const rail = document.getElementById('codexScrollRail');
    const thumb = document.getElementById('codexScrollThumb');
    if (!grid || !rail || !thumb) return;
    const maxScroll = Math.max(0, grid.scrollHeight - grid.clientHeight);
    if (maxScroll <= 1) {
      thumb.style.height = '100%';
      thumb.style.top = '0px';
      rail.style.opacity = '0.35';
      return;
    }
    rail.style.opacity = '1';
    const railH = rail.clientHeight;
    const thumbH = Math.max(28, Math.round(railH * (grid.clientHeight / grid.scrollHeight)));
    const maxTop = Math.max(0, railH - thumbH - 2);
    thumb.style.height = `${thumbH}px`;
    thumb.style.top = `${Math.round((grid.scrollTop / maxScroll) * maxTop)}px`;
  }

  (function wireCodexScrollbar() {
    const grid = document.getElementById('codexGrid');
    const rail = document.getElementById('codexScrollRail');
    if (!grid || !rail) return;
    grid.addEventListener('scroll', updateCodexScrollbar, { passive: true });
    let dragging = false;
    const jumpTo = e => {
      const rect = rail.getBoundingClientRect();
      // Support both normal landscape and CSS-rotated portrait mobile viewports!
      const frac = document.getElementById('app').classList.contains('force-landscape')
        ? clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1)
        : clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
      const maxScroll = Math.max(0, grid.scrollHeight - grid.clientHeight);
      grid.scrollTop = frac * maxScroll;
      updateCodexScrollbar();
    };
    rail.addEventListener('pointerdown', e => {
      dragging = true;
      try { rail.setPointerCapture(e.pointerId); } catch (err) {}
      jumpTo(e);
    });
    rail.addEventListener('pointermove', e => { if (dragging) jumpTo(e); });
    const stop = () => { dragging = false; };
    rail.addEventListener('pointerup', stop);
    rail.addEventListener('pointercancel', stop);
  })();

  document.getElementById('btnCodex').onclick = () => { sfx.click(); openCodexModal(); };
  const _btnGLB = document.getElementById('btnImportGLB');
  if (_btnGLB) _btnGLB.onclick = () => { sfx.click(); triggerGLBFilePicker(); };
  const _btnCamMode = document.getElementById('btnCamMode');
  if (_btnCamMode) {
    _btnCamMode.onclick = () => {
      sfx.click();
      elev3d.orthoMode = !elev3d.orthoMode;
      _btnCamMode.textContent = elev3d.orthoMode ? '🎥 正交' : '🎥 透视';
      _btnCamMode.classList.toggle('active', elev3d.orthoMode);
      toast(elev3d.orthoMode ? '已切换：正交 3D 剖面视角（无透视变形）' : '已切换：透视 3D 视角（强化地面与纵深）', 'ok');
    };
    _btnCamMode.textContent = elev3d.orthoMode ? '🎥 正交' : '🎥 透视';
    _btnCamMode.classList.toggle('active', elev3d.orthoMode);
  }
  const _btnFPS = document.getElementById('btnFPS');
  if (_btnFPS) _btnFPS.onclick = () => { sfx.click(); openFPSMode(); };
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => {
    e.preventDefault();
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f && /\.(glb|gltf)$/i.test(f.name)) loadCustomGLBFromFile(f);
  });
  document.getElementById('codexCloseBtn').onclick = closeCodexModal;
  document.getElementById('codexModal').addEventListener('click', e => { if (e.target.id === 'codexModal') closeCodexModal(); });

