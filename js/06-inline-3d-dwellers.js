  function renderVault3DInline() {
    if (!elev3dReady() || elev3d.modalOpen || fpsState.open) return;
    syncVault3DRooms();
    syncVault3DDwellers();
    stepElev3DRig(performance.now());

    const maxBuiltRow = Math.max(ROWS - 1, ...state.rooms.map(r => r.row));
    const spanRows = 0.88 + maxBuiltRow;

    const sidePadCols = 10.0; // extend 3D road, desert & mesas cleanly past BOTH left & right edges!
    const skyPadRows = 2.35; // generous headroom so pushed-back 3D mesas NEVER clip at the top!
    const sidePadW = layout.cellW * sidePadCols;
    const skyPadH = layout.cellH * skyPadRows;
    const vx = layout.x0 - sidePadW;
    const vy = layout.groundY - 0.88 * layout.cellH - skyPadH;
    const vw = (COLS + sidePadCols * 2) * layout.cellW;
    const vh = (spanRows + skyPadRows) * layout.cellH;

    // Render ONLY the visible screen viewport at 1:1 native DPR sharpness (instead of stretching one buffer over 28 columns!)
    const targetW = Math.max(320, Math.round(layout.canvasW));
    const targetH = Math.max(240, Math.round(layout.canvasH));
    if (Math.abs(targetW - elev3d.inlineW) > 2 || Math.abs(targetH - elev3d.inlineH) > 2) {
      elev3d.inlineW = targetW; elev3d.inlineH = targetH;
      elev3d.renderer.setSize(targetW, targetH, false);
    }

    // Match exact 2D cell aspect ratio to avoid ANY horizontal/vertical drift across all screen sizes!
    const cellAspect2D = layout.cellW / Math.max(1, layout.cellH);
    const baseAspect3D = elev3d.UNIT_W / elev3d.UNIT_H;
    const sx = cellAspect2D / baseAspect3D;
    elev3d.roomsGroup.scale.set(sx, 1, 1);

    const totalW3D = (COLS + sidePadCols * 2) * elev3d.UNIT_W * sx;
    const yTop3D = (0.88 + skyPadRows) * elev3d.UNIT_H;
    const yBot3D = -maxBuiltRow * elev3d.UNIT_H;
    const totalH3D = yTop3D - yBot3D;
    const halfW = totalW3D * 0.5;
    const halfH = totalH3D * 0.5;
    const centerY = (yTop3D + yBot3D) * 0.5;
    const zFront = elev3d.UNIT_D * 0.5;
    const dFront = 14.0;
    const camZ = zFront + dFront;
    const near = 0.5, far = 120.0;

    // Exact visible 2D world rect covered by screen [0..canvasW, 0..canvasH]
    const zInv = 1 / Math.max(0.25, cam.zoom);
    const scrW2D = layout.canvasW * zInv;
    const scrH2D = layout.canvasH * zInv;
    const scrLeft = layout.canvasW * 0.5 + cam.x - scrW2D * 0.5;
    const scrRight = scrLeft + scrW2D;
    const scrTop = layout.canvasH * 0.5 + cam.y - scrH2D * 0.5;
    const scrBottom = scrTop + scrH2D;

    const x3d = px => ((px - vx) / Math.max(1, vw) - 0.5) * totalW3D;
    const y3d = py => centerY + (0.5 - (py - vy) / Math.max(1, vh)) * totalH3D;

    // Off-axis perspective projection mapped 1:1 to screen pan (cam.x, cam.y):
    const worldCenterX = (layout.canvasW * 0.5 - (vx + vw * 0.5)) / Math.max(1, vw) * totalW3D;
    const worldCenterY = centerY - ((layout.canvasH * 0.5 - (vy + vh * 0.5)) / Math.max(1, vh) * totalH3D);
    const panWorldX = (cam.x / Math.max(1, vw)) * totalW3D;
    const panWorldY = -(cam.y / Math.max(1, vh)) * totalH3D;
    const camX = clamp(worldCenterX + panWorldX, -halfW * 0.94, halfW * 0.94);
    const camY = clamp(worldCenterY + panWorldY, yBot3D + 0.5, centerY + halfH * 0.92);

    elev3d.inlineCam.position.set(camX, camY, camZ);
    elev3d.inlineCam.rotation.set(0, 0, 0);
    elev3d.inlineCam.updateMatrixWorld();

    if (elev3d.orthoMode) {
      const oLeft   = x3d(scrLeft)   - camX;
      const oRight  = x3d(scrRight)  - camX;
      const oTop    = y3d(scrTop)    - camY;
      const oBottom = y3d(scrBottom) - camY;
      elev3d.inlineCam.projectionMatrix.makeOrthographic(oLeft, oRight, oTop, oBottom, near, far);
    } else {
      const sNear = near / dFront;
      const left   = (x3d(scrLeft)   - camX) * sNear;
      const right  = (x3d(scrRight)  - camX) * sNear;
      const top    = (y3d(scrTop)    - camY) * sNear;
      const bottom = (y3d(scrBottom) - camY) * sNear;
      elev3d.inlineCam.projectionMatrix.makePerspective(left, right, top, bottom, near, far);
    }
    elev3d.inlineCam.projectionMatrixInverse.copy(elev3d.inlineCam.projectionMatrix).invert();

    elev3d.renderer.render(elev3d.scene, elev3d.inlineCam);
    // Keep WebGL canvas layered natively inside #inline3dLayer — zero WebGL->2D copy!
    const inlineHost = document.getElementById('inline3dLayer');
    if (inlineHost && elev3d.renderer.domElement.parentNode !== inlineHost) {
      elev3d.renderer.domElement.style.width = '100%';
      elev3d.renderer.domElement.style.height = '100%';
      elev3d.renderer.domElement.style.display = 'block';
      inlineHost.appendChild(elev3d.renderer.domElement);
    }
  }

  function refreshElev3DModalButtons() {
    const hud = document.getElementById('elev3dHud');
    if (!hud) return;
    hud.innerHTML = '';

    const panoBtn = document.createElement('button');
    panoBtn.className = 'e3d-btn' + (elev3d.modalFocusRoomId === null ? ' active' : '');
    panoBtn.textContent = '🏠 全景';
    panoBtn.onclick = () => {
      sfx.click();
      elev3d.modalFocusRoomId = null;
      const maxR = Math.max(ROWS - 1, ...state.rooms.map(r => r.row));
      elev3d.targetX = 0; elev3d.targetY = (0.88 - maxR) * elev3d.UNIT_H * 0.5;
      elev3d.theta = 0.28; elev3d.phi = 0.14; elev3d.radius = Math.max(23.5, (0.88 + maxR) * 5.8);
      refreshElev3DModalButtons();
    };
    hud.appendChild(panoBtn);

    if (elev3d.elevRig) {
      for (let r = elev3d.elevRig.minRow; r <= elev3d.elevRig.maxRow; r++) {
        const btn = document.createElement('button');
        btn.className = 'e3d-btn';
        btn.textContent = `电梯 ${r === 0 ? 'G' : `B${r}`}`;
        btn.onclick = () => {
          sfx.click();
          state.elevatorTargetRow = r;
          elev3d.modalDoorOpen = true;
        };
        hud.appendChild(btn);
      }
      const doorBtn = document.createElement('button');
      doorBtn.className = 'e3d-btn';
      doorBtn.textContent = '开关门';
      doorBtn.onclick = () => { sfx.click(); elev3d.modalDoorOpen = !elev3d.modalDoorOpen; };
      hud.appendChild(doorBtn);
    }

    const glbBtn = document.createElement('button');
    glbBtn.className = 'e3d-btn';
    glbBtn.textContent = elev3d.customGLBName ? `📦 ${elev3d.customGLBName}` : '📦 导入GLB';
    glbBtn.onclick = () => { sfx.click(); triggerGLBFilePicker(); };
    hud.appendChild(glbBtn);

    const resetBtn = document.createElement('button');
    resetBtn.className = 'e3d-btn';
    resetBtn.textContent = '⌖ 回正';
    resetBtn.onclick = () => {
      elev3d.theta = 0.28; elev3d.phi = 0.14;
      elev3d.radius = elev3d.modalFocusRoomId ? 8.2 : 23.5;
    };
    hud.appendChild(resetBtn);
  }

  function openElev3DModal(focusRoomId = null) {
    if (!elev3dReady()) {
      toast('当前环境不支持 WebGL 3D', 'warn');
      return;
    }
    syncVault3DRooms();
    const modal = document.getElementById('elev3dModal');
    const vp = document.getElementById('elev3dViewport');
    elev3d.modalOpen = true;
    elev3d.modalFocusRoomId = focusRoomId;

    if (focusRoomId) {
      const rm = state.rooms.find(r => r.id === focusRoomId);
      if (rm) {
        elev3d.targetX = (rm.col + rm.width * 0.5 - COLS * 0.5) * elev3d.UNIT_W * (elev3d.roomsGroup.scale.x || 1);
        elev3d.targetY = roomCellBounds3D(rm.row).yMid;
        elev3d.radius = Math.max(7.2, rm.width * 4.2);
      }
    } else {
      const maxR = Math.max(ROWS - 1, ...state.rooms.map(r => r.row));
      elev3d.targetX = 0; elev3d.targetY = (0.88 - maxR) * elev3d.UNIT_H * 0.5;
      elev3d.radius = Math.max(23.5, (0.88 + maxR) * 5.8);
    }
    elev3d.theta = 0.28; elev3d.phi = 0.14;

    modal.classList.add('show');
    vp.appendChild(elev3d.renderer.domElement);
    elev3d.renderer.domElement.style.width = '100%';
    elev3d.renderer.domElement.style.height = '100%';
    elev3d.renderer.domElement.style.display = 'block';
    const rect = vp.getBoundingClientRect();
    const w = Math.max(240, rect.width || 480);
    const h = Math.max(180, rect.height || 320);
    elev3d.renderer.setSize(w, h, false);
    elev3d.modalCam.aspect = w / h;
    elev3d.modalCam.updateProjectionMatrix();
    elev3d.inlineW = 0; elev3d.inlineH = 0;
    refreshElev3DModalButtons();
  }

  function closeElev3DModal() {
    const modal = document.getElementById('elev3dModal');
    elev3d.modalOpen = false;
    state.elevatorTargetRow = null;
    modal.classList.remove('show');
    if (elev3d.renderer && elev3d.renderer.domElement.parentNode) {
      elev3d.renderer.domElement.parentNode.removeChild(elev3d.renderer.domElement);
    }
    const inlineHost = document.getElementById('inline3dLayer');
    if (elev3d.renderer && inlineHost) {
      elev3d.renderer.domElement.style.width = '100%';
      elev3d.renderer.domElement.style.height = '100%';
      elev3d.renderer.domElement.style.display = 'block';
      inlineHost.appendChild(elev3d.renderer.domElement);
    }
    elev3d.inlineW = 0; elev3d.inlineH = 0;
  }

  function renderElev3DModalFrame() {
    if (!elev3dReady() || !elev3d.modalOpen) return;
    syncVault3DDwellers();
    const vp = document.getElementById('elev3dViewport');
    const rect = vp.getBoundingClientRect();
    if (rect.width > 10 && rect.height > 10) {
      const rw = Math.round(rect.width), rh = Math.round(rect.height);
      if (elev3d.renderer.domElement.width !== rw || elev3d.renderer.domElement.height !== rh) {
        elev3d.renderer.setSize(rw, rh, false);
        elev3d.modalCam.aspect = rw / rh;
        elev3d.modalCam.updateProjectionMatrix();
      }
    }
    stepElev3DRig(performance.now());
    const x = elev3d.targetX + elev3d.radius * Math.sin(elev3d.theta) * Math.cos(elev3d.phi);
    const y = elev3d.targetY + elev3d.radius * Math.sin(elev3d.phi);
    const z = elev3d.radius * Math.cos(elev3d.theta) * Math.cos(elev3d.phi);
    elev3d.modalCam.position.set(x, y, z);
    elev3d.modalCam.lookAt(elev3d.targetX, elev3d.targetY, 0);
    elev3d.renderer.render(elev3d.scene, elev3d.modalCam);
  }

  function syncElev3DModalControls() {
    const vp = document.getElementById('elev3dViewport');
    const closeBtn = document.getElementById('elev3dCloseBtn');
    const modal = document.getElementById('elev3dModal');
    if (closeBtn) closeBtn.onclick = closeElev3DModal;
    if (modal) modal.addEventListener('click', e => { if (e.target === modal) closeElev3DModal(); });
    if (!vp) return;

    const ptrs = new Map();
    let lastPinch = 0;
    vp.addEventListener('pointerdown', e => {
      try { vp.setPointerCapture(e.pointerId); } catch (err) {}
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) {
        const ps = [...ptrs.values()];
        lastPinch = Math.hypot(ps[1].x - ps[0].x, ps[1].y - ps[0].y);
      }
    });
    vp.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return;
      const prev = ptrs.get(e.pointerId);
      const cur = { x: e.clientX, y: e.clientY };
      ptrs.set(e.pointerId, cur);
      if (ptrs.size === 1) {
        elev3d.theta -= (cur.x - prev.x) * 0.009;
        elev3d.phi = clamp(elev3d.phi + (cur.y - prev.y) * 0.008, -0.65, 0.85);
      } else if (ptrs.size === 2) {
        const ps = [...ptrs.values()];
        const d = Math.hypot(ps[1].x - ps[0].x, ps[1].y - ps[0].y);
        if (lastPinch > 8) elev3d.radius = clamp(elev3d.radius * (lastPinch / d), 4.5, 34);
        lastPinch = d;
      }
    });
    const endP = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) lastPinch = 0; };
    vp.addEventListener('pointerup', endP);
    vp.addEventListener('pointercancel', endP);
    vp.addEventListener('wheel', e => {
      e.preventDefault();
      elev3d.radius = clamp(elev3d.radius + e.deltaY * 0.012, 4.5, 34);
    }, { passive: false });
  }

  function drawElevatorCab() {
    if (elev3dReady()) {
      if (elev3d.modalOpen) renderElev3DModalFrame();
      return;
    }
    const shaftRooms = state.rooms.filter(r => r.type === 'elevator');
    if (!shaftRooms.length) return;
    const col = shaftRooms[0].col;
    const minRow = Math.min(...shaftRooms.map(r => r.row));
    const maxRow = Math.max(...shaftRooms.map(r => r.row));
    const shaftTopY = minRow === 0 ? layout.groundY - layout.cellH * 0.88 : layout.groundY + (minRow - 1) * layout.cellH;
    const shaftBotY = layout.groundY + maxRow * layout.cellH;

    const vpx = layout.canvasW * 0.5 + cam.x;
    const vpy = layout.canvasH * 0.45 + cam.y;
    const lerp = (a, b, t) => a + (b - a) * t;

    const fx = layout.x0 + col * layout.cellW + layout.cellW * 0.14;
    const fw = layout.cellW * 0.72;
    const fy = layout.groundY + (state.elevatorY - 1) * layout.cellH + 6;
    const fh = layout.cellH - 16;

    // 3D recessed cab interior corners projected toward vanishing point
    const innerD = 0.18;
    const bx1 = lerp(fx + 3, vpx, innerD), by1 = lerp(fy + 5, vpy, innerD);
    const bx2 = lerp(fx + fw - 3, vpx, innerD), by2 = lerp(fy + fh - 4, vpy, innerD);
    const cx = fx + fw * 0.5;
    const backCx = (bx1 + bx2) * 0.5;

    ctx.save();

    // Taut steel hoist cables connecting roof pulley to top of shaft
    const roofTopX = lerp(cx, vpx, 0.09);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(roofTopX - 4, shaftTopY); ctx.lineTo(roofTopX - 4, fy - 5);
    ctx.moveTo(roofTopX + 4, shaftTopY); ctx.lineTo(roofTopX + 4, fy - 5);
    ctx.stroke();

    // Moving counterweight inside rear left of shaft
    const tNorm = clamp((state.elevatorY - minRow) / Math.max(1, maxRow - minRow), 0, 1);
    const cwY = shaftTopY + 14 + (1 - tNorm) * Math.max(10, shaftBotY - shaftTopY - 40);
    const cwX = lerp(fx + 2, vpx, 0.18);
    ctx.fillStyle = '#334155'; ctx.fillRect(cwX, cwY, 6, 22);
    ctx.fillStyle = '#64748b'; ctx.fillRect(cwX + 1, cwY + 2, 2, 18);

    // Roof pulley wheel bracket
    ctx.fillStyle = '#475569'; ctx.fillRect(roofTopX - 10, fy - 6, 20, 6);
    ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(roofTopX, fy - 3, 2.2, 0, Math.PI * 2); ctx.fill();

    // Cab shadow on shaft behind it
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(fx + 2, fy + 3, fw, fh);

    // Outer 3D cab shell back wall (warm lit interior)
    const intG = ctx.createLinearGradient(0, by1, 0, by2);
    intG.addColorStop(0, '#fef3c7'); intG.addColorStop(0.35, '#9b7f48'); intG.addColorStop(1, '#292524');
    ctx.fillStyle = intG;
    ctx.beginPath(); ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by1); ctx.lineTo(bx2, by2); ctx.lineTo(bx1, by2); ctx.closePath(); ctx.fill();

    // Cab 3D left & right interior side walls
    ctx.fillStyle = '#5c4d32';
    ctx.beginPath(); ctx.moveTo(fx + 3, fy + 5); ctx.lineTo(bx1, by1); ctx.lineTo(bx1, by2); ctx.lineTo(fx + 3, fy + fh - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#433824';
    ctx.beginPath(); ctx.moveTo(fx + fw - 3, fy + 5); ctx.lineTo(bx2, by1); ctx.lineTo(bx2, by2); ctx.lineTo(fx + fw - 3, fy + fh - 4); ctx.closePath(); ctx.fill();

    // Cab 3D ceiling & glowing fluorescent bar
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.moveTo(fx + 3, fy + 5); ctx.lineTo(fx + fw - 3, fy + 5); ctx.lineTo(bx2, by1); ctx.lineTo(bx1, by1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(backCx - (bx2 - bx1) * 0.25, by1, (bx2 - bx1) * 0.5, 3);

    // Cab 3D floor plane
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.moveTo(bx1, by2); ctx.lineTo(bx2, by2); ctx.lineTo(fx + fw - 3, fy + fh - 4); ctx.lineTo(fx + 3, fy + fh - 4); ctx.closePath(); ctx.fill();

    // Interior stainless steel handrail along back wall
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(bx1 + 3, lerp(by1, by2, 0.58), bx2 - bx1 - 6, 2);

    // Sliding twin brushed-steel front doors (parting softly)
    const doorGap = 2 + Math.max(0, Math.sin(globalT * 1.4)) * 3;
    const doorW = (fw - 8) * 0.5 - doorGap;
    ctx.fillStyle = 'rgba(51, 65, 85, 0.62)';
    ctx.fillRect(fx + 4, fy + 7, doorW, fh - 11);
    ctx.fillRect(fx + fw - 4 - doorW, fy + 7, doorW, fh - 11);
    ctx.strokeStyle = 'rgba(226,232,240,0.3)'; ctx.lineWidth = 1;
    ctx.strokeRect(fx + 4, fy + 7, doorW, fh - 11);
    ctx.strokeRect(fx + fw - 4 - doorW, fy + 7, doorW, fh - 11);

    // Small glowing observation windows on each door
    const winW = Math.max(4, doorW - 10);
    ctx.fillStyle = 'rgba(254, 243, 199, 0.28)';
    ctx.fillRect(fx + 8, fy + 13, winW, 11);
    ctx.fillRect(fx + fw - 8 - winW, fy + 13, winW, 11);

    // Heavy outer steel frame & glowing floor-indicator lintel
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2.6;
    ctx.strokeRect(fx + 1, fy + 1, fw - 2, fh - 2);
    ctx.fillStyle = '#0f172a'; ctx.fillRect(fx, fy, fw, 6);
    ctx.fillStyle = '#facc15';
    const dotX = fx + 6 + (Math.round(clamp(state.elevatorY, 0, maxRow)) / Math.max(1, maxRow)) * (fw - 14);
    ctx.fillRect(dotX, fy + 2, 4.5, 2.2);

    ctx.restore();
  }

  // Pre-render the exact high-detail Codex SVG ONCE into an offscreen cached Image for 100% visual match & max FPS!
  let ellenSpriteImg = null;
  let ellenSpriteReady = false;
  function getEllenSprite() {
    if (ellenSpriteImg) return ellenSpriteReady ? ellenSpriteImg : null;
    try {
      let rawSvg = renderEllenFullBodySVG({});
      rawSvg = rawSvg
        .replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="224" height="276" ')
        .replace('width="100%" height="100%"', '');
      const img = new Image();
      img.onload = () => { ellenSpriteReady = true; };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(rawSvg);
      ellenSpriteImg = img;
    } catch (err) {
      ellenSpriteImg = null;
    }
    return ellenSpriteReady ? ellenSpriteImg : null;
  }

  function drawDwellerBadgesOnly(d, x, y, highlight = false) {
    ctx.save();
    const bob = Math.abs(Math.sin(d.walkPhase)) * 2;
    const py = y - bob;
    const dh = getDwellerVisualHeight() * getDwellerHeightScale(d);
    const headTop = py - dh;
    if (highlight) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(x, y + 1, 14, 4.5, 0, 0, Math.PI * 2); ctx.stroke();
    }
    if (d.legend || d.uniqueLook === 'ellen' || d.name === '艾莲') {
      ctx.fillStyle = '#facc15'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('★', x, headTop - 4);
    }
    if (d.downed) {
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🚑 昏迷', x, headTop - 13);
    } else if (d.hp < 95 || d.rad > 2) {
      const bw = 24;
      ctx.fillStyle = '#1f2937'; ctx.fillRect(x - bw*0.5, headTop - 10, bw, 4);
      ctx.fillStyle = '#4ade80'; ctx.fillRect(x - bw*0.5, headTop - 10, bw * clamp(d.hp / d.maxHp, 0, 1), 4);
      if (d.rad > 0) {
        ctx.fillStyle = '#ef4444';
        const rw = bw * clamp(d.rad / 100, 0, 0.7);
        ctx.fillRect(x + bw*0.5 - rw, headTop - 10, rw, 4);
      }
    }
    if (d.sayTimer > 0 && d.say) {
      ctx.font = 'bold 10.5px sans-serif';
      const tw = ctx.measureText(d.say).width + 12;
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.fillRect(x - tw * 0.5, headTop - 26, tw, 16);
      ctx.fillStyle = '#111827'; ctx.textAlign = 'center';
      ctx.fillText(d.say, x, headTop - 14.5);
    }
    ctx.restore();
  }

    function drawEllenDweller(d, x, y, highlight = false) {
    ctx.save();
    const bob = Math.abs(Math.sin(d.walkPhase)) * 2.1;
    const breath = Math.sin(globalT * 2.8 + (d.id || 0)) * 0.018;
    const py = y - bob;

    // Ground contact shadow
    ctx.fillStyle = highlight ? 'rgba(239,68,68,0.48)' : 'rgba(0,0,0,0.45)';
    const es = getDwellerVisualHeight() / 51.7;
    ctx.beginPath(); ctx.ellipse(x, y + 1, 13.5 * es, 4 * es, 0, 0, Math.PI * 2); ctx.fill();

    const sprite = getEllenSprite();
    if (sprite) {
      ctx.save();
      ctx.translate(x, py + 1.5);
      // Subtle tilt while walking + idle breathing squash/stretch
      const tilt = Math.sin(d.walkPhase) * 0.05;
      ctx.rotate(tilt);
      ctx.scale(1 - breath * 0.4, 1 + breath);
      // Flip horizontally if facing left (when available)
      if (d.dir && d.dir < 0) ctx.scale(-1, 1);
      // Unified 1.75m adult height relative to current cellH (feet anchored at y)
      const sh = getDwellerVisualHeight() * getDwellerHeightScale(d);
      const sw = sh * (42 / 51.7);
      ctx.drawImage(sprite, -sw * 0.5, -sh + 1.5, sw, sh);
      ctx.restore();
    } else {
      const ph = getDwellerVisualHeight();
      ctx.fillStyle = '#1f1c24';
      ctx.fillRect(x - 6, py - ph * 0.72, 12, ph * 0.72);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(x - 5, py - ph * 0.78, 10, 3);
    }

    const headTop = py - getDwellerVisualHeight() * getDwellerHeightScale(d);
    // Legendary gold star marker (fixed crisp UI size)
    ctx.fillStyle = '#facc15'; ctx.font = 'bold 10.5px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('★', x, headTop - 3);

    // Health bar when damaged (fixed crisp UI size)
    if (d.hp < 95 || d.rad > 2) {
      const bw = 24;
      ctx.fillStyle = '#1f2937'; ctx.fillRect(x - bw * 0.5, headTop - 9, bw, 3.8);
      ctx.fillStyle = '#4ade80'; ctx.fillRect(x - bw * 0.5, headTop - 9, bw * clamp(d.hp / d.maxHp, 0, 1), 3.8);
    }
    if (d.sayTimer > 0 && d.say) {
      ctx.font = 'bold 10px sans-serif';
      const tw = ctx.measureText(d.say).width + 10;
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      ctx.fillRect(x - tw * 0.5, headTop - 25, tw, 15);
      ctx.fillStyle = '#111827'; ctx.textAlign = 'center';
      ctx.fillText(d.say, x, headTop - 14);
    }
    ctx.restore();
  }

  function drawDweller(d, x, y, highlight = false) {
    if (d && (d.uniqueLook === 'seele' || d.name === '希儿')) { drawSeeleDweller(d, x, y, highlight); return; }
    if (d && (d.uniqueLook === 'ellen' || d.name === '艾莲')) { drawEllenDweller(d, x, y, highlight); return; }
    ctx.save();
    const bob = Math.abs(Math.sin(d.walkPhase)) * 2;
    const py = y - bob;
    const outfit = getOutfit(d.outfit);
    const dh = getDwellerVisualHeight() * getDwellerHeightScale(d);
    const s = dh / 34.0; // Base cartoon sprite is 34px tall (feet at 0, hair top at -34)

    // Contact shadow on floor (scaled proportionally with feet)
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(x, y + 1, 9 * s, 3 * s, 0, 0, Math.PI * 2); ctx.fill();

    if (highlight) {
      ctx.fillStyle = 'rgba(250,204,21,0.28)';
      ctx.beginPath(); ctx.arc(x, py - dh * 0.5, Math.max(18, dh * 0.56), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2.2; ctx.stroke();
    }

    // Scale ONLY the character body around the exact floor anchor (x, py); keep UI badges unscaled!
    ctx.save();
    ctx.translate(x, py);
    ctx.scale(s * 0.84, s); // keep big-head chibi silhouette trim so it matches Ellen & preserves room visibility

    // Legs
    ctx.fillStyle = '#172554';
    ctx.fillRect(-5.5, -6, 4.2, 6);
    ctx.fillRect(1.3, -6, 4.2, 6);

    // Shaded torso / jumpsuit
    ctx.fillStyle = outfit.color;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-7, -19, 14, 14, 3) : ctx.rect(-7, -19, 14, 14);
    ctx.fill();
    ctx.fillStyle = outfit.stripe;
    ctx.fillRect(-1.5, -19, 3, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(3.5, -19, 3.5, 14);

    // Arms + weapon silhouette
    if (d.weapon && d.weapon !== 'fist') {
      ctx.fillStyle = d.weapon === 'laser' ? '#38bdf8' : d.weapon === 'plasma' ? '#4ade80' : '#94a3b8';
      ctx.fillRect(5, -13, 11, 3.5);
      ctx.fillStyle = '#1e293b'; ctx.fillRect(5, -11, 3, 3);
    }

    // Head with soft highlight
    ctx.fillStyle = d.skin;
    ctx.beginPath(); ctx.arc(0, -25, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.arc(-2, -27, 2.5, 0, Math.PI * 2); ctx.fill();

    // Hair
    ctx.fillStyle = d.hair;
    ctx.beginPath(); ctx.arc(0, -27, 7.2, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();

    // Expressive eyes
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-3, -25.5, 1.8, 2);
    ctx.fillRect(1.2, -25.5, 1.8, 2);
    ctx.restore();

    // Equipped Pet walking beside owner (readable scale)
    if (d.pet && d.pet !== 'none') {
      const pet = getPet(d.pet);
      const px = x - 14 * s + Math.sin(d.walkPhase * 1.2) * 1.5;
      const ppy = y - Math.abs(Math.sin(d.walkPhase * 1.5)) * 1.5;
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pet.icon, px, ppy);
    }

    const headTop = py - dh;
    if (d.legend) {
      ctx.fillStyle = '#facc15'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('★', x, headTop - 3);
    }

    if (d.hp < 95 || d.rad > 2) {
      const bw = 24;
      ctx.fillStyle = '#1f2937'; ctx.fillRect(x - bw*0.5, headTop - 9, bw, 4);
      ctx.fillStyle = '#4ade80'; ctx.fillRect(x - bw*0.5, headTop - 9, bw * clamp(d.hp / d.maxHp, 0, 1), 4);
      if (d.rad > 0) {
        ctx.fillStyle = '#ef4444';
        const rw = bw * clamp(d.rad / 100, 0, 0.7);
        ctx.fillRect(x + bw*0.5 - rw, headTop - 9, rw, 4);
      }
    }

    if (d.sayTimer > 0 && d.say) {
      ctx.font = 'bold 10.5px sans-serif';
      const tw = ctx.measureText(d.say).width + 12;
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.fillRect(x - tw * 0.5, headTop - 25, tw, 16);
      ctx.fillStyle = '#111827'; ctx.textAlign = 'center';
      ctx.fillText(d.say, x, headTop - 13.5);
    } else if (d.status === 'door') {
      ctx.fillStyle = '#facc15'; ctx.font = 'bold 10.5px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(d.legend ? '⭐传说幸存者' : '新幸存者!', x, headTop - 7);
    }
    ctx.restore();
  }

  function drawRoomOverlay3D(room) {
    const { x0, groundY, cellW, cellH } = layout;
    const x = x0 + room.col * cellW;
    const y = room.row === 0 ? groundY - cellH * 0.88 : groundY + (room.row - 1) * cellH;
    const w = room.width * cellW;
    const h = room.row === 0 ? cellH * 0.88 : cellH;
    const isSel = selectedRoomId === room.id;

    ctx.save();
    // Subtle outer bulkhead border & selected highlight
    if (isSel) {
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    } else if (room.incident) {
      ctx.strokeStyle = `rgba(239,68,68,${0.55 + Math.sin(globalT * 10) * 0.4})`;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    } else {
      ctx.strokeStyle = 'rgba(148,163,184,0.16)'; ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }

    // Small illuminated floor label on elevator
    if (room.type === 'elevator') {
      const cabNear = Math.abs(state.elevatorY - room.row) < 0.4;
      ctx.fillStyle = 'rgba(11,16,14,0.88)';
      ctx.fillRect(x + w * 0.5 - 12, y + 3, 24, 11.5);
      ctx.strokeStyle = cabNear ? '#4ade80' : '#64748b'; ctx.lineWidth = 1;
      ctx.strokeRect(x + w * 0.5 - 12, y + 3, 24, 11.5);
      ctx.fillStyle = cabNear ? '#4ade80' : '#facc15';
      ctx.font = 'bold 8.5px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(room.row === 0 ? 'G' : `B${room.row}`, x + w * 0.5, y + 11.8);
    }

    // Level badge
    if (room.level > 1 && room.type !== 'elevator') {
      ctx.fillStyle = 'rgba(15,23,42,0.8)';
      ctx.fillRect(x + 5, y + 4, 24, 12);
      ctx.fillStyle = '#facc15'; ctx.font = 'bold 8.5px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`Lv${room.level}`, x + 17, y + 13);
    }

    // Progress bar for production rooms
    const cfg = ROOM_TYPES[room.type];
    if (cfg && cfg.prod && !room.ready && room.progress > 0) {
      const bw = w - 16;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x + 8, y + h - 9, bw, 4);
      ctx.fillStyle = '#4ade80'; ctx.fillRect(x + 8, y + h - 9, bw * clamp(room.progress, 0, 1), 4);
    }

    // Ready-to-collect bouncing badge
    if (room.ready) {
      const bob = Math.sin(globalT * 6) * 3;
      ctx.fillStyle = 'rgba(250,204,21,0.95)';
      ctx.beginPath(); ctx.arc(x + w * 0.5, y + h * 0.28 + bob, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111827'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(cfg.icon, x + w * 0.5, y + h * 0.28 + bob + 0.5);
      ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();
  }

  function render() {
    const { canvasW: w, canvasH: h } = layout;
    const use3D = typeof elev3dReady === 'function' && elev3dReady() && !elev3d.modalOpen && !fpsState.open;
    const sxShake = cameraShake > 0.2 ? rand(-cameraShake, cameraShake) : 0;
    const syShake = cameraShake > 0.2 ? rand(-cameraShake, cameraShake) : 0;
    const inlineHost = document.getElementById('inline3dLayer');
    if (inlineHost) {
      inlineHost.style.transform = (sxShake || syShake) ? `translate(${sxShake.toFixed(1)}px, ${syShake.toFixed(1)}px)` : '';
    }

    if (use3D && bgCtx) {
      // Draw sky + rock strata on bottom #bgCanvas behind native WebGL layer
      const prevCtx = ctx;
      ctx = bgCtx;
      try {
        ctx.save();
        ctx.fillStyle = '#0b0e0c';
        ctx.fillRect(0, 0, w, h);
        drawDistantSkyBackdrop(w, h);
        if (sxShake || syShake) ctx.translate(sxShake, syShake);
        ctx.translate(w * 0.5, h * 0.5);
        ctx.scale(cam.zoom, cam.zoom);
        ctx.translate(-w * 0.5 - cam.x, -h * 0.5 - cam.y);
        drawSkyAndGround(w, h);
        ctx.restore();
      } finally {
        ctx = prevCtx;
      }

      renderVault3DInline();

      // Clear top transparent 2D overlay canvas for HUD outlines, badges, dwellers & VFX
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      if (sxShake || syShake) ctx.translate(sxShake, syShake);
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-w * 0.5 - cam.x, -h * 0.5 - cam.y);
      for (const r of state.rooms) drawRoomOverlay3D(r);
    } else {
      if (bgCtx) bgCtx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.fillStyle = '#0b0e0c';
      ctx.fillRect(0, 0, w, h);
      if (sxShake || syShake) ctx.translate(sxShake, syShake);
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-w * 0.5 - cam.x, -h * 0.5 - cam.y);
      drawSkyAndGround(w, h);
      for (const r of state.rooms) drawRoom(r);
    }
    drawElevatorCab();

    // Shockwaves
    for (const s of mergeShockwaves) {
      ctx.strokeStyle = `rgba(250,204,21,${1 - s.life / 0.45})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.stroke();
    }

    // Bullet tracers
    for (const t of tracers) {
      ctx.globalAlpha = 1 - t.life / t.maxLife;
      ctx.strokeStyle = t.color; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(t.x1, t.y1); ctx.lineTo(t.x2, t.y2); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Surface explorers: walk LEFT out of the Vault Door and gradually fade into the far horizon!
    state.dwellers.filter(d => d.status === 'wasteland').forEach((d, idx) => {
      const wt = d.waste ? (d.waste.time || 0) : 0;
      const startX = layout.x0 + layout.cellW * 0.28;
      const endX = Math.min(-24, layout.x0 - layout.cellW * 1.65);
      let prog, facing;
      if (d.waste && d.waste.returning) {
        // Returning: fade back in from the far left and walk right into the Vault Door
        const rt = Math.max(0, d.waste.returnTime || 0);
        prog = clamp(rt / 6.0, 0, 1);
        facing = 1;
      } else {
        // Departing: walk left from door over ~8.5s and fade out at the horizon
        prog = clamp(wt / 8.5, 0, 1);
        facing = -1;
        if (prog >= 1) return; // Already disappeared into the wasteland!
      }
      const ex = startX + (endX - startX) * prog;
      const alpha = prog < 0.62 ? 1 : clamp(1 - (prog - 0.62) / 0.38, 0, 1);
      d.dir = facing;
      d.walkPhase = globalT * 6.5 + idx * 1.7;
      ctx.save();
      ctx.globalAlpha = alpha;
      drawDweller(d, ex, layout.groundY - 4, false);
      ctx.restore();
    });

    // Visitors at door
    state.dwellers.filter(d => d.status === 'door').forEach((d, idx) => {
      d.x = Math.max(18, layout.x0 - 24 - idx * 24);
      d.y = layout.groundY - 4;
      drawDweller(d, d.x, d.y, false);
    });

    for (const d of state.dwellers) {
      if (d.status !== 'vault' || d.id === draggingDwellerId || !d.x) continue;
      const isEllen = (d.uniqueLook === 'ellen' || d.name === '艾莲');
      const isSeele = (d.uniqueLook === 'seele' || d.name === '希儿');
      if (isSeele) {
        drawSeeleDweller(d, d.x, d.y, d.id === selectedDwellerId);
      } else if (isEllen && !(elev3d.customGLBTemplate && elev3d.dwellerMeshes.has(d.id))) {
        drawEllenDweller(d, d.x, d.y, d.id === selectedDwellerId);
      } else if (elev3dReady() && elev3d.dwellersGroup) {
        drawDwellerBadgesOnly(d, d.x, d.y, d.id === selectedDwellerId);
        continue;
      } else {
        drawDweller(d, d.x, d.y, d.id === selectedDwellerId);
      }
      if (d.downed) {
        const dh = getDwellerVisualHeight() * getDwellerHeightScale(d);
        ctx.save();
        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🚑 昏迷', d.x, d.y - dh - 13);
        ctx.restore();
      }
    }
    if (draggingDwellerId) {
      const d = state.dwellers.find(x => x.id === draggingDwellerId);
      if (d) drawDweller(d, pointerX, pointerY + 12, true);
    }

    for (const p of particles) {
      ctx.globalAlpha = 1 - p.life / p.maxLife;
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
    for (const f of floaters) {
      ctx.globalAlpha = 1 - f.life / f.maxLife;
      ctx.fillStyle = '#000'; ctx.fillText(f.text, f.x + 1, f.y + 1);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

