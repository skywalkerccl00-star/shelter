  // ==================== FIRST-PERSON 3D CAMERA CHARACTER ====================
  const fpsState = {
    open: false,
    roomId: null,
    cam: null,
    lamp: null,
    lampOn: true,
    crouch: false,
    x: 0,
    z: 0.4,
    yaw: 0,
    pitch: -0.05,
    bobT: 0,
    bounds: { xMin: -2, xMax: 2, zMin: -2, zMax: 1.0, yFloor: 0.16, yCeil: 2.86 },
    keys: { f: false, b: false, l: false, r: false },
    inited: false,
    prevHost: null
  };

  function getFPSRoomBounds(room) {
    const W = elev3d.UNIT_W * (room.width || 1);
    const d = elev3d.UNIT_D;
    const deepD = getRoomDepth3D(room, d);
    const zFront = d * 0.5;
    const zBack = zFront - deepD;
    const b = roomCellBounds3D(room.row);
    const cx = ((room.col || 0) + (room.width || 1) * 0.5 - COLS * 0.5) * elev3d.UNIT_W;
    return {
      cx,
      W,
      deepD,
      hClear: (b.yTop - VAULT_CEIL_THICK) - (b.yBot + VAULT_FLOOR_THICK),
      xMin: cx - W * 0.5 + (hasAdjacentRoom(room, 'left') ? VAULT_WALL_THICK * 0.5 : VAULT_WALL_THICK) + 0.18,
      xMax: cx + W * 0.5 - (hasAdjacentRoom(room, 'right') ? VAULT_WALL_THICK * 0.5 : VAULT_WALL_THICK) - 0.18,
      zMin: zBack + VAULT_WALL_THICK + 0.30,
      zMax: zFront - 0.22,
      yFloor: b.yBot + VAULT_FLOOR_THICK,
      yCeil: b.yTop - VAULT_CEIL_THICK
    };
  }

  function refreshFPSRoomStrip() {
    const strip = document.getElementById('fpsRoomStrip');
    if (!strip) return;
    strip.innerHTML = '';
    const rooms = [...state.rooms].sort((a, b) => a.row - b.row || a.col - b.col);
    rooms.forEach(rm => {
      const def = ROOM_TYPES[rm.type] || { name: rm.type, icon: '🏠' };
      const btn = document.createElement('button');
      btn.className = 'fps-room-btn' + (rm.id === fpsState.roomId ? ' active' : '');
      btn.textContent = `${def.icon || '🏠'} ${def.name}`;
      btn.onclick = () => { sfx.click(); teleportFPSToRoom(rm.id); };
      strip.appendChild(btn);
    });
  }

  function teleportFPSToRoom(roomId) {
    const rm = getRoomById(roomId) || state.rooms[0];
    if (!rm) return;
    fpsState.roomId = rm.id;
    fpsState.bounds = getFPSRoomBounds(rm);
    fpsState.x = fpsState.bounds.cx;
    // Start slightly near the front walkway looking inward toward the back wall & furniture
    fpsState.z = fpsState.bounds.zMax - 0.25;
    fpsState.yaw = 0;
    fpsState.pitch = -0.06;
    fpsState.bobT = 0;
    const def = ROOM_TYPES[rm.type] || { name: rm.type };
    const titleEl = document.getElementById('fpsRoomTitle');
    if (titleEl) {
      titleEl.textContent = `${def.name} · ${fpsState.bounds.W.toFixed(1)}×${fpsState.bounds.hClear.toFixed(1)}×${fpsState.bounds.deepD.toFixed(1)}m`;
    }
    refreshFPSRoomStrip();
  }

  function initFPSControls() {
    if (fpsState.inited) return;
    fpsState.inited = true;

    const host = document.getElementById('fpsCanvasHost');
    let dragging = false, lastX = 0, lastY = 0, activePtr = null;
    host.addEventListener('pointerdown', e => {
      dragging = true; activePtr = e.pointerId; lastX = e.clientX; lastY = e.clientY;
      try { host.setPointerCapture(e.pointerId); } catch (err) {}
    });
    host.addEventListener('pointermove', e => {
      if (!dragging || e.pointerId !== activePtr || !fpsState.open) return;
      const rawDx = e.clientX - lastX;
      const rawDy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      // Remap pointer deltas when #app has CSS rotate(90deg) (.force-landscape)
      const dx = isRotated ? rawDy : rawDx;
      const dy = isRotated ? -rawDx : rawDy;
      const sens = 0.0032;
      fpsState.yaw -= dx * sens;
      fpsState.pitch = clamp(fpsState.pitch - dy * sens, -0.78, 0.78);
    });
    const endDrag = e => {
      if (e.pointerId === activePtr) { dragging = false; activePtr = null; }
    };
    host.addEventListener('pointerup', endDrag);
    host.addEventListener('pointercancel', endDrag);

    // Virtual D-pad touch/mouse controls
    document.querySelectorAll('#fpsMovePad .fps-dir-btn').forEach(btn => {
      const dir = btn.dataset.dir;
      const setOn = v => {
        fpsState.keys[dir] = v;
        btn.classList.toggle('pressed', v);
      };
      btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); setOn(true); try { btn.setPointerCapture(e.pointerId); } catch (err) {} });
      btn.addEventListener('pointerup', e => { e.stopPropagation(); setOn(false); });
      btn.addEventListener('pointercancel', e => { e.stopPropagation(); setOn(false); });
      btn.addEventListener('pointerleave', () => setOn(false));
    });

    // Keyboard WASD / Arrow / C crouch / Esc exit
    window.addEventListener('keydown', e => {
      if (!fpsState.open) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') { fpsState.keys.f = true; e.preventDefault(); }
      else if (k === 's' || k === 'arrowdown') { fpsState.keys.b = true; e.preventDefault(); }
      else if (k === 'a' || k === 'arrowleft') { fpsState.keys.l = true; e.preventDefault(); }
      else if (k === 'd' || k === 'arrowright') { fpsState.keys.r = true; e.preventDefault(); }
      else if (k === 'c') { toggleFPSCrouch(); }
      else if (k === 'f') { toggleFPSLamp(); }
      else if (k === 'escape') { closeFPSMode(); }
    });
    window.addEventListener('keyup', e => {
      if (!fpsState.open) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') fpsState.keys.f = false;
      else if (k === 's' || k === 'arrowdown') fpsState.keys.b = false;
      else if (k === 'a' || k === 'arrowleft') fpsState.keys.l = false;
      else if (k === 'd' || k === 'arrowright') fpsState.keys.r = false;
    });

    document.getElementById('fpsExitBtn').onclick = () => { sfx.click(); closeFPSMode(); };
    document.getElementById('fpsCrouchBtn').onclick = () => { sfx.click(); toggleFPSCrouch(); };
    document.getElementById('fpsLampBtn').onclick = () => { sfx.click(); toggleFPSLamp(); };
  }

  function toggleFPSCrouch() {
    fpsState.crouch = !fpsState.crouch;
    const btn = document.getElementById('fpsCrouchBtn');
    if (btn) {
      btn.textContent = fpsState.crouch ? '🧎 蹲下' : '🧍 站立';
      btn.classList.toggle('active', fpsState.crouch);
    }
  }

  function toggleFPSLamp() {
    fpsState.lampOn = !fpsState.lampOn;
    if (fpsState.lamp) fpsState.lamp.intensity = fpsState.lampOn ? 0.65 : 0;
    const btn = document.getElementById('fpsLampBtn');
    if (btn) btn.classList.toggle('active', fpsState.lampOn);
  }

  function openFPSMode(roomId) {
    if (!elev3dReady()) {
      toast('3D 渲染器尚未就绪', 'danger');
      return;
    }
    if (elev3d.modalOpen) closeElev3DModal();
    initFPSControls();

    if (!fpsState.cam) {
      fpsState.cam = new THREE.PerspectiveCamera(48, 1.7, 0.08, 80);
    }
    if (!fpsState.lamp) {
      fpsState.lamp = new THREE.PointLight(0xfffbeb, 0.65, 9.5, 1.4);
      elev3d.scene.add(fpsState.lamp);
    }
    fpsState.lamp.intensity = fpsState.lampOn ? 0.65 : 0;
    const lampBtn = document.getElementById('fpsLampBtn');
    if (lampBtn) lampBtn.classList.toggle('active', fpsState.lampOn);

    // Mount the shared WebGL canvas directly inside #fpsCanvasHost
    const host = document.getElementById('fpsCanvasHost');
    fpsState.prevHost = elev3d.renderer.domElement.parentNode;
    host.innerHTML = '';
    host.appendChild(elev3d.renderer.domElement);

    // Use true 1:1 metric scale while walking inside 3D rooms
    if (elev3d.roomsGroup) elev3d.roomsGroup.scale.set(1, 1, 1);

    fpsState.open = true;
    fpsState.keys = { f: false, b: false, l: false, r: false };
    document.getElementById('fpsOverlay').classList.add('open');
    const targetRoomId = roomId || (selectedRoomId && getRoomById(selectedRoomId) ? selectedRoomId : (state.rooms[1] ? state.rooms[1].id : (state.rooms[0] && state.rooms[0].id)));
    teleportFPSToRoom(targetRoomId);
    toast('👁 已进入第一人称视角（拖动环顾，方向键/WASD 行走）', 'ok');
  }

  function closeFPSMode() {
    if (!fpsState.open) return;
    fpsState.open = false;
    fpsState.keys = { f: false, b: false, l: false, r: false };
    document.getElementById('fpsOverlay').classList.remove('open');
    if (fpsState.lamp) fpsState.lamp.intensity = 0;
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

  function renderFPSFrame(dt) {
    if (!elev3dReady() || !fpsState.open || !fpsState.cam) return;
    const host = document.getElementById('fpsCanvasHost');
    // IMPORTANT: use clientWidth/clientHeight (pre-transform local size) instead of getBoundingClientRect()
    // so CSS rotate(90deg) on #app.force-landscape never swaps aspect ratio or stretches the 3D scene!
    const rw = Math.max(240, Math.round(host.clientWidth || layout.canvasW || 640));
    const rh = Math.max(160, Math.round(host.clientHeight || layout.canvasH || 360));
    if (elev3d.renderer.domElement.width !== rw || elev3d.renderer.domElement.height !== rh) {
      elev3d.renderer.setSize(rw, rh, false);
      fpsState.cam.aspect = rw / rh;
      fpsState.cam.updateProjectionMatrix();
    }

    // Ensure 1:1 world meters & sync rooms/dwellers/animations
    elev3d.roomsGroup.scale.set(1, 1, 1);
    syncVault3DRooms();
    syncVault3DDwellers();
    stepElev3DRig(performance.now());

    // First-person horizontal movement along camera yaw
    const spd = (fpsState.crouch ? 1.35 : 2.1) * dt;
    const sinY = Math.sin(fpsState.yaw);
    const cosY = Math.cos(fpsState.yaw);
    let moveX = 0, moveZ = 0;
    if (fpsState.keys.f) { moveX -= sinY; moveZ -= cosY; }
    if (fpsState.keys.b) { moveX += sinY; moveZ += cosY; }
    if (fpsState.keys.l) { moveX -= cosY; moveZ += sinY; }
    if (fpsState.keys.r) { moveX += cosY; moveZ -= sinY; }
    const len = Math.hypot(moveX, moveZ);
    const b = fpsState.bounds;
    if (len > 0.01) {
      fpsState.x = clamp(fpsState.x + (moveX / len) * spd, b.xMin, b.xMax);
      fpsState.z = clamp(fpsState.z + (moveZ / len) * spd, b.zMin, b.zMax);
      fpsState.bobT += dt * (fpsState.crouch ? 6.5 : 9.5);
    }

    const eyeH = fpsState.crouch ? 1.05 : 1.62;
    const bobOffset = len > 0.01 ? Math.sin(fpsState.bobT) * (fpsState.crouch ? 0.022 : 0.036) : 0;
    const eyeY = clamp(b.yFloor + eyeH + bobOffset, b.yFloor + 0.5, b.yCeil - 0.18);

    fpsState.cam.rotation.order = 'YXZ';
    fpsState.cam.position.set(fpsState.x, eyeY, fpsState.z);
    fpsState.cam.rotation.set(fpsState.pitch, fpsState.yaw, 0);
    if (fpsState.lamp) {
      fpsState.lamp.position.set(fpsState.x, eyeY - 0.08, fpsState.z);
    }

    elev3d.renderer.render(elev3d.scene, fpsState.cam);

    const coordsEl = document.getElementById('fpsCoords');
    if (coordsEl) {
      coordsEl.textContent = `${(fpsState.x - b.cx).toFixed(1)}, ${fpsState.z.toFixed(1)}, ${(eyeY - b.yFloor).toFixed(2)}m`;
    }
  }

