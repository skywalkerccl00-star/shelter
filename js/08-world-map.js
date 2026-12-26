  // ==================== VAULT FLOORPLAN MAP ====================
  const MAP_ROOM_COLORS = {
    door: '#243447',
    elevator: '#262b30',
    power: '#233b2e',
    water: '#173847',
    diner: '#3f2730',
    quarters: '#2d372b',
    medbay: '#1d3a3a',
    science: '#1e2e44',
    storage: '#2f3229',
    radio: '#233322',
    gym: '#3f2626'
  };

  const WORLD_REGIONS = [
    { id: 'vault42', name: '避难所 42 号', icon: '☢', wx: -255, wy: 0, dist: 0, loot: '大本营', isHub: true },
    { id: 'shop',    name: '废弃便利店',   icon: '🏪', wx: -90, wy: -68, dist: 0.8, loot: '基础补给' },
    { id: 'gas',     name: '红火箭加油站', icon: '⛽', wx: 65,  wy: 64,  dist: 1.8, loot: '宠物线索' },
    { id: 'relay',   name: '核能中继站',   icon: '📡', wx: 215, wy: -56, dist: 3.2, loot: '稀有能量' },
    { id: 'armory',  name: '旧城军火库',   icon: '🪖', wx: 350, wy: 38,  dist: 5.0, loot: '传说装备' }
  ];

  function isRegionUnlocked(r) {
    if (r.isHub) return true;
    const list = (state && Array.isArray(state.unlockedOutposts)) ? state.unlockedOutposts : [];
    return list.includes(r.id);
  }

  const mapCam = {
    x: 20,
    y: 0,
    zoom: 0.92,
    minZoom: 0.45,
    maxZoom: 2.6,
    inited: false,
    w: 640,
    h: 260,
    dpr: 1
  };

  function worldToMapScreen(wx, wy) {
    return {
      sx: mapCam.w * 0.5 + (wx - mapCam.x) * mapCam.zoom,
      sy: mapCam.h * 0.5 + (wy - mapCam.y) * mapCam.zoom
    };
  }

  function mapScreenToWorld(sx, sy) {
    return {
      wx: mapCam.x + (sx - mapCam.w * 0.5) / mapCam.zoom,
      wy: mapCam.y + (sy - mapCam.h * 0.5) / mapCam.zoom
    };
  }

  function resizeWorldMapCanvas() {
    const cvs = document.getElementById('worldMapCanvas');
    const board = document.getElementById('worldMapBoard');
    if (!cvs || !board) return false;
    // Use clientWidth/clientHeight so CSS rotate(90deg) (.force-landscape) never swaps aspect ratio
    const w = Math.max(200, Math.round(board.clientWidth || 640));
    const h = Math.max(120, Math.round(board.clientHeight || 260));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cvs.width !== Math.round(w * dpr) || cvs.height !== Math.round(h * dpr)) {
      cvs.width = Math.round(w * dpr);
      cvs.height = Math.round(h * dpr);
    }
    mapCam.w = w; mapCam.h = h; mapCam.dpr = dpr;
    return true;
  }

  function drawRoundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function renderMapModal() {
    if (!resizeWorldMapCanvas()) return;
    initWorldMapEvents();
    const cvs = document.getElementById('worldMapCanvas');
    const ctx = cvs.getContext('2d');
    const { w, h, dpr, zoom } = mapCam;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background
    ctx.fillStyle = '#060b08';
    ctx.fillRect(0, 0, w, h);

    // World-anchored pan/zoom grid
    const gridStep = 48;
    const tl = mapScreenToWorld(0, 0);
    const br = mapScreenToWorld(w, h);
    const startX = Math.floor(tl.wx / gridStep) * gridStep;
    const endX = Math.ceil(br.wx / gridStep) * gridStep;
    const startY = Math.floor(tl.wy / gridStep) * gridStep;
    const endY = Math.ceil(br.wy / gridStep) * gridStep;

    ctx.strokeStyle = 'rgba(74, 222, 128, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = startX; gx <= endX; gx += gridStep) {
      const sx = worldToMapScreen(gx, 0).sx;
      ctx.moveTo(sx, 0); ctx.lineTo(sx, h);
    }
    for (let gy = startY; gy <= endY; gy += gridStep) {
      const sy = worldToMapScreen(0, gy).sy;
      ctx.moveTo(0, sy); ctx.lineTo(w, sy);
    }
    ctx.stroke();

    // Subtle radar range rings around Vault 42
    const origin = WORLD_REGIONS[0];
    const op = worldToMapScreen(origin.wx, origin.wy);
    const glow = ctx.createRadialGradient(op.sx, op.sy, 8, op.sx, op.sy, 220 * zoom);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
    glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.setLineDash([4, 6]);
    [130, 260, 420].forEach(rad => {
      ctx.beginPath();
      ctx.arc(op.sx, op.sy, rad * zoom, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // Route connections (bright green for unlocked segments, dashed muted for locked)
    for (let i = 0; i < WORLD_REGIONS.length - 1; i++) {
      const a = WORLD_REGIONS[i], b = WORLD_REGIONS[i + 1];
      const p1 = worldToMapScreen(a.wx, a.wy);
      const p2 = worldToMapScreen(b.wx, b.wy);
      const activeSeg = isRegionUnlocked(a) && isRegionUnlocked(b);
      ctx.beginPath();
      ctx.strokeStyle = activeSeg ? 'rgba(74, 222, 128, 0.72)' : 'rgba(143, 179, 150, 0.34)';
      ctx.lineWidth = Math.max(1.2, (activeSeg ? 2.4 : 1.7) * zoom);
      ctx.setLineDash(activeSeg ? [] : [6 * zoom, 5 * zoom]);
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Draw region nodes
    const cardW = 122 * zoom;
    const cardH = 68 * zoom;
    const radius = 10 * zoom;
    let unlockedCount = 0;
    WORLD_REGIONS.forEach(r => {
      const unlocked = isRegionUnlocked(r);
      if (unlocked) unlockedCount++;
      const p = worldToMapScreen(r.wx, r.wy);
      const x = p.sx - cardW * 0.5;
      const y = p.sy - cardH * 0.5;

      ctx.save();
      drawRoundRectPath(ctx, x, y, cardW, cardH, radius);
      if (unlocked) {
        ctx.shadowColor = r.isHub ? 'rgba(250, 204, 21, 0.38)' : 'rgba(74, 222, 128, 0.3)';
        ctx.shadowBlur = 14 * zoom;
        ctx.fillStyle = r.isHub ? 'rgba(24, 38, 22, 0.96)' : 'rgba(15, 35, 27, 0.95)';
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = Math.max(1.5, 2.2 * zoom);
        ctx.strokeStyle = r.isHub ? '#facc15' : '#4ade80';
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(12, 20, 14, 0.86)';
        ctx.fill();
        ctx.lineWidth = Math.max(1, 1.2 * zoom);
        ctx.strokeStyle = 'rgba(143, 179, 150, 0.48)';
        ctx.setLineDash([4 * zoom, 3 * zoom]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${Math.max(11, Math.round(17 * zoom))}px sans-serif`;
      ctx.fillStyle = unlocked ? '#fef08a' : '#8fb396';
      ctx.fillText(unlocked ? r.icon : '🔒', p.sx, p.sy - 15 * zoom);

      ctx.font = `800 ${Math.max(9, Math.round(11.5 * zoom))}px sans-serif`;
      ctx.fillStyle = unlocked ? (r.isHub ? '#facc15' : '#86efac') : '#8fb396';
      ctx.fillText(r.name, p.sx, p.sy + 5 * zoom);

      ctx.font = `600 ${Math.max(8, Math.round(9.5 * zoom))}px sans-serif`;
      ctx.fillStyle = unlocked ? '#4ade80' : 'rgba(143, 179, 150, 0.72)';
      const statusTxt = r.isHub ? '当前所在' : (unlocked ? `${r.dist}km · ${r.loot}` : `探索 ${r.dist}km 解锁`);
      ctx.fillText(statusTxt, p.sx, p.sy + 21 * zoom);
      ctx.restore();
    });

    ctx.restore();

    const zTxt = document.getElementById('mapZoomTxt');
    if (zTxt) zTxt.textContent = Math.round(mapCam.zoom * 100) + '%';
    const sumEl = document.getElementById('mapSummary');
    if (sumEl) sumEl.textContent = '派居民前往废土探险，按推进里程自动解锁新据点与宠物线索';
    const statEl = document.getElementById('mapStatsText');
    if (statEl) statEl.textContent = `已解锁据点：${unlockedCount} / ${WORLD_REGIONS.length}`;
  }

  function mapZoomBy(factor, anchorSx, anchorSy) {
    const ax = anchorSx != null ? anchorSx : mapCam.w * 0.5;
    const ay = anchorSy != null ? anchorSy : mapCam.h * 0.5;
    const before = mapScreenToWorld(ax, ay);
    mapCam.zoom = clamp(mapCam.zoom * factor, mapCam.minZoom, mapCam.maxZoom);
    mapCam.x = before.wx - (ax - mapCam.w * 0.5) / mapCam.zoom;
    mapCam.y = before.wy - (ay - mapCam.h * 0.5) / mapCam.zoom;
    renderMapModal();
  }

  function initWorldMapEvents() {
    if (mapCam.inited) return;
    mapCam.inited = true;
    const cvs = document.getElementById('worldMapCanvas');
    if (!cvs) return;

    const ptrs = new Map();
    let dragDist = 0, lastPinch = 0, downPos = null;

    const toLocalDelta = (rawDx, rawDy) => isRotated
      ? { dx: rawDy, dy: -rawDx }
      : { dx: rawDx, dy: rawDy };

    const toLocalPoint = (clientX, clientY) => {
      const rect = cvs.getBoundingClientRect();
      if (isRotated) {
        return {
          sx: clientY - rect.top,
          sy: rect.right - clientX
        };
      }
      return { sx: clientX - rect.left, sy: clientY - rect.top };
    };

    cvs.addEventListener('pointerdown', e => {
      e.preventDefault();
      try { cvs.setPointerCapture(e.pointerId); } catch (err) {}
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) {
        dragDist = 0;
        downPos = toLocalPoint(e.clientX, e.clientY);
      } else if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        lastPinch = Math.hypot(b.x - a.x, b.y - a.y);
      }
    });

    cvs.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return;
      const prev = ptrs.get(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (ptrs.size === 1) {
        const { dx, dy } = toLocalDelta(e.clientX - prev.x, e.clientY - prev.y);
        dragDist += Math.hypot(dx, dy);
        mapCam.x = clamp(mapCam.x - dx / mapCam.zoom, -650, 650);
        mapCam.y = clamp(mapCam.y - dy / mapCam.zoom, -420, 420);
        renderMapModal();
      } else if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()];
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        if (lastPinch > 8 && dist > 8) {
          const mid = toLocalPoint((a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
          mapZoomBy(dist / lastPinch, mid.sx, mid.sy);
        }
        lastPinch = dist;
      }
    });

    const endPtr = e => {
      if (!ptrs.has(e.pointerId)) return;
      const wasSingleTap = ptrs.size === 1 && dragDist < 8 && downPos;
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) lastPinch = 0;
      if (wasSingleTap) {
        const wPt = mapScreenToWorld(downPos.sx, downPos.sy);
        for (const r of WORLD_REGIONS) {
          if (Math.abs(wPt.wx - r.wx) <= 62 && Math.abs(wPt.wy - r.wy) <= 35) {
            sfx.click();
            if (r.isHub) {
              closeMapModal();
              toast('当前已在避难所 42 号', 'ok');
            } else if (isRegionUnlocked(r)) {
              closeMapModal();
              toast(`${r.icon} ${r.name} 已开放 · 掉落方向：${r.loot}`, 'ok');
              openWasteModal();
            } else {
              toast(`🔒 需在废土探险推进至 ${r.dist}km 解锁「${r.name}」（${r.loot}）`, 'warn');
            }
            break;
          }
        }
      }
      if (ptrs.size === 0) downPos = null;
    };
    cvs.addEventListener('pointerup', endPtr);
    cvs.addEventListener('pointercancel', endPtr);

    cvs.addEventListener('wheel', e => {
      e.preventDefault();
      const pt = toLocalPoint(e.clientX, e.clientY);
      mapZoomBy(e.deltaY < 0 ? 1.14 : 0.88, pt.sx, pt.sy);
    }, { passive: false });

    const btnIn = document.getElementById('mapZoomIn');
    const btnOut = document.getElementById('mapZoomOut');
    const btnReset = document.getElementById('mapZoomReset');
    if (btnIn) btnIn.onclick = () => { sfx.click(); mapZoomBy(1.22); };
    if (btnOut) btnOut.onclick = () => { sfx.click(); mapZoomBy(0.82); };
    if (btnReset) btnReset.onclick = () => {
      sfx.click();
      mapCam.x = 20; mapCam.y = 0; mapCam.zoom = 0.92;
      renderMapModal();
    };
  }

  function openMapModal() {
    renderMapModal();
    const m = document.getElementById('mapModal');
    if (m) m.classList.add('show');
  }
  function closeMapModal() {
    const m = document.getElementById('mapModal');
    if (m) m.classList.remove('show');
  }

  document.getElementById('btnMap').addEventListener('click', () => { sfx.click(); openMapModal(); });
  document.getElementById('mapCloseBtn').addEventListener('click', () => { sfx.click(); closeMapModal(); });
  document.getElementById('mapModal').addEventListener('click', e => { if (e.target.id === 'mapModal') closeMapModal(); });
  document.getElementById('mapCenterBtn').addEventListener('click', () => {
    sfx.click();
    closeMapModal();
  });

  document.getElementById('btnOpenBox').addEventListener('click', () => { sfx.click(); openLunchboxModal(); });
  document.getElementById('btnCloseLB').addEventListener('click', () => document.getElementById('lunchboxModal').classList.remove('show'));
  document.getElementById('btnCollectAll').addEventListener('click', () => { sfx.unlock(); collectAll(); });
  document.getElementById('btnCancelMode').addEventListener('click', () => { buildType = null; selectedDwellerId = null; document.getElementById('buildDrawer').classList.remove('show'); updateUI(); });
  document.getElementById('doorAlert').addEventListener('click', () => { const v = state.dwellers.find(d => d.status === 'door'); if (v) acceptVisitor(v); });
  document.getElementById('btnRotate').addEventListener('click', () => { sfx.click(); userManuallySetOrientation = true; setLandscapeMode(!isRotated); });
  document.getElementById('btnTitleRotate').addEventListener('click', () => { sfx.click(); userManuallySetOrientation = true; setLandscapeMode(!isRotated); });
  document.getElementById('btnSpeed').addEventListener('click', e => {
    speed = speed === 1 ? 2 : speed === 2 ? 0 : 1;
    e.target.textContent = speed === 0 ? '⏸' : speed + 'x';
    e.target.classList.toggle('active', speed === 2); sfx.click();
  });
  document.getElementById('btnMute').addEventListener('click', e => { sfx.muted = !sfx.muted; e.target.textContent = sfx.muted ? '🔇' : '🔊'; });
  document.getElementById('btnReset').addEventListener('click', () => document.getElementById('confirmModal').classList.add('show'));
  document.getElementById('btnCloseConfirm').addEventListener('click', () => document.getElementById('confirmModal').classList.remove('show'));
  document.getElementById('btnCancelReset').addEventListener('click', () => document.getElementById('confirmModal').classList.remove('show'));
  document.getElementById('btnConfirmReset').addEventListener('click', () => {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    createInitialState(); selectedRoomId = null; selectedDwellerId = null; buildType = null;
    closeInspector(); document.getElementById('confirmModal').classList.remove('show');
    toast('🔄 已重置避难所 42 号！'); updateUI();
  });

