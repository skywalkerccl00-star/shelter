// Auto-ported from uploads/房间2.zip (Emergency, Repair, HVAC) for Vault 42 Three.js r128 engine
// Adapted with addStdFloorCeilingSlabs3D, buildAirlockSideWall3D, srgbTex, calEmissive, and zero extra PointLights.
import {
  srgbTex,
  calEmissive,
  buildAirlockSideWall3D,
  addStdFloorCeilingSlabs3D,
  mountRoomModel3D,
} from './room-adapter';

export function createOpsRooms3D(THREE, ctx) {
  const {
    elev3d,
    addRoomUpgradeTrim,
    addIncidentEffects3D,
    hasAdjacentRoom,
  } = ctx;

  const SPEC = {
    clearH: 2.80,
    slabThick: 0.20,
    totalH: 3.00,
    depth: 4.00,
    wallThick: 0.25,
    doorCenterZ: 2.45,
    doorWidth: 1.10,
    doorHeight: 2.15,
    doorRearEnd: 1.90,
    doorFrontStart: 3.00,
    doorThickness: 0.06,
    doorOpenRatio: 0.85,
    backGap: 0.05,
  };

  function makeRoundedRectFallback(c2d, x, y, w, h, r) {
    if (typeof c2d.roundRect === 'function') {
      c2d.roundRect(x, y, w, h, r);
      return;
    }
    c2d.rect(x, y, w, h);
  }

  function buildHazardTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#eab308';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#18181b';
    for (let x = -64; x < 320; x += 32) {
      g.beginPath();
      g.moveTo(x, 64);
      g.lineTo(x + 16, 64);
      g.lineTo(x + 48, 0);
      g.lineTo(x + 32, 0);
      g.closePath();
      g.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return srgbTex(THREE, tex);
  }

  function buildShellCommon(root, innerW, outerW, wallMat, floorMat, ceilMat, room, hasAdjLeft, hasAdjRight, leftDoorKey, rightDoorKey) {
    const cells = Math.max(1, Math.min(3, Math.round(room.width || 1)));
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(outerW, SPEC.clearH, SPEC.wallThick), wallMat);
    backWall.position.set(innerW * 0.5, SPEC.clearH * 0.5, -SPEC.wallThick * 0.5);
    backWall.receiveShadow = true;
    backWall.castShadow = true;
    root.add(backWall);

    addStdFloorCeilingSlabs3D(THREE, elev3d, root, {
      originMode: 'corner',
      innerW,
      outerW,
      depth: SPEC.depth,
      clearH: SPEC.clearH,
      wallThick: SPEC.wallThick,
      floorMat,
      ceilMat,
    });

    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'left',
      xCenter: -SPEC.wallThick * 0.5,
      wallMat,
      wallThick: SPEC.wallThick,
      clearH: SPEC.clearH,
      depth: SPEC.depth,
      zOrigin: 0,
      includeDoor: hasAdjLeft,
      doorKey: leftDoorKey,
      canOpen: hasAdjLeft,
    }));
    root.add(buildAirlockSideWall3D(THREE, elev3d, {
      side: 'right',
      xCenter: innerW + SPEC.wallThick * 0.5,
      wallMat,
      wallThick: SPEC.wallThick,
      clearH: SPEC.clearH,
      depth: SPEC.depth,
      zOrigin: 0,
      includeDoor: false,
      doorKey: rightDoorKey,
      canOpen: hasAdjRight,
    }));
    return cells;
  }

  function finalizeRoomMount(g, root, innerW, outerW, w, h, d, room) {
    const stripLights = [];
    root.traverse((obj) => {
      if (obj && obj.isPointLight) stripLights.push(obj);
    });
    stripLights.forEach((lt) => lt.parent && lt.parent.remove(lt));

    if (room.damaged && !room.incident) {
      const warnMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.72 });
      const warnBar = new THREE.Mesh(new THREE.BoxGeometry(innerW * 0.9, 0.05, 0.05), warnMat);
      warnBar.position.set(innerW * 0.5, SPEC.clearH - 0.14, SPEC.depth - 0.10);
      root.add(warnBar);
    }

    mountRoomModel3D(THREE, g, root, {
      originMode: 'corner',
      modelInnerW: innerW,
      modelOuterW: outerW,
      modelClearH: SPEC.clearH,
      modelDepth: SPEC.depth,
      gameW: w,
      gameH: h,
      gameD: d,
    });
    const level = Math.max(1, Math.min(3, Math.round(room.level || 1)));
    addRoomUpgradeTrim(g, w, h, d, level);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  // ==================== 1. EMERGENCY CENTER (应急中心) ====================
  function buildRoomEmergency3D(room, w, h, d) {
    const g = new THREE.Group();
    const cells = Math.max(1, Math.min(3, Math.round(room.width || 1)));
    const hasAdjLeft = hasAdjacentRoom ? hasAdjacentRoom(room, 'left') : false;
    const hasAdjRight = hasAdjacentRoom ? hasAdjacentRoom(room, 'right') : false;
    const leftDoorKey = `door:${room.row}:${room.col}`;
    const rightDoorKey = `door:${room.row}:${room.col + cells}`;
    const isCrisis = room.mode === 'crisis' || Boolean(room.incident);
    const emissiveInt = calEmissive(isCrisis ? 0.95 : 0.78);

    const CELL_CONFIGS = [
      { cells: 1, innerW: 4.00, outerW: 4.50 },
      { cells: 2, innerW: 8.25, outerW: 8.75 },
      { cells: 3, innerW: 12.75, outerW: 13.25 },
    ];
    const cfg = CELL_CONFIGS[cells - 1] || CELL_CONFIGS[0];

    const makeWallTexture = () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const c2d = c.getContext('2d');
      c2d.fillStyle = '#334155';
      c2d.fillRect(0, 0, 512, 338);
      c2d.fillStyle = '#1f2630';
      c2d.fillRect(0, 338, 512, 174);
      c2d.fillStyle = '#dc2626';
      c2d.fillRect(0, 322, 512, 14);
      c2d.fillStyle = '#eab308';
      c2d.fillRect(0, 336, 512, 8);
      c2d.strokeStyle = 'rgba(10,14,20,0.40)';
      c2d.lineWidth = 3;
      for (let x = 0; x < 512; x += 128) {
        c2d.beginPath();
        c2d.moveTo(x, 0);
        c2d.lineTo(x, 512);
        c2d.stroke();
      }
      c2d.beginPath();
      c2d.moveTo(0, 166);
      c2d.lineTo(512, 166);
      c2d.stroke();
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(Math.max(1, cfg.innerW / 2.2), 1);
      return srgbTex(THREE, tex);
    };

    const makeFloorTexture = () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const c2d = c.getContext('2d');
      c2d.fillStyle = '#2c333d';
      c2d.fillRect(0, 0, 512, 512);
      c2d.strokeStyle = '#1b2028';
      c2d.lineWidth = 4;
      for (let i = 0; i <= 512; i += 128) {
        c2d.beginPath();
        c2d.moveTo(i, 0);
        c2d.lineTo(i, 512);
        c2d.stroke();
        c2d.beginPath();
        c2d.moveTo(0, i);
        c2d.lineTo(512, i);
        c2d.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(Math.max(1, cfg.innerW / 1.8), 2.2);
      return srgbTex(THREE, tex);
    };

    const makeCrisisMapTexture = (title) => {
      const c = document.createElement('canvas');
      c.width = 768;
      c.height = 360;
      const c2d = c.getContext('2d');
      c2d.fillStyle = '#090e14';
      c2d.fillRect(0, 0, 768, 360);
      c2d.strokeStyle = '#ef4444';
      c2d.lineWidth = 8;
      c2d.strokeRect(8, 8, 752, 344);
      c2d.fillStyle = '#450a0a';
      c2d.fillRect(16, 16, 736, 54);
      c2d.fillStyle = '#fef2f2';
      c2d.font = 'bold 26px sans-serif';
      c2d.textAlign = 'center';
      c2d.fillText(title, 384, 52);

      const labels = ['B1', 'B2', 'B3'];
      for (let r = 0; r < 3; r++) {
        const y = 94 + r * 80;
        c2d.fillStyle = '#111827';
        c2d.fillRect(88, y, 636, 66);
        c2d.strokeStyle = '#334155';
        c2d.lineWidth = 2;
        for (let col = 0; col <= 6; col++) {
          const x = 88 + col * 106;
          c2d.beginPath();
          c2d.moveTo(x, y);
          c2d.lineTo(x, y + 66);
          c2d.stroke();
        }
        c2d.fillStyle = '#facc15';
        c2d.font = 'bold 24px monospace';
        c2d.textAlign = 'left';
        c2d.fillText(labels[r], 36, y + 42);
      }

      c2d.save();
      c2d.strokeStyle = '#34d399';
      c2d.lineWidth = 4;
      c2d.setLineDash([12, 8]);
      c2d.beginPath();
      c2d.moveTo(140, 127);
      c2d.lineTo(660, 127);
      c2d.moveTo(140, 207);
      c2d.lineTo(540, 207);
      c2d.moveTo(240, 287);
      c2d.lineTo(660, 287);
      c2d.stroke();
      c2d.restore();

      const alerts = [[520, 127, 'FIRE'], [350, 207, 'BREACH'], [600, 287, 'FAULT']];
      alerts.forEach(([ax, ay, tag]) => {
        c2d.strokeStyle = 'rgba(239,68,68,0.65)';
        c2d.lineWidth = 3;
        c2d.beginPath();
        c2d.arc(ax, ay, 22, 0, Math.PI * 2);
        c2d.stroke();
        c2d.fillStyle = '#ef4444';
        c2d.beginPath();
        c2d.arc(ax, ay, 10, 0, Math.PI * 2);
        c2d.fill();
        c2d.fillStyle = '#fecaca';
        c2d.font = 'bold 13px monospace';
        c2d.textAlign = 'center';
        c2d.fillText(tag, ax, ay - 26);
      });
      return srgbTex(THREE, new THREE.CanvasTexture(c));
    };

    const makeAlertBoxTexture = () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 384;
      const c2d = c.getContext('2d');
      c2d.fillStyle = '#991b1b';
      c2d.fillRect(0, 0, 256, 384);
      c2d.strokeStyle = '#facc15';
      c2d.lineWidth = 10;
      c2d.strokeRect(10, 10, 236, 364);
      c2d.fillStyle = '#fef2f2';
      c2d.font = 'bold 30px sans-serif';
      c2d.textAlign = 'center';
      c2d.fillText('EMERGENCY', 128, 66);
      c2d.fillText('PULL ALARM', 128, 104);
      c2d.fillStyle = '#18181b';
      c2d.fillRect(48, 140, 160, 120);
      c2d.fillStyle = '#ef4444';
      c2d.fillRect(68, 160, 120, 44);
      c2d.fillStyle = '#e5e7eb';
      c2d.font = 'bold 20px monospace';
      c2d.fillText('INTERCOM', 128, 326);
      return srgbTex(THREE, new THREE.CanvasTexture(c));
    };

    const makeDispatchLaneTexture = () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 128;
      const c2d = c.getContext('2d');
      c2d.fillStyle = '#991b1b';
      c2d.fillRect(0, 0, 512, 128);
      c2d.fillStyle = '#eab308';
      c2d.fillRect(0, 0, 512, 12);
      c2d.fillRect(0, 116, 512, 12);
      c2d.fillStyle = '#fef08a';
      c2d.font = 'bold 42px sans-serif';
      c2d.textAlign = 'center';
      c2d.textBaseline = 'middle';
      c2d.fillText('◀  快速出动  DISPATCH  ▶', 256, 64);
      return srgbTex(THREE, new THREE.CanvasTexture(c));
    };

    const crisisMapTex = makeCrisisMapTexture('B1–B3 全所应急态势与巡逻追踪');
    const bigMapTex = makeCrisisMapTexture('B1–B3 危机态势与巡逻队实时追踪LED大屏');
    const alertBoxTex = makeAlertBoxTexture();
    const dispatchLaneTex = makeDispatchLaneTexture();

    const M = {
      charcoal: new THREE.MeshStandardMaterial({ color: 0x1e242e, metalness: 0.55, roughness: 0.48 }),
      darkSteel: new THREE.MeshStandardMaterial({ color: 0x2f3744, metalness: 0.72, roughness: 0.40 }),
      brightSteel: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.25 }),
      fireRed: new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.35, roughness: 0.42 }),
      safetyYellow: new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.25, roughness: 0.48 }),
      medOrange: new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.20, roughness: 0.52 }),
      tacticalVest: new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.15, roughness: 0.82 }),
      woodBench: new THREE.MeshStandardMaterial({ color: 0x7a5636, metalness: 0.05, roughness: 0.84 }),
      glassDoor: new THREE.MeshStandardMaterial({ color: 0xfee2e2, transparent: true, opacity: 0.28, metalness: 0.1, roughness: 0.10, depthWrite: false }),
    };

    const wallMat = new THREE.MeshStandardMaterial({ map: makeWallTexture(), color: 0xffffff, roughness: 0.80, metalness: 0.18 });
    const floorMat = new THREE.MeshStandardMaterial({ map: makeFloorTexture(), color: 0xffffff, roughness: 0.76, metalness: 0.22 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x2a313d, roughness: 0.86, metalness: 0.14 });

    const buildCrisisMapWall = (mw, mh, isBig) => {
      const grp = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(mw + 0.14, mh + 0.14, 0.07), M.charcoal);
      const mapTex = isBig ? bigMapTex : crisisMapTex;
      const screenMat = new THREE.MeshStandardMaterial({
        map: mapTex, emissiveMap: mapTex, emissive: 0xffffff,
        emissiveIntensity: emissiveInt, roughness: 0.30,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(mw, mh), screenMat);
      screen.position.z = 0.048;
      grp.add(frame, screen);
      return grp;
    };

    const buildDispatchConsole = (dual) => {
      const grp = new THREE.Group();
      const cw = dual ? 2.15 : 1.38;
      const base = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.80, 0.64), M.charcoal);
      base.position.y = 0.40;
      const top = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.08, 0.06, 0.72), M.darkSteel);
      top.position.y = 0.83;
      const redTrim = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.09, 0.04, 0.04), M.fireRed);
      redTrim.position.set(0, 0.83, 0.35);

      const monCount = dual ? 3 : 2;
      const scrMat = new THREE.MeshStandardMaterial({
        map: crisisMapTex, emissiveMap: crisisMapTex, emissive: 0xffffff,
        emissiveIntensity: emissiveInt, roughness: 0.28,
      });
      for (let i = 0; i < monCount; i++) {
        const mx = (i - (monCount - 1) / 2) * 0.62;
        const mon = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.04), M.charcoal);
        mon.position.set(mx, 1.12, -0.14);
        mon.rotation.x = -0.12;
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.30), scrMat);
        pane.position.set(mx, 1.12, -0.112);
        pane.rotation.x = -0.12;
        grp.add(mon, pane);
      }

      const micBase = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.12), M.fireRed);
      micBase.position.set(-cw * 0.34, 0.88, 0.18);
      const micNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), M.darkSteel);
      micNeck.position.set(-cw * 0.34, 1.00, 0.16);
      micNeck.rotation.x = 0.25;
      const micHead = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 10), M.fireRed);
      micHead.position.set(-cw * 0.34, 1.12, 0.19);

      const dock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.12), M.darkSteel);
      dock.position.set(cw * 0.32, 0.89, 0.16);
      for (let r = -1; r <= 1; r++) {
        const radio = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.04), M.safetyYellow);
        radio.position.set(cw * 0.32 + r * 0.08, 0.96, 0.16);
        grp.add(radio);
      }
      grp.add(base, top, redTrim, micBase, micNeck, micHead, dock);
      return grp;
    };

    const buildEmergencyLocker = () => {
      const grp = new THREE.Group();
      const bodyBack = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.98, 0.10), M.fireRed);
      bodyBack.position.set(0, 0.99, -0.22);
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.98, 0.54), M.fireRed);
      sideL.position.set(-0.47, 0.99, 0);
      const sideR = sideL.clone();
      sideR.position.x = 0.47;
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 0.54), M.fireRed);
      top.position.set(0, 1.95, 0);
      const bot = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 0.54), M.fireRed);
      bot.position.set(0, 0.04, 0);
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.04, 0.46), M.darkSteel);
      shelf.position.set(0, 0.98, -0.02);

      const extBody = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.56, 12), M.fireRed);
      extBody.position.set(-0.24, 0.36, -0.02);
      const extNoz = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.12, 8), M.darkSteel);
      extNoz.position.set(-0.24, 0.68, -0.02);
      const axeHandle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.68, 0.035), M.woodBench);
      axeHandle.position.set(0.18, 0.42, -0.06);
      axeHandle.rotation.z = -0.14;
      const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.03), M.brightSteel);
      axeBlade.position.set(0.24, 0.72, -0.06);
      const medkit = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.22), M.medOrange);
      medkit.position.set(-0.20, 1.12, -0.02);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), M.safetyYellow);
      helmet.position.set(0.22, 1.02, 0);

      const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.43, 1.84, 0.025), M.glassDoor);
      doorL.position.set(-0.225, 0.99, 0.25);
      const doorR = doorL.clone();
      doorR.position.x = 0.225;

      grp.add(bodyBack, sideL, sideR, top, bot, shelf, extBody, extNoz, axeHandle, axeBlade, medkit, helmet, doorL, doorR);
      return grp;
    };

    const buildGearBench = () => {
      const grp = new THREE.Group();
      [[-0.64, 0], [0.64, 0]].forEach(([x]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.36), M.darkSteel);
        leg.position.set(x, 0.21, 0);
        grp.add(leg);
      });
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.42), M.woodBench);
      plank.position.set(0, 0.45, 0);
      const vest = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.32), M.tacticalVest);
      vest.position.set(-0.36, 0.55, 0);
      const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), M.safetyYellow);
      h1.position.set(0.18, 0.48, 0);
      const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), M.fireRed);
      h2.position.set(0.48, 0.48, 0);
      grp.add(plank, vest, h1, h2);
      return grp;
    };

    const buildRotatingBeacon = () => {
      const grp = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.09, 0.18), M.darkSteel);
      const spinner = new THREE.Group();
      spinner.position.y = -0.10;
      const redDomeMat = new THREE.MeshStandardMaterial({
        color: 0xef4444, emissive: 0xef4444, emissiveIntensity: emissiveInt, roughness: 0.18,
      });
      const yelDomeMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: emissiveInt, roughness: 0.18,
      });
      const dRed = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.14, 14), redDomeMat);
      dRed.position.x = -0.22;
      const dYel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.14, 14), yelDomeMat);
      dYel.position.x = 0.22;
      spinner.add(dRed, dYel);
      grp.add(bar, spinner);
      if (elev3d && Array.isArray(elev3d.animRefs)) {
        elev3d.animRefs.push({ type: 'spinY', mesh: spinner, spd: isCrisis ? 6.5 : 1.8 });
        elev3d.animRefs.push({ type: 'beaconBreath', mat: redDomeMat, base: isCrisis ? 0.52 : 0.28, amp: isCrisis ? 0.42 : 0.18, spd: isCrisis ? 7.5 : 2.2 });
      }
      return grp;
    };

    const buildAlertBox = () => {
      const grp = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, 0.36), M.fireRed);
      const faceMat = new THREE.MeshStandardMaterial({
        map: alertBoxTex, emissiveMap: alertBoxTex, emissive: 0xffffff,
        emissiveIntensity: emissiveInt * 0.7, roughness: 0.35,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.46), faceMat);
      face.rotation.y = Math.PI / 2;
      face.position.x = 0.04;
      grp.add(frame, face);
      return grp;
    };

    const buildSwivelChair = () => {
      const grp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 10), M.darkSteel);
      base.position.y = 0.04;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.40, 8), M.darkSteel);
      stem.position.y = 0.24;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.42), M.charcoal);
      seat.position.y = 0.46;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.44, 0.06), M.charcoal);
      back.position.set(0, 0.70, 0.19);
      grp.add(base, stem, seat, back);
      return grp;
    };

    const buildExtinguisherCart = () => {
      const grp = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.42), M.darkSteel);
      frame.position.y = 0.14;
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.86, 14), M.fireRed);
      tank.position.set(0, 0.60, 0);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.04), M.safetyYellow);
      handle.position.set(0, 1.06, -0.18);
      [-0.22, 0.22].forEach((wx) => {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.05, 12), M.charcoal);
        wh.rotation.z = Math.PI / 2;
        wh.position.set(wx, 0.10, -0.06);
        grp.add(wh);
      });
      grp.add(frame, tank, handle);
      return grp;
    };

    const buildTacticalTable = () => {
      const grp = new THREE.Group();
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.76, 0.74, 8), M.charcoal);
      ped.position.y = 0.37;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.88, 0.10, 8), M.darkSteel);
      rim.position.y = 0.78;
      const mapMat = new THREE.MeshStandardMaterial({
        map: crisisMapTex, emissiveMap: crisisMapTex, emissive: 0xffffff,
        emissiveIntensity: emissiveInt, roughness: 0.25,
      });
      const topMap = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.03, 8), mapMat);
      topMap.position.y = 0.84;
      grp.add(ped, rim, topMap);
      return grp;
    };

    const buildLightStrip = (len = 2.0) => {
      const grp = new THREE.Group();
      const housing = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.16), M.darkSteel);
      const stripCol = isCrisis ? 0xf87171 : 0xe2e8f0;
      const tubeMat = new THREE.MeshStandardMaterial({
        color: stripCol, emissive: stripCol, emissiveIntensity: emissiveInt, roughness: 0.2,
      });
      const tube = new THREE.Mesh(new THREE.BoxGeometry(len - 0.10, 0.03, 0.10), tubeMat);
      tube.position.y = -0.04;
      grp.add(housing, tube);
      return grp;
    };

    const buildDispatchLane = (lw, x, z) => {
      const mat = new THREE.MeshStandardMaterial({
        map: dispatchLaneTex, roughness: 0.72, metalness: 0.15,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const lane = new THREE.Mesh(new THREE.BoxGeometry(lw, 0.010, 0.52), mat);
      lane.position.set(x, 0.006, z);
      lane.renderOrder = 2;
      return lane;
    };

    const root = new THREE.Group();
    buildShellCommon(root, cfg.innerW, cfg.outerW, wallMat, floorMat, ceilMat, room, hasAdjLeft, hasAdjRight, leftDoorKey, rightDoorKey);

    const alertBox = buildAlertBox();
    alertBox.position.set(0.025, 1.48, 1.25);
    root.add(alertBox);

    if (cells === 1) {
      const mapWall = buildCrisisMapWall(1.90, 0.90, false);
      mapWall.position.set(1.55, 1.88, 0.06);
      const consoleDesk = buildDispatchConsole(false);
      consoleDesk.position.set(1.55, 0, 0.68);
      const locker = buildEmergencyLocker();
      locker.position.set(3.28, 0, 0.34);
      const bench = buildGearBench();
      bench.position.set(2.00, 0, 2.25);
      const beacon = buildRotatingBeacon();
      beacon.position.set(2.00, SPEC.clearH - 0.04, 1.65);
      const ls = buildLightStrip(2.0);
      ls.position.set(2.00, SPEC.clearH - 0.04, 2.55);
      root.add(mapWall, consoleDesk, locker, bench, beacon, ls, buildDispatchLane(3.4, 2.0, 2.86));
    } else if (cells === 2) {
      const beacon = buildRotatingBeacon();
      beacon.position.set(4.125, SPEC.clearH - 0.04, 1.75);
      root.add(beacon);

      const mapWall = buildCrisisMapWall(2.80, 1.02, false);
      mapWall.position.set(2.00, 1.92, 0.06);
      const dConsole = buildDispatchConsole(true);
      dConsole.position.set(2.00, 0, 0.72);
      const ch1 = buildSwivelChair();
      ch1.position.set(1.45, 0, 1.48);
      const ch2 = buildSwivelChair();
      ch2.position.set(2.55, 0, 1.48);
      root.add(mapWall, dConsole, ch1, ch2);

      const l1 = buildEmergencyLocker();
      l1.position.set(5.15, 0, 0.34);
      const l2 = buildEmergencyLocker();
      l2.position.set(6.30, 0, 0.34);
      const cart = buildExtinguisherCart();
      cart.position.set(7.45, 0, 0.60);
      const b1 = buildGearBench();
      b1.position.set(5.40, 0, 2.25);
      const b2 = buildGearBench();
      b2.position.set(7.10, 0, 2.25);
      root.add(l1, l2, cart, b1, b2, buildDispatchLane(3.6, 6.25, 2.95));

      [2.0, 6.25].forEach((lx) => {
        const ls = buildLightStrip(2.4);
        ls.position.set(lx, SPEC.clearH - 0.04, 2.25);
        root.add(ls);
      });
    } else {
      const l1 = buildEmergencyLocker();
      l1.position.set(1.10, 0, 0.34);
      const l2 = buildEmergencyLocker();
      l2.position.set(2.26, 0, 0.34);
      const cart = buildExtinguisherCart();
      cart.position.set(3.40, 0, 0.62);
      const bench = buildGearBench();
      bench.position.set(2.05, 0, 2.25);
      root.add(l1, l2, cart, bench);

      const bigMap = buildCrisisMapWall(3.60, 1.18, true);
      bigMap.position.set(6.38, 1.98, 0.06);
      const tTable = buildTacticalTable();
      tTable.position.set(6.38, 0, 1.85);
      const c1 = buildSwivelChair();
      c1.position.set(5.25, 0, 1.85);
      c1.rotation.y = Math.PI / 2;
      const c2 = buildSwivelChair();
      c2.position.set(7.51, 0, 1.85);
      c2.rotation.y = -Math.PI / 2;
      const cBeacon = buildRotatingBeacon();
      cBeacon.position.set(6.38, SPEC.clearH - 0.04, 1.85);
      root.add(bigMap, tTable, c1, c2, cBeacon, buildDispatchLane(3.8, 6.38, 3.05));

      const radioRack = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.96, 0.60), M.charcoal);
      radioRack.position.set(9.65, 0.98, 0.38);
      const toolCart = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.78, 0.52), M.fireRed);
      toolCart.position.set(10.85, 0.39, 0.65);
      const genBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.64, 0.52), M.safetyYellow);
      genBox.position.set(11.90, 0.32, 0.65);
      const rBench = buildGearBench();
      rBench.position.set(10.75, 0, 2.25);
      root.add(radioRack, toolCart, genBox, rBench);

      [2.0, 6.38, 10.75].forEach((lx) => {
        const ls = buildLightStrip(2.4);
        ls.position.set(lx, SPEC.clearH - 0.04, 2.55);
        root.add(ls);
      });
    }

    return finalizeRoomMount(g, root, cfg.innerW, cfg.outerW, w, h, d, room);
  }

  // ==================== 2. REPAIR CENTER (维修中心) ====================
  function buildRoomRepair3D(room, w, h, d) {
    const g = new THREE.Group();
    const cells = Math.max(1, Math.min(3, Math.round(room.width || 1)));
    const hasAdjLeft = hasAdjacentRoom ? hasAdjacentRoom(room, 'left') : false;
    const hasAdjRight = hasAdjacentRoom ? hasAdjacentRoom(room, 'right') : false;
    const leftDoorKey = `door:${room.row}:${room.col}`;
    const rightDoorKey = `door:${room.row}:${room.col + cells}`;
    const isDispatch = room.mode === 'dispatch';
    const emissiveInt = calEmissive(isDispatch ? 0.92 : 0.76);

    const CELL_CONFIGS = [
      { cells: 1, innerW: 4.00, outerW: 4.50 },
      { cells: 2, innerW: 8.25, outerW: 8.75 },
      { cells: 3, innerW: 12.75, outerW: 13.25 },
    ];
    const cfg = CELL_CONFIGS[cells - 1] || CELL_CONFIGS[0];

    const makeWallTexture = () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const c2d = c.getContext('2d');
      c2d.fillStyle = '#4f5d70';
      c2d.fillRect(0, 0, 512, 344);
      c2d.fillStyle = '#b47a12';
      c2d.fillRect(0, 344, 512, 168);
      c2d.fillStyle = '#1f242c';
      c2d.fillRect(0, 334, 512, 14);
      c2d.fillStyle = '#f59e0b';
      c2d.fillRect(0, 348, 512, 8);
      c2d.strokeStyle = 'rgba(15,20,28,0.32)';
      c2d.lineWidth = 3;
      for (let x = 0; x < 512; x += 128) {
        c2d.beginPath();
        c2d.moveTo(x, 0);
        c2d.lineTo(x, 512);
        c2d.stroke();
      }
      c2d.beginPath();
      c2d.moveTo(0, 170);
      c2d.lineTo(512, 170);
      c2d.stroke();
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(Math.max(1, cfg.innerW / 2.2), 1);
      return srgbTex(THREE, tex);
    };

    const makeFloorTexture = () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const c2d = c.getContext('2d');
      c2d.fillStyle = '#38404a';
      c2d.fillRect(0, 0, 512, 512);
      c2d.strokeStyle = '#242a32';
      c2d.lineWidth = 4;
      for (let i = 0; i <= 512; i += 128) {
        c2d.beginPath();
        c2d.moveTo(i, 0);
        c2d.lineTo(i, 512);
        c2d.stroke();
        c2d.beginPath();
        c2d.moveTo(0, i);
        c2d.lineTo(512, i);
        c2d.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(Math.max(1, cfg.innerW / 1.8), 2.2);
      return srgbTex(THREE, tex);
    };

    const makeRepairBoardTexture = () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 280;
      const c2d = c.getContext('2d');
      c2d.fillStyle = '#12171e';
      c2d.fillRect(0, 0, 512, 280);
      c2d.strokeStyle = '#f59e0b';
      c2d.lineWidth = 8;
      c2d.strokeRect(10, 10, 492, 260);
      c2d.fillStyle = '#292114';
      c2d.fillRect(26, 26, 460, 48);
      c2d.fillStyle = '#fde68a';
      c2d.font = 'bold 24px sans-serif';
      c2d.textAlign = 'center';
      c2d.fillText('B1–B3 设备健康与报修清单', 256, 58);

      const rows = [
        { y: 112, name: 'B1 发电站 / 水处理', st: '完好 OK', col: '#34d399' },
        { y: 158, name: 'B2 农业 / 医疗室', st: '待修 CHECK', col: '#f59e0b' },
        { y: 204, name: 'B3 温控 / 机房', st: '完好 OK', col: '#34d399' },
        { y: 244, name: '抢修工具车就绪', st: '2 / 2 READY', col: '#38bdf8' },
      ];
      rows.forEach((r) => {
        c2d.fillStyle = '#cbd5e1';
        c2d.font = 'bold 20px sans-serif';
        c2d.textAlign = 'left';
        c2d.fillText(r.name, 42, r.y);
        c2d.fillStyle = r.col;
        c2d.font = 'bold 20px monospace';
        c2d.textAlign = 'right';
        c2d.fillText(r.st, 468, r.y);
      });
      return srgbTex(THREE, new THREE.CanvasTexture(c));
    };

    const makeBigDashboardTexture = () => {
      const c = document.createElement('canvas');
      c.width = 768;
      c.height = 360;
      const c2d = c.getContext('2d');
      c2d.fillStyle = '#10151c';
      c2d.fillRect(0, 0, 768, 360);
      c2d.strokeStyle = '#f59e0b';
      c2d.lineWidth = 8;
      c2d.strokeRect(8, 8, 752, 344);
      c2d.fillStyle = '#2c2112';
      c2d.fillRect(16, 16, 736, 56);
      c2d.fillStyle = '#fef3c7';
      c2d.font = 'bold 28px sans-serif';
      c2d.textAlign = 'center';
      c2d.fillText('B1–B3 全所结构损伤与抢修进度 LED 大屏', 384, 54);

      const items = [
        { y: 98, label: 'B1 门防与生活区', pct: 100, col: '#34d399', status: '100% 完好' },
        { y: 178, label: 'B2 车间与栽培层', pct: 68, col: '#f59e0b', status: '抢修中 68%' },
        { y: 258, label: 'B3 能源与算力层', pct: 94, col: '#38bdf8', status: '复检 94%' },
      ];
      items.forEach((it) => {
        c2d.fillStyle = '#1a222c';
        c2d.fillRect(36, it.y, 696, 62);
        c2d.fillStyle = '#e2e8f0';
        c2d.font = 'bold 22px sans-serif';
        c2d.textAlign = 'left';
        c2d.fillText(it.label, 58, it.y + 39);
        c2d.fillStyle = '#0f172a';
        c2d.fillRect(280, it.y + 18, 280, 26);
        c2d.fillStyle = it.col;
        c2d.fillRect(280, it.y + 18, Math.round(280 * (it.pct / 100)), 26);
        c2d.font = 'bold 22px monospace';
        c2d.textAlign = 'right';
        c2d.fillText(it.status, 710, it.y + 39);
      });
      return srgbTex(THREE, new THREE.CanvasTexture(c));
    };

    const hazardTex = buildHazardTexture();
    const repairBoardTex = makeRepairBoardTexture();
    const bigDashboardTex = makeBigDashboardTexture();

    const M = {
      darkSteel: new THREE.MeshStandardMaterial({ color: 0x333b45, metalness: 0.72, roughness: 0.42 }),
      midSteel: new THREE.MeshStandardMaterial({ color: 0x6b7684, metalness: 0.78, roughness: 0.34 }),
      brightSteel: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.86, roughness: 0.24 }),
      cartRed: new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.36, roughness: 0.40 }),
      safetyYellow: new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.25, roughness: 0.48 }),
      binBlue: new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.20, roughness: 0.55 }),
      cylBlue: new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.42, roughness: 0.38 }),
      cylGreen: new THREE.MeshStandardMaterial({ color: 0x16a34a, metalness: 0.42, roughness: 0.38 }),
      hardWood: new THREE.MeshStandardMaterial({ color: 0x7c5736, metalness: 0.05, roughness: 0.84 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x181b1f, metalness: 0.12, roughness: 0.88 }),
    };

    const wallMat = new THREE.MeshStandardMaterial({ map: makeWallTexture(), color: 0xffffff, roughness: 0.80, metalness: 0.16 });
    const floorMat = new THREE.MeshStandardMaterial({ map: makeFloorTexture(), color: 0xffffff, roughness: 0.76, metalness: 0.22 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x353c47, roughness: 0.86, metalness: 0.14 });

    const buildRepairBench = (wide = false) => {
      const grp = new THREE.Group();
      const bw = wide ? 2.40 : 1.56;
      const bd = 0.72;
      const bh = 0.86;
      [[-bw / 2 + 0.07, -bd / 2 + 0.07], [bw / 2 - 0.07, -bd / 2 + 0.07], [-bw / 2 + 0.07, bd / 2 - 0.07], [bw / 2 - 0.07, bd / 2 - 0.07]].forEach(([x, z]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, bh - 0.06, 0.06), M.darkSteel);
        leg.position.set(x, (bh - 0.06) / 2, z);
        grp.add(leg);
      });
      const top = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.07, bd), M.hardWood);
      top.position.set(0, bh - 0.035, 0);
      const pegW = bw - 0.14;
      const pegboard = new THREE.Mesh(new THREE.BoxGeometry(pegW, 0.68, 0.03), new THREE.MeshStandardMaterial({ color: 0x3b434f, roughness: 0.75, metalness: 0.35 }));
      pegboard.position.set(0, bh + 0.44, -bd / 2 + 0.03);
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.80, 0.04), M.darkSteel);
      postL.position.set(-bw / 2 + 0.07, bh + 0.40, -bd / 2 + 0.03);
      const postR = postL.clone();
      postR.position.x = bw / 2 - 0.07;
      const toolCount = wide ? 10 : 6;
      for (let i = 0; i < toolCount; i++) {
        const tx = -pegW / 2 + 0.16 + (i / (toolCount - 1)) * (pegW - 0.32);
        const col = i % 3 === 0 ? M.brightSteel : (i % 3 === 1 ? M.safetyYellow : M.cartRed);
        const tool = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22 + (i % 2) * 0.10, 0.015), col);
        tool.position.set(tx, bh + 0.46, -bd / 2 + 0.058);
        grp.add(tool);
      }
      const vise = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.14), M.midSteel);
      vise.position.set(-bw * 0.30, bh + 0.065, 0.16);
      const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.36, 0.025), M.darkSteel);
      lampArm.position.set(bw * 0.34, bh + 0.18, -0.14);
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: emissiveInt, roughness: 0.2,
      });
      const lampHead = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.12, 12), bulbMat);
      lampHead.position.set(bw * 0.30, bh + 0.36, -0.06);
      lampHead.rotation.z = 0.5;
      grp.add(top, pegboard, postL, postR, vise, lampArm, lampHead);
      return grp;
    };

    const buildToolCart = () => {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.68, 0.48), M.cartRed);
      body.position.y = 0.44;
      [0.30, 0.46, 0.62].forEach((y) => {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.03, 0.03), M.brightSteel);
        handle.position.set(0, y, 0.25);
        grp.add(handle);
      });
      const pushBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.42), M.midSteel);
      pushBar.position.set(0.49, 0.80, 0);
      [[-0.34, -0.18], [0.34, -0.18], [-0.34, 0.18], [0.34, 0.18]].forEach(([wx, wz]) => {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10), M.rubber);
        wh.rotation.z = Math.PI / 2;
        wh.position.set(wx, 0.055, wz);
        grp.add(wh);
      });
      const hat = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), M.safetyYellow);
      hat.position.set(-0.20, 0.78, 0);
      const welder = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.18), M.darkSteel);
      welder.position.set(0.18, 0.88, 0);
      grp.add(body, pushBar, hat, welder);
      return grp;
    };

    const buildSparePartsRack = () => {
      const grp = new THREE.Group();
      [[-0.64, -0.24], [0.64, -0.24], [-0.64, 0.24], [0.64, 0.24]].forEach(([x, z]) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.98, 0.06), M.safetyYellow);
        post.position.set(x, 0.99, z);
        grp.add(post);
      });
      [0.36, 0.98, 1.60].forEach((y, lvl) => {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.04, 0.52), M.darkSteel);
        deck.position.y = y;
        grp.add(deck);
        if (lvl === 0) {
          for (let p = 0; p < 3; p++) {
            const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.12, 10), M.midSteel);
            pipe.rotation.z = Math.PI / 2;
            pipe.position.set(0, y + 0.07 + p * 0.09, -0.06 + (p % 2) * 0.10);
            grp.add(pipe);
          }
        } else if (lvl === 1) {
          const plates = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.36), M.brightSteel);
          plates.position.set(-0.34, y + 0.10, 0);
          const bin1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.32), M.binBlue);
          bin1.position.set(0.14, y + 0.11, 0);
          const bin2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.32), M.safetyYellow);
          bin2.position.set(0.46, y + 0.11, 0);
          grp.add(plates, bin1, bin2);
        } else {
          const box1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.34), M.darkSteel);
          box1.position.set(-0.28, y + 0.13, 0);
          const box2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.34), M.cartRed);
          box2.position.set(0.28, y + 0.13, 0);
          grp.add(box1, box2);
        }
      });
      return grp;
    };

    const buildWeldingRig = () => {
      const grp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.42), M.darkSteel);
      base.position.y = 0.06;
      const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1.08, 14), M.cylBlue);
      c1.position.set(-0.13, 0.62, 0);
      const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1.08, 14), M.cylGreen);
      c2.position.set(0.13, 0.62, 0);
      const g1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12), M.brightSteel);
      g1.rotation.x = Math.PI / 2;
      g1.position.set(-0.13, 1.22, 0.04);
      const g2 = g1.clone();
      g2.position.x = 0.13;
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.06, 0.24), M.safetyYellow);
      strap.position.set(0, 0.78, 0);
      grp.add(base, c1, c2, g1, g2, strap);
      return grp;
    };

    const buildRepairBoard = () => {
      const grp = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.50, 0.88), M.darkSteel);
      const screenMat = new THREE.MeshStandardMaterial({
        map: repairBoardTex, emissiveMap: repairBoardTex, emissive: 0xffffff,
        emissiveIntensity: emissiveInt, roughness: 0.32,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.80, 0.42), screenMat);
      screen.rotation.y = Math.PI / 2;
      screen.position.x = 0.036;
      grp.add(frame, screen);
      return grp;
    };

    const buildBeaconBar = (len = 1.8) => {
      const grp = new THREE.Group();
      const housing = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.16), M.darkSteel);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0xfff7ed, emissive: 0xfff7ed, emissiveIntensity: emissiveInt, roughness: 0.2,
      });
      const tube = new THREE.Mesh(new THREE.BoxGeometry(len - 0.12, 0.03, 0.10), tubeMat);
      tube.position.y = -0.04;
      const domeMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: emissiveInt, roughness: 0.18,
      });
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.12, 14), domeMat);
      dome.position.set(0, -0.09, 0);
      grp.add(housing, tube, dome);
      if (elev3d && Array.isArray(elev3d.animRefs)) {
        elev3d.animRefs.push({
          type: 'beaconBreath',
          mat: domeMat,
          base: isDispatch ? 0.55 : 0.28,
          amp: isDispatch ? 0.42 : 0.18,
          spd: isDispatch ? 5.8 : 2.0,
        });
      }
      return grp;
    };

    const buildDiagnosticTable = () => {
      const grp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.80, 0.96), M.darkSteel);
      base.position.y = 0.40;
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.06, 1.04), M.midSteel);
      top.position.y = 0.83;
      const moduleBox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.56), M.safetyYellow);
      moduleBox.position.set(0, 1.03, 0);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 12), M.brightSteel);
      core.rotation.z = Math.PI / 2;
      core.position.set(0, 1.03, 0);
      grp.add(base, top, moduleBox, core);
      return grp;
    };

    const buildGantryHoist = (len = 3.6) => {
      const grp = new THREE.Group();
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.10, 0.12), M.safetyYellow);
      rail.position.y = 2.48;
      const trolley = new THREE.Group();
      trolley.position.set(0, 2.38, 0);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.18, 0.22), M.safetyYellow);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.55, 6), M.darkSteel);
      cable.position.y = -0.34;
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 12), M.darkSteel);
      hook.position.y = -0.62;
      trolley.add(body, cable, hook);
      grp.add(rail, trolley);
      if (elev3d && Array.isArray(elev3d.animRefs)) {
        elev3d.animRefs.push({ type: 'bob', mesh: hook, baseY: -0.62, amp: 0.06, phase: 0.4 });
      }
      return grp;
    };

    const buildCableReel = () => {
      const grp = new THREE.Group();
      const sideL = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 16), M.hardWood);
      sideL.rotation.z = Math.PI / 2;
      sideL.position.set(-0.18, 0.34, 0);
      const sideR = sideL.clone();
      sideR.position.x = 0.18;
      const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.32, 16), M.rubber);
      spool.rotation.z = Math.PI / 2;
      spool.position.set(0, 0.34, 0);
      grp.add(sideL, sideR, spool);
      return grp;
    };

    const buildHazardStrip = (hw, x, z, rotY = 0) => {
      const hTex = hazardTex.clone();
      hTex.needsUpdate = true;
      hTex.repeat.set(Math.max(1, hw / 0.8), 1);
      const mat = new THREE.MeshStandardMaterial({
        map: hTex, roughness: 0.70, metalness: 0.15,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.010, 0.12), mat);
      strip.position.set(x, 0.006, z);
      strip.rotation.y = rotY;
      strip.renderOrder = 2;
      return strip;
    };

    const root = new THREE.Group();
    buildShellCommon(root, cfg.innerW, cfg.outerW, wallMat, floorMat, ceilMat, room, hasAdjLeft, hasAdjRight, leftDoorKey, rightDoorKey);

    const board = buildRepairBoard();
    board.position.set(0.025, 1.48, 1.25);
    root.add(board);

    if (cells === 1) {
      const bench = buildRepairBench(false);
      bench.position.set(1.22, 0, 0.40);
      const rack = buildSparePartsRack();
      rack.position.set(3.16, 0, 0.34);
      const cart = buildToolCart();
      cart.position.set(1.18, 0, 2.25);
      const rig = buildWeldingRig();
      rig.position.set(3.08, 0, 2.25);
      const light = buildBeaconBar(2.2);
      light.position.set(2.00, SPEC.clearH - 0.04, 1.88);
      root.add(bench, rack, cart, rig, light, buildHazardStrip(3.6, 2.0, 1.28));
    } else if (cells === 2) {
      root.add(buildHazardStrip(3.4, 4.125, 1.90, Math.PI / 2));
      const wideBench = buildRepairBench(true);
      wideBench.position.set(1.85, 0, 0.42);
      const c1 = buildToolCart();
      c1.position.set(1.22, 0, 2.25);
      const c2 = buildToolCart();
      c2.position.set(2.65, 0, 2.25);
      root.add(wideBench, c1, c2);

      const r1 = buildSparePartsRack();
      r1.position.set(5.22, 0, 0.34);
      const r2 = buildSparePartsRack();
      r2.position.set(6.88, 0, 0.34);
      const rig = buildWeldingRig();
      rig.position.set(5.32, 0, 2.25);
      const diag = buildRepairBench(false);
      diag.position.set(6.95, 0, 2.25);
      root.add(r1, r2, rig, diag);

      [2.0, 6.25].forEach((lx) => {
        const lb = buildBeaconBar(2.4);
        lb.position.set(lx, SPEC.clearH - 0.04, 1.90);
        root.add(lb);
      });
    } else {
      root.add(buildHazardStrip(3.4, 4.125, 1.90, Math.PI / 2));
      root.add(buildHazardStrip(3.4, 8.625, 1.90, Math.PI / 2));

      const wb = buildRepairBench(true);
      wb.position.set(1.95, 0, 0.42);
      const tc1 = buildToolCart();
      tc1.position.set(1.20, 0, 2.25);
      const tc2 = buildToolCart();
      tc2.position.set(2.75, 0, 2.25);
      root.add(wb, tc1, tc2, buildHazardStrip(2.8, 1.98, 2.75));

      const dashFrame = new THREE.Mesh(new THREE.BoxGeometry(3.65, 1.15, 0.08), M.darkSteel);
      dashFrame.position.set(6.38, 2.02, 0.06);
      const dashMat = new THREE.MeshStandardMaterial({
        map: bigDashboardTex, emissiveMap: bigDashboardTex, emissive: 0xffffff,
        emissiveIntensity: emissiveInt, roughness: 0.35,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.50, 1.04), dashMat);
      dashScreen.position.set(6.38, 2.02, 0.115);
      const diagTable = buildDiagnosticTable();
      diagTable.position.set(6.38, 0, 1.88);
      const gantry = buildGantryHoist(3.6);
      gantry.position.set(6.38, 0, 1.88);
      root.add(dashFrame, dashScreen, diagTable, gantry);

      const sr1 = buildSparePartsRack();
      sr1.position.set(9.62, 0, 0.34);
      const sr2 = buildSparePartsRack();
      sr2.position.set(11.12, 0, 0.34);
      const sr3 = buildSparePartsRack();
      sr3.position.set(10.35, 0, 2.25);
      const rig = buildWeldingRig();
      rig.position.set(11.88, 0, 0.56);
      const reel = buildCableReel();
      reel.position.set(11.82, 0, 2.28);
      root.add(sr1, sr2, sr3, rig, reel);

      [2.0, 6.38, 10.75].forEach((lx) => {
        const lb = buildBeaconBar(2.4);
        lb.position.set(lx, SPEC.clearH - 0.04, 1.88);
        root.add(lb);
      });
    }

    return finalizeRoomMount(g, root, cfg.innerW, cfg.outerW, w, h, d, room);
  }

  // ==================== 3. HVAC THERMAL CONTROL (温控室) ====================
  function buildRoomHvac3D(room, w, h, d) {
    const g = new THREE.Group();
    const cells = Math.max(1, Math.min(3, Math.round(room.width || 1)));
    const hasAdjLeft = hasAdjacentRoom ? hasAdjacentRoom(room, 'left') : false;
    const hasAdjRight = hasAdjacentRoom ? hasAdjacentRoom(room, 'right') : false;
    const leftDoorKey = `door:${room.row}:${room.col}`;
    const rightDoorKey = `door:${room.row}:${room.col + cells}`;
    const hvacMode = room.mode === 'heating' ? 'heating' : (room.mode === 'cooling' ? 'cooling' : 'standby');
    const modeColor = hvacMode === 'heating' ? 0xf97316 : (hvacMode === 'cooling' ? 0x38bdf8 : 0x34d399);
    const emissiveInt = calEmissive(hvacMode === 'standby' ? 0.72 : 0.90);

    const CELL_CONFIGS = [
      { cells: 1, innerW: 4.00, outerW: 4.50 },
      { cells: 2, innerW: 8.25, outerW: 8.75 },
      { cells: 3, innerW: 12.75, outerW: 13.25 },
    ];
    const cfg = CELL_CONFIGS[cells - 1] || CELL_CONFIGS[0];

    const makeWallTexture = () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const c2d = c.getContext('2d');
      c2d.fillStyle = '#6c7680';
      c2d.fillRect(0, 0, 512, 340);
      c2d.fillStyle = '#4c5660';
      c2d.fillRect(0, 340, 512, 172);
      c2d.fillStyle = '#ef4444';
      c2d.fillRect(0, 330, 512, 5);
      c2d.fillStyle = '#38bdf8';
      c2d.fillRect(0, 337, 512, 5);
      c2d.strokeStyle = 'rgba(20,28,36,0.34)';
      c2d.lineWidth = 3;
      for (let x = 0; x < 512; x += 128) {
        c2d.beginPath();
        c2d.moveTo(x, 0);
        c2d.lineTo(x, 512);
        c2d.stroke();
      }
      c2d.beginPath();
      c2d.moveTo(0, 170);
      c2d.lineTo(512, 170);
      c2d.stroke();
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(Math.max(1, cfg.innerW / 2.2), 1);
      return srgbTex(THREE, tex);
    };

    const makeFloorTexture = () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 512;
      const c2d = c.getContext('2d');
      c2d.fillStyle = '#3c454f';
      c2d.fillRect(0, 0, 512, 512);
      c2d.strokeStyle = '#252c33';
      c2d.lineWidth = 4;
      for (let i = 0; i <= 512; i += 128) {
        c2d.beginPath();
        c2d.moveTo(i, 0);
        c2d.lineTo(i, 512);
        c2d.stroke();
        c2d.beginPath();
        c2d.moveTo(0, i);
        c2d.lineTo(512, i);
        c2d.stroke();
      }
      c2d.fillStyle = 'rgba(220,235,248,0.08)';
      for (let y = 16; y < 512; y += 32) {
        for (let x = 16; x < 512; x += 32) {
          c2d.fillRect(x, y, 8, 2);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(Math.max(1, cfg.innerW / 1.8), 2.2);
      return srgbTex(THREE, tex);
    };

    const makeTempPanelTexture = () => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 280;
      const c2d = c.getContext('2d');
      c2d.fillStyle = '#101822';
      c2d.fillRect(0, 0, 512, 280);
      c2d.strokeStyle = '#38bdf8';
      c2d.lineWidth = 8;
      c2d.strokeRect(10, 10, 492, 260);
      c2d.fillStyle = '#0f2d46';
      c2d.fillRect(26, 26, 460, 50);
      c2d.fillStyle = '#e0f2fe';
      c2d.font = 'bold 26px sans-serif';
      c2d.textAlign = 'center';
      c2d.fillText('HVAC CONTROL · 全所温控总面板', 256, 60);

      c2d.fillStyle = '#1e293b';
      c2d.fillRect(48, 96, 28, 128);
      c2d.fillStyle = '#ef4444';
      c2d.fillRect(52, 134, 20, 86);
      c2d.beginPath();
      c2d.arc(62, 232, 18, 0, Math.PI * 2);
      c2d.fill();

      c2d.fillStyle = '#1e293b';
      c2d.fillRect(98, 96, 28, 128);
      c2d.fillStyle = '#38bdf8';
      c2d.fillRect(102, 152, 20, 68);
      c2d.beginPath();
      c2d.arc(112, 232, 18, 0, Math.PI * 2);
      c2d.fill();

      c2d.textAlign = 'left';
      c2d.fillStyle = '#f8fafc';
      c2d.font = 'bold 34px monospace';
      c2d.fillText('TARGET 22.0°C', 162, 146);
      c2d.fillStyle = hvacMode === 'heating' ? '#f97316' : (hvacMode === 'cooling' ? '#38bdf8' : '#34d399');
      c2d.fillText(hvacMode === 'heating' ? 'MODE HEATING' : (hvacMode === 'cooling' ? 'MODE COOLING' : 'MODE STANDBY'), 162, 198);
      c2d.fillStyle = '#94a3b8';
      c2d.font = 'bold 20px monospace';
      c2d.fillText('AIRFLOW: BALANCED [OK]', 162, 240);
      return srgbTex(THREE, new THREE.CanvasTexture(c));
    };

    const makeHeatmapTexture = () => {
      const c = document.createElement('canvas');
      c.width = 768;
      c.height = 360;
      const c2d = c.getContext('2d');
      c2d.fillStyle = '#0e151f';
      c2d.fillRect(0, 0, 768, 360);
      c2d.strokeStyle = '#38bdf8';
      c2d.lineWidth = 8;
      c2d.strokeRect(8, 8, 752, 344);
      c2d.fillStyle = '#142b42';
      c2d.fillRect(16, 16, 736, 56);
      c2d.fillStyle = '#e0f2fe';
      c2d.font = 'bold 28px sans-serif';
      c2d.textAlign = 'center';
      c2d.fillText('B1–B3 全所温湿度与气流热力图大屏', 384, 54);

      const floors = [
        { name: 'B1 生活/办公层', temp: '22.4°C', hum: '47%', heat: 0.45, color: '#34d399' },
        { name: 'B2 农业/医疗层', temp: '23.8°C', hum: '56%', heat: 0.62, color: '#f97316' },
        { name: 'B3 机房/矿场层', temp: '18.2°C', hum: '38%', heat: 0.85, color: '#38bdf8' },
      ];
      floors.forEach((f, idx) => {
        const y = 96 + idx * 80;
        c2d.fillStyle = '#16212e';
        c2d.fillRect(36, y, 696, 66);
        c2d.fillStyle = '#e2e8f0';
        c2d.font = 'bold 20px sans-serif';
        c2d.textAlign = 'left';
        c2d.fillText(f.name, 56, y + 39);
        c2d.fillStyle = f.color;
        c2d.font = 'bold 26px monospace';
        c2d.fillText(`${f.temp} | ${f.hum}`, 250, y + 40);
        const grad = c2d.createLinearGradient(490, 0, 704, 0);
        grad.addColorStop(0, '#38bdf8');
        grad.addColorStop(0.5, '#34d399');
        grad.addColorStop(1, '#ef4444');
        c2d.fillStyle = '#0f172a';
        c2d.fillRect(490, y + 20, 214, 26);
        c2d.fillStyle = grad;
        c2d.fillRect(490, y + 20, Math.round(214 * f.heat), 26);
      });
      return srgbTex(THREE, new THREE.CanvasTexture(c));
    };

    const tempPanelTex = makeTempPanelTexture();
    const heatmapTex = makeHeatmapTexture();

    const M = {
      darkSteel: new THREE.MeshStandardMaterial({ color: 0x2f3740, metalness: 0.74, roughness: 0.40 }),
      silverSteel: new THREE.MeshStandardMaterial({ color: 0x9aa5b1, metalness: 0.80, roughness: 0.30 }),
      ductMetal: new THREE.MeshStandardMaterial({ color: 0xb0bcc7, metalness: 0.76, roughness: 0.36 }),
      pipeRed: new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.45, roughness: 0.38 }),
      pipeBlue: new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.45, roughness: 0.38 }),
      valveYellow: new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.35, roughness: 0.45 }),
      glassWindow: new THREE.MeshStandardMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.30, metalness: 0.1, roughness: 0.08, depthWrite: false }),
      slateTank: new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.55, roughness: 0.45 }),
    };

    const wallMat = new THREE.MeshStandardMaterial({ map: makeWallTexture(), color: 0xffffff, roughness: 0.78, metalness: 0.22 });
    const floorMat = new THREE.MeshStandardMaterial({ map: makeFloorTexture(), color: 0xffffff, roughness: 0.72, metalness: 0.28 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x39434d, roughness: 0.85, metalness: 0.18 });

    const buildHeatExchanger = (variant = 'dynamic', scale = 1.0) => {
      const grp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 0.78), M.darkSteel);
      base.position.set(0, 0.12, 0);
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 0.78), M.silverSteel);
      top.position.set(0, 1.88, 0);
      const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.56, 0.78), M.silverSteel);
      sideL.position.set(-0.62, 1.00, 0);
      const sideR = sideL.clone();
      sideR.position.x = 0.62;
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.10, 1.56, 0.14), M.darkSteel);
      back.position.set(0, 1.00, -0.32);
      const innerBack = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.48, 0.04), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 }));
      innerBack.position.set(0, 1.00, -0.23);

      const coilHex = variant === 'heat' ? 0xf97316 : (variant === 'cool' ? 0x38bdf8 : modeColor);
      const coilMat = new THREE.MeshStandardMaterial({
        color: coilHex, emissive: coilHex, emissiveIntensity: emissiveInt, roughness: 0.25, metalness: 0.4,
      });
      for (let r = 0; r < 5; r++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.92, 12), coilMat);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(0, 0.44 + r * 0.27, 0.02);
        grp.add(bar);
        if (r < 4) {
          const bend = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.27, 10), coilMat);
          bend.position.set(r % 2 === 0 ? 0.44 : -0.44, 0.575 + r * 0.27, 0.02);
          grp.add(bend);
        }
      }
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.46, 0.03), M.glassWindow);
      glass.position.set(0, 1.00, 0.34);
      grp.add(base, top, sideL, sideR, back, innerBack, glass);
      grp.scale.setScalar(scale);
      return grp;
    };

    const buildBlowerFan = (scale = 1.0) => {
      const grp = new THREE.Group();
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.22, 0.72), M.darkSteel);
      stand.position.set(0, 0.11, 0);
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.52, 24), M.slateTank);
      shell.rotation.x = Math.PI / 2;
      shell.position.set(0, 0.92, 0);
      const outlet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.74, 0.46), M.ductMetal);
      outlet.position.set(0.28, 1.56, 0);
      const rotor = new THREE.Group();
      rotor.position.set(0, 0.92, 0.18);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 16), M.silverSteel);
      hub.rotation.x = Math.PI / 2;
      rotor.add(hub);
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.08), M.silverSteel);
        blade.position.set(Math.cos(ang) * 0.28, Math.sin(ang) * 0.28, 0);
        blade.rotation.z = ang + 0.35;
        rotor.add(blade);
      }
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.032, 10, 24), M.darkSteel);
      rim.position.set(0, 0.92, 0.27);
      const cross1 = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.025, 0.02), M.darkSteel);
      cross1.position.set(0, 0.92, 0.28);
      const cross2 = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.90, 0.02), M.darkSteel);
      cross2.position.set(0, 0.92, 0.28);

      grp.add(stand, shell, outlet, rotor, rim, cross1, cross2);
      grp.scale.setScalar(scale);
      if (elev3d && Array.isArray(elev3d.animRefs)) {
        elev3d.animRefs.push({ type: 'spinZ', mesh: rotor, spd: hvacMode === 'standby' ? 2.4 : 7.5 });
      }
      return grp;
    };

    const buildMainDuctwork = (length = 3.8) => {
      const grp = new THREE.Group();
      const duct = new THREE.Mesh(new THREE.BoxGeometry(length, 0.34, 0.56), M.ductMetal);
      duct.position.set(0, 2.52, 0);
      grp.add(duct);
      const rings = Math.max(2, Math.floor(length / 1.4));
      for (let i = 0; i <= rings; i++) {
        const x = -length / 2 + 0.2 + (i / rings) * (length - 0.4);
        const flange = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.40, 0.62), M.darkSteel);
        flange.position.set(x, 2.52, 0);
        grp.add(flange);
      }
      const louverCount = Math.max(2, Math.floor(length / 1.5));
      for (let i = 0; i < louverCount; i++) {
        const lx = -length / 2 + (i + 0.5) * (length / louverCount);
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.04), M.darkSteel);
        vent.position.set(lx, 2.50, 0.29);
        grp.add(vent);
      }
      return grp;
    };

    const buildDualPipes = (length = 3.8) => {
      const grp = new THREE.Group();
      const addPipe = (mat, y) => {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, length, 14), mat);
        pipe.rotation.z = Math.PI / 2;
        pipe.position.set(0, y, 0);
        grp.add(pipe);
        [-length * 0.32, length * 0.32].forEach((fx) => {
          const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.04, 14), M.darkSteel);
          fl.rotation.z = Math.PI / 2;
          fl.position.set(fx, y, 0);
          grp.add(fl);
        });
        const valve = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.015, 8, 16), M.valveYellow);
        valve.position.set(0, y, 0.10);
        grp.add(valve);
      };
      addPipe(M.pipeRed, 2.22);
      addPipe(M.pipeBlue, 2.02);
      return grp;
    };

    const buildTempControlPanel = () => {
      const grp = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.50, 0.88), M.darkSteel);
      const screenMat = new THREE.MeshStandardMaterial({
        map: tempPanelTex, emissiveMap: tempPanelTex, emissive: 0xffffff,
        emissiveIntensity: emissiveInt, roughness: 0.32,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.80, 0.42), screenMat);
      screen.rotation.y = Math.PI / 2;
      screen.position.x = 0.036;
      grp.add(frame, screen);
      return grp;
    };

    const buildInspectDesk = (dual = false) => {
      const grp = new THREE.Group();
      const dw = dual ? 1.56 : 0.96;
      const ped = new THREE.Mesh(new THREE.BoxGeometry(dw, 0.96, 0.54), M.darkSteel);
      ped.position.y = 0.48;
      const top = new THREE.Mesh(new THREE.BoxGeometry(dw + 0.08, 0.08, 0.62), M.silverSteel);
      top.position.y = 0.98;
      const scrMat = new THREE.MeshStandardMaterial({
        map: tempPanelTex, emissiveMap: tempPanelTex, emissive: 0xffffff,
        emissiveIntensity: emissiveInt, roughness: 0.3,
      });
      const screenCount = dual ? 2 : 1;
      for (let i = 0; i < screenCount; i++) {
        const sx = dual ? (i === 0 ? -0.38 : 0.38) : 0;
        const mon = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.40, 0.04), M.darkSteel);
        mon.position.set(sx, 1.26, -0.10);
        mon.rotation.x = -0.16;
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.34), scrMat);
        pane.position.set(sx, 1.26, -0.072);
        pane.rotation.x = -0.16;
        grp.add(mon, pane);
      }
      grp.add(ped, top);
      return grp;
    };

    const buildLightStrip = (len = 2.0) => {
      const grp = new THREE.Group();
      const housing = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.16), M.darkSteel);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: modeColor, emissive: modeColor, emissiveIntensity: emissiveInt, roughness: 0.2,
      });
      const tube = new THREE.Mesh(new THREE.BoxGeometry(len - 0.10, 0.03, 0.10), tubeMat);
      tube.position.y = -0.04;
      grp.add(housing, tube);
      return grp;
    };

    const buildFloorGrate = (gw, gd, x, z) => {
      const gMat = new THREE.MeshStandardMaterial({
        color: 0x262f38, metalness: 0.72, roughness: 0.48,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const grate = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.010, gd), gMat);
      grate.position.set(x, 0.006, z);
      grate.renderOrder = 2;
      return grate;
    };

    const buildCondensateTank = () => {
      const grp = new THREE.Group();
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.15, 16), M.pipeBlue);
      tank.position.y = 0.575;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 16), M.darkSteel);
      cap.position.y = 1.17;
      grp.add(tank, cap);
      return grp;
    };

    const root = new THREE.Group();
    buildShellCommon(root, cfg.innerW, cfg.outerW, wallMat, floorMat, ceilMat, room, hasAdjLeft, hasAdjRight, leftDoorKey, rightDoorKey);

    const tPanel = buildTempControlPanel();
    tPanel.position.set(0.025, 1.48, 1.25);
    root.add(tPanel);

    const mainDuct = buildMainDuctwork(cfg.innerW - 0.3);
    mainDuct.position.set(cfg.innerW / 2, 0, 0.95);
    root.add(mainDuct);

    const pipes = buildDualPipes(cfg.innerW - 0.3);
    pipes.position.set(cfg.innerW / 2, 0, 0.22);
    root.add(pipes);

    if (cells === 1) {
      const hx = buildHeatExchanger('dynamic', 0.98);
      hx.position.set(1.22, 0, 0.48);
      const fan = buildBlowerFan(0.95);
      fan.position.set(3.16, 0, 0.46);
      const desk = buildInspectDesk(false);
      desk.position.set(2.00, 0, 2.25);
      const ls = buildLightStrip(2.2);
      ls.position.set(2.0, SPEC.clearH - 0.04, 1.9);
      root.add(hx, fan, desk, ls, buildFloorGrate(3.2, 0.55, 2.0, 1.28));
    } else if (cells === 2) {
      const heatHx = buildHeatExchanger('heat', 1.0);
      heatHx.position.set(1.30, 0, 0.48);
      const warmFan = buildBlowerFan(0.96);
      warmFan.position.set(3.12, 0, 0.48);
      root.add(heatHx, warmFan, buildFloorGrate(3.4, 0.60, 2.0, 1.32));

      const coolHx = buildHeatExchanger('cool', 1.0);
      coolHx.position.set(5.45, 0, 0.48);
      const coolFan = buildBlowerFan(0.96);
      coolFan.position.set(7.25, 0, 0.48);
      const dualDesk = buildInspectDesk(true);
      dualDesk.position.set(6.25, 0, 2.25);
      root.add(coolHx, coolFan, dualDesk, buildFloorGrate(3.4, 0.60, 6.25, 1.32));

      [2.0, 6.25].forEach((lx) => {
        const ls = buildLightStrip(2.4);
        ls.position.set(lx, SPEC.clearH - 0.04, 1.9);
        root.add(ls);
      });
    } else {
      const h1 = buildHeatExchanger('heat', 1.0);
      h1.position.set(1.18, 0, 0.48);
      const h2 = buildHeatExchanger('heat', 1.0);
      h2.position.set(2.92, 0, 0.48);
      root.add(h1, h2, buildFloorGrate(3.4, 0.60, 2.0, 1.32));

      const bf1 = buildBlowerFan(1.08);
      bf1.position.set(5.32, 0, 0.56);
      const bf2 = buildBlowerFan(1.08);
      bf2.position.set(7.42, 0, 0.56);
      const cDesk = buildInspectDesk(true);
      cDesk.position.set(6.38, 0, 2.28);
      root.add(bf1, bf2, cDesk, buildFloorGrate(3.6, 0.62, 6.38, 1.38));

      const dashFrame = new THREE.Mesh(new THREE.BoxGeometry(3.65, 1.15, 0.08), M.darkSteel);
      dashFrame.position.set(6.38, 2.05, 0.06);
      const dashMat = new THREE.MeshStandardMaterial({
        map: heatmapTex, emissiveMap: heatmapTex, emissive: 0xffffff,
        emissiveIntensity: emissiveInt, roughness: 0.35,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.50, 1.04), dashMat);
      dashScreen.position.set(6.38, 2.05, 0.115);
      root.add(dashFrame, dashScreen);

      const c1 = buildHeatExchanger('cool', 1.0);
      c1.position.set(9.75, 0, 0.48);
      const c2 = buildHeatExchanger('cool', 1.0);
      c2.position.set(11.48, 0, 0.48);
      const tank = buildCondensateTank();
      tank.position.set(11.88, 0, 2.25);
      root.add(c1, c2, tank, buildFloorGrate(3.4, 0.60, 10.75, 1.32));

      [2.0, 6.38, 10.75].forEach((lx) => {
        const ls = buildLightStrip(2.6);
        ls.position.set(lx, SPEC.clearH - 0.04, 1.9);
        root.add(ls);
      });
    }

    return finalizeRoomMount(g, root, cfg.innerW, cfg.outerW, w, h, d, room);
  }

  return {
    buildRoomEmergency3D,
    buildRoomRepair3D,
    buildRoomHvac3D,
  };
}
