  // ==================== RENDER ====================
  const bgCanvas = document.getElementById('bgCanvas');
  const bgCtx = bgCanvas ? bgCanvas.getContext('2d') : null;
  const canvas = document.getElementById('gameCanvas');
  let ctx = canvas.getContext('2d');
  const fgCtx = ctx;

  function resize() {
    const stage = document.getElementById('stage');
    const w = stage.clientWidth || 800, h = stage.clientHeight || 520;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    fgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (bgCanvas && bgCtx) {
      bgCanvas.width = Math.round(w * dpr); bgCanvas.height = Math.round(h * dpr);
      bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ctx = fgCtx;
    layout.canvasW = w; layout.canvasH = h;
    const padX = Math.max(16, w * 0.025);
    const maxW = w - padX * 2;
    const groundY = clamp(h * 0.28, 130, 195);
    const availH = h - groundY - 22;
    const cellW = clamp(maxW / COLS, 88, 168);
    const cellH = clamp(Math.min(availH / ROWS, cellW * 0.68), 72, 118);
    layout.cellW = cellW; layout.cellH = cellH; layout.groundY = groundY;
    layout.x0 = (w - cellW * COLS) * 0.5; layout.y0 = groundY;
  }

  const screenToCell = (px, py) => ({ col: Math.floor((px - layout.x0) / layout.cellW), row: Math.floor((py - layout.groundY) / layout.cellH) + 1 });

  function drawDistantSkyBackdrop(w, h) {
    // True sky at INFINITY: drawn in screen space (only tiny 8% parallax on clouds!)
    // so the sun, moon & clouds NEVER move faster than the 3D mountains in front of them!
    const dp = state.dayTime / 95;
    const isDay = dp < 0.72;
    // Track where groundY appears on screen vertically so the horizon always aligns cleanly with the 3D road
    const screenGroundY = (layout.groundY - h * 0.5 - cam.y) * cam.zoom + h * 0.5;
    const skyBot = Math.max(screenGroundY + 12, h * 0.35);

    const sky = ctx.createLinearGradient(0, 0, 0, skyBot);
    if (isDay) {
      sky.addColorStop(0.00, '#071522');
      sky.addColorStop(0.32, '#0f2f3f');
      sky.addColorStop(0.62, '#2d5754');
      sky.addColorStop(0.84, '#8b7a44');
      sky.addColorStop(0.95, '#d69c4c');
      sky.addColorStop(1.00, '#f0c574');
    } else {
      sky.addColorStop(0.00, '#02060d');
      sky.addColorStop(0.45, '#071421');
      sky.addColorStop(0.78, '#13282a');
      sky.addColorStop(1.00, '#3a3929');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, Math.max(h, skyBot));

    // Twinkling stars (0% pan — infinitely far away!)
    const starAlphaBase = isDay ? 0.22 : 0.92;
    for (let i = 0; i < 64; i++) {
      const rx = ((i * 197.3) % 1000) / 1000;
      const ry = ((i * 353.7) % 1000) / 1000;
      const sxp = rx * w;
      const syp = ry * Math.max(60, skyBot - 55) * (isDay ? 0.65 : 0.95);
      const tw = 0.45 + 0.55 * Math.sin(globalT * (1.2 + (i % 5) * 0.4) + i * 2.1);
      ctx.fillStyle = `rgba(255,250,230,${starAlphaBase * tw})`;
      ctx.fillRect(sxp, syp, (i % 7 === 0) ? 2.1 : 1.3, (i % 7 === 0) ? 2.1 : 1.3);
    }

    // Sun / moon anchored high in sky (tiny 4% horizontal pan so it feels truly distant!)
    const sunParX = clamp(-cam.x * 0.04, -36, 36);
    const sx = w * (0.18 + dp * 0.64) + sunParX;
    const sy = clamp(skyBot * 0.34, 38, Math.max(58, skyBot - 78));
    if (isDay) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.globalAlpha = 0.07;
      ctx.fillStyle = '#fde68a';
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i / 6) * Math.PI * 2 + globalT * 0.03);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-16, -260); ctx.lineTo(16, -260); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    const halo = ctx.createRadialGradient(sx, sy, 6, sx, sy, 150);
    halo.addColorStop(0, isDay ? 'rgba(255,250,215,0.96)' : 'rgba(220,240,255,0.9)');
    halo.addColorStop(0.2, isDay ? 'rgba(255,215,120,0.48)' : 'rgba(160,205,235,0.25)');
    halo.addColorStop(0.55, isDay ? 'rgba(240,175,90,0.12)' : 'rgba(100,150,190,0.05)');
    halo.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(sx, sy, 150, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = isDay ? '#fffbe6' : '#e2f1ff';
    ctx.beginPath(); ctx.arc(sx, sy, isDay ? 17 : 13, 0, Math.PI * 2); ctx.fill();
    if (!isDay) {
      ctx.fillStyle = '#0a1d2a';
      ctx.beginPath(); ctx.arc(sx + 5, sy - 3, 10.5, 0, Math.PI * 2); ctx.fill();
    }

    // Slow distant drifting clouds (8% parallax — slower than the 3D mountains!)
    const cloudParX = -cam.x * 0.08;
    for (let i = 0; i < 8; i++) {
      const span = w * 1.4;
      const spd = 4 + (i % 4) * 2.0;
      const cx = (((i * span / 8 + globalT * spd + cloudParX) % span) + span) % span - w * 0.2;
      const cy = clamp(24 + (i % 3) * 28, 18, Math.max(40, skyBot - 55));
      const cw = 54 + (i % 3) * 22;
      const ch = 13 + (i % 2) * 6;
      ctx.fillStyle = isDay ? 'rgba(255,238,200,0.18)' : 'rgba(140,175,180,0.08)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cw * 0.36, cy + 3, cw * 0.55, ch * 0.7, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.34, cy - 3, cw * 0.6, ch * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSkyAndGround(w, h) {
    const dp = state.dayTime / 95;
    const isDay = dp < 0.72;
    const skyTop = -h * 1.9;
    const skyBot = layout.groundY;
    // When WebGL 3D is active, the distant sky is already drawn in screen space with true parallax!
    if (typeof elev3dReady === 'function' && elev3dReady()) {
      // Buildable underground soil column (COLS wide)
      const earth = ctx.createLinearGradient(0, layout.groundY, 0, h);
      earth.addColorStop(0, '#3a2b1e');
      earth.addColorStop(0.28, '#261d15');
      earth.addColorStop(0.68, '#17120e');
      earth.addColorStop(1, '#0d0a08');
      ctx.fillStyle = earth; ctx.fillRect(-w * 3, layout.groundY, w * 7, h * 4);

      // Unbuildable solid bedrock cliff walls flanking BOTH left & right sides of the Vault grid!
      if (!drawSkyAndGround._rockPat) {
        const rc = document.createElement('canvas');
        rc.width = 160; rc.height = 160;
        const rx = rc.getContext('2d');
        rx.fillStyle = '#1b1d1f';
        rx.fillRect(0, 0, 160, 160);
        // Stratified granite rock facets
        const shards = [
          [0, 0, 62, 42, '#2d3135'], [62, 0, 56, 36, '#232629'], [118, 0, 42, 48, '#32363a'],
          [0, 42, 48, 52, '#25292d'], [48, 36, 70, 46, '#363b40'], [118, 48, 42, 40, '#202326'],
          [0, 94, 76, 36, '#31353a'], [76, 82, 54, 48, '#272a2e'], [130, 88, 30, 42, '#353a3f'],
          [0, 130, 54, 30, '#222528'], [54, 130, 66, 30, '#2e3237'], [120, 130, 40, 30, '#25282c']
        ];
        for (const [sx, sy, sw, sh, col] of shards) {
          rx.fillStyle = col;
          rx.fillRect(sx + 1, sy + 1, sw - 2, sh - 2);
          rx.fillStyle = 'rgba(220,228,235,0.06)';
          rx.fillRect(sx + 2, sy + 2, sw - 4, 3);
          rx.fillStyle = 'rgba(0,0,0,0.28)';
          rx.fillRect(sx + 2, sy + sh - 4, sw - 4, 3);
        }
        // Subtle jagged fracture lines
        rx.strokeStyle = 'rgba(10,12,14,0.55)';
        rx.lineWidth = 1.6;
        rx.beginPath();
        rx.moveTo(14, 0); rx.lineTo(38, 42); rx.lineTo(28, 94); rx.lineTo(54, 160);
        rx.moveTo(118, 0); rx.lineTo(96, 56); rx.lineTo(130, 118); rx.lineTo(112, 160);
        rx.stroke();
        // Mineral grain specks
        rx.fillStyle = 'rgba(160,172,184,0.12)';
        for (let i = 0; i < 36; i++) rx.fillRect((i * 47) % 156, (i * 83) % 156, 2, 2);
        drawSkyAndGround._rockPat = ctx.createPattern(rc, 'repeat');
      }

      const leftEdge = layout.x0;
      const rightEdge = layout.x0 + COLS * layout.cellW;
      const rockTop = layout.groundY + 6;
      const rockH = h * 4;
      const leftW = Math.max(0, leftEdge - (-w * 3));
      const rightW = Math.max(0, (w * 4) - rightEdge);

      ctx.fillStyle = drawSkyAndGround._rockPat;
      ctx.fillRect(-w * 3, rockTop, leftW, rockH);
      ctx.fillRect(rightEdge, rockTop, rightW, rockH);

      // Chiseled granite boundary edge + subtle drop shadow framing the buildable dirt pit
      const shL = ctx.createLinearGradient(leftEdge - 14, 0, leftEdge + 10, 0);
      shL.addColorStop(0, 'rgba(0,0,0,0.48)'); shL.addColorStop(0.55, 'rgba(92,102,112,0.55)'); shL.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shL; ctx.fillRect(leftEdge - 14, rockTop, 24, rockH);
      const shR = ctx.createLinearGradient(rightEdge + 14, 0, rightEdge - 10, 0);
      shR.addColorStop(0, 'rgba(0,0,0,0.48)'); shR.addColorStop(0.55, 'rgba(92,102,112,0.55)'); shR.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shR; ctx.fillRect(rightEdge - 10, rockTop, 24, rockH);

      ctx.fillStyle = '#525b64';
      ctx.fillRect(leftEdge - 3, rockTop, 3, rockH);
      ctx.fillRect(rightEdge, rockTop, 3, rockH);

      // Subtle dashed amber-gray roadbed cap along ground seam
      ctx.fillStyle = '#222b26';
      ctx.fillRect(-w * 3, layout.groundY, w * 7, 6);
      ctx.fillStyle = '#4a5c51';
      ctx.fillRect(-w * 3, layout.groundY, w * 7, 2);
      return;
    }

    // Seamless full-expanse wasteland sky gradient covering all pan/zoom heights
    const sky = ctx.createLinearGradient(0, skyTop, 0, skyBot);
    if (isDay) {
      sky.addColorStop(0.00, '#071522');
      sky.addColorStop(0.32, '#0f2f3f');
      sky.addColorStop(0.62, '#2d5754');
      sky.addColorStop(0.84, '#8b7a44');
      sky.addColorStop(0.95, '#d69c4c');
      sky.addColorStop(1.00, '#f0c574');
    } else {
      sky.addColorStop(0.00, '#02060d');
      sky.addColorStop(0.45, '#071421');
      sky.addColorStop(0.78, '#13282a');
      sky.addColorStop(1.00, '#3a3929');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(-w * 2.5, skyTop - h, w * 6, (skyBot - skyTop) + h + 2);

    // Twinkling stars across the upper zenith (always visible high up, full field at night)
    const starAlphaBase = isDay ? 0.28 : 0.9;
    for (let i = 0; i < 64; i++) {
      const rx = ((i * 197.3) % 1000) / 1000;
      const ry = ((i * 353.7) % 1000) / 1000;
      const sxp = -w * 0.8 + rx * w * 2.6;
      const syp = skyTop * 0.75 + ry * (skyBot - skyTop * 0.75) * (isDay ? 0.62 : 0.92);
      const tw = 0.45 + 0.55 * Math.sin(globalT * (1.2 + (i % 5) * 0.4) + i * 2.1);
      ctx.fillStyle = `rgba(255,250,230,${starAlphaBase * tw})`;
      const sz = (i % 7 === 0) ? 2.1 : 1.3;
      ctx.fillRect(sxp, syp, sz, sz);
    }

    // Subtle atmospheric horizon glow band behind the mountains
    const hGlow = ctx.createLinearGradient(0, skyBot - 140, 0, skyBot);
    hGlow.addColorStop(0, 'rgba(250,204,120,0)');
    hGlow.addColorStop(1, isDay ? 'rgba(250,205,120,0.28)' : 'rgba(120,165,160,0.12)');
    ctx.fillStyle = hGlow;
    ctx.fillRect(-w * 2.5, skyBot - 140, w * 6, 140);

    // Sun / moon with crisp core + atmospheric halo + subtle god rays
    const sx = w * (0.14 + dp * 0.72), sy = layout.groundY * (0.24 + Math.abs(dp - 0.35) * 0.42);
    if (isDay) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = '#fde68a';
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i / 6) * Math.PI * 2 + globalT * 0.04);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-18, -320); ctx.lineTo(18, -320); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    const halo = ctx.createRadialGradient(sx, sy, 6, sx, sy, 170);
    halo.addColorStop(0, isDay ? 'rgba(255,250,215,0.98)' : 'rgba(220,240,255,0.92)');
    halo.addColorStop(0.18, isDay ? 'rgba(255,215,120,0.52)' : 'rgba(160,205,235,0.28)');
    halo.addColorStop(0.55, isDay ? 'rgba(240,175,90,0.14)' : 'rgba(100,150,190,0.06)');
    halo.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(sx, sy, 170, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = isDay ? '#fffbe6' : '#e2f1ff';
    ctx.beginPath(); ctx.arc(sx, sy, isDay ? 19 : 14, 0, Math.PI * 2); ctx.fill();
    if (!isDay) {
      ctx.fillStyle = '#0a1d2a';
      ctx.beginPath(); ctx.arc(sx + 5.5, sy - 3.5, 11.5, 0, Math.PI * 2); ctx.fill();
    }

    // Layered multi-altitude volumetric drifting clouds filling upper AND lower sky
    for (let i = 0; i < 12; i++) {
      const span = w * 3.2;
      const spd = 4 + (i % 4) * 2.2;
      const cx = -w * 0.9 + ((i * span / 12 + globalT * spd) % span);
      const cy = i < 6 ? (layout.groundY - 48 - (i % 3) * 32) : (-h * 0.16 - ((i - 6) % 3) * 68);
      const cw = 62 + (i % 3) * 28;
      const ch = 15 + (i % 2) * 8;
      ctx.fillStyle = isDay ? 'rgba(255,238,200,0.20)' : 'rgba(140,175,180,0.09)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, ch, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - cw * 0.38, cy + 4, cw * 0.56, ch * 0.72, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.36, cy - 3, cw * 0.62, ch * 0.85, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + cw * 0.06, cy - 9, cw * 0.44, ch * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      if (isDay) {
        ctx.fillStyle = 'rgba(255,205,130,0.14)';
        ctx.beginPath(); ctx.ellipse(cx, cy + ch * 0.55, cw * 0.88, ch * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Subtle distant soaring birds by day
    if (isDay) {
      ctx.strokeStyle = 'rgba(30,38,34,0.55)'; ctx.lineWidth = 1.4;
      for (let i = 0; i < 4; i++) {
        const bx = ((i * w * 0.33 + globalT * (14 + i * 2.5)) % (w * 2.2)) - w * 0.6;
        const by = layout.groundY - 125 - (i % 3) * 38 + Math.sin(globalT * 2.5 + i) * 5;
        const flap = Math.sin(globalT * 7 + i * 2) * 3;
        ctx.beginPath();
        ctx.moveTo(bx - 6, by + flap); ctx.quadraticCurveTo(bx - 2, by - 3, bx, by);
        ctx.quadraticCurveTo(bx + 2, by - 3, bx + 6, by + flap);
        ctx.stroke();
      }
    }

    // Draw 2D mesas/road/billboard only as fallback when WebGL 3D is unavailable
    if (typeof elev3dReady !== 'function' || !elev3dReady()) {
    ctx.fillStyle = isDay ? '#5e4c34' : '#19211f';
    ctx.beginPath(); ctx.moveTo(-w * 2.5, layout.groundY);
    for (let x = -w * 2.5; x <= w * 3.5; x += 220) {
      const idx = Math.round((x + w * 2.5) / 220);
      const mh = 42 + ((idx * 37) % 38);
      ctx.lineTo(x + 28, layout.groundY - mh);
      ctx.lineTo(x + 128, layout.groundY - mh);
      ctx.lineTo(x + 170, layout.groundY - mh * 0.45);
      ctx.lineTo(x + 220, layout.groundY - 18);
    }
    ctx.lineTo(w * 3.5, layout.groundY);
    ctx.closePath(); ctx.fill();

    // Extended surface road & yellow dashed lane markings
    const roadGrad = ctx.createLinearGradient(0, layout.groundY - 12, 0, layout.groundY);
    roadGrad.addColorStop(0, '#6e5e44'); roadGrad.addColorStop(1, '#3f3526');
    ctx.fillStyle = roadGrad; ctx.fillRect(-w * 2.5, layout.groundY - 12, w * 6, 12);
    ctx.fillStyle = '#eab308';
    for (let x = -w * 2; x < w * 3; x += 56) ctx.fillRect(x, layout.groundY - 7, 24, 2.5);

    // Classic VAULT-TEC wasteland billboard on right side of surface
    const signX = layout.x0 + layout.cellW * 5.2, signY = layout.groundY - 58;
    ctx.fillStyle = '#292524';
    ctx.fillRect(signX - 18, signY + 14, 4, 34);
    ctx.fillRect(signX + 18, signY + 14, 4, 34);
    ctx.fillStyle = '#14261c'; ctx.fillRect(signX - 30, signY - 6, 60, 22);
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1.6; ctx.strokeRect(signX - 30, signY - 6, 60, 22);
    ctx.fillStyle = '#facc15'; ctx.font = 'bold 8.5px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('VAULT-TEC', signX, signY + 8);

    }

    // Subterranean bedrock strata
    const earth = ctx.createLinearGradient(0, layout.groundY, 0, h);
    earth.addColorStop(0, '#3a2b1e');
    earth.addColorStop(0.28, '#261d15');
    earth.addColorStop(0.68, '#17120e');
    earth.addColorStop(1, '#0d0a08');
    ctx.fillStyle = earth; ctx.fillRect(-w * 2, layout.groundY, w * 5, h * 4);

    // Horizontal steel foundation band under surface (drawn over road edge)
    ctx.fillStyle = '#222b26';
    ctx.fillRect(-w * 2, layout.groundY, w * 5, 6);
    ctx.fillStyle = '#4a5c51';
    ctx.fillRect(-w * 2, layout.groundY, w * 5, 2);

    // Unexcavated rock grid with textured facets
    for (let row = 1; row <= ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const x = layout.x0 + col * layout.cellW;
        const y = layout.groundY + (row - 1) * layout.cellH;
        if (getRoomAt(row, col)) continue;
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.fillRect(x + 2, y + 2, layout.cellW - 4, layout.cellH - 4);
        ctx.fillStyle = 'rgba(155,120,85,0.09)';
        ctx.fillRect(x + 12, y + 14, layout.cellW * 0.28, 7);
        ctx.fillRect(x + layout.cellW * 0.56, y + layout.cellH - 22, layout.cellW * 0.26, 9);
        ctx.strokeStyle = 'rgba(160,130,95,0.14)'; ctx.lineWidth = 1;
        ctx.strokeRect(x + 2, y + 2, layout.cellW - 4, layout.cellH - 4);

        if (buildType && canBuildAt(row, col, buildType)) {
          const isH = hoverCell && hoverCell.row === row && hoverCell.col === col;
          const pulse = 0.22 + Math.sin(globalT * 5.5) * 0.12;
          ctx.fillStyle = isH ? 'rgba(250,204,21,0.38)' : `rgba(74,222,128,${pulse})`;
          ctx.fillRect(x + 3, y + 3, layout.cellW - 6, layout.cellH - 6);
          ctx.strokeStyle = isH ? '#facc15' : '#4ade80'; ctx.lineWidth = 2.5;
          ctx.strokeRect(x + 3, y + 3, layout.cellW - 6, layout.cellH - 6);
          ctx.fillStyle = isH ? '#fef08a' : '#86efac';
          ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(`+${getBuildCost(buildType)}💰`, x + layout.cellW * 0.5, y + layout.cellH * 0.54);
        }
      }
    }
  }

  function drawRoom(room) {
    const { x0, groundY, cellW, cellH } = layout;
    const x = x0 + room.col * cellW;
    const y = room.row === 0 ? groundY - cellH * 0.88 : groundY + (room.row - 1) * cellH;
    const w = room.width * cellW;
    const h = room.row === 0 ? cellH * 0.88 : cellH;
    const hasPower = isPowerOnline() || room.type === 'power' || room.type === 'door' || room.type === 'elevator';
    const isSel = selectedRoomId === room.id;

    ctx.save();
    // Outer steel bulkhead frame
    ctx.fillStyle = '#1b221e';
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);

    const wallBg = {
      door:'#2a353d', elevator:'#12181c', power:'#2f2a15', water:'#122936',
      diner:'#332217', quarters:'#271c33', medbay:'#132f28', science:'#1c2836', gym:'#2f1829',
      radio:'#112c30', storage:'#2d2317'
    };
    ctx.fillStyle = hasPower ? (wallBg[room.type] || '#1e2822') : '#121514';
    ctx.fillRect(x + 3, y + 3, w - 6, h - 10);

    // Subtle caution stripe near floor on industrial rooms
    ctx.fillStyle = '#2d3748';
    ctx.fillRect(x + 2, y + h - 9, w - 4, 8);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x + 2, y + h - 9, w - 4, 2);

    // Volumetric warm ceiling light
    if (hasPower && room.type !== 'elevator') {
      const cone = ctx.createLinearGradient(0, y + 4, 0, y + h - 10);
      cone.addColorStop(0, 'rgba(255,245,190,0.16)');
      cone.addColorStop(1, 'rgba(255,245,190,0)');
      ctx.fillStyle = cone;
      ctx.fillRect(x + 6, y + 4, w - 12, h - 14);
    }

    // Room-specific rich artwork
    if (room.type === 'door') {
      const bg = ctx.createLinearGradient(x, y, x, y + h);
      bg.addColorStop(0, '#1e293b'); bg.addColorStop(1, '#0f172a');
      ctx.fillStyle = bg; ctx.fillRect(x + 3, y + 3, w - 6, h - 10);
      ctx.fillStyle = '#334155';
      for (let rx = x + 6; rx < x + w - 8; rx += 14) ctx.fillRect(rx, y + 4, 4, h - 13);
      const beaconOn = !!room.incident;
      ctx.fillStyle = beaconOn ? (Math.sin(globalT * 14) > 0 ? '#ef4444' : '#7f1d1d') : '#4ade80';
      ctx.beginPath(); ctx.arc(x + w - 12, y + 10, 3.2, 0, Math.PI * 2); ctx.fill();
      const cx = x + w * 0.48, cy = y + h * 0.54, r = Math.min(w, h) * 0.34;
      const offset = doorOpenAnim * 22;
      ctx.fillStyle = '#070a0d'; ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(cx + offset, cy); ctx.rotate(doorOpenAnim * 1.4);
      ctx.fillStyle = '#64748b';
      for (let i = 0; i < 8; i++) {
        ctx.save(); ctx.rotate((Math.PI * 2 / 8) * i);
        ctx.fillRect(-4, -r - 5, 8, 8);
        ctx.restore();
      }
      ctx.fillStyle = '#475569'; ctx.beginPath(); ctx.arc(0, 0, r + 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#eab308'; ctx.beginPath(); ctx.arc(0, 0, r - 1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#facc15'; ctx.font = `900 ${Math.round(r * 0.68)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('42', 0, 1);
      ctx.textBaseline = 'alphabetic'; ctx.restore();
    } else if (room.type === 'elevator') {
      if (elev3dReady()) {
        // Subtle recessed seam so the real WebGL 3D shaft composites cleanly inside
        ctx.fillStyle = '#070b0e';
        ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
        ctx.restore();
        return;
      }
      // Dynamic 3D one-point perspective shaft reacting to camera pan!
      const vpx = layout.canvasW * 0.5 + cam.x;
      const vpy = layout.canvasH * 0.45 + cam.y;
      const depth = 0.24; // recession toward vanishing point
      const lerp = (a, b, t) => a + (b - a) * t;

      // Front 4 corners of elevator cutout
      const fx1 = x + 2, fy1 = y + 1, fx2 = x + w - 2, fy2 = y + h - 8;
      // Recessed back wall 4 corners projected toward vanishing point
      const bx1 = lerp(fx1, vpx, depth), by1 = lerp(fy1, vpy, depth);
      const bx2 = lerp(fx2, vpx, depth), by2 = lerp(fy2, vpy, depth);
      const cabNear = Math.abs(state.elevatorY - room.row) < 0.45;

      // Back recessed concrete wall (darkest plane)
      const backG = ctx.createLinearGradient(bx1, by1, bx2, by2);
      backG.addColorStop(0, '#070b0f');
      backG.addColorStop(0.5, '#111920');
      backG.addColorStop(1, '#070b0f');
      ctx.fillStyle = backG;
      ctx.beginPath();
      ctx.moveTo(bx1, by1); ctx.lineTo(bx2, by1);
      ctx.lineTo(bx2, by2); ctx.lineTo(bx1, by2);
      ctx.closePath(); ctx.fill();

      // 3D Diagonal X-bracing trusses on recessed back wall
      ctx.strokeStyle = 'rgba(100,116,139,0.28)'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bx1 + 3, by1 + 2); ctx.lineTo(bx2 - 3, by2 - 2);
      ctx.moveTo(bx2 - 3, by1 + 2); ctx.lineTo(bx1 + 3, by2 - 2);
      ctx.stroke();

      // Left 3D angled inner wall
      const lWallG = ctx.createLinearGradient(fx1, fy1, bx1, by1);
      lWallG.addColorStop(0, '#2c3945'); lWallG.addColorStop(1, '#0d141a');
      ctx.fillStyle = lWallG;
      ctx.beginPath();
      ctx.moveTo(fx1, fy1); ctx.lineTo(bx1, by1);
      ctx.lineTo(bx1, by2); ctx.lineTo(fx1, fy2);
      ctx.closePath(); ctx.fill();

      // Right 3D angled inner wall
      const rWallG = ctx.createLinearGradient(fx2, fy1, bx2, by1);
      rWallG.addColorStop(0, '#1f2933'); rWallG.addColorStop(1, '#0a1015');
      ctx.fillStyle = rWallG;
      ctx.beginPath();
      ctx.moveTo(fx2, fy1); ctx.lineTo(bx2, by1);
      ctx.lineTo(bx2, by2); ctx.lineTo(fx2, fy2);
      ctx.closePath(); ctx.fill();

      // 3D angled ceiling plane
      ctx.fillStyle = '#18222c';
      ctx.beginPath();
      ctx.moveTo(fx1, fy1); ctx.lineTo(fx2, fy1);
      ctx.lineTo(bx2, by1); ctx.lineTo(bx1, by1);
      ctx.closePath(); ctx.fill();

      // 3D angled floor plane with subtle ambient occlusion
      const flG = ctx.createLinearGradient(0, by2, 0, fy2);
      flG.addColorStop(0, '#0f161c'); flG.addColorStop(1, '#334155');
      ctx.fillStyle = flG;
      ctx.beginPath();
      ctx.moveTo(bx1, by2); ctx.lineTo(bx2, by2);
      ctx.lineTo(fx2, fy2); ctx.lineTo(fx1, fy2);
      ctx.closePath(); ctx.fill();

      // Steel depth guide rails mounted mid-depth on left & right walls
      const railL1 = lerp(fx1, bx1, 0.55), railL2 = lerp(fx1, bx1, 0.65);
      const railR1 = lerp(fx2, bx2, 0.55), railR2 = lerp(fx2, bx2, 0.65);
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.moveTo(railL1, lerp(fy1, by1, 0.55)); ctx.lineTo(railL2, lerp(fy1, by1, 0.65));
      ctx.lineTo(railL2, lerp(fy2, by2, 0.65)); ctx.lineTo(railL1, lerp(fy2, by2, 0.55));
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(railR1, lerp(fy1, by1, 0.55)); ctx.lineTo(railR2, lerp(fy1, by1, 0.65));
      ctx.lineTo(railR2, lerp(fy2, by2, 0.65)); ctx.lineTo(railR1, lerp(fy2, by2, 0.55));
      ctx.closePath(); ctx.fill();

      // Perspective inner seam edges for crisp 3D box definition
      ctx.strokeStyle = 'rgba(148,163,184,0.22)'; ctx.lineWidth = 1;
      ctx.strokeRect(bx1, by1, bx2 - bx1, by2 - by1);

      // Floor doorway sill & hazard stripes on foreground edge
      const sillY = y + h - 8;
      ctx.fillStyle = '#1e293b'; ctx.fillRect(x + 2, sillY, w - 4, 7);
      ctx.save(); ctx.beginPath(); ctx.rect(x + 4, sillY, w - 8, 3); ctx.clip();
      ctx.fillStyle = '#eab308';
      for (let sx = x - 6; sx < x + w + 6; sx += 10) {
        ctx.beginPath(); ctx.moveTo(sx, sillY+3); ctx.lineTo(sx+4, sillY); ctx.lineTo(sx+8, sillY); ctx.lineTo(sx+4, sillY+3); ctx.closePath(); ctx.fill();
      }
      ctx.restore();

      // Foreground wall call button panel & glowing LED
      ctx.fillStyle = '#1e293b'; ctx.fillRect(fx2 - 11, fy1 + h * 0.45, 7, 15);
      ctx.fillStyle = cabNear ? '#4ade80' : '#f59e0b';
      ctx.beginPath(); ctx.arc(fx2 - 7.5, fy1 + h * 0.45 + 4.5, 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.beginPath(); ctx.arc(fx2 - 7.5, fy1 + h * 0.45 + 10.5, 1.8, 0, Math.PI * 2); ctx.fill();

      // Illuminated Vault-Tec floor number plaque (G, B1, B2...)
      ctx.fillStyle = '#0f172a'; ctx.fillRect(x + w * 0.5 - 14, y + 3, 28, 13);
      ctx.strokeStyle = cabNear ? '#4ade80' : '#64748b'; ctx.lineWidth = 1;
      ctx.strokeRect(x + w * 0.5 - 14, y + 3, 28, 13);
      ctx.fillStyle = cabNear ? '#4ade80' : '#facc15';
      ctx.font = 'bold 9.5px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(room.row === 0 ? 'G' : `B${room.row}`, x + w * 0.5, y + 13);
    } else if (room.type === 'power') {
      ctx.fillStyle = '#453c1b'; ctx.fillRect(x + 4, y + 12, w - 8, 4);
      ctx.fillStyle = '#64748b'; ctx.fillRect(x + 4, y + 18, w - 8, 2);
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW, cx = bx + cellW * 0.5, cy = y + h * 0.54;
        ctx.fillStyle = '#334155'; ctx.fillRect(cx - 26, y + 10, 6, h - 22);
        const genG = ctx.createLinearGradient(cx - 22, cy - 16, cx + 22, cy - 16);
        genG.addColorStop(0, '#334155'); genG.addColorStop(0.5, '#64748b'); genG.addColorStop(1, '#1e293b');
        ctx.fillStyle = genG; ctx.fillRect(cx - 22, cy - 13, 44, 30);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(cx - 25, cy - 9, 4, 22);
        ctx.fillRect(cx + 21, cy - 9, 4, 22);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(cx - 24, cy - 15, 48, 3);
        ctx.fillStyle = hasPower ? '#fde047' : '#44403c';
        ctx.globalAlpha = hasPower ? (0.72 + Math.sin(globalT * 8 + i) * 0.28) : 0.35;
        ctx.beginPath(); ctx.arc(cx, cy + 2, 11, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.save(); ctx.translate(cx, cy + 2); ctx.rotate(globalT * (hasPower ? 4.4 : 0));
        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(-9,0); ctx.lineTo(9,0); ctx.moveTo(0,-9); ctx.lineTo(0,9); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#0f172a'; ctx.fillRect(bx + cellW - 18, cy - 6, 12, 18);
        ctx.fillStyle = hasPower ? '#4ade80' : '#ef4444'; ctx.fillRect(bx + cellW - 15, cy - 3, 6, 3);
        ctx.fillStyle = hasPower ? '#facc15' : '#475569'; ctx.fillRect(bx + cellW - 15, cy + 2, 6, 3);
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(bx + cellW - 15, cy + 7, 6, 3);
      }
      ctx.save(); ctx.beginPath(); ctx.rect(x + 4, y + h - 9, w - 8, 3); ctx.clip();
      ctx.fillStyle = '#eab308';
      for (let sx = x - 6; sx < x + w + 6; sx += 12) {
        ctx.beginPath(); ctx.moveTo(sx, y+h-6); ctx.lineTo(sx+4, y+h-9); ctx.lineTo(sx+9, y+h-9); ctx.lineTo(sx+5, y+h-6); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    } else if (room.type === 'water') {
      ctx.fillStyle = '#0369a1'; ctx.fillRect(x + 4, y + 14, w - 8, 4);
      ctx.fillStyle = '#38bdf8'; ctx.fillRect(x + 4, y + 14, w - 8, 1.5);
      for (let i = 0; i < room.width; i++) {
        const cx = x + (i + 0.5) * cellW;
        const tw = Math.min(46, cellW * 0.48);
        const tx = cx - tw * 0.5, ty = y + 20, th = h - 31;
        ctx.fillStyle = '#475569'; ctx.fillRect(tx - 3, ty - 3, tw + 6, 4); ctx.fillRect(tx - 3, ty + th - 2, tw + 6, 4);
        ctx.fillStyle = '#082f49'; ctx.fillRect(tx, ty, tw, th);
        const lvl = 0.52 + Math.sin(globalT * 2.1 + i) * 0.08;
        const wh = th * lvl;
        const wg = ctx.createLinearGradient(0, ty + th - wh, 0, ty + th);
        wg.addColorStop(0, hasPower ? '#38bdf8' : '#334155');
        wg.addColorStop(1, hasPower ? '#0284c7' : '#1e293b');
        ctx.fillStyle = wg; ctx.fillRect(tx + 2, ty + th - wh, tw - 4, wh);
        if (hasPower) {
          ctx.fillStyle = 'rgba(224,242,254,0.7)';
          ctx.fillRect(tx + 2, ty + th - wh, tw - 4, 2);
          for (let b = 0; b < 3; b++) {
            const by = ty + th - 4 - ((globalT * (22 + b * 8) + i * 19 + b * 11) % Math.max(8, wh - 6));
            ctx.beginPath(); ctx.arc(cx + Math.sin(globalT * 4 + b * 2) * (tw * 0.25), by, 2, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(tx + 5, ty + 2, 3, th - 4);
        ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(cx + tw * 0.5 + 10, ty + 10, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.save(); ctx.translate(cx + tw * 0.5 + 10, ty + 10); ctx.rotate(hasPower ? Math.sin(globalT * 3 + i) * 0.7 : -1);
        ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(0,-4); ctx.stroke(); ctx.restore();
      }
    } else if (room.type === 'diner') {
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW + 8, bw = cellW - 16;
        ctx.fillStyle = '#1f2937'; ctx.fillRect(bx + 8, y + 19, bw * 0.55, 16);
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1; ctx.strokeRect(bx + 8, y + 19, bw * 0.55, 16);
        ctx.fillStyle = '#fde68a'; ctx.fillRect(bx + 12, y + 23, bw * 0.36, 2);
        ctx.fillStyle = '#fb923c'; ctx.fillRect(bx + 12, y + 28, bw * 0.28, 2);
        const lx = bx + bw * 0.5;
        ctx.fillStyle = '#475569'; ctx.fillRect(lx - 1, y + 2, 2, 8);
        ctx.fillStyle = hasPower ? '#fef08a' : '#78716c';
        ctx.beginPath(); ctx.arc(lx, y + 11, 5, Math.PI, Math.PI * 2); ctx.fill();
        if (hasPower) {
          ctx.fillStyle = 'rgba(254,240,138,0.12)';
          ctx.beginPath(); ctx.moveTo(lx-4, y+11); ctx.lineTo(lx-28, y+h-10); ctx.lineTo(lx+28, y+h-10); ctx.lineTo(lx+4, y+11); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = '#b91c1c'; ctx.fillRect(bx, y + h - 26, bw, 17);
        ctx.fillStyle = '#e2e8f0'; ctx.fillRect(bx, y + h - 22, bw, 2);
        ctx.fillStyle = '#fef3c7'; ctx.fillRect(bx - 2, y + h - 29, bw + 4, 4);
        ctx.fillStyle = '#94a3b8'; ctx.fillRect(bx + bw - 22, y + h - 37, 13, 8);
        if (hasPower) {
          ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.2;
          const sy = y + h - 40 - ((globalT * 10) % 8);
          ctx.beginPath(); ctx.moveTo(bx + bw - 16, sy); ctx.lineTo(bx + bw - 14, sy - 5); ctx.stroke();
        }
      }
      for (let fx = x + 4; fx < x + w - 8; fx += 8) {
        ctx.fillStyle = (Math.floor((fx - x) / 8) % 2 === 0) ? '#e2e8f0' : '#1e293b';
        ctx.fillRect(fx, y + h - 9, 8, 3);
      }
    } else if (room.type === 'quarters') {
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW + 10;
        ctx.fillStyle = '#1e3a8a'; ctx.fillRect(bx + 44, y + 18, 18, 22);
        ctx.strokeStyle = '#eab308'; ctx.lineWidth = 1.2; ctx.strokeRect(bx + 44, y + 18, 18, 22);
        ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(bx + 53, y + 29, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#475569';
        ctx.fillRect(bx, y + h - 42, 3, 33);
        ctx.fillRect(bx + 36, y + h - 42, 3, 33);
        ctx.fillStyle = '#7c3aed'; ctx.fillRect(bx + 2, y + h - 20, 35, 7);
        ctx.fillStyle = '#ede9fe'; ctx.fillRect(bx + 3, y + h - 23, 9, 4);
        ctx.fillStyle = '#6d28d9'; ctx.fillRect(bx + 2, y + h - 37, 35, 7);
        ctx.fillStyle = '#ede9fe'; ctx.fillRect(bx + 3, y + h - 40, 9, 4);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(bx + 26, y + h - 37, 1.8, 28); ctx.fillRect(bx + 32, y + h - 37, 1.8, 28);
        ctx.fillStyle = '#b45309'; ctx.fillRect(bx + 68, y + h - 34, 2.5, 25);
        ctx.fillStyle = hasPower ? '#fef08a' : '#57534e';
        ctx.beginPath(); ctx.moveTo(bx+63, y+h-33); ctx.lineTo(bx+75, y+h-33); ctx.lineTo(bx+72, y+h-41); ctx.lineTo(bx+66, y+h-41); ctx.closePath(); ctx.fill();
      }
    } else if (room.type === 'medbay') {
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW, cx = bx + cellW * 0.5;
        ctx.fillStyle = 'rgba(209,250,229,0.08)'; ctx.fillRect(bx + 6, y + 18, cellW - 12, h - 28);
        ctx.fillStyle = '#064e3b'; ctx.fillRect(cx - 22, y + 19, 44, 22);
        ctx.strokeStyle = '#34d399'; ctx.lineWidth = 1.2; ctx.strokeRect(cx - 22, y + 19, 44, 22);
        if (hasPower) {
          ctx.strokeStyle = '#4ade80'; ctx.lineWidth = 1.6; ctx.beginPath();
          const phase = (globalT * 26) % 38;
          for (let px = 0; px < 38; px += 2) {
            const d = Math.abs(px - phase);
            const py = y + 30 + (d < 3 ? -6 : d < 6 ? 5 : 0);
            if (px === 0) ctx.moveTo(cx - 19 + px, py); else ctx.lineTo(cx - 19 + px, py);
          }
          ctx.stroke();
        }
        ctx.fillStyle = '#e2e8f0'; ctx.fillRect(cx - 18, y + h - 20, 36, 6);
        ctx.fillStyle = '#475569'; ctx.fillRect(cx - 16, y + h - 14, 3, 6); ctx.fillRect(cx + 13, y + h - 14, 3, 6);
        ctx.fillStyle = '#10b981'; ctx.fillRect(cx - 3, y + h - 27, 6, 6);
      }
    } else if (room.type === 'science') {
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW, cx = bx + cellW * 0.5;
        ctx.fillStyle = 'rgba(148,175,205,0.12)'; ctx.fillRect(bx + 6, y + 18, cellW - 12, h - 28);
        ctx.fillStyle = '#334155'; ctx.fillRect(cx - 22, y + h - 22, 44, 12);
        ctx.fillStyle = '#84cc16'; ctx.fillRect(cx - 14, y + h - 32, 8, 12);
        ctx.fillStyle = '#4ade80'; ctx.fillRect(cx - 2, y + h - 36, 8, 16);
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + 12, y + h - 22); ctx.lineTo(cx + 18, y + h - 40); ctx.stroke();
      }
    } else if (room.type === 'gym') {
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW, cx = bx + cellW * 0.5;
        ctx.fillStyle = 'rgba(148,163,184,0.14)'; ctx.fillRect(bx + 10, y + 18, cellW - 20, 26);
        ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1; ctx.strokeRect(bx + 10, y + 18, cellW - 20, 26);
        const swing = Math.sin(globalT * 2.8 + i) * 3;
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(bx + 22, y + 12); ctx.lineTo(bx + 22 + swing, y + 24); ctx.stroke();
        ctx.fillStyle = '#be123c';
        ctx.fillRect(bx + 16 + swing, y + 24, 12, 26);
        ctx.fillStyle = '#f43f5e'; ctx.fillRect(bx + 18 + swing, y + 26, 3, 20);
        ctx.fillStyle = '#cbd5e1'; ctx.fillRect(cx + 2, y + h - 22, 32, 3);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx, y + h - 28, 5, 15); ctx.fillRect(cx + 30, y + h - 28, 5, 15);
        ctx.fillStyle = '#ec4899';
        ctx.fillRect(cx + 5, y + h - 26, 2.5, 11); ctx.fillRect(cx + 27.5, y + h - 26, 2.5, 11);
      }
    } else if (room.type === 'radio') {
      for (let i = 0; i < room.width; i++) {
        const cx = x + (i + 0.5) * cellW;
        ctx.fillStyle = '#0e7490'; ctx.fillRect(cx - 28, y + h - 28, 56, 19);
        ctx.fillStyle = '#164e63'; ctx.fillRect(cx - 26, y + 18, 52, 24);
        for (const ox of [-13, 13]) {
          ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(cx + ox, y + 30, 8, 0, Math.PI * 2); ctx.fill();
          ctx.save(); ctx.translate(cx + ox, y + 30); ctx.rotate(globalT * (hasPower ? 2.5 : 0));
          ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(-6,0); ctx.lineTo(6,0); ctx.moveTo(0,-6); ctx.lineTo(0,6); ctx.stroke();
          ctx.restore();
        }
        if (hasPower) {
          const pulse = (globalT * 24 + i * 9) % 24;
          ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 1.8;
          ctx.globalAlpha = 1 - pulse / 24;
          ctx.beginPath(); ctx.arc(cx, y + 14, 5 + pulse, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    } else if (room.type === 'storage') {
      for (let i = 0; i < room.width; i++) {
        const bx = x + i * cellW + 8, sw = cellW - 16;
        ctx.fillStyle = '#475569';
        ctx.fillRect(bx, y + 18, 3, h - 27); ctx.fillRect(bx + sw - 3, y + 18, 3, h - 27);
        ctx.fillRect(bx, y + 32, sw, 2.5); ctx.fillRect(bx, y + 48, sw, 2.5);
        ctx.fillStyle = '#b45309'; ctx.fillRect(bx + 6, y + 21, 18, 11);
        ctx.fillStyle = '#d97706'; ctx.fillRect(bx + 28, y + 23, 15, 9);
        ctx.fillStyle = '#92400e'; ctx.fillRect(bx + 10, y + 36, 20, 12);
        ctx.fillStyle = '#0369a1'; ctx.fillRect(bx + 34, y + 38, 14, 10);
        ctx.fillStyle = '#dc2626'; ctx.fillRect(bx + 8, y + 51, 10, h - 60);
        ctx.fillStyle = '#b45309'; ctx.fillRect(bx + 22, y + 52, 22, h - 61);
        ctx.strokeStyle = '#78350f'; ctx.lineWidth = 1; ctx.strokeRect(bx + 22, y + 52, 22, h - 61);
      }
    }

    // Label
    if (room.type !== 'elevator') {
      ctx.fillStyle = 'rgba(0,0,0,0.58)';
      ctx.fillRect(x + 4, y + 4, Math.min(w - 8, 92), 15);
      ctx.fillStyle = '#e6f6ea'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(`${ROOM_TYPES[room.type].name}${room.level > 1 ? ' ★'.repeat(room.level - 1) : ''}`, x + 7, y + 15);
    }

    // Progress bar
    const cfg = ROOM_TYPES[room.type];
    if (cfg.produces && !room.ready && !room.incident && getDwellersInRoom(room.id).length > 0) {
      const pct = clamp(room.progress / cfg.baseTime, 0, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(x + 6, y + h - 7, w - 12, 4);
      ctx.fillStyle = cfg.color; ctx.fillRect(x + 6, y + h - 7, (w - 12) * pct, 4);
    }

    // Incident overlay
    if (room.incident) {
      const flash = 0.25 + Math.sin(globalT * 14) * 0.18;
      ctx.fillStyle = `rgba(239,68,68,${flash})`;
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      const cx = x + w * 0.5, cy = y + h * 0.54;
      ctx.font = `${Math.round(Math.min(cellH, 42) * 0.6)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (room.incident.type === 'fire') ctx.fillText('🔥', cx + Math.sin(globalT*18)*3, cy);
      else if (room.incident.type === 'roach') ctx.fillText('🪳', cx + Math.sin(globalT*9)*(w*0.22), y + h - 18);
      else ctx.fillText('🦹', cx + Math.sin(globalT*6)*12, y + h - 22);
      ctx.textBaseline = 'alphabetic';
      const pct = clamp(room.incident.hp / room.incident.maxHp, 0, 1);
      ctx.fillStyle = '#450a0a'; ctx.fillRect(x + 12, y + 22, w - 24, 5);
      ctx.fillStyle = '#ef4444'; ctx.fillRect(x + 12, y + 22, (w - 24) * pct, 5);
    }

    // Ready collectible bubble
    if (room.ready && !room.incident) {
      const bob = Math.sin(globalT * 6.5) * 4;
      const cx = x + w * 0.5, cy = y + h * 0.42 + bob;
      ctx.fillStyle = cfg.color; ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(cfg.icon, cx, cy + 1);
      ctx.textBaseline = 'alphabetic';
    }

    ctx.lineWidth = isSel ? 3 : 1.5;
    ctx.strokeStyle = isSel ? '#facc15' : (room.incident ? '#ef4444' : '#4a7c4d');
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.restore();
  }

