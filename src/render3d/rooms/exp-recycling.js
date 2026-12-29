// Auto-ported from uploads/房间1.zip (ShelterRecycling) for Vault 42 Three.js r128 engine
// Adapted with addStdFloorCeilingSlabs3D, buildAirlockSideWall3D, srgbTex, calEmissive, and zero extra PointLights.
import {
  srgbTex,
  calEmissive,
  buildAirlockSideWall3D,
  addStdFloorCeilingSlabs3D,
  mountRoomModel3D,
} from './room-adapter';

export function createRecycling3D(THREE, ctx) {
  const {
    elev3d,
    addRoomUpgradeTrim,
    addIncidentEffects3D,
    hasAdjacentRoom,
  } = ctx;

  function buildRoomRecycling3D(room, w, h, d) {
    const g = new THREE.Group();
    const cells = Math.max(1, Math.min(3, Math.round(room.width || 1)));
    const hasAdjLeft = hasAdjacentRoom ? hasAdjacentRoom(room, 'left') : false;
    const hasAdjRight = hasAdjacentRoom ? hasAdjacentRoom(room, 'right') : false;
    const leftDoorKey = `door:${room.row}:${room.col}`;
    const rightDoorKey = `door:${room.row}:${room.col + cells}`;
    const _roomMode = (room.mode === 'jam' ? 'jam' : room.mode === 'disassemble' ? 'disassemble' : 'auto');
    const _roomLevel = Math.max(1, Math.min(3, Math.round(room.level || 1)));


      // ============================================================
      // 1. 统一建筑、门洞与渲染规范（严格复用定稿母版）
      // ============================================================
      const SPEC = {
        clearH: 2.80,
        slabThick: 0.20,
        totalH: 3.00,
        depth: 4.00,
        wallThick: 0.25,
        doorCenterZ: 2.45,
        doorWidth: 1.10,
        doorHeight: 2.15,
        doorLeafThick: 0.06,
        doorOpenRatio: 0.85,
        backWallGap: 0.05
      };

      const CELL_CONFIGS = [
        { cells: 1, innerW: 4.00, outerW: 4.50, title: '1格 人工分拣回收间', offsetX: -12.60 },
        { cells: 2, innerW: 8.25, outerW: 8.75, title: '2格 粉碎压块车间', offsetX: -3.20 },
        { cells: 3, innerW: 12.75, outerW: 13.25, title: '3格 全自动再生资源工厂', offsetX: 10.60 }
      ];

      const state = {
        viewMode: 'all',
        workMode: 'normal', // 'normal' | 'jam'
        surfaceStyle: 'eco', // 'eco' | 'white'
        showRefHuman: false,
        showRulers: false,
        emissiveIntensity: calEmissive(0.85),
        panelExpanded: true
      };

      const registry = {
        doors: [],
        shredders: [],
        balers: [],
        conveyors: [],
        emissiveMats: [],
        wallMats: [],
        floorMats: [],
        ceilingMats: []
      };

      // ============================================================
      // 3. 程序化纹理与共用材质库
      // ============================================================
      function makeWallTexture() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 512;
        const ctx = c.getContext('2d');
        // 上部工业深灰
        ctx.fillStyle = '#474f52';
        ctx.fillRect(0, 0, 512, 336);
        // 下部环保青绿裙墙
        const grad = ctx.createLinearGradient(0, 336, 0, 512);
        grad.addColorStop(0, '#1f6f64');
        grad.addColorStop(1, '#144c45');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 336, 512, 176);
        // 分色压条
        ctx.fillStyle = '#1e2426';
        ctx.fillRect(0, 326, 512, 14);
        ctx.fillStyle = '#2dd4bf';
        ctx.fillRect(0, 340, 512, 6);
        // 墙板缝
        ctx.strokeStyle = 'rgba(15,23,22,0.32)';
        ctx.lineWidth = 3;
        for (let x = 0; x < 512; x += 128) {
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(0, 168); ctx.lineTo(512, 168); ctx.stroke();
        // 轻微肌理
        for (let i = 0; i < 1400; i++) {
          ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
          ctx.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 3, 2 + Math.random() * 3);
        }
        const tex = new THREE.CanvasTexture(c);
        srgbTex(THREE, tex);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        return tex;
      }

      function makeFloorTexture() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 512;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#363f3e';
        ctx.fillRect(0, 0, 512, 512);
        ctx.strokeStyle = '#232b2a';
        ctx.lineWidth = 4;
        for (let i = 0; i <= 512; i += 128) {
          ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
        }
        for (let i = 0; i < 1200; i++) {
          ctx.fillStyle = Math.random() > 0.5 ? 'rgba(210,250,245,0.025)' : 'rgba(0,0,0,0.06)';
          ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
        }
        const tex = new THREE.CanvasTexture(c);
        srgbTex(THREE, tex);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        return tex;
      }

      function makeHazardTexture() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 64;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#eab308';
        ctx.fillRect(0, 0, 256, 64);
        ctx.fillStyle = '#18181b';
        for (let x = -64; x < 320; x += 32) {
          ctx.beginPath();
          ctx.moveTo(x, 64); ctx.lineTo(x + 16, 64); ctx.lineTo(x + 48, 0); ctx.lineTo(x + 32, 0);
          ctx.closePath(); ctx.fill();
        }
        const tex = new THREE.CanvasTexture(c);
        srgbTex(THREE, tex);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        return tex;
      }

      function drawRecycleTriangle(ctx, cx, cy, r, color) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(3, r * 0.16);
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }

      function makeBinDecalTexture(label, bgHex) {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, 256, 256);
        drawRecycleTriangle(ctx, 128, 108, 52, '#f8fafc');
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 34px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, 128, 212);
        const tex = new THREE.CanvasTexture(c);
        srgbTex(THREE, tex);
        return tex;
      }

      function makeRecyclePanelTexture() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 280;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#111a19';
        ctx.fillRect(0, 0, 512, 280);
        ctx.strokeStyle = '#14b8a6';
        ctx.lineWidth = 8;
        ctx.strokeRect(10, 10, 492, 260);
        ctx.fillStyle = '#0d9488';
        ctx.fillRect(26, 26, 460, 50);
        ctx.fillStyle = '#f0fdfa';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('RECYCLING MONITOR · 分拣率监测', 256, 60);

        drawRecycleTriangle(ctx, 96, 174, 48, '#2dd4bf');

        ctx.textAlign = 'left';
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 30px monospace';
        ctx.fillText('METAL   84%', 178, 146);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('PLASTIC 79%', 178, 198);
        ctx.fillStyle = '#34d399';
        ctx.font = 'bold 20px monospace';
        ctx.fillText('SHREDDER: OK   BALER: OK', 178, 240);
        const tex = new THREE.CanvasTexture(c);
        srgbTex(THREE, tex);
        return tex;
      }

      function makeDashboardTexture() {
        const c = document.createElement('canvas');
        c.width = 768; c.height = 360;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#0f1616';
        ctx.fillRect(0, 0, 768, 360);
        ctx.strokeStyle = '#14b8a6';
        ctx.lineWidth = 8;
        ctx.strokeRect(8, 8, 752, 344);
        ctx.fillStyle = '#134e4a';
        ctx.fillRect(16, 16, 736, 58);
        ctx.fillStyle = '#ccfbf1';
        ctx.font = 'bold 30px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('回收转化率与日处理量看板 · RECYCLE LINE 03', 384, 56);

        const cards = [
          { x: 34, label: '金属再生率', val: '84.2%', unit: '日产 420 kg 钢锭', col: '#facc15' },
          { x: 278, label: '塑料再生率', val: '79.6%', unit: '日产 310 kg 颗粒', col: '#38bdf8' },
          { x: 522, label: '磁选通过量', val: '1,240', unit: 'kg / 24h', col: '#34d399' }
        ];
        cards.forEach((k) => {
          ctx.fillStyle = '#152120';
          ctx.fillRect(k.x, 96, 212, 114);
          ctx.strokeStyle = k.col;
          ctx.lineWidth = 2;
          ctx.strokeRect(k.x, 96, 212, 114);
          ctx.fillStyle = '#94a3b8';
          ctx.font = 'bold 18px sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(k.label, k.x + 14, 126);
          ctx.fillStyle = k.col;
          ctx.font = 'bold 38px monospace';
          ctx.fillText(k.val, k.x + 14, 174);
          ctx.fillStyle = '#64748b';
          ctx.font = '15px sans-serif';
          ctx.fillText(k.unit, k.x + 14, 198);
        });

        ctx.fillStyle = '#131d1c';
        ctx.fillRect(34, 228, 700, 102);
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 16px monospace';
        ctx.fillText('METAL   84%', 56, 262);
        ctx.fillText('PLASTIC 79%', 56, 294);
        ctx.fillText('SORTING 92%', 56, 320);
        ctx.fillStyle = '#facc15'; ctx.fillRect(220, 246, 390, 16);
        ctx.fillStyle = '#38bdf8'; ctx.fillRect(220, 278, 368, 16);
        ctx.fillStyle = '#34d399'; ctx.fillRect(220, 306, 430, 16);

        const tex = new THREE.CanvasTexture(c);
        srgbTex(THREE, tex);
        return tex;
      }

      function makeLabelSprite(text, borderHex = '#2dd4bf', bgHex = 'rgba(13,20,19,0.90)') {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 96;
        const ctx = c.getContext('2d');
        ctx.fillStyle = bgHex;
        ctx.beginPath();
        ctx.roundRect(8, 12, 496, 72, 16);
        ctx.fill();
        ctx.strokeStyle = borderHex;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = '#e6fffa';
        ctx.font = 'bold 30px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 256, 48);
        const tex = new THREE.CanvasTexture(c);
        srgbTex(THREE, tex);
        const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
        const sp = new THREE.Sprite(mat);
        sp.scale.set(2.35, 0.44, 1);
        return sp;
      }

      const wallTex = makeWallTexture();
      const floorTex = makeFloorTexture();
      const hazardTex = makeHazardTexture();
      const recyclePanelTex = makeRecyclePanelTexture();
      const dashboardTex = makeDashboardTexture();

      const M = {
        darkSteel: new THREE.MeshStandardMaterial({ color: 0x333a3d, metalness: 0.72, roughness: 0.42 }),
        midSteel: new THREE.MeshStandardMaterial({ color: 0x626c70, metalness: 0.76, roughness: 0.34 }),
        ingotMetal: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.88, roughness: 0.24 }),
        ecoGreen: new THREE.MeshStandardMaterial({ color: 0x1e7e67, metalness: 0.32, roughness: 0.52 }),
        binBlue: new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.20, roughness: 0.55 }),
        binYellow: new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.20, roughness: 0.55 }),
        binGreen: new THREE.MeshStandardMaterial({ color: 0x16a34a, metalness: 0.20, roughness: 0.55 }),
        balerGrey: new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.55, roughness: 0.48 }),
        plasticBlue: new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.12, roughness: 0.46 }),
        woodPallet: new THREE.MeshStandardMaterial({ color: 0x8b6743, metalness: 0.05, roughness: 0.86 }),
        redStop: new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.25, roughness: 0.35 }),
        beltRubber: new THREE.MeshStandardMaterial({ color: 0x1d2022, metalness: 0.12, roughness: 0.88 }),
        yellowPaint: new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.26, roughness: 0.50 })
      };

      function createRoomMaterials(innerW) {
        const wTex = wallTex.clone(); wTex.needsUpdate = true; wTex.repeat.set(Math.max(1, innerW / 2.2), 1);
        const fTex = floorTex.clone(); fTex.needsUpdate = true; fTex.repeat.set(Math.max(1, innerW / 1.8), 2.2);
        const wallMat = new THREE.MeshStandardMaterial({ map: wTex, color: 0xffffff, roughness: 0.82, metalness: 0.12 });
        const floorMat = new THREE.MeshStandardMaterial({ map: fTex, color: 0xffffff, roughness: 0.78, metalness: 0.20 });
        const ceilMat = new THREE.MeshStandardMaterial({ color: 0x363f42, roughness: 0.88, metalness: 0.12 });
        registry.wallMats.push({ mat: wallMat, map: wTex, ecoColor: 0xffffff });
        registry.floorMats.push({ mat: floorMat, map: fTex, ecoColor: 0xffffff });
        registry.ceilingMats.push({ mat: ceilMat, ecoColor: 0x363f42 });
        return { wallMat, floorMat, ceilMat };
      }

      // ============================================================
      // 4. 标准工业气密滑门外墙（复用 buildSideWallWithDoor，零共面闪烁）
      // ============================================================
      
      // ============================================================
      // 5. 5 大核心模型子构件拆解
      // ============================================================

      // (1) buildShredder() — 双轴废料粉碎机（环保绿机身+梯形漏斗+双排对向旋转锯齿刀辊+急停红钮）
      function buildShredder(scale = 1.0) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.92, 0.78), M.ecoGreen);
        body.position.set(0, 0.46, 0); body.castShadow = true; body.receiveShadow = true;
        // 梯形进料大漏斗
        const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.44, 0.56, 4), M.ecoGreen);
        hopper.rotation.y = Math.PI / 4;
        hopper.position.set(0, 1.20, 0); hopper.castShadow = true;
        const chamber = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.14, 0.52), new THREE.MeshStandardMaterial({ color: 0x111516, roughness: 0.9 }));
        chamber.position.set(0, 0.95, 0);
        // 双轴对向旋转锯齿刀辊
        const shaftA = new THREE.Group(); shaftA.position.set(0, 1.00, -0.11);
        const shaftB = new THREE.Group(); shaftB.position.set(0, 1.00, 0.11);
        [shaftA, shaftB].forEach((sh) => {
          const core = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.76, 12), M.darkSteel);
          core.rotation.z = Math.PI / 2;
          sh.add(core);
          for (let i = -3; i <= 3; i++) {
            const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.18), M.midSteel);
            blade.position.x = i * 0.105;
            blade.rotation.x = i * 0.5;
            sh.add(blade);
          }
        });
        // 出料口
        const chute = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 0.24), M.darkSteel);
        chute.position.set(0, 0.22, 0.46);
        // 急停红钮
        const stopBox = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.06), M.yellowPaint);
        stopBox.position.set(0.46, 0.72, 0.41);
        const stopBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.04, 14), M.redStop);
        stopBtn.rotation.x = Math.PI / 2;
        stopBtn.position.set(0.46, 0.72, 0.45);

        g.add(body, hopper, chamber, shaftA, shaftB, chute, stopBox, stopBtn);
        g.scale.setScalar(scale);
        registry.shredders.push({ shaftA, shaftB });
        return g;
      }

      // (2) buildBalerPress() — 液压废料压块机（灰黄厚重钢架+往复压头+金属/塑料压缩块）
      function buildBalerPress(phase = 0, baleType = 'metal') {
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.24, 0.76), M.balerGrey);
        base.position.set(0, 0.12, 0); base.castShadow = true; base.receiveShadow = true;
        const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.92, 0.66), M.balerGrey);
        sideL.position.set(-0.44, 1.18, 0); sideL.castShadow = true;
        const sideR = sideL.clone(); sideR.position.x = 0.44;
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.88, 0.14), M.darkSteel);
        back.position.set(0, 1.16, -0.26);
        const topBeam = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.34, 0.70), M.yellowPaint);
        topBeam.position.set(0, 2.02, 0); topBeam.castShadow = true;
        // 往复液压挤压头
        const ram = new THREE.Group();
        ram.position.set(0, 1.38, 0.04);
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.62, 16), M.ingotMetal);
        cyl.position.y = 0.34;
        const platen = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.52), M.darkSteel);
        platen.position.y = -0.02;
        ram.add(cyl, platen);
        // 底部出料托台上的压缩方块
        const bale = new THREE.Mesh(
          new THREE.BoxGeometry(0.56, 0.36, 0.44),
          baleType === 'plastic' ? M.plasticBlue : M.ingotMetal
        );
        bale.position.set(0, 0.42, 0.08); bale.castShadow = true;
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 0.46), M.darkSteel);
        strap.position.set(0, 0.42, 0.08);

        g.add(base, sideL, sideR, back, topBeam, ram, bale, strap);
        registry.balers.push({ ram, baseY: 1.38, phase });
        return g;
      }

      // (3) buildSortingBins() — 蓝/黄/绿三色分类回收料斗（带滚轮+循环三角贴纸）
      function buildSortingBins(scale = 1.0) {
        const g = new THREE.Group();
        const specs = [
          { x: -0.58, mat: M.binBlue, label: '塑料', bg: '#1d4ed8' },
          { x: 0.0, mat: M.binYellow, label: '金属', bg: '#ca8a04' },
          { x: 0.58, mat: M.binGreen, label: '综合', bg: '#15803d' }
        ];
        specs.forEach((s) => {
          const bin = new THREE.Group();
          bin.position.x = s.x;
          const box = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.72, 0.48), s.mat);
          box.position.y = 0.42; box.castShadow = true; box.receiveShadow = true;
          const rim = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.52), M.darkSteel);
          rim.position.y = 0.78;
          // 循环三角贴纸
          const dTex = makeBinDecalTexture(s.label, s.bg);
          const decal = new THREE.Mesh(
            new THREE.PlaneGeometry(0.36, 0.36),
            new THREE.MeshBasicMaterial({ map: dTex, polygonOffset: true, polygonOffsetFactor: -1 })
          );
          decal.position.set(0, 0.44, 0.246);
          // 底部万向滚轮
          [[-0.18,-0.16],[0.18,-0.16],[-0.18,0.16],[0.18,0.16]].forEach(([wx,wz]) => {
            const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.035, 10), M.beltRubber);
            wh.rotation.z = Math.PI / 2;
            wh.position.set(wx, 0.045, wz);
            bin.add(wh);
          });
          bin.add(box, rim, decal);
          g.add(bin);
        });
        g.scale.setScalar(scale);
        return g;
      }

      // (4) buildRecyclingConveyor() — 磁选分拣传送带（带顶部悬吊电磁分离梁）
      function buildRecyclingConveyor(length = 2.6, withMagnet = true) {
        const g = new THREE.Group();
        const beltH = 0.76, beltD = 0.50;
        const legCount = Math.max(2, Math.floor(length / 1.1) + 1);
        for (let i = 0; i < legCount; i++) {
          const x = -length / 2 + 0.15 + (i / (legCount - 1)) * (length - 0.30);
          const legF = new THREE.Mesh(new THREE.BoxGeometry(0.06, beltH - 0.06, 0.06), M.darkSteel);
          legF.position.set(x, (beltH - 0.06) / 2, beltD / 2 - 0.05);
          const legB = legF.clone(); legB.position.z = -beltD / 2 + 0.05;
          g.add(legF, legB);
        }
        const railF = new THREE.Mesh(new THREE.BoxGeometry(length, 0.10, 0.04), M.ecoGreen);
        railF.position.set(0, beltH - 0.04, beltD / 2);
        const railB = railF.clone(); railB.position.z = -beltD / 2;
        const belt = new THREE.Mesh(new THREE.BoxGeometry(length - 0.04, 0.05, beltD - 0.08), M.beltRubber);
        belt.position.set(0, beltH - 0.025, 0); belt.receiveShadow = true;
        g.add(railF, railB, belt);

        if (withMagnet) {
          const postL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.85, 0.06), M.darkSteel);
          postL.position.set(0, beltH + 0.42, -beltD / 2 - 0.05);
          const postR = postL.clone(); postR.position.z = beltD / 2 + 0.05;
          const beam = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.20, beltD + 0.18), M.darkSteel);
          beam.position.set(0, beltH + 0.72, 0); beam.castShadow = true;
          const magGlowMat = new THREE.MeshStandardMaterial({
            color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: state.emissiveIntensity, roughness: 0.25
          });
          registry.emissiveMats.push(magGlowMat);
          const magBar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, beltD - 0.04), magGlowMat);
          magBar.position.set(0, beltH + 0.60, 0);
          g.add(postL, postR, beam, magBar);
        }

        const items = [];
        const spacing = 0.48;
        const count = Math.max(3, Math.floor(length / spacing));
        for (let i = 0; i < count; i++) {
          const mat = i % 3 === 0 ? M.plasticBlue : (i % 3 === 1 ? M.ingotMetal : M.binYellow);
          const scrap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.18), mat);
          scrap.castShadow = true;
          const t = i / count;
          scrap.position.set(-length / 2 + t * length, beltH + 0.07, (i % 2 === 0 ? 0.06 : -0.06));
          g.add(scrap);
          items.push({ mesh: scrap, t });
        }
        registry.conveyors.push({ items, length });
        return g;
      }

      // (5) buildRegenPallet() & buildRecyclePanel()
      function buildRegenPallet(tall = false) {
        const g = new THREE.Group();
        const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 0.86), M.woodPallet);
        pallet.position.y = 0.06; pallet.castShadow = true; pallet.receiveShadow = true;
        g.add(pallet);

        // 银灰再生金属锭垛
        const rows = tall ? 3 : 2;
        for (let r = 0; r < rows; r++) {
          for (let i = 0; i < 3; i++) {
            const ingot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.18), M.ingotMetal);
            ingot.position.set(-0.28, 0.18 + r * 0.13, -0.22 + i * 0.22);
            ingot.castShadow = true;
            g.add(ingot);
          }
        }
        // 蓝色塑料颗粒周转箱
        const layers = tall ? 2 : 1;
        for (let l = 0; l < layers; l++) {
          const box = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.30, 0.62), M.binBlue);
          box.position.set(0.28, 0.27 + l * 0.31, 0); box.castShadow = true;
          const pellets = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.05, 0.54), M.plasticBlue);
          pellets.position.set(0.28, 0.43 + l * 0.31, 0);
          g.add(box, pellets);
        }
        return g;
      }

      function buildRecyclePanel() {
        const g = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.50, 0.88), M.darkSteel);
        const screenMat = new THREE.MeshStandardMaterial({
          map: recyclePanelTex, emissiveMap: recyclePanelTex, emissive: 0xffffff,
          emissiveIntensity: state.emissiveIntensity, roughness: 0.35,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        registry.emissiveMats.push(screenMat);
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.80, 0.42), screenMat);
        screen.rotation.y = Math.PI / 2;
        screen.position.x = 0.036;
        g.add(frame, screen);
        return g;
      }

      // 辅助构件：防尘冷白灯槽、除尘滤袋塔、热熔造粒机、除尘风管、黄黑标线
      function buildLightStrip(len = 1.6) {
        const g = new THREE.Group();
        const housing = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.16), M.darkSteel);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: 0xe0f2fe, emissive: 0xe0f2fe, emissiveIntensity: state.emissiveIntensity, roughness: 0.2
        });
        registry.emissiveMats.push(tubeMat);
        const tube = new THREE.Mesh(new THREE.BoxGeometry(len - 0.10, 0.03, 0.10), tubeMat);
        tube.position.y = -0.04;
        g.add(housing, tube);
        return g;
      }

      function buildDustTower() {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.85, 16), M.midSteel);
        body.position.y = 1.15; body.castShadow = true;
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.12, 0.42, 16), M.ecoGreen);
        cone.position.y = 0.28;
        g.add(body, cone);
        return g;
      }

      function buildPelletizer() {
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.85, 0.62), M.midSteel);
        base.position.y = 0.425; base.castShadow = true;
        const hop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.08, 0.44, 12), M.binBlue);
        hop.position.set(-0.28, 1.07, 0);
        const trough = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.36), M.ingotMetal);
        trough.position.set(0.26, 0.92, 0);
        g.add(base, hop, trough);
        return g;
      }

      function buildOverheadDuct(len, y = 2.52, z = 0.95) {
        const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, len, 14), M.midSteel);
        duct.rotation.z = Math.PI / 2;
        duct.position.set(len / 2, y, z);
        return duct;
      }

      function buildHazardStrip(w, x, z, rotY = 0) {
        const hTex = hazardTex.clone(); hTex.needsUpdate = true; hTex.repeat.set(Math.max(1, w / 0.8), 1);
        const mat = new THREE.MeshStandardMaterial({
          map: hTex, roughness: 0.70, metalness: 0.15,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.010, 0.12), mat);
        strip.position.set(x, 0.006, z);
        strip.rotation.y = rotY;
        strip.renderOrder = 2;
        return strip;
      }

      function addPartitionMarker(parent, xCenter) {
        const lineMat = new THREE.LineDashedMaterial({ color: 0xa855f7, dashSize: 0.18, gapSize: 0.14 });
        const pts = [
          new THREE.Vector3(xCenter, 0.02, 0.02),
          new THREE.Vector3(xCenter, SPEC.clearH, 0.02),
          new THREE.Vector3(xCenter, SPEC.clearH, SPEC.depth - 0.02),
          new THREE.Vector3(xCenter, 0.02, SPEC.depth - 0.02)
        ];
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const line = new THREE.Line(geo, lineMat);
        line.computeLineDistances();
        parent.add(line);

        const stripMat = new THREE.MeshBasicMaterial({
          color: 0x9333ea, transparent: true, opacity: 0.34,
          polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
        });
        const strip = new THREE.Mesh(new THREE.BoxGeometry(SPEC.wallThick, 0.006, SPEC.depth), stripMat);
        strip.position.set(xCenter, 0.005, SPEC.depth / 2);
        strip.renderOrder = 1;
        parent.add(strip);
      }

      function buildRefHuman() {
        const g = new THREE.Group();
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.90, 12), bodyMat);
        torso.position.y = 0.95; torso.castShadow = true;
        const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.56, 12), bodyMat);
        legs.position.y = 0.28; legs.castShadow = true;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 14), bodyMat);
        head.position.y = 1.515; head.castShadow = true;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.24, 0.30, 24),
          new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.032;
        ring.renderOrder = 4;
        g.add(torso, legs, head, ring);
        return g;
      }

      function buildRuler(outerW, innerW) {
        const g = new THREE.Group();
        const sp = makeLabelSprite(`${Math.round(innerW / 4.25) || 1}格 外宽 ${outerW.toFixed(2)}m (净 ${innerW.toFixed(2)}m)`, '#2dd4bf');
        sp.position.set(innerW / 2, 0.42, SPEC.depth + 0.55);
        g.add(sp);
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(outerW, 0.025, 0.025),
          new THREE.MeshBasicMaterial({ color: 0x2dd4bf })
        );
        bar.position.set(innerW / 2, 0.05, SPEC.depth + 0.28);
        g.add(bar);
        return g;
      }

      // ============================================================
      // 6. 构建 1 / 2 / 3 格回收站
      // ============================================================
      const refHumanGroups = [];
      const rulerGroups = [];

      function buildRoomShell(cfg, hasAdjLeft, hasAdjRight, leftDoorKey, rightDoorKey) {
        const root = new THREE.Group();
        root.position.set(cfg.offsetX - cfg.innerW / 2, 0, -SPEC.depth / 2);
        const { wallMat, floorMat, ceilMat } = createRoomMaterials(cfg.innerW);

        const floorBase = new THREE.Mesh(new THREE.BoxGeometry(cfg.outerW, SPEC.slabThick, SPEC.depth + 0.25), ceilMat);
        floorBase.position.set(cfg.innerW / 2, -0.025 - SPEC.slabThick / 2, SPEC.depth / 2 - 0.125);
        floorBase.receiveShadow = true;
        root.add(floorBase);

        const backWall = new THREE.Mesh(new THREE.BoxGeometry(cfg.outerW, SPEC.clearH, SPEC.wallThick), wallMat);
        backWall.position.set(cfg.innerW / 2, SPEC.clearH / 2, -SPEC.wallThick / 2);
        backWall.receiveShadow = true; backWall.castShadow = true;
        root.add(backWall);

        addStdFloorCeilingSlabs3D(THREE, elev3d, root, {
          originMode: 'corner',
          innerW: cfg.innerW,
          outerW: cfg.outerW,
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
          xCenter: cfg.innerW + SPEC.wallThick * 0.5,
          wallMat,
          wallThick: SPEC.wallThick,
          clearH: SPEC.clearH,
          depth: SPEC.depth,
          zOrigin: 0,
          includeDoor: hasAdjRight,
          doorKey: rightDoorKey,
          canOpen: hasAdjRight,
        }));

        const titleSp = makeLabelSprite(cfg.title, '#2dd4bf');
        titleSp.scale.set(cfg.cells === 1 ? 2.4 : (cfg.cells === 2 ? 3.2 : 4.0), 0.48, 1);
        titleSp.position.set(cfg.innerW / 2, SPEC.clearH + 0.56, 0.2);
        /* titleSp omitted in Vault 42 */

        // 左墙后段实墙挂墙环保监测面板 (0.025, 1.48, 1.25)
        const panel = buildRecyclePanel();
        panel.position.set(0.025, 1.48, 1.25);
        root.add(panel);

        if (cfg.cells === 1) {
          // 1格（净宽 4.00m，人工分拣回收间）
          const shredder = buildShredder(0.95);
          shredder.position.set(1.02, 0, 0.48);
          const baler = buildBalerPress(0, 'metal');
          baler.position.set(3.16, 0, 0.44);
          const bins = buildSortingBins(0.95);
          bins.position.set(1.18, 0, 2.25);
          const pallet = buildRegenPallet(false);
          pallet.position.set(3.05, 0, 2.25);
          const light = buildLightStrip(2.2);
          light.position.set(2.0, SPEC.clearH - 0.04, 1.9);
          root.add(shredder, baler, bins, pallet, light, buildHazardStrip(3.6, 2.0, 1.32));
        } else if (cfg.cells === 2) {
          // 2格（净宽 8.25m，粉碎压块车间）
          addPartitionMarker(root, 4.125);
          root.add(buildOverheadDuct(cfg.innerW, 2.52, 0.90));
          root.add(buildHazardStrip(3.4, 4.125, 1.90, Math.PI / 2));

          // 左半区：废料预处理区
          const shredder = buildShredder(1.0);
          shredder.position.set(1.12, 0, 0.52);
          const bins = buildSortingBins(1.0);
          bins.position.set(1.42, 0, 2.28);
          const conv = buildRecyclingConveyor(1.75, false);
          conv.position.set(2.98, 0, 0.86);
          root.add(shredder, bins, conv);

          // 右半区：压块与再生出料区
          const b1 = buildBalerPress(0, 'metal');
          b1.position.set(5.22, 0, 0.46);
          const b2 = buildBalerPress(Math.PI, 'plastic');
          b2.position.set(6.88, 0, 0.46);
          const p1 = buildRegenPallet(true);
          p1.position.set(5.32, 0, 2.26);
          const p2 = buildRegenPallet(false);
          p2.position.set(6.92, 0, 2.26);
          root.add(b1, b2, p1, p2);

          [2.0, 6.2].forEach((lx) => {
            const ls = buildLightStrip(2.4);
            ls.position.set(lx, SPEC.clearH - 0.04, 1.9);
            root.add(ls);
          });
        } else {
          // 3格（净宽 12.75m，全自动再生资源工厂）
          addPartitionMarker(root, 4.125);
          addPartitionMarker(root, 8.625);
          root.add(buildOverheadDuct(cfg.innerW, 2.52, 0.85));
          root.add(buildHazardStrip(3.4, 4.125, 1.90, Math.PI / 2));
          root.add(buildHazardStrip(3.4, 8.625, 1.90, Math.PI / 2));

          // 左格：投料与粗选区
          const bins = buildSortingBins(1.05); bins.position.set(1.25, 0, 2.22);
          const shred = buildShredder(1.05); shred.position.set(1.55, 0, 0.56);
          const dust = buildDustTower(); dust.position.set(3.32, 0, 0.62);
          root.add(bins, shred, dust);

          // 中格：电磁分拣自动化流水线
          const magConv = buildRecyclingConveyor(3.75, true);
          magConv.position.set(6.38, 0, 1.82);
          root.add(magConv);

          const dashFrame = new THREE.Mesh(new THREE.BoxGeometry(3.55, 1.15, 0.08), M.darkSteel);
          dashFrame.position.set(6.38, 2.02, 0.06);
          const dashMat = new THREE.MeshStandardMaterial({
            map: dashboardTex, emissiveMap: dashboardTex, emissive: 0xffffff,
            emissiveIntensity: state.emissiveIntensity, roughness: 0.35,
            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
          });
          registry.emissiveMats.push(dashMat);
          const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.40, 1.04), dashMat);
          dashScreen.position.set(6.38, 2.02, 0.115);
          root.add(dashFrame, dashScreen);

          // 右格：热熔造粒与打包区
          const baler = buildBalerPress(0, 'metal'); baler.position.set(9.62, 0, 0.46);
          const pell = buildPelletizer(); pell.position.set(11.42, 0, 0.52);
          const p1 = buildRegenPallet(true); p1.position.set(9.88, 0, 2.24);
          const p2 = buildRegenPallet(true); p2.position.set(11.58, 0, 2.24);
          root.add(baler, pell, p1, p2);

          [2.0, 6.38, 10.75].forEach((lx) => {
            const ls = buildLightStrip(2.6);
            ls.position.set(lx, SPEC.clearH - 0.04, 1.9);
            root.add(ls);
          });
        }

        const human = buildRefHuman();
        human.position.set(cfg.cells === 1 ? 2.12 : cfg.innerW * 0.52, 0, 3.16);
        /* refHuman omitted in Vault 42 */
        refHumanGroups.push(human);

        const ruler = buildRuler(cfg.outerW, cfg.innerW);
        /* ruler omitted in Vault 42 */
        rulerGroups.push(ruler);

        return root;
      }

      

    if (typeof state === 'object' && state) {
      state.mode = _roomMode;
    }
    const baseCfg = CELL_CONFIGS[cells - 1] || CELL_CONFIGS[0];
    const activeCfg = { ...baseCfg };
    const root = buildRoomShell(activeCfg, hasAdjLeft, hasAdjRight, leftDoorKey, rightDoorKey);

    // Strip any PointLights that may still exist inside the source model
    const stripLights = [];
    root.traverse((obj) => {
      if (obj && obj.isPointLight) stripLights.push(obj);
    });
    stripLights.forEach((lt) => lt.parent && lt.parent.remove(lt));

    // Mode visual status bar (zero extra shader lights)
    if (_roomMode === 'jam' || _roomMode === 'overdrive' || _roomMode === 'overload' || _roomMode === 'overheat') {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(activeCfg.innerW * 0.92, 0.06, 0.06),
        new THREE.MeshBasicMaterial({ color: _roomMode === 'overheat' ? 0xf97316 : 0xef4444, transparent: true, opacity: 0.9 })
      );
      bar.position.set(activeCfg.innerW * 0.5, SPEC.clearH - 0.14, SPEC.depth - 0.12);
      root.add(bar);
    } else if (_roomMode === 'boost' || _roomMode === 'disassemble') {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(activeCfg.innerW * 0.92, 0.06, 0.06),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
      );
      bar.position.set(activeCfg.innerW * 0.5, SPEC.clearH - 0.14, SPEC.depth - 0.12);
      root.add(bar);
    }

    mountRoomModel3D(THREE, g, root, {
      originMode: 'corner',
      modelInnerW: activeCfg.innerW,
      modelOuterW: activeCfg.outerW,
      modelClearH: SPEC.clearH,
      modelDepth: SPEC.depth,
      gameW: w,
      gameH: h,
      gameD: d,
    });

    addRoomUpgradeTrim(g, w, h, d, _roomLevel);
    addIncidentEffects3D(g, w, h, d, room.incident);
    return g;
  }

  return buildRoomRecycling3D;
}
