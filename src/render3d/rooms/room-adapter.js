// Shared coordinate adapter, sRGB calibration, and airlock sliding-door wall builder
// Aligns all 1/2/3-cell room models (clearH=2.80m, depth=4.00m, doorCenterZ=2.45m) to Vault 42's 8-column grid.

export const ROOM_SPEC = {
  cellW: 4.00,
  clearH: 2.80,
  totalH: 3.00,
  slabThick: 0.20,
  depth: 4.00,
  wallThick: 0.25,
  doorCenterZ: 2.45,
  doorWidth: 1.10, // Z = 1.90m .. 3.00m from inner back wall
  doorHeight: 2.15, // Lintel Y = 2.15m .. 2.80m
  doorRearEnd: 1.90,
  doorFrontStart: 3.00,
  doorThickness: 0.06,
  doorOpenRatio: 0.85,
};

export function srgbTex(THREE, tex) {
  if (!tex) return tex;
  if (typeof THREE.sRGBEncoding !== 'undefined') {
    tex.encoding = THREE.sRGBEncoding;
  }
  tex.needsUpdate = true;
  return tex;
}

export function makeCanvasTex(THREE, w, h, drawFn, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx && typeof drawFn === 'function') drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  if (srgb) srgbTex(THREE, tex);
  return tex;
}

// Calibrates preview emissive intensity down for THREE.sRGBEncoding + THREE.NoToneMapping
export function calEmissive(val = 0.7, maxCap = 0.78) {
  return Math.min(maxCap, Math.max(0.05, val * 0.68));
}

export function getSharedGeo(elev3d, key, factory) {
  if (!elev3d._sharedGeos) elev3d._sharedGeos = new Map();
  let geo = elev3d._sharedGeos.get(key);
  if (!geo) {
    geo = factory();
    elev3d._sharedGeos.set(key, geo);
  }
  return geo;
}

export function getSharedBoxGeo(THREE, elev3d, w, h, d) {
  const nw = Number.isFinite(w) ? w : 1;
  const nh = Number.isFinite(h) ? h : 1;
  const nd = Number.isFinite(d) ? d : 1;
  return getSharedGeo(
    elev3d,
    `box:${nw.toFixed(4)}:${nh.toFixed(4)}:${nd.toFixed(4)}`,
    () => new THREE.BoxGeometry(nw, nh, nd),
  );
}

export function getSharedPlaneGeo(THREE, elev3d, w, h) {
  const nw = Number.isFinite(w) ? w : 1;
  const nh = Number.isFinite(h) ? h : 1;
  return getSharedGeo(
    elev3d,
    `plane:${nw.toFixed(4)}:${nh.toFixed(4)}`,
    () => new THREE.PlaneGeometry(nw, nh),
  );
}

export function getSharedCylGeo(THREE, elev3d, rt, rb, h, seg = 12) {
  const nrt = Number.isFinite(rt) ? rt : 1;
  const nrb = Number.isFinite(rb) ? rb : 1;
  const nh = Number.isFinite(h) ? h : 1;
  const nseg = Number.isFinite(seg) ? seg : 12;
  return getSharedGeo(
    elev3d,
    `cyl:${nrt.toFixed(4)}:${nrb.toFixed(4)}:${nh.toFixed(4)}:${nseg}`,
    () => new THREE.CylinderGeometry(nrt, nrb, nh, nseg),
  );
}

export function getSharedAdapterMats(THREE, elev3d) {
  if (elev3d.adapterTex) return elev3d.adapterTex;

  const hazardTex = makeCanvasTex(THREE, 256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#14171c';
    for (let x = -h; x < w + h; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 16, 0);
      ctx.lineTo(x + 16 + h, h);
      ctx.lineTo(x + h, h);
      ctx.closePath();
      ctx.fill();
    }
  }, { repeatX: 3, repeatY: 1 });

  const cutHatchTex = makeCanvasTex(THREE, 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#20262e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(148,163,184,0.18)';
    ctx.lineWidth = 4;
    for (let i = -h; i < w + h; i += 24) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
    }
  }, { repeatX: 4, repeatY: 1 });

  elev3d.adapterTex = {
    darkSteel: new THREE.MeshStandardMaterial({ color: 0x242a32, metalness: 0.68, roughness: 0.44 }),
    midSteel: new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.62, roughness: 0.40 }),
    doorLeaf: new THREE.MeshStandardMaterial({ color: 0x3b4450, metalness: 0.65, roughness: 0.36 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xb8c4d0, metalness: 0.85, roughness: 0.24 }),
    safetyYellow: new THREE.MeshStandardMaterial({ color: 0xd99100, metalness: 0.25, roughness: 0.48 }),
    hazardMat: new THREE.MeshStandardMaterial({
      map: hazardTex,
      roughness: 0.65,
      metalness: 0.12,
    }),
    cutSectionMat: new THREE.MeshStandardMaterial({
      map: cutHatchTex,
      roughness: 0.82,
      metalness: 0.2,
    }),
    doorGlass: new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      roughness: 0.12,
      metalness: 0.1,
    }),
    ledOpen: new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    }),
    ledClosed: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    }),
    ledLocked: new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    }),
  };
  return elev3d.adapterTex;
}

/**
 * Builds a side wall with the standardized 1.10m x 2.15m sliding airlock doorway
 * centered at doorCenterZ = 2.45m from inner back wall.
 * All sliding doors default to CLOSED and register themselves into elev3d._activeDoorHandles
 * so stepElev3DRig can open/close them dynamically based on proximity and actor permissions.
 */
export function buildAirlockSideWall3D(THREE, elev3d, opts) {
  const {
    side = 'left',
    xCenter,
    wallMat,
    wallThick = ROOM_SPEC.wallThick,
    clearH = ROOM_SPEC.clearH,
    depth = ROOM_SPEC.depth,
    zOrigin = 0, // 0 for [0..4.00], -2.00 for [-2.00..+2.00]
    includeDoor = true,
    doorKey = null,
    canOpen = null,
  } = opts;

  const am = getSharedAdapterMats(THREE, elev3d);
  const g = new THREE.Group();
  const isRight = side === 'right';
  const inwardSign = isRight ? -1 : 1;

  const doorRearZ = zOrigin + ROOM_SPEC.doorRearEnd; // 1.90 from back
  const doorFrontZ = zOrigin + ROOM_SPEC.doorFrontStart; // 3.00 from back
  const doorCenterZ = zOrigin + ROOM_SPEC.doorCenterZ; // 2.45 from back
  const rearLen = ROOM_SPEC.doorRearEnd;
  const frontLen = depth - ROOM_SPEC.doorFrontStart;
  const lintelH = clearH - ROOM_SPEC.doorHeight;

  const boxG = (bw, bh, bd) => getSharedBoxGeo(THREE, elev3d, bw, bh, bd);

  // 1. Rear solid wall (back .. 1.90)
  const rearWall = new THREE.Mesh(boxG(wallThick, clearH, rearLen), wallMat);
  rearWall.position.set(xCenter, clearH * 0.5, zOrigin + rearLen * 0.5);
  rearWall.castShadow = true;
  rearWall.receiveShadow = true;
  g.add(rearWall);

  // 2. Front solid wall (3.00 .. 4.00)
  const frontWall = new THREE.Mesh(boxG(wallThick, clearH, frontLen), wallMat);
  frontWall.position.set(xCenter, clearH * 0.5, doorFrontZ + frontLen * 0.5);
  frontWall.castShadow = true;
  frontWall.receiveShadow = true;
  g.add(frontWall);

  // 3. Door lintel above opening (Y = 2.15 .. clearH)
  const lintelWall = new THREE.Mesh(boxG(wallThick, lintelH, ROOM_SPEC.doorWidth), wallMat);
  lintelWall.position.set(xCenter, ROOM_SPEC.doorHeight + lintelH * 0.5, doorCenterZ);
  lintelWall.castShadow = true;
  lintelWall.receiveShadow = true;
  g.add(lintelWall);

  // 4. Heavy steel doorway jambs & header
  const frameDepth = 0.075;
  const frameW = wallThick + 0.024;
  const jambRear = new THREE.Mesh(boxG(frameW, ROOM_SPEC.doorHeight, frameDepth), am.darkSteel);
  jambRear.position.set(xCenter, ROOM_SPEC.doorHeight * 0.5, doorRearZ + frameDepth * 0.5);
  const jambFront = new THREE.Mesh(boxG(frameW, ROOM_SPEC.doorHeight, frameDepth), am.darkSteel);
  jambFront.position.set(xCenter, ROOM_SPEC.doorHeight * 0.5, doorFrontZ - frameDepth * 0.5);
  const headerBeam = new THREE.Mesh(
    boxG(frameW + 0.006, 0.08, ROOM_SPEC.doorWidth),
    am.darkSteel
  );
  headerBeam.position.set(xCenter, ROOM_SPEC.doorHeight - 0.04, doorCenterZ);
  g.add(jambRear, jambFront, headerBeam);

  // Threshold wear plate
  const sill = new THREE.Mesh(boxG(wallThick + 0.03, 0.016, ROOM_SPEC.doorWidth), am.midSteel);
  sill.position.set(xCenter, 0.008, doorCenterZ);
  g.add(sill);

  // Overhead sliding track on interior side + status LED (defaults to closed amber / locked red)
  const railX = xCenter + inwardSign * (wallThick * 0.5 + 0.025);
  const rail = new THREE.Mesh(boxG(0.055, 0.06, ROOM_SPEC.doorWidth + 0.72), am.midSteel);
  rail.position.set(railX, ROOM_SPEC.doorHeight + 0.07, doorCenterZ);
  g.add(rail);

  const initialLedMat = canOpen === false ? am.ledLocked : am.ledClosed;
  const ledBox = new THREE.Mesh(boxG(0.04, 0.05, 0.14), initialLedMat);
  ledBox.position.set(xCenter + inwardSign * (wallThick * 0.5 + 0.022), ROOM_SPEC.doorHeight + 0.17, doorCenterZ);
  g.add(ledBox);

  if (includeDoor) {
    const leafW = (ROOM_SPEC.doorWidth - 0.10) * 0.5;
    const leafH = ROOM_SPEC.doorHeight - 0.08;
    const leafT = 0.042;
    const bodyGeo = boxG(leafT, leafH, leafW);
    const hazGeo = boxG(leafT + 0.006, 0.14, leafW - 0.04);
    const vpFrameGeo = boxG(leafT + 0.008, 0.36, 0.18);
    const vpGlassGeo = boxG(leafT + 0.012, 0.28, 0.12);

    const makeLeaf = (dirSign) => {
      const lg = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, am.doorLeaf);
      body.position.y = leafH * 0.5;
      lg.add(body);
      // Hazard stripe near bottom of door leaf
      const haz = new THREE.Mesh(hazGeo, am.hazardMat);
      haz.position.y = 0.14;
      lg.add(haz);
      // Armored viewport glass
      const vpFrame = new THREE.Mesh(vpFrameGeo, am.darkSteel);
      vpFrame.position.set(0, 1.48, -dirSign * 0.06);
      const vpGlass = new THREE.Mesh(vpGlassGeo, am.doorGlass);
      vpGlass.position.set(0, 1.48, -dirSign * 0.06);
      lg.add(vpFrame, vpGlass);
      return lg;
    };

    const leafRear = makeLeaf(-1);
    const leafFront = makeLeaf(1);
    const leafX = xCenter;
    // Always initialize closed (travel = 0)
    leafRear.position.set(leafX, 0.016, doorCenterZ - leafW * 0.5);
    leafFront.position.set(leafX, 0.016, doorCenterZ + leafW * 0.5);
    g.add(leafRear, leafFront);

    if (Array.isArray(elev3d._activeDoorHandles)) {
      elev3d._activeDoorHandles.push({
        side,
        doorKey,
        canOpen,
        leafRear,
        leafFront,
        leafW,
        centerZ: doorCenterZ,
        ledMesh: ledBox,
      });
    }
  }

  return g;
}

/**
 * Mounts a model built in standard 2.80m clear height / 4.00m depth space
 * into Vault 42's game room local space (centered at X=0, Y=0, Z=0).
 *
 * - originMode = 'corner': model X is [-0.25 .. modelInnerW + 0.25], Z is [-0.25 .. 4.00], Y floor is 0.
 * - originMode = 'center': model X is [-modelOuterW/2 .. +modelOuterW/2], Z is [-2.25 .. +2.00], Y floor is 0.
 */
export function mountRoomModel3D(THREE, targetGroup, modelGroup, opts) {
  const {
    originMode = 'corner',
    modelInnerW = 4.00,
    modelOuterW = 4.50,
    modelClearH = ROOM_SPEC.clearH,
    modelDepth = ROOM_SPEC.depth,
    gameW,
    gameH,
    gameD,
  } = opts;

  const yFloor = -gameH * 0.5 + 0.12;
  const yCeil = gameH * 0.5 - 0.08;
  const wallH = yCeil - yFloor;
  const zFront = gameD * 0.5;

  const scaleX = gameW / Math.max(0.01, modelOuterW);
  const scaleY = wallH / Math.max(0.01, modelClearH);

  const shiftX = originMode === 'center' ? 0 : (-modelInnerW * 0.5);
  const shiftZ = originMode === 'center' ? (-modelDepth * 0.5) : (-modelDepth);

  modelGroup.position.set(shiftX, 0, shiftZ);

  const wrapper = new THREE.Group();
  wrapper.scale.set(scaleX, scaleY, 1.0);
  wrapper.position.set(0, yFloor, zFront);
  wrapper.add(modelGroup);

  targetGroup.add(wrapper);
  return wrapper;
}

export function addStdFloorCeilingSlabs3D(THREE, elev3d, root, opts) {
  const {
    originMode = 'corner',
    innerW = 4.00,
    outerW = 4.50,
    depth = ROOM_SPEC.depth,
    clearH = ROOM_SPEC.clearH,
    wallThick = ROOM_SPEC.wallThick,
    floorMat,
    ceilMat,
  } = opts;

  const am = getSharedAdapterMats(THREE, elev3d);
  const cx = originMode === 'center' ? 0 : innerW * 0.5;
  const cz = originMode === 'center' ? 0 : depth * 0.5;
  const czOuter = originMode === 'center' ? (-wallThick * 0.5) : (depth * 0.5 - wallThick * 0.5);
  const czFront = originMode === 'center' ? (depth * 0.5) : depth;

  const boxG = (bw, bh, bd) => getSharedBoxGeo(THREE, elev3d, bw, bh, bd);

  // Floor sub-slab stays cleanly inside Y = [-0.12 .. 0.00] so stacked rows never clip!
  const floorSub = new THREE.Mesh(boxG(outerW, 0.104, depth + wallThick), am.darkSteel);
  floorSub.position.set(cx, -0.068, czOuter);
  floorSub.receiveShadow = true;
  root.add(floorSub);

  // Finished interior floor surface (top exactly Y = 0.000)
  const floorTop = new THREE.Mesh(boxG(innerW, 0.016, depth), floorMat);
  floorTop.position.set(cx, -0.008, cz);
  floorTop.receiveShadow = true;
  root.add(floorTop);

  // Ceiling slab stays cleanly inside Y = [clearH .. clearH + 0.08]
  const ceilSlab = new THREE.Mesh(boxG(outerW, 0.08, depth + wallThick), ceilMat);
  ceilSlab.position.set(cx, clearH + 0.04, czOuter);
  ceilSlab.castShadow = true;
  ceilSlab.receiveShadow = true;
  root.add(ceilSlab);

  // Front cutaway dark-steel/hatch trim along floor and ceiling front cut edge
  const frontFloorCut = new THREE.Mesh(boxG(outerW, 0.12, 0.04), am.cutSectionMat);
  frontFloorCut.position.set(cx, -0.06, czFront - 0.02);
  const frontCeilCut = new THREE.Mesh(boxG(outerW, 0.08, 0.04), am.cutSectionMat);
  frontCeilCut.position.set(cx, clearH + 0.04, czFront - 0.02);
  root.add(frontFloorCut, frontCeilCut);
}
