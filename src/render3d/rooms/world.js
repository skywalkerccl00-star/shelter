// Auto-extracted modular 3D world, elevator shaft, procedural dwellers & GLB loader
import { SkeletonUtils } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { buildStylizedDweller3D } from '../character-style';
import { createGLBCharacterManager, createRoomWanderState3D, stepRoomWander3D } from '../glb-character';

import {
  ROOM_SPEC,
  makeCanvasTex,
  calEmissive,
  getSharedAdapterMats,
  getSharedBoxGeo,
  getSharedPlaneGeo,
  getSharedCylGeo,
  buildAirlockSideWall3D,
} from './room-adapter';
import { DOOR_CENTER_Z_GAME, doorKeyFor } from '../door-logic';
import { SURFACE_LAYOUT } from '../../core/layout-coords';

export function createWorld3D(THREE, ctx) {
  const { elev3d, COLS, ROOM_TYPES, getState, getRoomById, getOutfit, getLayout, getSelectedDwellerId, getGlobalT, getCharacterStyle, getShowOutlines, isFpsOpen, roomCellBounds3D, getDwellerHeightScale, hasAdjacentRoom, disposeObject3D, onRefreshModalButtons, toast, sfx } = ctx;
  const glbChars = createGLBCharacterManager(THREE, {
    onReady: () => {
      if (typeof ctx.onGLBCharacterReady === 'function') ctx.onGLBCharacterReady('yuuka');
      syncVault3DDwellers();
    },
  });
  let lastAnimT = 0;
  const getStateProxy = () => getState();
  const state = new Proxy({}, {
    get(_, prop) { return getStateProxy()?.[prop]; },
    set(_, prop, val) { const s = getStateProxy(); if (s) s[prop] = val; return true; }
  });
  const layout = new Proxy({}, {
    get(_, prop) { return getLayout()?.[prop]; }
  });
  const getSel = () => getSelectedDwellerId();

  function getElevatorPack3D() {
    if (elev3d.elevTex) return elev3d.elevTex;

    const wallTex = makeCanvasTex(THREE, 256, 256, (c, w, h) => {
      c.fillStyle = '#2d3748';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      c.lineWidth = 4;
      c.strokeRect(2, 2, w - 4, h - 4);
      c.beginPath(); c.moveTo(0, 128); c.lineTo(w, 128); c.stroke();
      c.fillStyle = 'rgba(203, 213, 225, 0.30)';
      [[14, 14], [242, 14], [14, 114], [242, 114], [14, 142], [242, 142], [14, 242], [242, 242]].forEach(([rx, ry]) => {
        c.beginPath(); c.arc(rx, ry, 3, 0, Math.PI * 2); c.fill();
      });
    }, { repeatX: 2, repeatY: 2 });

    const diamondTex = makeCanvasTex(THREE, 128, 128, (c) => {
      c.fillStyle = '#27303f';
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = '#475569';
      for (let y = 12; y < 128; y += 24) {
        for (let x = 12; x < 128; x += 24) {
          c.save();
          c.translate(x + ((y / 24) % 2 ? 12 : 0), y);
          c.rotate(Math.PI / 4);
          c.fillRect(-5, -1.5, 10, 3);
          c.restore();
        }
      }
    }, { repeatX: 3, repeatY: 3 });

    const corridorFloorTex = makeCanvasTex(THREE, 256, 256, (c, w, h) => {
      c.fillStyle = '#38414e';
      c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(15, 23, 42, 0.45)';
      c.lineWidth = 3;
      for (let i = 0; i <= w; i += 64) {
        c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke();
        c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke();
      }
    }, { repeatX: 1, repeatY: 3 });

    const stencilMats = {};
    const getStencilMat = (label) => {
      if (stencilMats[label]) return stencilMats[label];
      const tex = makeCanvasTex(THREE, 256, 160, (c) => {
        c.fillStyle = 'rgba(15, 23, 42, 0.84)';
        c.fillRect(8, 8, 240, 144);
        c.strokeStyle = '#f59e0b';
        c.lineWidth = 8;
        c.strokeRect(12, 12, 232, 136);
        c.fillStyle = '#f59e0b';
        c.fillRect(12, 12, 232, 20);
        c.fillStyle = '#0f172a';
        c.font = '700 13px Inter, sans-serif';
        c.textAlign = 'center';
        c.fillText('LEVEL · 电梯井', 128, 27);
        c.fillStyle = '#fde68a';
        c.font = '800 84px Inter, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(label, 128, 96);
      });
      stencilMats[label] = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
      return stencilMats[label];
    };

    const carScreenCanvas = document.createElement('canvas');
    carScreenCanvas.width = 256;
    carScreenCanvas.height = 96;
    const carScreenCtx = carScreenCanvas.getContext('2d');
    const carScreenTex = new THREE.CanvasTexture(carScreenCanvas);
    if (typeof THREE.sRGBEncoding !== 'undefined') carScreenTex.encoding = THREE.sRGBEncoding;
    const drawCarDisplay = (label, dir, phase) => {
      if (!carScreenCtx) return;
      carScreenCtx.fillStyle = '#090f1a';
      carScreenCtx.fillRect(0, 0, 256, 96);
      carScreenCtx.strokeStyle = '#334155';
      carScreenCtx.lineWidth = 6;
      carScreenCtx.strokeRect(4, 4, 248, 88);
      const color = phase === 'moving' ? '#f59e0b' : (phase === 'idle' ? '#34d399' : '#38bdf8');
      carScreenCtx.fillStyle = color;
      carScreenCtx.font = '800 54px Inter, sans-serif';
      carScreenCtx.textAlign = 'center';
      carScreenCtx.textBaseline = 'middle';
      const arrow = dir > 0 ? '▲ ' : (dir < 0 ? '▼ ' : '● ');
      carScreenCtx.fillText(arrow + label, 128, 50);
      carScreenTex.needsUpdate = true;
    };
    drawCarDisplay('G', 0, 'idle');

    elev3d.elevTex = {
      indWall: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.72, metalness: 0.22 }),
      indBack: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.80, metalness: 0.25 }),
      slabSide: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.30 }),
      corridorFloorMat: new THREE.MeshStandardMaterial({ map: corridorFloorTex, roughness: 0.74, metalness: 0.25 }),
      corridorWallMat: new THREE.MeshStandardMaterial({ color: 0x3f4c5e, roughness: 0.78, metalness: 0.18 }),
      corridorCeilMat: new THREE.MeshStandardMaterial({ color: 0x293341, roughness: 0.76, metalness: 0.24 }),
      steelDark: new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.55, metalness: 0.65 }),
      steelMid: new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.42, metalness: 0.72 }),
      steelBright: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.82 }),
      castIron: new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.68, metalness: 0.58 }),
      hazardYellow: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.48, metalness: 0.15 }),
      diamondFloor: new THREE.MeshStandardMaterial({ map: diamondTex, roughness: 0.52, metalness: 0.58 }),
      carDoorLeaf: new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.38, metalness: 0.68 }),
      carBody: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.50, metalness: 0.55 }),
      carInterior: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.56, metalness: 0.35 }),
      cableMat: new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.35, metalness: 0.88 }),
      carLampMat: new THREE.MeshStandardMaterial({
        color: 0xffedd5, emissive: 0xfbbf24, emissiveIntensity: calEmissive(0.85), roughness: 0.25,
      }),
      corridorLampMat: new THREE.MeshStandardMaterial({
        color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: calEmissive(0.68), roughness: 0.30,
      }),
      ledCyan: new THREE.MeshStandardMaterial({
        color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: calEmissive(0.75), roughness: 0.2,
      }),
      ledAmber: new THREE.MeshStandardMaterial({
        color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: calEmissive(0.75), roughness: 0.2,
      }),
      ledGreen: new THREE.MeshStandardMaterial({
        color: 0x34d399, emissive: 0x10b981, emissiveIntensity: calEmissive(0.72), roughness: 0.2,
      }),
      carScreenMat: new THREE.MeshStandardMaterial({
        map: carScreenTex, emissive: 0xffffff, emissiveMap: carScreenTex, emissiveIntensity: calEmissive(0.82), roughness: 0.25,
      }),
      stencilMats,
      getStencilMat,
      drawCarDisplay,
      lastDisplayKey: '',
    };
    return elev3d.elevTex;
  }

  function buildElevatorShaftGroup3D(shaftRooms) {
    const et = getElevatorPack3D();
    const am = getSharedAdapterMats(THREE, elev3d);
    const { UNIT_W, UNIT_D } = elev3d;
    const col = shaftRooms[0].col;
    const minRow = Math.min(...shaftRooms.map(r => r.row));
    const maxRow = Math.max(...shaftRooms.map(r => r.row));
    elev3d.minRow = minRow;
    elev3d.maxRow = maxRow;

    const SHAFT = {
      innerW: 2.00,
      outerW: 2.50,
      wallThick: ROOM_SPEC.wallThick,
      clearH: ROOM_SPEC.clearH,
      totalH: ROOM_SPEC.totalH,
      slabThick: ROOM_SPEC.slabThick,
      depth: ROOM_SPEC.depth,
      carW: 1.56,
      carInnerH: 2.15,
      carD: 1.80,
      carFloorThick: 0.06,
      carRoofThick: 0.06,
      carCenterZModel: ROOM_SPEC.doorCenterZ, // 2.45m in [0..4.00]
      cwW: 0.90,
      cwH: 1.00,
      cwD: 0.14,
      cwZModel: 0.24,
    };

    const sg = new THREE.Group();
    const shaftX = (col + 0.5 - COLS * 0.5) * UNIT_W;
    sg.position.set(shaftX, 0, 0);

    const zFront = UNIT_D * 0.5;
    const zGameOffset = zFront - SHAFT.depth; // -2.80m
    const carCenterZGame = SHAFT.carCenterZModel + zGameOffset; // -0.35m
    const cwZGame = SHAFT.cwZModel + zGameOffset; // -2.56m
    const roomByRow = new Map(shaftRooms.map(r => [r.row, r]));

    const boxG = (bw, bh, bd) => getSharedBoxGeo(THREE, elev3d, bw, bh, bd);
    const planeG = (pw, ph) => getSharedPlaneGeo(THREE, elev3d, pw, ph);
    const cylG = (rt, rb, ch, seg = 12) => getSharedCylGeo(THREE, elev3d, rt, rb, ch, seg);

    const buildHydraulicBuffer = (x, z) => {
      const bg = new THREE.Group();
      const base = new THREE.Mesh(boxG(0.32, 0.05, 0.32), et.steelDark);
      base.position.set(0, 0.025, 0);
      const cyl = new THREE.Mesh(cylG(0.095, 0.105, 0.36, 12), et.hazardYellow);
      cyl.position.set(0, 0.23, 0);
      const band = new THREE.Mesh(cylG(0.10, 0.10, 0.08, 12), et.steelDark);
      band.position.set(0, 0.20, 0);
      bg.add(base, cyl, band);
      for (let i = 0; i < 3; i++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.016, 6, 14), et.steelMid);
        coil.rotation.x = Math.PI / 2;
        coil.position.set(0, 0.44 + i * 0.042, 0);
        bg.add(coil);
      }
      const cap = new THREE.Mesh(cylG(0.105, 0.095, 0.06, 12), et.castIron);
      cap.position.set(0, 0.59, 0);
      bg.add(cap);
      bg.position.set(x, 0, z);
      return bg;
    };

    const buildTrussBeam = (p1, p2, radius = 0.026) => {
      const v1 = new THREE.Vector3(...p1);
      const v2 = new THREE.Vector3(...p2);
      const len = v1.distanceTo(v2);
      const mesh = new THREE.Mesh(boxG(radius * 2, len, radius * 2), et.steelDark);
      mesh.position.copy(v1).add(v2).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v2.clone().sub(v1).normalize());
      mesh.castShadow = false;
      return mesh;
    };

    const buildShaftDoorWall = (side, xCenter, row) => {
      // Base doorway structure without static leaves, plus dynamic animatable leaves & status LED
      const wg = buildAirlockSideWall3D(THREE, elev3d, {
        side,
        xCenter,
        wallMat: et.indWall,
        wallThick: SHAFT.wallThick,
        clearH: SHAFT.clearH,
        depth: SHAFT.depth,
        zOrigin: 0,
        isOpen: false,
        includeDoor: false,
      });

      const leafW = (ROOM_SPEC.doorWidth - 0.08) * 0.5;
      const leafH = ROOM_SPEC.doorHeight - 0.08;
      const leafThick = 0.046;
      const makeLeaf = (isRear) => {
        const lg = new THREE.Group();
        const lm = new THREE.Mesh(boxG(leafThick, leafH, leafW - 0.01), am.doorLeaf);
        lm.position.y = leafH * 0.5;
        const haz = new THREE.Mesh(boxG(leafThick + 0.006, 0.14, leafW - 0.04), am.hazardMat);
        haz.position.y = 0.14;
        const vpFrame = new THREE.Mesh(boxG(leafThick + 0.008, 0.36, 0.18), am.darkSteel);
        vpFrame.position.set(0, 1.48, isRear ? 0.04 : -0.04);
        const vpGlass = new THREE.Mesh(boxG(leafThick + 0.012, 0.28, 0.12), am.doorGlass);
        vpGlass.position.set(0, 1.48, isRear ? 0.04 : -0.04);
        lg.add(lm, haz, vpFrame, vpGlass);
        return lg;
      };
      const leafRear = makeLeaf(true);
      const leafFront = makeLeaf(false);
      leafRear.position.set(xCenter, 0.016, ROOM_SPEC.doorCenterZ - leafW * 0.5);
      leafFront.position.set(xCenter, 0.016, ROOM_SPEC.doorCenterZ + leafW * 0.5);
      wg.add(leafRear, leafFront);

      const ledMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.45,
        roughness: 0.25,
      });
      const led = new THREE.Mesh(boxG(0.05, 0.08, 0.18), ledMat);
      const dir = side === 'left' ? 1 : -1;
      led.position.set(xCenter + dir * (SHAFT.wallThick * 0.5 + 0.028), ROOM_SPEC.doorHeight + 0.18, ROOM_SPEC.doorCenterZ);
      wg.add(led);

      return {
        group: wg,
        row,
        leafRear,
        leafFront,
        leafW,
        lampMat: ledMat,
      };
    };

    const floorLEDs = [];
    const shaftDoors = [];
    const halfInner = SHAFT.innerW * 0.5; // 1.00
    const halfOuter = SHAFT.outerW * 0.5; // 1.25
    const bayW = (UNIT_W - SHAFT.outerW) * 0.5; // 1.00m flanking airlock corridor per side

    for (let r = minRow; r <= maxRow; r++) {
      const { h, yBot } = roomCellBounds3D(r);
      const yFloor = yBot + 0.12;
      const wallH = h - 0.20;
      const scaleY = wallH / SHAFT.clearH;
      const isBottom = r === maxRow;
      const isTop = r === minRow;
      const label = r === 0 ? 'G' : `B${r}`;
      const floorRoom = roomByRow.get(r) || { id: -1, col, row: r, width: 1 };

      const fg = new THREE.Group();
      fg.position.set(0, yFloor, zGameOffset);
      fg.scale.set(1, scaleY, 1);

      // 1) Central 2.50m industrial shaft shell: inner sliding airlock walls + back wall
      const innerL = buildShaftDoorWall('left', -halfInner - SHAFT.wallThick * 0.5, r);
      const innerR = buildShaftDoorWall('right', halfInner + SHAFT.wallThick * 0.5, r);
      fg.add(innerL.group, innerR.group);
      shaftDoors.push(innerL, innerR);

      const backWall = new THREE.Mesh(
        boxG(SHAFT.outerW, SHAFT.clearH, SHAFT.wallThick),
        et.indBack
      );
      backWall.position.set(0, SHAFT.clearH * 0.5, -SHAFT.wallThick * 0.5);
      backWall.receiveShadow = true;
      backWall.castShadow = true;
      fg.add(backWall);

      // 2) Rear steel X-braced truss & floor stencil
      const tz = 0.07;
      fg.add(buildTrussBeam([-halfInner + 0.08, 0.04, tz], [-halfInner + 0.08, SHAFT.clearH - 0.04, tz], 0.036));
      fg.add(buildTrussBeam([ halfInner - 0.08, 0.04, tz], [ halfInner - 0.08, SHAFT.clearH - 0.04, tz], 0.036));
      fg.add(buildTrussBeam([-halfInner + 0.08, 0.06, tz], [ halfInner - 0.08, 0.06, tz], 0.030));
      fg.add(buildTrussBeam([-halfInner + 0.08, SHAFT.clearH - 0.06, tz], [ halfInner - 0.08, SHAFT.clearH - 0.06, tz], 0.030));
      fg.add(buildTrussBeam([-halfInner + 0.08, SHAFT.clearH * 0.5, tz], [ halfInner - 0.08, SHAFT.clearH * 0.5, tz], 0.024));
      fg.add(buildTrussBeam([-halfInner + 0.08, 0.06, tz], [ halfInner - 0.08, SHAFT.clearH * 0.5, tz], 0.020));
      fg.add(buildTrussBeam([ halfInner - 0.08, 0.06, tz], [-halfInner + 0.08, SHAFT.clearH * 0.5, tz], 0.020));
      fg.add(buildTrussBeam([-halfInner + 0.08, SHAFT.clearH * 0.5, tz], [ halfInner - 0.08, SHAFT.clearH - 0.06, tz], 0.020));
      fg.add(buildTrussBeam([ halfInner - 0.08, SHAFT.clearH * 0.5, tz], [-halfInner + 0.08, SHAFT.clearH - 0.06, tz], 0.020));

      const stencil = new THREE.Mesh(planeG(0.92, 0.58), et.getStencilMat(label));
      stencil.position.set(0, 1.98, 0.095);
      fg.add(stencil);

      // 3) T-shaped vertical guide rails + counterweight rails + call button boxes
      const railSpanH = SHAFT.totalH;
      [-1, 1].forEach((s) => {
        const xBase = s * (halfInner - 0.045);
        const flange = new THREE.Mesh(boxG(0.03, railSpanH, 0.14), et.steelDark);
        flange.position.set(xBase, railSpanH * 0.5, SHAFT.carCenterZModel);
        const web = new THREE.Mesh(boxG(0.075, railSpanH, 0.032), et.steelBright);
        web.position.set(xBase - s * 0.04, railSpanH * 0.5, SHAFT.carCenterZModel);
        fg.add(flange, web);

        [0.55, 2.25].forEach((by) => {
          const bracket = new THREE.Mesh(boxG(0.09, 0.06, 0.22), et.steelMid);
          bracket.position.set(xBase, by, SHAFT.carCenterZModel);
          fg.add(bracket);
        });

        const cwRail = new THREE.Mesh(boxG(0.03, railSpanH, 0.03), et.steelBright);
        cwRail.position.set(s * (SHAFT.cwW * 0.5 + 0.04), railSpanH * 0.5, SHAFT.cwZModel);
        fg.add(cwRail);

        // Call button box at Z = 1.75m
        const cBox = new THREE.Mesh(boxG(0.06, 0.28, 0.13), et.steelDark);
        cBox.position.set(s * halfInner - s * 0.03, 1.32, 1.75);
        const cLedMat = new THREE.MeshStandardMaterial({
          color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.4, roughness: 0.25,
        });
        const cLed = new THREE.Mesh(boxG(0.025, 0.055, 0.055), cLedMat);
        cLed.position.set(s * halfInner - s * 0.062, 1.36, 1.75);
        fg.add(cBox, cLed);
        floorLEDs.push({ mat: cLedMat, row: r });
      });

      // 4) Open perimeter ceiling slabs (leaving central vertical shaft open for cab + cables)
      const ceilH = 0.08;
      const ceilY = SHAFT.clearH + ceilH * 0.5;
      const sideBeamLen = SHAFT.depth - 0.18;
      const sideBeamW = SHAFT.wallThick + 0.14;
      const leftSlab = new THREE.Mesh(boxG(sideBeamW, ceilH, sideBeamLen), et.slabSide);
      leftSlab.position.set(-halfOuter + sideBeamW * 0.5, ceilY, sideBeamLen * 0.5);
      const rightSlab = new THREE.Mesh(boxG(sideBeamW, ceilH, sideBeamLen), et.slabSide);
      rightSlab.position.set(halfOuter - sideBeamW * 0.5, ceilY, sideBeamLen * 0.5);
      const backSlab = new THREE.Mesh(boxG(SHAFT.outerW, ceilH, SHAFT.wallThick), et.slabSide);
      backSlab.position.set(0, ceilY, -SHAFT.wallThick * 0.5);
      const frontBeam = new THREE.Mesh(boxG(SHAFT.outerW, ceilH, 0.18), et.slabSide);
      frontBeam.position.set(0, ceilY, SHAFT.depth - 0.09);
      const frontTrim = new THREE.Mesh(boxG(SHAFT.outerW + 0.02, 0.035, 0.025), et.hazardYellow);
      frontTrim.position.set(0, SHAFT.clearH + 0.02, SHAFT.depth - 0.01);
      fg.add(leftSlab, rightSlab, backSlab, frontBeam, frontTrim);

      // 5) Bottom pit floor & hydraulic buffers on deepest row
      if (isBottom) {
        const pitBase = new THREE.Mesh(
          boxG(SHAFT.outerW, 0.104, SHAFT.depth + SHAFT.wallThick),
          et.slabSide
        );
        pitBase.position.set(0, -0.068, (SHAFT.depth - SHAFT.wallThick) * 0.5);
        pitBase.receiveShadow = true;
        const pitFloor = new THREE.Mesh(
          boxG(SHAFT.innerW, 0.016, SHAFT.depth),
          et.diamondFloor
        );
        pitFloor.position.set(0, -0.008, SHAFT.depth * 0.5);
        pitFloor.receiveShadow = true;
        const pitCut = new THREE.Mesh(boxG(SHAFT.outerW, 0.12, 0.04), am.cutSectionMat);
        pitCut.position.set(0, -0.06, SHAFT.depth - 0.02);
        const cwBuf = new THREE.Mesh(boxG(0.68, 0.16, 0.20), et.hazardYellow);
        cwBuf.position.set(0, 0.08, SHAFT.cwZModel);
        fg.add(pitBase, pitFloor, pitCut, cwBuf);
        fg.add(buildHydraulicBuffer(-0.42, SHAFT.carCenterZModel));
        fg.add(buildHydraulicBuffer(0.42, SHAFT.carCenterZModel));
      }

      if (isTop) {
        const topRing = new THREE.Mesh(boxG(SHAFT.outerW + 0.04, 0.04, 0.04), et.hazardYellow);
        topRing.position.set(0, SHAFT.clearH + 0.06, SHAFT.depth - 0.01);
        fg.add(topRing);
      }

      // 6) Symmetrical 1.00m flanking airlock corridors ([-2.25..-1.25] & [+1.25..+2.25])
      // Bridges the 2.50m shaft cleanly to neighboring rooms at +/-2.25m on Vault 42's 4.50m grid!
      ['left', 'right'].forEach((side) => {
        const sgn = side === 'left' ? -1 : 1;
        const bayCx = sgn * (halfOuter + bayW * 0.5); // +/- 1.75m
        const outerWallX = sgn * (UNIT_W * 0.5 - SHAFT.wallThick * 0.5); // +/- 2.125m
        const corridorClearW = bayW - SHAFT.wallThick; // 0.75m clear passage
        const corridorClearCx = sgn * (halfOuter + corridorClearW * 0.5); // +/- 1.625m

        const subFloor = new THREE.Mesh(
          boxG(bayW, 0.104, SHAFT.depth + SHAFT.wallThick),
          am.darkSteel
        );
        subFloor.position.set(bayCx, -0.068, (SHAFT.depth - SHAFT.wallThick) * 0.5);
        subFloor.receiveShadow = true;

        const topFloor = new THREE.Mesh(
          boxG(corridorClearW, 0.016, SHAFT.depth),
          et.corridorFloorMat
        );
        topFloor.position.set(corridorClearCx, -0.008, SHAFT.depth * 0.5);
        topFloor.receiveShadow = true;

        const backCorridor = new THREE.Mesh(
          boxG(bayW, SHAFT.clearH, SHAFT.wallThick),
          et.corridorWallMat
        );
        backCorridor.position.set(bayCx, SHAFT.clearH * 0.5, -SHAFT.wallThick * 0.5);
        backCorridor.receiveShadow = true;

        const ceilCorridor = new THREE.Mesh(
          boxG(bayW, 0.08, SHAFT.depth + SHAFT.wallThick),
          et.corridorCeilMat
        );
        ceilCorridor.position.set(bayCx, SHAFT.clearH + 0.04, (SHAFT.depth - SHAFT.wallThick) * 0.5);

        const cutFloor = new THREE.Mesh(boxG(bayW, 0.12, 0.04), am.cutSectionMat);
        cutFloor.position.set(bayCx, -0.06, SHAFT.depth - 0.02);
        const cutCeil = new THREE.Mesh(boxG(bayW, 0.08, 0.04), am.cutSectionMat);
        cutCeil.position.set(bayCx, SHAFT.clearH + 0.04, SHAFT.depth - 0.02);

        const lampHousing = new THREE.Mesh(boxG(0.42, 0.04, 1.35), et.steelDark);
        lampHousing.position.set(corridorClearCx, SHAFT.clearH - 0.02, 2.35);
        const lampGlow = new THREE.Mesh(boxG(0.32, 0.02, 1.25), et.corridorLampMat);
        lampGlow.position.set(corridorClearCx, SHAFT.clearH - 0.045, 2.35);

        const guideStrip = new THREE.Mesh(boxG(corridorClearW - 0.06, 0.008, 0.12), am.hazardMat);
        guideStrip.position.set(corridorClearCx, 0.004, ROOM_SPEC.doorCenterZ);

        const adjOpen = typeof hasAdjacentRoom === 'function' ? hasAdjacentRoom(floorRoom, side) : false;
        const colBoundary = side === 'left' ? col : (col + 1);
        const outerAirlock = buildAirlockSideWall3D(THREE, elev3d, {
          side,
          xCenter: outerWallX,
          wallMat: et.corridorWallMat,
          wallThick: SHAFT.wallThick,
          clearH: SHAFT.clearH,
          depth: SHAFT.depth,
          zOrigin: 0,
          includeDoor: true,
          doorKey: doorKeyFor(r, colBoundary),
          canOpen: adjOpen,
        });

        fg.add(subFloor, topFloor, backCorridor, ceilCorridor, cutFloor, cutCeil, lampHousing, lampGlow, guideStrip, outerAirlock);
      });

      sg.add(fg);
    }

    // ==================== HOIST MACHINE (Top Deck) ====================
    const topBounds = roomCellBounds3D(minRow);
    const roofY = topBounds.yTop;
    const hoist = new THREE.Group();
    hoist.position.set(0, roofY, zGameOffset);

    const hPlatform = new THREE.Mesh(
      new THREE.BoxGeometry(SHAFT.outerW + 0.16, 0.16, SHAFT.depth + SHAFT.wallThick + 0.12),
      et.steelDark
    );
    hPlatform.position.set(0, 0.08, (SHAFT.depth - SHAFT.wallThick) * 0.5);
    hPlatform.receiveShadow = true;
    hPlatform.castShadow = true;
    const hBase = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.16, 1.35), et.castIron);
    hBase.position.set(0, 0.24, SHAFT.carCenterZModel);
    hBase.castShadow = true;
    hoist.add(hPlatform, hBase);

    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.68, 20), et.steelMid);
    motor.rotation.z = Math.PI / 2;
    motor.position.set(-0.36, 0.62, SHAFT.carCenterZModel);
    hoist.add(motor);
    for (let i = -3; i <= 3; i++) {
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.025, 20), et.steelDark);
      fin.rotation.z = Math.PI / 2;
      fin.position.set(-0.36 + i * 0.08, 0.62, SHAFT.carCenterZModel);
      hoist.add(fin);
    }
    const gearbox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.56), et.castIron);
    gearbox.position.set(0.22, 0.60, SHAFT.carCenterZModel);
    hoist.add(gearbox);

    const sheavePivot = new THREE.Group();
    sheavePivot.position.set(0, 0.72, SHAFT.carCenterZModel);
    const sheave = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.64, 28), et.steelBright);
    sheave.rotation.z = Math.PI / 2;
    sheavePivot.add(sheave);
    [-0.33, 0.33].forEach((sx) => {
      const spokeA = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.72, 0.09), et.hazardYellow);
      spokeA.position.x = sx;
      const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.72), et.steelDark);
      spokeB.position.x = sx;
      sheavePivot.add(spokeA, spokeB);
    });
    [-0.21, -0.07, 0.07, 0.21].forEach((gx) => {
      const groove = new THREE.Mesh(new THREE.TorusGeometry(0.415, 0.02, 8, 24), et.steelDark);
      groove.rotation.y = Math.PI / 2;
      groove.position.x = gx;
      sheavePivot.add(groove);
    });
    hoist.add(sheavePivot);

    const deflectorPivot = new THREE.Group();
    deflectorPivot.position.set(0, 0.56, SHAFT.cwZModel + 0.12);
    const defWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.52, 20), et.steelMid);
    defWheel.rotation.z = Math.PI / 2;
    deflectorPivot.add(defWheel);
    hoist.add(deflectorPivot);

    [-0.21, 0.21].forEach((bx) => {
      const span = SHAFT.carCenterZModel - (SHAFT.cwZModel + 0.12);
      const hCable = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, span, 8), et.cableMat);
      hCable.rotation.x = Math.PI / 2;
      hCable.position.set(bx, 0.88, (SHAFT.carCenterZModel + SHAFT.cwZModel + 0.12) * 0.5);
      hoist.add(hCable);
    });

    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.92, 0.36), et.steelDark);
    cabinet.position.set(0.86, 0.62, 0.72);
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), et.ledCyan);
    l1.position.set(0.78, 0.88, 0.91);
    const l2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), et.ledAmber);
    l2.position.set(0.94, 0.88, 0.91);
    hoist.add(cabinet, l1, l2);
    sg.add(hoist);

    // ==================== MOVING ELEVATOR CAR (Open Cutaway + Side Doors) ====================
    // Floor top sits strictly at cab local Y = 0.00 so curRow placement aligns cleanly with room floors.
    const car = new THREE.Group();
    const cw = SHAFT.carW;
    const cd = SHAFT.carD;
    const innerH = SHAFT.carInnerH;
    const ft = SHAFT.carFloorThick;
    const rt = SHAFT.carRoofThick;
    const cz = carCenterZGame;
    const backZ = cz - cd * 0.5;
    const frontZ = cz + cd * 0.5;

    const cFloor = new THREE.Mesh(new THREE.BoxGeometry(cw, ft, cd), et.diamondFloor);
    cFloor.position.set(0, -ft * 0.5, cz);
    cFloor.castShadow = true;
    cFloor.receiveShadow = true;
    const cRim = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.02, 0.04, 0.03), et.hazardYellow);
    cRim.position.set(0, -0.02, frontZ + 0.015);
    const toeGuard = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.04, 0.16, 0.03), et.steelDark);
    toeGuard.position.set(0, -ft - 0.08, frontZ - 0.02);
    car.add(cFloor, cRim, toeGuard);

    const rearWall = new THREE.Mesh(new THREE.BoxGeometry(cw, innerH, 0.06), et.carBody);
    rearWall.position.set(0, innerH * 0.5, backZ + 0.03);
    rearWall.castShadow = true;
    rearWall.receiveShadow = true;
    const handrail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, cw - 0.28, 12), et.steelBright);
    handrail.rotation.z = Math.PI / 2;
    handrail.position.set(0, 0.92, backZ + 0.11);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.21), et.carScreenMat);
    screen.position.set(0, 1.82, backZ + 0.064);
    const cop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.03), et.steelDark);
    cop.position.set(cw * 0.5 - 0.22, 1.24, backZ + 0.072);
    car.add(rearWall, handrail, screen, cop);

    [0.14, 0.04, -0.06].forEach((dy, i) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10), i === 0 ? et.ledGreen : et.ledAmber);
      b.rotation.x = Math.PI / 2;
      b.position.set(cw * 0.5 - 0.22, 1.26 + dy, backZ + 0.088);
      car.add(b);
    });

    const cRoof = new THREE.Mesh(new THREE.BoxGeometry(cw, rt, cd), et.carBody);
    cRoof.position.set(0, innerH + rt * 0.5, cz);
    cRoof.castShadow = true;
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.10, 0.12, 0.18), et.steelDark);
    crossBeam.position.set(0, innerH + rt + 0.06, cz);
    car.add(cRoof, crossBeam);

    const lugOffsets = [-0.42, -0.14, 0.14, 0.42];
    lugOffsets.forEach((lx) => {
      const lug = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.09), et.hazardYellow);
      lug.position.set(lx, innerH + rt + 0.13, cz);
      car.add(lug);
    });

    const lampFrame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.42), et.steelDark);
    lampFrame.position.set(0, innerH - 0.02, cz);
    const lampPanel = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.02, 0.32), et.carLampMat);
    lampPanel.position.set(0, innerH - 0.04, cz);
    const cabPoint = new THREE.PointLight(0xffcf70, 2.0, 6.2, 1.8);
    cabPoint.position.set(0, innerH - 0.22, cz + 0.10);
    car.add(lampFrame, lampPanel, cabPoint);

    const pillarGeo = new THREE.BoxGeometry(0.06, innerH, 0.06);
    [
      [-cw * 0.5 + 0.03, backZ + 0.03],
      [ cw * 0.5 - 0.03, backZ + 0.03],
      [-cw * 0.5 + 0.03, frontZ - 0.03],
      [ cw * 0.5 - 0.03, frontZ - 0.03],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(pillarGeo, et.steelDark);
      p.position.set(px, innerH * 0.5, pz);
      car.add(p);
    });

    // Side sliding cab doors aligned to Z = carCenterZGame
    const carDoors = [];
    const carDoorRearLen = (carCenterZGame - ROOM_SPEC.doorWidth * 0.5) - backZ;
    const carDoorFrontLen = frontZ - (carCenterZGame + ROOM_SPEC.doorWidth * 0.5);
    const carLeafW = ROOM_SPEC.doorWidth * 0.5;
    const carLeafT = 0.046;
    [-1, 1].forEach((side) => {
      const sx = side * (cw * 0.5 - 0.03);
      const rPanel = new THREE.Mesh(new THREE.BoxGeometry(0.05, innerH, carDoorRearLen), et.carInterior);
      rPanel.position.set(sx, innerH * 0.5, backZ + carDoorRearLen * 0.5);
      const fPanel = new THREE.Mesh(new THREE.BoxGeometry(0.05, innerH, carDoorFrontLen), et.carInterior);
      fPanel.position.set(sx, innerH * 0.5, frontZ - carDoorFrontLen * 0.5);
      car.add(rPanel, fPanel);

      const makeCarLeaf = (isRear) => {
        const lg = new THREE.Group();
        const lm = new THREE.Mesh(new THREE.BoxGeometry(carLeafT, innerH - 0.04, carLeafW - 0.01), et.carDoorLeaf);
        const st = new THREE.Mesh(new THREE.BoxGeometry(carLeafT + 0.006, innerH - 0.24, 0.04), et.hazardYellow);
        st.position.z = isRear ? (carLeafW * 0.5 - 0.05) : -(carLeafW * 0.5 - 0.05);
        lg.add(lm, st);
        return lg;
      };
      const lr = makeCarLeaf(true);
      const lf = makeCarLeaf(false);
      lr.position.set(sx, innerH * 0.5, carCenterZGame - carLeafW * 0.5);
      lf.position.set(sx, innerH * 0.5, carCenterZGame + carLeafW * 0.5);
      car.add(lr, lf);
      carDoors.push({ leafRear: lr, leafFront: lf, leafW: carLeafW, centerZ: carCenterZGame });
    });

    [-1, 1].forEach((s) => {
      const shoeTop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), et.hazardYellow);
      shoeTop.position.set(s * (cw * 0.5 + 0.08), innerH + 0.05, cz);
      const shoeBot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), et.hazardYellow);
      shoeBot.position.set(s * (cw * 0.5 + 0.08), 0.05, cz);
      car.add(shoeTop, shoeBot);
    });
    sg.add(car);

    // ==================== COUNTERWEIGHT & HOIST CABLES ====================
    const cwGroup = new THREE.Group();
    const cww = SHAFT.cwW;
    const cwh = SHAFT.cwH;
    const cwd = SHAFT.cwD;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(cww + 0.08, 0.07, cwd + 0.04), et.hazardYellow);
    topBar.position.y = cwh * 0.5 + 0.035;
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(cww + 0.08, 0.07, cwd + 0.04), et.hazardYellow);
    botBar.position.y = -cwh * 0.5 - 0.035;
    const lBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, cwh + 0.14, cwd + 0.03), et.hazardYellow);
    lBar.position.x = -cww * 0.5 - 0.02;
    const rBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, cwh + 0.14, cwd + 0.03), et.hazardYellow);
    rBar.position.x = cww * 0.5 + 0.02;
    cwGroup.add(topBar, botBar, lBar, rBar);
    const blockH = (cwh - 0.08) / 8;
    const cwBlockGeo = boxG(cww - 0.02, blockH - 0.015, cwd);
    for (let i = 0; i < 8; i++) {
      const blk = new THREE.Mesh(
        cwBlockGeo,
        i % 2 === 0 ? et.castIron : et.steelDark
      );
      blk.position.y = -cwh * 0.5 + 0.04 + (i + 0.5) * blockH;
      cwGroup.add(blk);
    }
    const shackle = new THREE.Mesh(boxG(0.24, 0.10, 0.08), et.steelBright);
    shackle.position.y = cwh * 0.5 + 0.12;
    cwGroup.add(shackle);
    cwGroup.position.set(0, 0.9, cwZGame);
    sg.add(cwGroup);

    const cables = [];
    const cableGeo = cylG(0.012, 0.012, 1.0, 6);
    const cwCableGeo = cylG(0.011, 0.011, 1.0, 6);
    lugOffsets.forEach((lx) => {
      const cable = new THREE.Mesh(cableGeo, et.cableMat);
      sg.add(cable);
      cables.push({ mesh: cable, x: lx, z: carCenterZGame, isCW: false });
    });
    [-0.18, 0.18].forEach((cx) => {
      const cwCable = new THREE.Mesh(cwCableGeo, et.cableMat);
      sg.add(cwCable);
      cables.push({ mesh: cwCable, x: cx, z: cwZGame, isCW: true });
    });

    elev3d.elevRig = {
      cab: car,
      carDoors,
      shaftDoors,
      sheavePivot,
      deflectorPivot,
      cables,
      cw: cwGroup,
      cwH: cwh,
      floorLEDs,
      roofY,
      sheaveWorldY: roofY + 0.72,
      deflectorWorldY: roofY + 0.56,
      carRoofAnchorRelY: innerH + rt + 0.13,
      drawCarDisplay: et.drawCarDisplay,
      shaftCol: col,
      shaftX,
      minRow,
      maxRow,
    };
    return sg;
  }

  function getSurfaceTextures3D() {
    if (elev3d.surfTex) return elev3d.surfTex;
    // Asphalt road texture with tire tracks, gravel shoulders & crisp yellow dashed lane line
    const rc = document.createElement('canvas');
    rc.width = 512; rc.height = 128;
    const rctx = rc.getContext('2d');
    const ag = rctx.createLinearGradient(0, 0, 0, 128);
    ag.addColorStop(0.00, '#6e5b42'); // far desert shoulder
    ag.addColorStop(0.16, '#4f4638');
    ag.addColorStop(0.24, '#363432'); // asphalt edge
    ag.addColorStop(0.50, '#44413c'); // road center
    ag.addColorStop(0.78, '#33312e');
    ag.addColorStop(0.86, '#4c4335');
    ag.addColorStop(1.00, '#5a4b36'); // near concrete/dirt shoulder
    rctx.fillStyle = ag; rctx.fillRect(0, 0, 512, 128);
    // Subtle asphalt aggregate grain
    for (let i = 0; i < 650; i++) {
      const gx = (i * 73) % 512, gy = 26 + ((i * 37) % 74);
      rctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)';
      rctx.fillRect(gx, gy, 2, 1.5);
    }
    // Faint worn edge lines
    rctx.fillStyle = 'rgba(226,232,240,0.28)';
    rctx.fillRect(0, 29, 512, 2.5);
    rctx.fillRect(0, 96, 512, 2.5);
    // Crisp yellow dashed highway centerline
    rctx.fillStyle = '#eab308';
    for (let x = 14; x < 512; x += 64) {
      rctx.fillRect(x, 61, 34, 5.5);
    }
    const roadTex = makeCanvasTex(THREE, 512, 128, (rctx) => {
      const ag = rctx.createLinearGradient(0, 0, 0, 128);
      ag.addColorStop(0.00, '#6e5b42'); // far desert shoulder
      ag.addColorStop(0.16, '#4f4638');
      ag.addColorStop(0.24, '#363432'); // asphalt edge
      ag.addColorStop(0.50, '#44413c'); // road center
      ag.addColorStop(0.78, '#33312e');
      ag.addColorStop(0.86, '#4c4335');
      ag.addColorStop(1.00, '#5a4b36'); // near forecourt shoulder
      rctx.fillStyle = ag; rctx.fillRect(0, 0, 512, 128);
      for (let i = 0; i < 650; i++) {
        const gx = (i * 73) % 512, gy = 26 + ((i * 37) % 74);
        rctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)';
        rctx.fillRect(gx, gy, 2, 1.5);
      }
      rctx.fillStyle = 'rgba(226,232,240,0.30)';
      rctx.fillRect(0, 29, 512, 2.5);
      rctx.fillRect(0, 96, 512, 2.5);
      rctx.fillStyle = '#eab308';
      for (let x = 14; x < 512; x += 64) {
        rctx.fillRect(x, 61, 34, 5.5);
      }
    }, { repeatX: 20, repeatY: 1 });
    roadTex.anisotropy = 4;

    // Brushed reinforced concrete forecourt apron texture (expansion joints + subtle weathering)
    const plazaTex = makeCanvasTex(THREE, 256, 256, (pctx, w, h) => {
      pctx.fillStyle = '#474a4d';
      pctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) {
        const x = (i * 61) % w, y = (i * 97) % h;
        pctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
        pctx.fillRect(x, y, 2, 2);
      }
      pctx.strokeStyle = 'rgba(15,23,42,0.45)';
      pctx.lineWidth = 2;
      for (let xy = 0; xy <= w; xy += 64) {
        pctx.beginPath(); pctx.moveTo(xy, 0); pctx.lineTo(xy, h); pctx.stroke();
        pctx.beginPath(); pctx.moveTo(0, xy); pctx.lineTo(w, xy); pctx.stroke();
      }
    }, { repeatX: 6, repeatY: 2 });

    // Loading bay yellow/black caution border + stenciled pad
    const loadPadTex = makeCanvasTex(THREE, 256, 128, (lctx, w, h) => {
      lctx.fillStyle = '#3c4045';
      lctx.fillRect(0, 0, w, h);
      lctx.strokeStyle = '#eab308';
      lctx.lineWidth = 6;
      lctx.strokeRect(5, 5, w - 10, h - 10);
      lctx.fillStyle = '#18181b';
      for (let x = -20; x < w + 20; x += 28) {
        lctx.fillRect(x, 2, 12, 7);
        lctx.fillRect(x, h - 9, 12, 7);
      }
      lctx.fillStyle = 'rgba(250,204,21,0.72)';
      lctx.font = 'bold 20px sans-serif';
      lctx.textAlign = 'center';
      lctx.textBaseline = 'middle';
      lctx.fillText('CARGO BAY', w * 0.5, h * 0.5);
    });

    // Vehicle parking pad texture (two marked stalls P1 / P2 + arrow markings)
    const parkPadTex = makeCanvasTex(THREE, 256, 128, (kctx, w, h) => {
      kctx.fillStyle = '#34373b';
      kctx.fillRect(0, 0, w, h);
      kctx.strokeStyle = 'rgba(226,232,240,0.75)';
      kctx.lineWidth = 4;
      kctx.strokeRect(8, 10, w - 16, h - 20);
      kctx.beginPath();
      kctx.moveTo(w * 0.5, 10);
      kctx.lineTo(w * 0.5, h - 10);
      kctx.stroke();
      kctx.fillStyle = 'rgba(250,204,21,0.82)';
      kctx.font = 'bold 22px sans-serif';
      kctx.textAlign = 'center';
      kctx.textBaseline = 'middle';
      kctx.fillText('P1', w * 0.25, h * 0.52);
      kctx.fillText('P2', w * 0.75, h * 0.52);
    });

    // 3D VAULT-TEC billboard canvas texture
    const boardTex = makeCanvasTex(THREE, 256, 96, (bctx) => {
      bctx.fillStyle = '#14261c'; bctx.fillRect(0, 0, 256, 96);
      bctx.strokeStyle = '#facc15'; bctx.lineWidth = 6; bctx.strokeRect(5, 5, 246, 86);
      bctx.fillStyle = '#facc15'; bctx.font = 'bold 34px sans-serif'; bctx.textAlign = 'center'; bctx.textBaseline = 'middle';
      bctx.fillText('VAULT-TEC', 128, 42);
      bctx.fillStyle = '#94a3b8'; bctx.font = 'bold 14px sans-serif';
      bctx.fillText('SECTOR 42 · WELCOME HOME', 128, 72);
    });

    const streetLampMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.12,
      roughness: 0.25,
      metalness: 0.1,
    });
    const lampPoolCanvas = document.createElement('canvas');
    lampPoolCanvas.width = 64;
    lampPoolCanvas.height = 64;
    const lctx = lampPoolCanvas.getContext('2d');
    if (lctx) {
      const lg = lctx.createRadialGradient(32, 32, 2, 32, 32, 31);
      lg.addColorStop(0, 'rgba(253, 210, 120, 0.9)');
      lg.addColorStop(0.5, 'rgba(245, 158, 11, 0.35)');
      lg.addColorStop(1, 'rgba(245, 158, 11, 0)');
      lctx.fillStyle = lg;
      lctx.fillRect(0, 0, 64, 64);
    }
    const lampPoolTex = new THREE.CanvasTexture(lampPoolCanvas);
    const lampPoolMat = new THREE.MeshBasicMaterial({
      map: lampPoolTex,
      transparent: true,
      opacity: 0.05,
      depthWrite: false,
    });
    const boardMat = new THREE.MeshStandardMaterial({
      map: boardTex,
      emissiveMap: boardTex,
      emissive: 0xffe4a0,
      emissiveIntensity: 0.05,
      roughness: 0.45,
      metalness: 0.2,
    });

    const groundClipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const undergroundOccMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    elev3d.surfTex = {
      roadMat: new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.78, metalness: 0.08 }),
      plazaMat: new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.86, metalness: 0.06 }),
      loadPadMat: new THREE.MeshStandardMaterial({ map: loadPadTex, roughness: 0.82, metalness: 0.08 }),
      parkPadMat: new THREE.MeshStandardMaterial({ map: parkPadTex, roughness: 0.80, metalness: 0.08 }),
      barrierMat: new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.88, metalness: 0.08 }),
      sandbagMat: new THREE.MeshStandardMaterial({ color: 0x8b7355, roughness: 0.94, metalness: 0.02 }),
      crateMat: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.58, metalness: 0.35 }),
      palletMat: new THREE.MeshStandardMaterial({ color: 0x7c5836, roughness: 0.86, metalness: 0.05 }),
      sandMat: new THREE.MeshStandardMaterial({ color: 0x6b563a, roughness: 0.95, metalness: 0.02 }),
      mesaNearMat: new THREE.MeshStandardMaterial({ color: 0x4f3f2b, roughness: 0.92, metalness: 0.02, clippingPlanes: [groundClipPlane] }),
      mesaMidMat: new THREE.MeshStandardMaterial({ color: 0x45392a, roughness: 0.94, metalness: 0.02, clippingPlanes: [groundClipPlane] }),
      mesaFarMat: new THREE.MeshStandardMaterial({ color: 0x363b38, roughness: 0.96, metalness: 0.02, clippingPlanes: [groundClipPlane] }),
      boardMat,
      postMat: new THREE.MeshStandardMaterial({ color: 0x2c2926, roughness: 0.65, metalness: 0.5 }),
      rockMat: new THREE.MeshStandardMaterial({ color: 0x564734, roughness: 0.94, metalness: 0.03, clippingPlanes: [groundClipPlane] }),
      streetLampMat,
      lampPoolMat,
      undergroundOccMat,
    };
    elev3d.groundClipPlane = groundClipPlane;
    elev3d.surfaceLights = {
      streetLampMat,
      lampPoolMat,
      billboardMat: boardMat,
    };
    return elev3d.surfTex;
  }

  function buildSurfaceWorld3D() {
    const st = getSurfaceTextures3D();
    const am = getSharedAdapterMats(THREE, elev3d);
    const g = new THREE.Group();
    const zFront = elev3d.UNIT_D * 0.5;
    const SL = SURFACE_LAYOUT;

    // 1. Shifted 3D asphalt highway positioned inward (-Z) cleanly behind the Vault Door & forecourt zone
    const road = new THREE.Mesh(new THREE.PlaneGeometry(360, SL.highwayDepth), st.roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.01, SL.highwayCenterZ);
    road.receiveShadow = true;
    g.add(road);

    // 1b. Open reinforced-concrete forecourt plaza (大门前空地): wraps beside/behind Vault Door without intersecting row-0 interiors
    const addPlazaRect = (xMin, xMax, zMin, zMax, y = 0.008) => {
      const w = xMax - xMin;
      const d = zMax - zMin;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), st.plazaMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set((xMin + xMax) * 0.5, y, (zMin + zMax) * 0.5);
      m.receiveShadow = true;
      g.add(m);
    };
    // Open wide forecourt yard to the right of the 3-cell Vault Door (cols 4..9)
    addPlazaRect(SL.plazaRightMinX, SL.plazaRightMaxX, SL.plazaMinZ, SL.plazaMaxZ);
    // Rear service apron connecting behind the Vault Door & Elevator toward the shifted highway
    addPlazaRect(SL.plazaRearMinX, SL.plazaRearMaxX, SL.plazaMinZ, SL.plazaRearMaxZ);
    // Left flank shoulder alongside the col-0 Elevator
    addPlazaRect(SL.plazaLeftMinX, SL.plazaLeftMaxX, SL.plazaMinZ, SL.plazaMaxZ);

    // 1c. Forecourt Zone 1 — 防御区 (Defense Perimeter flanking Vault Door approach)
    const defGrp = new THREE.Group();
    const defZ = SL.defenseZone;
    const curbGeo = new THREE.BoxGeometry(defZ.xMax - defZ.xMin, 0.04, 0.14);
    const curbFront = new THREE.Mesh(curbGeo, am.hazardMat);
    curbFront.position.set(defZ.centerX, 0.02, defZ.zMax - 0.15);
    defGrp.add(curbFront);
    const buildJerseyBarrier = (bx, bz, rotY = 0) => {
      const jb = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.24, 0.44), st.barrierMat);
      base.position.y = 0.12;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.46, 0.26), st.barrierMat);
      upper.position.y = 0.46;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.53, 0.08, 0.28), am.hazardMat);
      stripe.position.y = 0.56;
      jb.add(base, upper, stripe);
      jb.position.set(bx, 0.01, bz);
      jb.rotation.y = rotY;
      return jb;
    };
    defGrp.add(buildJerseyBarrier(-3.10, -0.35, 0.18));
    defGrp.add(buildJerseyBarrier(-1.10, -0.55, 0));
    defGrp.add(buildJerseyBarrier(0.95, -0.35, -0.18));
    // Sandbag revetment + security beacon post
    const sbGeo = new THREE.BoxGeometry(0.46, 0.14, 0.24);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4; i++) {
        const sb = new THREE.Mesh(sbGeo, st.sandbagMat);
        sb.position.set(-2.35 + i * 0.48 + (row % 2) * 0.12, 0.07 + row * 0.13, -1.75);
        defGrp.add(sb);
      }
    }
    const sentryPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.35, 8), st.postMat);
    sentryPost.position.set(-3.75, 1.18, -2.15);
    const sentryHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.22), st.crateMat);
    sentryHead.position.set(-3.65, 2.32, -2.10);
    const sentryLens = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.05), st.streetLampMat);
    sentryLens.position.set(-3.65, 2.30, -1.98);
    // Compact security checkpoint awning / turret pedestal
    const boothBase = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 0.95), st.barrierMat);
    boothBase.position.set(-0.85, 0.53, -3.20);
    const boothPostL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.05, 0.09), st.postMat);
    boothPostL.position.set(-1.32, 1.03, -3.60);
    const boothPostR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.05, 0.09), st.postMat);
    boothPostR.position.set(-0.38, 1.03, -3.60);
    const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.12, 1.35), am.hazardMat);
    boothRoof.position.set(-0.85, 2.08, -3.15);
    defGrp.add(sentryPost, sentryHead, sentryLens, boothBase, boothPostL, boothPostR, boothRoof);
    g.add(defGrp);

    // 1d. Forecourt Zone 2 — 物资装卸区 (Supply Loading Bay)
    const loadGrp = new THREE.Group();
    const loadZ = SL.loadingZone;
    const loadPad = new THREE.Mesh(new THREE.PlaneGeometry(loadZ.xMax - loadZ.xMin, loadZ.zMax - loadZ.zMin), st.loadPadMat);
    loadPad.rotation.x = -Math.PI / 2;
    loadPad.position.set(loadZ.centerX, 0.015, loadZ.centerZ);
    loadGrp.add(loadPad);
    // Steel cargo gantry frame straddling the loading bay
    const legGeo = new THREE.BoxGeometry(0.14, 2.45, 0.14);
    const gantryL = new THREE.Mesh(legGeo, am.hazardMat);
    gantryL.position.set(loadZ.centerX - 2.2, 1.225, -3.45);
    const gantryR = new THREE.Mesh(legGeo, am.hazardMat);
    gantryR.position.set(loadZ.centerX + 2.2, 1.225, -3.45);
    const gantryBeam = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.18, 0.22), st.postMat);
    gantryBeam.position.set(loadZ.centerX, 2.45, -3.45);
    loadGrp.add(gantryL, gantryR, gantryBeam);
    // Cargo pallets & Vault-Tec supply crates
    const addSupplyStack = (sx, sz, hUnits = 2) => {
      const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.10, 0.95), st.palletMat);
      pallet.position.set(sx, 0.06, sz);
      loadGrp.add(pallet);
      for (let k = 0; k < hUnits; k++) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.76 - k * 0.12, 0.48, 0.66 - k * 0.08), k % 2 === 0 ? st.crateMat : am.hazardMat);
        crate.position.set(sx + (k % 2 ? 0.06 : -0.04), 0.35 + k * 0.48, sz);
        loadGrp.add(crate);
      }
    };
    addSupplyStack(loadZ.centerX - 2.55, -2.55, 2);
    addSupplyStack(loadZ.centerX + 2.55, -2.55, 2);
    g.add(loadGrp);

    // 1e. Forecourt Zone 3 — 车辆停靠区 (Vehicle Parking Bay + Carport Canopy + Highway Connector Driveway)
    const parkGrp = new THREE.Group();
    const parkZ = SL.vehicleZone;
    const parkPad = new THREE.Mesh(new THREE.PlaneGeometry(parkZ.xMax - parkZ.xMin, parkZ.zMax - parkZ.zMin), st.parkPadMat);
    parkPad.rotation.x = -Math.PI / 2;
    parkPad.position.set(parkZ.centerX, 0.015, parkZ.centerZ);
    parkGrp.add(parkPad);
    // Asphalt connector apron tying vehicle bays straight onto the shifted highway
    const driveApron = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 1.4), st.barrierMat);
    driveApron.rotation.x = -Math.PI / 2;
    driveApron.position.set(parkZ.centerX, 0.014, SL.plazaMinZ + 0.3);
    parkGrp.add(driveApron);
    // Cantilevered steel carport canopy + parking beacon sign along rear edge of P1/P2 bays
    [-2.4, 2.4].forEach(dx => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.15, 0.14), st.postMat);
      col.position.set(parkZ.centerX + dx, 1.075, -3.55);
      parkGrp.add(col);
    });
    const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.10, 2.45), st.crateMat);
    canopyRoof.position.set(parkZ.centerX, 2.18, -2.65);
    canopyRoof.rotation.x = 0.06;
    const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(6.64, 0.07, 0.08), am.hazardMat);
    canopyTrim.position.set(parkZ.centerX, 2.10, -1.45);
    const pSignPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.85, 6), st.postMat);
    pSignPost.position.set(parkZ.xMin + 0.45, 0.925, -0.55);
    const pSignBoard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.06), am.hazardMat);
    pSignBoard.position.set(parkZ.xMin + 0.45, 1.72, -0.55);
    parkGrp.add(canopyRoof, canopyTrim, pSignPost, pSignBoard);
    // Concrete wheel-stop bumpers at front of each parking stall
    const stopGeo = new THREE.BoxGeometry(1.85, 0.14, 0.20);
    [parkZ.centerX - 2.65, parkZ.centerX + 2.65].forEach(wx => {
      const stop = new THREE.Mesh(stopGeo, am.hazardMat);
      stop.position.set(wx, 0.08, -0.45);
      parkGrp.add(stop);
    });
    g.add(parkGrp);

    // 1e-bis. Dynamic animated forecourt rigs (kept unbaked on elev3d.forecourtRigGroup)
    const dynGrp = new THREE.Group();
    // (a) Animated overhead hoist trolley + cable + hanging cargo crate
    const hoistRig = new THREE.Group();
    hoistRig.position.set(loadZ.centerX, 2.28, -3.45);
    const hoistTrolley = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.34), am.hazardMat);
    const hoistCable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6), st.postMat);
    hoistCable.position.y = -0.52;
    const hoistCrate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.56), st.crateMat);
    hoistCrate.position.y = -1.16;
    hoistRig.add(hoistTrolley, hoistCable, hoistCrate);
    dynGrp.add(hoistRig);

    // (b) Loading bay signal beacon (green when docked / amber when in transit)
    const loadBeaconMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 1.4, roughness: 0.25, metalness: 0.2,
    });
    const loadBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.32), loadBeaconMat);
    loadBeacon.position.set(loadZ.centerX + 2.2, 2.62, -3.45);
    dynGrp.add(loadBeacon);

    // (c) Armored Caravan Supply Truck pulling into/out of Loading Bay
    const caravanTruck = new THREE.Group();
    const truckBodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.65, metalness: 0.35 });
    const truckCanvasMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.85, metalness: 0.05 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9, metalness: 0.1 });
    const headlightMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.6 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.38, 1.65), truckBodyMat);
    chassis.position.y = 0.52;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.15, 1.56), truckBodyMat);
    cab.position.set(-1.18, 1.24, 0);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 1.32), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.35, roughness: 0.2 }));
    windshield.position.set(-1.86, 1.42, 0);
    const cargoBed = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.32, 1.60), truckCanvasMat);
    cargoBed.position.set(0.68, 1.32, 0);
    const cargoStripe = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.14, 1.64), am.hazardMat);
    cargoStripe.position.set(0.68, 0.88, 0);
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.24), headlightMat);
    hlL.position.set(-2.02, 0.62, -0.52);
    const hlR = hlL.clone();
    hlR.position.z = 0.52;
    const wGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12);
    wGeo.rotateX(Math.PI / 2);
    [[-1.35, -0.78], [-1.35, 0.78], [0.95, -0.78], [0.95, 0.78], [1.62, -0.78], [1.62, 0.78]].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wGeo, wheelMat);
      w.position.set(wx, 0.36, wz);
      caravanTruck.add(w);
    });
    caravanTruck.add(chassis, cab, windshield, cargoBed, cargoStripe, hlL, hlR);
    caravanTruck.position.set(loadZ.centerX, 0.02, -1.65);
    dynGrp.add(caravanTruck);

    // (d) Parked Wasteland Off-Road Rover inside Vehicle Bay (upgrade-tier roof rack & armor)
    const parkedRover = new THREE.Group();
    const roverBodyMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.55, metalness: 0.35 });
    const roverTrimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.4 });
    const rChassis = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.42, 1.48), roverTrimMat);
    rChassis.position.y = 0.48;
    const rBody = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.52, 1.42), roverBodyMat);
    rBody.position.y = 0.90;
    const rCab = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.56, 1.28), roverBodyMat);
    rCab.position.set(-0.18, 1.38, 0);
    const rGlass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.32, 1.18), new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.25, roughness: 0.15 }));
    rGlass.position.set(-0.18, 1.40, 0);
    const rWGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.26, 10);
    rWGeo.rotateX(Math.PI / 2);
    [[-0.90, -0.72], [-0.90, 0.72], [0.90, -0.72], [0.90, 0.72]].forEach(([wx, wz]) => {
      const rw = new THREE.Mesh(rWGeo, wheelMat);
      rw.position.set(wx, 0.32, wz);
      parkedRover.add(rw);
    });
    const roverRack = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.18, 1.12), am.hazardMat);
    roverRack.position.set(-0.18, 1.76, 0);
    const roverArmor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 1.46), roverTrimMat);
    roverArmor.position.set(-1.38, 0.68, 0);
    const roverLightbar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.96), headlightMat);
    roverLightbar.position.set(-0.74, 1.78, 0);
    parkedRover.add(rChassis, rBody, rCab, rGlass, roverRack, roverArmor, roverLightbar);
    parkedRover.position.set(parkZ.centerX - 1.35, 0.02, -2.15);
    parkedRover.rotation.y = Math.PI * 0.5;
    dynGrp.add(parkedRover);

    // (e) Defense Perimeter Alert Beacon (green standby, pulsing red on door incident)
    const defBeaconMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.2, roughness: 0.25, metalness: 0.2,
    });
    const defBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.24, 10), defBeaconMat);
    defBeacon.position.set(-0.85, 2.24, -3.15);
    dynGrp.add(defBeacon);

    elev3d.forecourtRigGroup = dynGrp;
    elev3d.forecourtRig = {
      hoistRig,
      hoistCable,
      hoistCrate,
      loadBeaconMat,
      caravanTruck,
      dockedTruckX: loadZ.centerX,
      dockedTruckZ: -1.65,
      transitTruckX: loadZ.centerX + 26,
      transitTruckZ: SL.highwayCenterZ + 0.8,
      parkedRover,
      roverRack,
      roverArmor,
      roverLightbar,
      defBeaconMat,
      truckProg: 1,
    };

    // 1f. Highway near-edge steel guardrail separating the forecourt from the shifted highway (with driveway gap at parking bay)
    const railPostGeo = new THREE.BoxGeometry(0.07, 0.56, 0.07);
    const addGuardrailSegment = (x1, x2) => {
      const len = x2 - x1;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.05), st.barrierMat);
      beam.position.set((x1 + x2) * 0.5, 0.42, SL.highwayMaxZ + 0.08);
      g.add(beam);
      for (let rx = x1 + 0.5; rx <= x2 - 0.5; rx += 3.2) {
        const rp = new THREE.Mesh(railPostGeo, st.postMat);
        rp.position.set(rx, 0.28, SL.highwayMaxZ + 0.08);
        g.add(rp);
      }
    };
    addGuardrailSegment(-34, 12.8);
    addGuardrailSegment(20.0, 34);

    // 2. Vast sandy desert ground extending deep behind the shifted highway
    const sandDepth = 30;
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(420, sandDepth), st.sandMat);
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(0, -0.02, SL.highwayMinZ - sandDepth * 0.5);
    g.add(sand);
    // Sandy outer apron on far left/right sides of the forecourt
    const outerSandL = new THREE.Mesh(new THREE.PlaneGeometry(180, 7.2), st.sandMat);
    outerSandL.rotation.x = -Math.PI / 2;
    outerSandL.position.set(SL.plazaLeftMinX - 90, -0.02, (SL.plazaMinZ + SL.plazaMaxZ) * 0.5);
    const outerSandR = new THREE.Mesh(new THREE.PlaneGeometry(180, 7.2), st.sandMat);
    outerSandR.rotation.x = -Math.PI / 2;
    outerSandR.position.set(SL.plazaRightMaxX + 90, -0.02, (SL.plazaMinZ + SL.plazaMaxZ) * 0.5);
    g.add(outerSandL, outerSandR);

    // 3. Real 3D VAULT-TEC billboard standing across the shifted highway
    const bbX = SL.billboardX;
    const bbZ = SL.billboardZ;
    const postGeo = new THREE.BoxGeometry(0.24, 3.8, 0.24);
    const p1 = new THREE.Mesh(postGeo, st.postMat); p1.position.set(bbX - 1.6, 1.9, bbZ);
    const p2 = new THREE.Mesh(postGeo, st.postMat); p2.position.set(bbX + 1.6, 1.9, bbZ);
    const board = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.05, 0.22), st.boardMat);
    board.position.set(bbX, 3.25, bbZ + 0.12);
    g.add(p1, p2, board);

    // 4. Roadside 3D utility poles + night-reactive sodium streetlights along far edge of shifted highway
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6);
    const armGeo = new THREE.BoxGeometry(1.1, 0.08, 0.08);
    const lampArmGeo = new THREE.BoxGeometry(0.08, 0.08, 0.9);
    const lampBulbGeo = new THREE.BoxGeometry(0.32, 0.08, 0.2);
    const lampPoolGeo = new THREE.PlaneGeometry(3.4, 3.4);
    [-68, -56, -44, -32, -20, -8, 4, 16, 28, 40, 52, 64].forEach((px, idx) => {
      const pole = new THREE.Mesh(poleGeo, st.postMat);
      pole.position.set(px, 1.8, SL.poleZ);
      const arm = new THREE.Mesh(armGeo, st.postMat);
      arm.position.set(px, 3.35, SL.poleZ);
      g.add(pole, arm);

      if (idx % 2 === 0) {
        const lampArm = new THREE.Mesh(lampArmGeo, st.postMat);
        lampArm.position.set(px, 3.18, SL.poleZ + 0.45);
        const bulb = new THREE.Mesh(lampBulbGeo, st.streetLampMat);
        bulb.position.set(px, 3.12, SL.lampBulbZ);
        const pool = new THREE.Mesh(lampPoolGeo, st.lampPoolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(px, 0.02, SL.lampPoolZ);
        g.add(lampArm, bulb, pool);
      }
    });

    // 4a. Weathered wasteland perimeter wire fence & desert boulders behind the shifted highway
    const fencePostGeo = new THREE.CylinderGeometry(0.035, 0.04, 1.05, 5);
    const fenceRailGeo = new THREE.BoxGeometry(11.6, 0.035, 0.035);
    [-50, -38, -26, 2, 14, 26, 38].forEach(fx => {
      const fp = new THREE.Mesh(fencePostGeo, st.postMat);
      fp.position.set(fx, 0.52, SL.fenceZ);
      const railTop = new THREE.Mesh(fenceRailGeo, st.postMat);
      railTop.position.set(fx + 5.8, 0.88, SL.fenceZ);
      const railMid = new THREE.Mesh(fenceRailGeo, st.postMat);
      railMid.position.set(fx + 5.8, 0.52, SL.fenceZ);
      g.add(fp, railTop, railMid);
    });
    const rockGeo = new THREE.DodecahedronGeometry(0.55, 0);
    [[-34, -13.2, 1.1], [-18, -14.8, 0.8], [-2, -13.8, 1.3], [14, -15.2, 0.9], [30, -13.6, 1.2], [44, -14.5, 0.85]].forEach(([rx, rz, rs], ri) => {
      const rock = new THREE.Mesh(rockGeo, st.rockMat);
      rock.position.set(rx, rs * 0.25, rz);
      rock.scale.set(rs * 1.35, rs * 0.65, rs);
      rock.rotation.y = ri * 1.1;
      g.add(rock);
    });

    // 4b. Foreground shoulder bollards positioned cleanly clear of Elevator (col 0), Vault Door (cols 1..3), and Forecourt Plaza (cols 4..9)
    const bollardGeo = new THREE.CylinderGeometry(0.06, 0.075, 0.72, 6);
    const capGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.08, 6);
    const capMat = elev3d.mats?.amber || st.postMat;
    SL.bollardXPositions.forEach(bx => {
      const post = new THREE.Mesh(bollardGeo, st.postMat);
      post.position.set(bx, 0.36, zFront - 0.35);
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(bx, 0.68, zFront - 0.35);
      g.add(post, cap);
    });

    // 5. Real organic undulating 3D mountain ridges pushed behind the shifted highway
    function makeMountainRidge3D(width, depth, segsX, segsZ, zPos, mat, seed, minH, maxH, sharp) {
      const geo = new THREE.PlaneGeometry(width, depth, segsX, segsZ);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const zn = (z + depth * 0.5) / depth;
        const env = Math.sin(zn * Math.PI);
        const n1 = Math.sin(x * 0.055 + seed) * 0.5 + 0.5;
        const n2 = Math.sin(x * 0.135 + seed * 2.1 + z * 0.08) * 0.5 + 0.5;
        const n3 = Math.sin(x * 0.27 + seed * 3.7 - z * 0.14) * 0.5 + 0.5;
        const n4 = Math.abs(Math.sin(x * 0.028 + seed * 0.7));
        let hNorm = n1 * 0.46 + n2 * 0.30 + n3 * 0.14 + n4 * 0.10;
        if (sharp) hNorm = Math.pow(hNorm, 1.38);
        const h = (minH + hNorm * (maxH - minH)) * Math.pow(env, 0.72);
        pos.setY(i, Math.max(0, h));
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, 0, zPos);
      mesh.receiveShadow = true;
      return mesh;
    }

    g.add(makeMountainRidge3D(260, 12, 96, 6, -19.5, st.mesaNearMat, 1.2, 0.4, 3.8, false));
    g.add(makeMountainRidge3D(280, 14, 104, 6, -27.5, st.mesaMidMat, 4.7, 0.9, 6.2, true));
    g.add(makeMountainRidge3D(320, 16, 104, 6, -36.5, st.mesaFarMat, 8.9, 1.4, 8.4, true));

    // Depth-only underground curtain behind vault rooms (in front of distant hills)
    const undergroundCurtain = new THREE.Mesh(new THREE.PlaneGeometry(460, 140), st.undergroundOccMat);
    undergroundCurtain.position.set(0, -70.0, -3.8);
    undergroundCurtain.renderOrder = -10;
    undergroundCurtain.matrixAutoUpdate = false;
    undergroundCurtain.updateMatrix();
    g.add(undergroundCurtain);

    return g;
  }

  function makeProceduralDweller3D(d) {
    const outfit = getOutfit(d.outfit || 'vault');
    const style = typeof getCharacterStyle === 'function' ? getCharacterStyle() : 'chibi';
    const showOutlines = typeof getShowOutlines === 'function' ? getShowOutlines() : true;
    return buildStylizedDweller3D(THREE, d, {
      style,
      outfit,
      showOutlines,
      weaponId: d.weapon || 'fist',
    });
  }

  let customContactShadowTex = null;
  let customContactShadowGeo = null;
  let customContactShadowMat = null;

  function ensureCustomContactShadow() {
    if (!customContactShadowTex) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const g = c.getContext('2d');
      if (g) {
        const grad = g.createRadialGradient(64, 64, 8, 64, 64, 62);
        grad.addColorStop(0, 'rgba(0,0,0,0.48)');
        grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
      }
      customContactShadowTex = new THREE.CanvasTexture(c);
      customContactShadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
      customContactShadowMat = new THREE.MeshBasicMaterial({
        map: customContactShadowTex,
        transparent: true,
        depthWrite: false,
      });
    }
    const shadow = new THREE.Mesh(customContactShadowGeo, customContactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.015, 0);
    shadow.renderOrder = 2;
    shadow.userData = { isContactShadow: true, isSharedGLBAsset: true };
    return shadow;
  }

  function convertToUnlitAnimeMaterial(orig, isSkinned) {
    if (!orig) return orig;
    if (Array.isArray(orig)) {
      return orig.map(m => convertToUnlitAnimeMaterial(m, isSkinned));
    }
    const hasMap = Boolean(orig.map);
    if (hasMap && typeof THREE.sRGBEncoding !== 'undefined') {
      orig.map.encoding = THREE.sRGBEncoding;
      orig.map.needsUpdate = true;
    }
    const baseColor = hasMap
      ? new THREE.Color(0xe6ecf0)
      : (orig.color && typeof orig.color.clone === 'function'
          ? orig.color.clone().multiplyScalar(0.92)
          : new THREE.Color(0xe6ecf0));
    const mat = new THREE.MeshBasicMaterial({
      color: baseColor,
      map: hasMap ? orig.map : null,
      transparent: Boolean(orig.transparent),
      opacity: typeof orig.opacity === 'number' ? orig.opacity : 1,
      alphaTest: typeof orig.alphaTest === 'number' ? orig.alphaTest : 0,
      depthWrite: typeof orig.depthWrite === 'boolean' ? orig.depthWrite : !orig.transparent,
      side: typeof orig.side !== 'undefined' ? orig.side : THREE.FrontSide,
      skinning: Boolean(isSkinned || orig.skinning),
      morphTargets: Boolean(orig.morphTargets),
    });
    if (orig.name) mat.name = orig.name;
    mat.userData = { isSharedGLBAsset: true };
    return mat;
  }

  function shouldAddAnimeOutline(node) {
    if (!node || !node.isMesh || !node.geometry) return false;
    const name = String(node.name || '');
    if (/(eye|iris|pupil|brow|lash|mouth|glass|halo|alpha|fx|effect|shadow|glow|outline)/i.test(name)) {
      return false;
    }
    const pos = node.geometry.attributes && node.geometry.attributes.position;
    if (!pos || pos.count === 0 || pos.count > 40000) return false;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    for (const m of mats) {
      if (!m) continue;
      if (m.transparent || (typeof m.alphaTest === 'number' && m.alphaTest > 0.05)) return false;
    }
    return true;
  }

  function makeCustomOutlineMesh(node, outlineMat, outlineSkinMat, modelScale) {
    const isSkinned = Boolean(node.isSkinnedMesh && node.skeleton);
    const mat = isSkinned ? outlineSkinMat : outlineMat;
    let outMesh;
    if (isSkinned) {
      const geo = node.geometry.clone();
      const pos = geo.attributes.position;
      const norm = geo.attributes.normal;
      if (pos && norm) {
        const thick = 0.007 / Math.max(0.0001, modelScale || 1);
        // Expand along vertex normals so animated skinned limbs stay seamlessly outlined
        for (let i = 0; i < pos.count; i++) {
          pos.setXYZ(
            i,
            pos.getX(i) + norm.getX(i) * thick,
            pos.getY(i) + norm.getY(i) * thick,
            pos.getZ(i) + norm.getZ(i) * thick
          );
        }
        pos.needsUpdate = true;
      }
      outMesh = new THREE.SkinnedMesh(geo, mat);
      outMesh.bind(node.skeleton, node.bindMatrix);
      outMesh.frustumCulled = false;
    } else {
      outMesh = new THREE.Mesh(node.geometry, mat);
      outMesh.scale.setScalar(1.015);
    }
    outMesh.name = `${node.name || 'mesh'}_outline`;
    outMesh.castShadow = false;
    outMesh.receiveShadow = false;
    outMesh.renderOrder = 0;
    outMesh.userData = { isOutlineHull: true, isSharedGLBAsset: true };
    return outMesh;
  }

  function makeCustomGLBDweller3D(template) {
    const g = new THREE.Group();
    const clone = template.userData.hasSkinned
      ? SkeletonUtils.clone(template)
      : template.clone(true);
    let customMixer = null;
    if (template.userData.hasSkinned) {
      clone.traverse(n => {
        if (n.isSkinnedMesh) n.frustumCulled = false;
      });
      if (template.userData.idleClip) {
        customMixer = new THREE.AnimationMixer(clone);
        customMixer.clipAction(template.userData.idleClip).play();
        customMixer.update(0.05);
      }
    }
    g.add(clone);
    g.add(ensureCustomContactShadow());
    g.userData = {
      isCustomGLB: true,
      baseScale: template.userData.baseScale || 1,
      customMixer,
      customClone: clone,
    };
    return g;
  }

  function loadCustomGLBFromFile(file) {
    if (!file) return;
    if (typeof THREE === 'undefined' || typeof THREE.GLTFLoader === 'undefined') {
      toast('GLTFLoader 尚未加载，请检查网络', 'danger');
      return;
    }
    toast(`正在解析 3D 模型：${file.name}…`);
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const loader = new THREE.GLTFLoader();
        loader.parse(ev.target.result, '', gltf => {
          const model = gltf.scene;
          const hasSkinned = (() => {
            let found = false;
            model.traverse(n => { if (n.isSkinnedMesh) found = true; });
            return found;
          })();
          let idleClip = null;
          if (hasSkinned && gltf.animations && gltf.animations.length > 0) {
            idleClip = gltf.animations.find(c => /idle/i.test(c.name || '')) || gltf.animations[0];
            if (idleClip) {
              const tm = new THREE.AnimationMixer(model);
              tm.clipAction(idleClip).play();
              tm.update(0.05);
              tm.stopAllAction();
              tm.uncacheRoot(model);
            }
          }
          model.updateMatrixWorld(true);
          let box = new THREE.Box3();
          if (hasSkinned) {
            const v = new THREE.Vector3();
            const s = new THREE.Vector3();
            const w4 = new THREE.Vector4();
            const idx4 = new THREE.Vector4();
            const bMat = new THREE.Matrix4();
            const sk = new THREE.Vector3();
            model.traverse(n => {
              if (!n.isMesh || !n.visible) return;
              const nm = String(n.name || '');
              if (/^(Mouth_|.*_outline)/i.test(nm) || /weapon|calculator/i.test(nm)) return;
              const pos = n.geometry && n.geometry.attributes && n.geometry.attributes.position;
              if (!pos) return;
              if (n.isSkinnedMesh && n.skeleton && n.geometry.attributes.skinIndex && n.geometry.attributes.skinWeight) {
                n.skeleton.update();
                const si = n.geometry.attributes.skinIndex;
                const sw = n.geometry.attributes.skinWeight;
                const bones = n.skeleton.bones;
                const invs = n.skeleton.boneInverses;
                const step = Math.max(1, Math.floor(pos.count / 1500));
                for (let i = 0; i < pos.count; i += step) {
                  v.fromBufferAttribute(pos, i).applyMatrix4(n.bindMatrix);
                  idx4.fromBufferAttribute(si, i);
                  w4.fromBufferAttribute(sw, i);
                  sk.set(0, 0, 0);
                  for (let k = 0; k < 4; k++) {
                    const wt = w4.getComponent(k);
                    if (wt <= 0.0001) continue;
                    const bi = Math.round(idx4.getComponent(k));
                    const b = bones[bi];
                    if (!b) continue;
                    bMat.multiplyMatrices(b.matrixWorld, invs[bi]);
                    s.copy(v).applyMatrix4(bMat).multiplyScalar(wt);
                    sk.add(s);
                  }
                  sk.applyMatrix4(n.bindMatrixInverse);
                  box.expandByPoint(sk);
                }
              } else {
                n.geometry.computeBoundingBox();
                if (n.geometry.boundingBox) {
                  box.union(n.geometry.boundingBox.clone().applyMatrix4(n.matrixWorld));
                }
              }
            });
          }
          if (box.isEmpty()) box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3(); box.getSize(size);
          const center = new THREE.Vector3(); box.getCenter(center);
          // Auto-normalize ANY GLB (cm or m) to exact 1.60m Vault adult height, feet at y = 0!
          const targetH = 1.60;
          const sc = targetH / Math.max(0.001, size.y);
          model.scale.setScalar(sc);
          model.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);
          model.userData.baseScale = sc;
          model.userData.hasSkinned = hasSkinned;
          model.userData.idleClip = idleClip;

          // Hide stacked duplicate Mouth_* expression overlays (keep Mouth_401 or first mouth)
          const mouthMeshes = [];
          model.traverse(node => {
            if (node.isMesh && typeof node.name === 'string' && /^Mouth_/i.test(node.name)) {
              mouthMeshes.push(node);
            }
          });
          if (mouthMeshes.length > 1) {
            const keepMouth = mouthMeshes.find(m => m.name === 'Mouth_401') || mouthMeshes[0];
            for (const mm of mouthMeshes) {
              if (mm !== keepMouth) mm.visible = false;
            }
          }

          const outlineTargets = [];
          model.traverse(node => {
            if (!node.isMesh) return;
            node.castShadow = false;
            node.receiveShadow = false;
            node.material = convertToUnlitAnimeMaterial(node.material, Boolean(node.isSkinnedMesh));
            if (node.isSkinnedMesh) node.frustumCulled = false;
            if (node.visible && shouldAddAnimeOutline(node)) outlineTargets.push(node);
          });

          const showOutlines = typeof getShowOutlines === 'function' ? getShowOutlines() : true;
          if (showOutlines && outlineTargets.length > 0) {
            const outlineMat = new THREE.MeshBasicMaterial({
              color: 0x1b2028,
              side: THREE.BackSide,
              transparent: true,
              opacity: 0.72,
            });
            const outlineSkinMat = new THREE.MeshBasicMaterial({
              color: 0x1b2028,
              side: THREE.BackSide,
              transparent: true,
              opacity: 0.72,
              skinning: true,
            });
            outlineMat.userData = { isSharedGLBAsset: true };
            outlineSkinMat.userData = { isSharedGLBAsset: true };
            for (const target of outlineTargets) {
              if (!target.parent) continue;
              const outMesh = makeCustomOutlineMesh(target, outlineMat, outlineSkinMat, sc);
              outMesh.position.copy(target.position);
              outMesh.quaternion.copy(target.quaternion);
              if (!target.isSkinnedMesh) {
                outMesh.scale.copy(target.scale).multiplyScalar(1.015);
              } else {
                outMesh.scale.copy(target.scale);
              }
              target.parent.add(outMesh);
            }
          }

          elev3d.customGLBTemplate = model;
          elev3d.customGLBName = file.name.replace(/\.glb$|\.gltf$/i, '');
          // Clear cached meshes so hero dweller (Ellen or first resident) swaps instantly!
          for (const [, entry] of elev3d.dwellerMeshes) {
            if (elev3d.dwellersGroup) elev3d.dwellersGroup.remove(entry.obj);
          }
          elev3d.dwellerMeshes.clear();
          toast(`✅ 已载入 3D 角色模型：${elev3d.customGLBName}`, 'ok');
          if (typeof onRefreshModalButtons === 'function') onRefreshModalButtons();
        }, err => {
          toast('GLB 解析失败：' + (err && err.message ? err.message : '格式不支持'), 'danger');
        });
      } catch (err) {
        toast('加载 GLB 出错：' + err.message, 'danger');
      }
    };
    reader.readAsArrayBuffer(file);
  }

  function triggerGLBFilePicker() {
    let inp = document.getElementById('glbFileInput');
    if (!inp) {
      inp = document.createElement('input');
      inp.id = 'glbFileInput';
      inp.type = 'file';
      inp.accept = '.glb,.gltf';
      inp.style.display = 'none';
      inp.onchange = e => {
        if (e.target.files && e.target.files[0]) loadCustomGLBFromFile(e.target.files[0]);
        e.target.value = '';
      };
      document.body.appendChild(inp);
    }
    inp.click();
  }

  const _roomMap = new Map();
  const _activeDwellerIds = new Set();
  const _activeMonsterIds = new Set();

  function syncVault3DMonsters(rooms, dg, nowT, visBounds, scaleX, cullInline) {
    if (!elev3d.monsterMeshes) elev3d.monsterMeshes = new Map();
    const mm = elev3d.monsterMeshes;
    const activeIds = _activeMonsterIds;
    activeIds.clear();
    const zombieGlbReady = glbChars.isZombieReady();

    for (const r of rooms) {
      if (!r || !r.incident || r.incident.type === 'fire') continue;
      const variant = r.incident.zombieVariant || (r.incident.elite ? 'alpha' : (r.incident.type === 'roach' ? 'runner' : 'walker'));
      const count = variant === 'alpha' ? 2 : (variant === 'runner' ? 2 : (variant === 'brute' ? 1 : Math.min(2, r.width || 1)));
      const roomCx = (r.col + (r.width || 1) * 0.5 - COLS * 0.5) * elev3d.UNIT_W;
      const halfW = Math.max(0.45, (r.width || 1) * elev3d.UNIT_W * 0.5 - 0.65);
      const yFloor = roomCellBounds3D(r.row).yBot + 0.12;
      const wxWorld = roomCx * scaleX;
      const isVisible = !cullInline || (
        wxWorld + halfW + 2 >= visBounds.minX &&
        wxWorld - halfW - 2 <= visBounds.maxX &&
        yFloor + 3.5 >= visBounds.minY &&
        yFloor - 1.5 <= visBounds.maxY
      );

      for (let i = 0; i < count; i++) {
        const key = `${r.id}:${i}`;
        activeIds.add(key);
        let mEntry = mm.get(key);
        if (!mEntry || mEntry.variant !== variant || (zombieGlbReady && !mEntry.actor.fromGlb)) {
          if (mEntry) {
            dg.remove(mEntry.actor.root);
            mEntry.actor.dispose();
          }
          const actor = glbChars.spawnZombieActor({ variant });
          dg.add(actor.root);
          mEntry = { actor, variant };
          mm.set(key, mEntry);
        }
        mEntry.actor.root.visible = isVisible;
        if (!isVisible) continue;

        const phase = r.id * 1.9 + i * 2.4;
        const patrolFreq = variant === 'runner' ? 1.95 : (variant === 'brute' ? 0.85 : (variant === 'alpha' ? 1.3 : 1.15));
        const offsetX = Math.sin(nowT * patrolFreq + phase) * Math.min(halfW, 1.35);
        const velX = Math.cos(nowT * patrolFreq + phase);
        const zLane = count > 1 ? (i === 0 ? 0.36 : -0.34) : 0.25;
        mEntry.actor.root.position.set(roomCx + offsetX, yFloor, zLane);
        mEntry.actor.root.rotation.y = velX >= 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
        glbChars.updateZombieAnimation(mEntry.actor, nowT, phase);
      }
    }

    for (const [key, mEntry] of mm) {
      if (!activeIds.has(key)) {
        dg.remove(mEntry.actor.root);
        mEntry.actor.dispose();
        mm.delete(key);
      }
    }
  }

  function syncVault3DDwellers(visBounds = null) {
    if (!elev3d.dwellersGroup) return;
    const dg = elev3d.dwellersGroup;
    const activeIds = _activeDwellerIds;
    activeIds.clear();

    const rooms = state.rooms || [];
    _roomMap.clear();
    for (let i = 0; i < rooms.length; i++) _roomMap.set(rooms[i].id, rooms[i]);

    const dwellers = state.dwellers || [];
    let heroId = -1;
    for (let i = 0; i < dwellers.length; i++) {
      const dd = dwellers[i];
      if (dd.status !== 'vault') continue;
      if (dd.uniqueLook === 'ellen' || dd.name === '艾莲') {
        heroId = dd.id;
        break;
      }
      if (heroId === -1) heroId = dd.id;
    }

    const fpsActive = typeof isFpsOpen === 'function' ? isFpsOpen() : false;
    const activeStyle = typeof getCharacterStyle === 'function' ? getCharacterStyle() : 'chibi';
    const nowT = typeof getGlobalT === 'function' ? getGlobalT() : 0;
    const animDt = Math.min(0.08, Math.max(0.001, lastAnimT > 0 ? (nowT - lastAnimT) : 0.016));
    lastAnimT = nowT;
    const scaleX = elev3d._roomsScaleX || 1;
    const cullInline = Boolean(visBounds && !fpsActive);

    for (const d of dwellers) {
      if (d.status !== 'vault' || !d.x) continue;
      const isEllen = (d.uniqueLook === 'ellen' || d.name === '艾莲');
      const isDarkSeele = (d.uniqueLook === 'dark_seele' || d.name === '黑希儿');
      const isSeele = !isDarkSeele && (d.uniqueLook === 'seele' || d.name === '希儿');
      const isYuuka = (d.uniqueLook === 'yuuka' || d.name === '优香');
      // In cross-section view, Spine/2D overlays render Seele, Dark Seele & Ellen;
      // Yuuka renders natively as a live animated 3D GLB model in BOTH views!
      if (!fpsActive && (isSeele || isDarkSeele)) continue;
      if (!fpsActive && isEllen && !(elev3d.customGLBTemplate && d.id === heroId)) continue;
      activeIds.add(d.id);
      const wantCustom = !!(elev3d.customGLBTemplate && d.id === heroId);
      const wantYuuka = !wantCustom && isYuuka && glbChars.isYuukaReady();
      const outfitKey = d.outfit || 'vault';
      const weaponKey = d.weapon || 'fist';
      const formKey = String(d.seeleForm || '');
      let entry = elev3d.dwellerMeshes.get(d.id);
      if (
        !entry ||
        entry.wantCustom !== wantCustom ||
        entry.wantYuuka !== wantYuuka ||
        (!wantCustom && !wantYuuka && (entry.outfitKey !== outfitKey || entry.weaponKey !== weaponKey || entry.styleKey !== activeStyle || entry.formKey !== formKey))
      ) {
        if (entry) {
          dg.remove(entry.obj);
          if (entry.glbActor) entry.glbActor.dispose();
          else if (entry.obj.userData && entry.obj.userData.customMixer) {
            entry.obj.userData.customMixer.stopAllAction();
            entry.obj.userData.customMixer.uncacheRoot(entry.obj.userData.customClone);
          } else if (!entry.wantCustom) disposeObject3D(entry.obj);
        }
        let glbActor = null;
        let wander = null;
        let obj;
        if (wantCustom) {
          obj = makeCustomGLBDweller3D(elev3d.customGLBTemplate);
        } else if (wantYuuka) {
          glbActor = glbChars.spawnYuukaActor();
          wander = createRoomWanderState3D(d.roomId ?? null);
          obj = glbActor ? glbActor.root : makeProceduralDweller3D(d);
        } else {
          obj = makeProceduralDweller3D(d);
        }
        dg.add(obj);
        entry = { obj, glbActor, wander, wantCustom, wantYuuka, outfitKey, weaponKey, styleKey: activeStyle, formKey, lastScale: NaN };
        elev3d.dwellerMeshes.set(d.id, entry);
      }
      const rm = _roomMap.get(d.roomId) || null;
      const isTraveling = Boolean(d.travelState || d.roaming);
      const cellX = (d.x - layout.x0) / Math.max(1, layout.cellW);
      const wx = (cellX - COLS * 0.5) * elev3d.UNIT_W;
      const rmRowFloat = typeof d.worldRow === 'number' ? d.worldRow : (rm ? rm.row : (d.row || 0));
      const yFloorExact = (typeof d.worldRow === 'number')
        ? (roomCellBounds3D(Math.max(0, Math.min(8, rmRowFloat))).yBot + 0.12)
        : (rm ? (roomCellBounds3D(rm.row).yBot + 0.12) : (-(d.row || 0) * elev3d.UNIT_H - elev3d.UNIT_H * 0.5 + 0.12));
      const hs = getDwellerHeightScale(d);
      const _hsEff = hs;
      if (entry.lastScale !== _hsEff) {
        entry.lastScale = _hsEff;
        entry.obj.scale.set(_hsEff, _hsEff, _hsEff);
      }

      const checkWx = (entry.glbActor && entry.wander && entry.wander.initialized && !isTraveling) ? entry.wander.x : wx;
      const wxWorld = checkWx * scaleX;
      const isVisible = !cullInline || (
        wxWorld >= visBounds.minX - 4.0 &&
        wxWorld <= visBounds.maxX + 4.0 &&
        yFloorExact >= visBounds.minY - 3.5 &&
        yFloorExact <= visBounds.maxY + 3.5
      );
      if (entry.obj.visible !== isVisible) entry.obj.visible = isVisible;

      if (entry.glbActor && entry.wander && rm && !isTraveling) {
        if (!isVisible) continue;
        // True 3D floor-plane wandering inside the room's clear walkable area (both X and Z)
        const roomCx = (rm.col + (rm.width || 1) * 0.5 - COLS * 0.5) * elev3d.UNIT_W;
        const halfW = Math.max(0.55, (rm.width || 1) * elev3d.UNIT_W * 0.5 - 0.68);
        const zFrontMax = elev3d.UNIT_D * 0.5 - 0.34;
        const zBackMin = rm.type === 'radio' ? -0.78 : (rm.type === 'diner' || rm.type === 'quarters' ? -0.95 : -0.82);
        const action = stepRoomWander3D(
          entry.wander,
          rm.id,
          { minX: roomCx - halfW, maxX: roomCx + halfW, minZ: zBackMin, maxZ: zFrontMax },
          animDt,
          { downed: Boolean(d.downed), incident: Boolean(rm.incident) }
        );
        entry.obj.position.set(entry.wander.x, yFloorExact, entry.wander.z);
        entry.obj.rotation.z = 0;
        entry.obj.rotation.y = entry.wander.yaw;
        d.wx = entry.wander.x;
        d.wz = entry.wander.z;
        // Keep 2D screen badge / speech bubble / click hit-test synced to live 3D position
        if (layout && layout.cellW > 0) {
          d.x = layout.x0 + (entry.wander.x / elev3d.UNIT_W + COLS * 0.5) * layout.cellW;
          d.targetX = layout.x0 + (entry.wander.targetX / elev3d.UNIT_W + COLS * 0.5) * layout.cellW;
          d.dir = Math.sin(entry.wander.yaw) >= 0 ? 1 : -1;
        }
        glbChars.updateActorAnimation(entry.glbActor, action, animDt);
        continue;
      }

      const floorPad = (wantCustom || wantYuuka) ? 0.12 : 0.116;
      const yFloor = typeof d.worldRow === 'number'
        ? (roomCellBounds3D(Math.max(0, Math.min(8, rmRowFloat))).yBot + floorPad)
        : (rm ? (roomCellBounds3D(rm.row).yBot + floorPad) : (-(d.row || 0) * elev3d.UNIT_H - elev3d.UNIT_H * 0.5 + floorPad));
      const inElevWait = Boolean(d.travelState && d.travelState.phase === 'inElev');
      const isMovingNow = !d.downed && !d.sleeping && !inElevWait && (
        typeof d.isMoving === 'boolean'
          ? d.isMoving
          : Math.abs((d.targetX || d.x) - d.x) > 1.5
      );
      entry._bobBlend = (entry._bobBlend || 0) + ((isMovingNow ? 1 : 0) - (entry._bobBlend || 0)) * Math.min(1, animDt * 12);
      const bobAmp = wantCustom ? 0.025 : 0.029;
      const bob = (!isVisible || d.downed || inElevWait || wantYuuka || entry._bobBlend < 0.005)
        ? 0
        : Math.abs(Math.sin(d.walkPhase || 0)) * bobAmp * entry._bobBlend;
      // Split residents into two distinct depth lanes; traveling / roaming residents align to DOOR_CENTER_Z_GAME
      const isBackLane = !wantCustom && !wantYuuka && ((d.id || 0) % 2 === 1);
      const laneOffset = (((d.id || 0) >> 1) % 3 - 1) * 0.12;
      const targetWz = isTraveling
        ? DOOR_CENTER_Z_GAME
        : (wantCustom ? 0.74 : (wantYuuka ? 0.62 : (isBackLane ? (-0.62 + laneOffset) : (0.62 + laneOffset))));
      const prevWz = typeof d.wz === 'number' ? d.wz : targetWz;
      const wz = isVisible ? (prevWz + (targetWz - prevWz) * Math.min(1, animDt * 7.0)) : targetWz;
      d.wx = wx;
      d.wz = wz;
      if (entry.wander && isTraveling) {
        entry.wander.initialized = false;
        entry.wander.x = wx;
        entry.wander.z = wz;
      }
      entry.obj.position.set(wx, yFloor + bob + ((d.downed && !wantYuuka) ? 0.11 : 0), wz);

      // Skip skeletal / limb / yaw updates when culled off-screen in inline view
      if (!isVisible) continue;

      const targetRoll = (d.downed && !wantYuuka) ? Math.PI * 0.48 : 0;
      entry.obj.rotation.z += (targetRoll - entry.obj.rotation.z) * 0.22;
      const targetYaw = d.downed
        ? entry.obj.rotation.y
        : (isMovingNow
            ? ((d.dir && d.dir < 0)
                ? (wantCustom ? -Math.PI * 0.35 : -Math.PI * 0.42)
                : (d.dir && d.dir > 0)
                  ? (wantCustom ? Math.PI * 0.35 : Math.PI * 0.42)
                  : 0)
            : 0);
      const yawDiff = Math.atan2(
        Math.sin(targetYaw - entry.obj.rotation.y),
        Math.cos(targetYaw - entry.obj.rotation.y)
      );
      const nextYaw = entry.obj.rotation.y + yawDiff * Math.min(1, animDt * 7.5);
      entry.obj.rotation.y = Math.atan2(Math.sin(nextYaw), Math.cos(nextYaw));

      if (entry.glbActor) {
        const action = d.downed
          ? 'downed'
          : (inElevWait ? 'idle' : (rm && rm.incident ? 'attack' : (isMovingNow ? 'walk' : 'idle')));
        glbChars.updateActorAnimation(entry.glbActor, action, animDt);
      } else if (wantCustom && entry.obj.userData && entry.obj.userData.customMixer) {
        entry.obj.userData.customMixer.update(animDt);
      } else if (!wantCustom && entry.obj.userData.legLPivot) {
        const targetSwing = d.downed ? 0 : (isMovingNow ? Math.sin(d.walkPhase || 0) * 0.52 : 0);
        entry._swingVal = (entry._swingVal || 0) + (targetSwing - (entry._swingVal || 0)) * Math.min(1, animDt * 14);
        const swing = Math.abs(entry._swingVal) < 0.004 && !isMovingNow ? 0 : entry._swingVal;
        entry.obj.userData.legLPivot.rotation.x = swing;
        entry.obj.userData.legRPivot.rotation.x = -swing;
        entry.obj.userData.armLPivot.rotation.x = -swing * 0.7;
        entry.obj.userData.armRPivot.rotation.x = swing * 0.7;
        if (entry.obj.userData.headGroup && !d.downed) {
          entry.obj.userData.headGroup.rotation.z = Math.sin(nowT * 1.4 + d.id * 1.7) * 0.025;
        }
      }
    }
    // Clean up departed dwellers
    for (const [id, entry] of elev3d.dwellerMeshes) {
      if (!activeIds.has(id)) {
        dg.remove(entry.obj);
        if (entry.glbActor) entry.glbActor.dispose();
        else if (entry.obj.userData && entry.obj.userData.customMixer) {
          entry.obj.userData.customMixer.stopAllAction();
          entry.obj.userData.customMixer.uncacheRoot(entry.obj.userData.customClone);
        } else if (!entry.wantCustom) disposeObject3D(entry.obj);
        elev3d.dwellerMeshes.delete(id);
      }
    }
    syncVault3DMonsters(rooms, dg, nowT, visBounds, scaleX, cullInline);
  }

  return {
    buildElevatorShaftGroup3D,
    buildSurfaceWorld3D,
    makeProceduralDweller3D,
    makeCustomGLBDweller3D,
    loadCustomGLBFromFile,
    triggerGLBFilePicker,
    syncVault3DDwellers,
    loadYuukaGLB: () => glbChars.loadYuuka(),
    isYuukaGLBReady: () => glbChars.isYuukaReady(),
    loadZombieGLB: () => glbChars.loadZombie(),
    isZombieGLBReady: () => glbChars.isZombieReady(),
    createYuukaPortraitClone: () => glbChars.createPortraitClone(),
  };
}
