// Auto-ported from uploads/房间1.zip (ShelterWorkshop) for Vault 42 Three.js r128 engine
// Adapted with addStdFloorCeilingSlabs3D, buildAirlockSideWall3D, srgbTex, calEmissive, and zero extra PointLights.
import {
  srgbTex,
  calEmissive,
  buildAirlockSideWall3D,
  addStdFloorCeilingSlabs3D,
  mountRoomModel3D,
} from './room-adapter';

export function createWorkshop3D(THREE, ctx) {
  const {
    elev3d,
    addRoomUpgradeTrim,
    addIncidentEffects3D,
    hasAdjacentRoom,
  } = ctx;

  function buildRoomWorkshop3D(room, w, h, d) {
    const g = new THREE.Group();
    const cells = Math.max(1, Math.min(3, Math.round(room.width || 1)));
    const hasAdjLeft = hasAdjacentRoom ? hasAdjacentRoom(room, 'left') : false;
    const hasAdjRight = hasAdjacentRoom ? hasAdjacentRoom(room, 'right') : false;
    const leftDoorKey = `door:${room.row}:${room.col}`;
    const rightDoorKey = `door:${room.row}:${room.col + cells}`;
    const _roomMode = (room.mode === 'overdrive' ? 'overdrive' : 'normal');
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
        { cells: 1, innerW: 4.00, outerW: 4.50, title: '1格 手工复装间', offsetX: -12.60 },
        { cells: 2, innerW: 8.25, outerW: 8.75, title: '2格 机加工与冲压车间', offsetX: -3.20 },
        { cells: 3, innerW: 12.75, outerW: 13.25, title: '3格 全自动弹药流水线工厂', offsetX: 10.60 }
      ];

      const state = {
        viewMode: 'all',
        prodMode: 'normal', // 'normal' | 'overdrive'
        surfaceStyle: 'industrial', // 'industrial' | 'white'
        showRefHuman: false,
        showRulers: false,
        emissiveIntensity: calEmissive(0.85),
        panelExpanded: true
      };

      const registry = {
        doors: [],
        lathes: [],
        presses: [],
        conveyors: [],
        weldArcs: [],
        lampLights: [],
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
        // 铸铁灰底
        ctx.fillStyle = '#505559';
        ctx.fillRect(0, 0, 512, 512);
        // 顶部混凝土接缝
        ctx.fillStyle = '#474c50';
        ctx.fillRect(0, 0, 512, 340);
        // 下部铁锈红防撞护墙裙
        const grad = ctx.createLinearGradient(0, 340, 0, 512);
        grad.addColorStop(0, '#6c3428');
        grad.addColorStop(1, '#4c231b');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 340, 512, 172);
        // 分界压条
        ctx.fillStyle = '#2d2926';
        ctx.fillRect(0, 332, 512, 14);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(0, 346, 512, 6);
        // 模板拼缝与铆钉
        ctx.strokeStyle = 'rgba(20,22,24,0.38)';
        ctx.lineWidth = 3;
        for (let x = 0; x < 512; x += 128) {
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(0, 170); ctx.lineTo(512, 170); ctx.stroke();
        // 轻微油污与颗粒
        for (let i = 0; i < 1800; i++) {
          ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.07)';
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
        ctx.fillStyle = '#36393c';
        ctx.fillRect(0, 0, 512, 512);
        // 钢板格栅缝
        ctx.strokeStyle = '#24272a';
        ctx.lineWidth = 4;
        for (let i = 0; i <= 512; i += 128) {
          ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
        }
        // 油斑与金属磨痕
        for (let i = 0; i < 1600; i++) {
          ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,245,230,0.025)' : 'rgba(10,12,14,0.08)';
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
          ctx.moveTo(x, 64);
          ctx.lineTo(x + 16, 64);
          ctx.lineTo(x + 48, 0);
          ctx.lineTo(x + 32, 0);
          ctx.closePath();
          ctx.fill();
        }
        const tex = new THREE.CanvasTexture(c);
        srgbTex(THREE, tex);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        return tex;
      }

      function makeExhaustPanelTexture() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 280;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#181c1a';
        ctx.fillRect(0, 0, 512, 280);
        ctx.strokeStyle = '#3f5247';
        ctx.lineWidth = 8;
        ctx.strokeRect(10, 10, 492, 260);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(28, 28, 456, 52);
        ctx.fillStyle = '#052e16';
        ctx.font = 'bold 28px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('EXHAUST ON / DUST SAFE', 256, 64);
        // 仪表条
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 20px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('AIRFLOW:  48.2 m³/min', 36, 128);
        ctx.fillText('PM2.5  :  11 µg/m³ [OK]', 36, 168);
        ctx.fillText('PRESS  : -18 Pa  [EXHAUST]', 36, 208);
        // 条形状态
        ctx.fillStyle = '#27272a';
        ctx.fillRect(36, 226, 440, 22);
        ctx.fillStyle = '#34d399';
        ctx.fillRect(36, 226, 360, 22);
        const tex = new THREE.CanvasTexture(c);
        srgbTex(THREE, tex);
        return tex;
      }

      function makeAmmoDashboardTexture() {
        const c = document.createElement('canvas');
        c.width = 768; c.height = 360;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#121316';
        ctx.fillRect(0, 0, 768, 360);
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 8;
        ctx.strokeRect(8, 8, 752, 344);
        ctx.fillStyle = '#271e14';
        ctx.fillRect(16, 16, 736, 58);
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 30px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('日产弹药量与设备负荷看板 · AMMO LINE 03', 384, 56);

        // 左栏 KPI
        const cards = [
          { x: 34, label: '5.56mm 复装', val: '12,480', unit: '发/日', col: '#f59e0b' },
          { x: 278, label: '9mm 冲压线', val: '18,920', unit: '发/日', col: '#34d399' },
          { x: 522, label: '主电机负荷', val: '78.4%', unit: 'NORMAL', col: '#38bdf8' }
        ];
        cards.forEach((k) => {
          ctx.fillStyle = '#1d1f24';
          ctx.fillRect(k.x, 94, 212, 110);
          ctx.strokeStyle = k.col;
          ctx.lineWidth = 2;
          ctx.strokeRect(k.x, 94, 212, 110);
          ctx.fillStyle = '#a8a29e';
          ctx.font = 'bold 18px sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(k.label, k.x + 14, 124);
          ctx.fillStyle = k.col;
          ctx.font = 'bold 38px monospace';
          ctx.fillText(k.val, k.x + 14, 174);
          ctx.fillStyle = '#78716c';
          ctx.font = '15px sans-serif';
          ctx.fillText(k.unit, k.x + 14, 196);
        });

        // 底部负荷条形图
        ctx.fillStyle = '#1a1b1f';
        ctx.fillRect(34, 224, 700, 108);
        ctx.fillStyle = '#d6d3d1';
        ctx.font = 'bold 16px monospace';
        ctx.fillText('PRESS-01 [|||||||   ] 72%', 56, 258);
        ctx.fillText('PRESS-02 [||||||||  ] 84%', 56, 286);
        ctx.fillText('CONVEYOR [||||||||| ] 91%', 56, 314);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(350, 242, 260, 16);
        ctx.fillStyle = '#34d399';
        ctx.fillRect(350, 270, 300, 16);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(350, 298, 325, 16);

        const tex = new THREE.CanvasTexture(c);
        srgbTex(THREE, tex);
        return tex;
      }

      function makeLabelSprite(text, borderHex = '#f59e0b', bgHex = 'rgba(20,17,15,0.90)') {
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
        ctx.fillStyle = '#fef3c7';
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
      const exhaustTex = makeExhaustPanelTexture();
      const dashboardTex = makeAmmoDashboardTexture();

      // 共用金属/工具材质
      const M = {
        darkSteel: new THREE.MeshStandardMaterial({ color: 0x2f3439, metalness: 0.72, roughness: 0.42 }),
        midSteel: new THREE.MeshStandardMaterial({ color: 0x5c636a, metalness: 0.75, roughness: 0.35 }),
        brightSteel: new THREE.MeshStandardMaterial({ color: 0xb8c0c8, metalness: 0.88, roughness: 0.22 }),
        oliveMach: new THREE.MeshStandardMaterial({ color: 0x4b5c3e, metalness: 0.38, roughness: 0.56 }),
        oliveCrate: new THREE.MeshStandardMaterial({ color: 0x3f4e32, metalness: 0.22, roughness: 0.74 }),
        rustMetal: new THREE.MeshStandardMaterial({ color: 0x7c3b2a, metalness: 0.45, roughness: 0.65 }),
        brass: new THREE.MeshStandardMaterial({ color: 0xd4a438, metalness: 0.88, roughness: 0.26 }),
        darkWood: new THREE.MeshStandardMaterial({ color: 0x5a3e28, metalness: 0.08, roughness: 0.82 }),
        redStop: new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.25, roughness: 0.38 }),
        yellowPaint: new THREE.MeshStandardMaterial({ color: 0xd99b1e, metalness: 0.30, roughness: 0.50 }),
        beltRubber: new THREE.MeshStandardMaterial({ color: 0x1d1f21, metalness: 0.12, roughness: 0.88 }),
        glassGuard: new THREE.MeshStandardMaterial({ color: 0xcbe4f5, transparent: true, opacity: 0.34, metalness: 0.1, roughness: 0.12 }),
        powderDrum: new THREE.MeshStandardMaterial({ color: 0x991b1b, metalness: 0.42, roughness: 0.52 })
      };

      function createRoomMaterials(innerW) {
        const wTex = wallTex.clone(); wTex.needsUpdate = true; wTex.repeat.set(Math.max(1, innerW / 2.2), 1);
        const fTex = floorTex.clone(); fTex.needsUpdate = true; fTex.repeat.set(Math.max(1, innerW / 1.8), 2.2);
        const wallMat = new THREE.MeshStandardMaterial({ map: wTex, color: 0xffffff, roughness: 0.82, metalness: 0.15 });
        const floorMat = new THREE.MeshStandardMaterial({ map: fTex, color: 0xffffff, roughness: 0.76, metalness: 0.24 });
        const ceilMat = new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.88, metalness: 0.12 });
        registry.wallMats.push({ mat: wallMat, map: wTex, indColor: 0xffffff });
        registry.floorMats.push({ mat: floorMat, map: fTex, indColor: 0xffffff });
        registry.ceilingMats.push({ mat: ceilMat, indColor: 0x3b3d40 });
        return { wallMat, floorMat, ceilMat };
      }

      // ============================================================
      // 4. 标准工业气密滑门外墙（复用 buildSideWallWithDoor，零共面闪烁）
      // ============================================================
      
      // ============================================================
      // 5. 5 大核心模型子构件拆解
      // ============================================================

      // (1) buildMetalLathe() — 工业橄榄绿精密车床
      function buildMetalLathe(scale = 1.0) {
        const g = new THREE.Group();
        // 铸铁底座双腿
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 0.56), M.oliveMach);
        legL.position.set(-0.56, 0.36, 0); legL.castShadow = true; legL.receiveShadow = true;
        const legR = legL.clone(); legR.position.x = 0.56;
        const pan = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 0.64), M.darkSteel);
        pan.position.set(0, 0.74, 0); pan.receiveShadow = true;
        // 主床身与银钢导轨
        const bed = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.22, 0.44), M.oliveMach);
        bed.position.set(0, 0.89, -0.02); bed.castShadow = true;
        const railF = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 0.06), M.brightSteel);
        railF.position.set(0, 1.02, 0.12);
        const railB = railF.clone(); railB.position.z = -0.16;
        // 主轴箱
        const headstock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.46), M.oliveMach);
        headstock.position.set(-0.52, 1.23, -0.02); headstock.castShadow = true;
        // 旋转卡盘
        const chuck = new THREE.Group();
        chuck.position.set(-0.24, 1.20, -0.02);
        const chuckDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 16), M.midSteel);
        chuckDrum.rotation.z = Math.PI / 2;
        chuck.add(chuckDrum);
        for (let i = 0; i < 3; i++) {
          const ang = (i / 3) * Math.PI * 2;
          const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.04), M.darkSteel);
          jaw.position.set(0.03, Math.sin(ang) * 0.09, Math.cos(ang) * 0.09);
          jaw.rotation.x = -ang;
          chuck.add(jaw);
        }
        // 工件棒料
        const workpiece = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.48, 12), M.brass);
        workpiece.rotation.z = Math.PI / 2;
        workpiece.position.x = 0.24;
        chuck.add(workpiece);
        // 透明防护罩
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.28, 0.34), M.glassGuard);
        guard.position.set(-0.16, 1.30, 0.04);
        // 刀架与尾座
        const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.36), M.darkSteel);
        carriage.position.set(0.16, 1.11, -0.02);
        const tailstock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.28), M.oliveMach);
        tailstock.position.set(0.56, 1.16, -0.02);
        // 红色急停蘑菇头按钮
        const stopBox = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.06), M.yellowPaint);
        stopBox.position.set(-0.52, 1.14, 0.24);
        const stopBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.04, 14), M.redStop);
        stopBtn.rotation.x = Math.PI / 2;
        stopBtn.position.set(-0.52, 1.14, 0.28);

        g.add(legL, legR, pan, bed, railF, railB, headstock, chuck, guard, carriage, tailstock, stopBox, stopBtn);
        g.scale.setScalar(scale);
        registry.lathes.push({ chuck, carriage, phase: Math.random() * Math.PI * 2 });
        return g;
      }

      // (2) buildAmmoPress() — C型重型弹药冲压机（上下往复压头 + 料斗 + 压力表）
      function buildAmmoPress(phase = 0) {
        const g = new THREE.Group();
        // 底部铸钢基座
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.24, 0.72), M.darkSteel);
        base.position.set(0, 0.12, 0); base.castShadow = true; base.receiveShadow = true;
        // 立式 C 型背柱与下工作台
        const column = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.88, 0.34), M.darkSteel);
        column.position.set(0, 1.18, -0.18); column.castShadow = true;
        const lowerDie = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.56, 0.44), M.oliveMach);
        lowerDie.position.set(0, 0.52, 0.08); lowerDie.castShadow = true;
        const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.36), M.brightSteel);
        anvil.position.set(0, 0.84, 0.10);
        // 顶部悬臂头
        const crown = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.68), M.darkSteel);
        crown.position.set(0, 1.94, 0.02); crown.castShadow = true;
        const crownStripe = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.08, 0.70), M.yellowPaint);
        crownStripe.position.set(0, 1.78, 0.02);
        // 往复运动压头
        const ram = new THREE.Group();
        ram.position.set(0, 1.38, 0.12);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.52, 16), M.brightSteel);
        rod.position.y = 0.24;
        const punchHead = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.28), M.rustMetal);
        punchHead.position.y = -0.04;
        const diePin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.16, 10), M.brightSteel);
        diePin.position.y = -0.20;
        ram.add(rod, punchHead, diePin);
        // 底座黄铜待压弹壳排
        for (let i = -2; i <= 2; i++) {
          const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.08, 8), M.brass);
          shell.position.set(i * 0.075, 0.92, 0.12);
          g.add(shell);
        }
        // 侧边黄铜色弹壳料斗
        const hopperPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.85, 8), M.midSteel);
        hopperPole.position.set(0.46, 1.15, 0.04);
        const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.06, 0.34, 12), M.brass);
        hopper.position.set(0.46, 1.62, 0.04); hopper.castShadow = true;
        // 压力表
        const gaugeCase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), M.midSteel);
        gaugeCase.rotation.x = Math.PI / 2;
        gaugeCase.position.set(-0.34, 1.94, 0.36);
        const gaugeFace = new THREE.Mesh(
          new THREE.CircleGeometry(0.075, 16),
          new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
        );
        gaugeFace.position.set(-0.34, 1.94, 0.39);
        const stopBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.04, 12), M.redStop);
        stopBtn.rotation.x = Math.PI / 2;
        stopBtn.position.set(-0.28, 0.72, 0.32);

        g.add(base, column, lowerDie, anvil, crown, crownStripe, ram, hopperPole, hopper, gaugeCase, gaugeFace, stopBtn);
        registry.presses.push({ ram, baseY: 1.38, phase });
        return g;
      }

      // (3) buildGunsmithBench() — 武器组装与子弹复装台（木台面+钢腿+台虎钳+挂板+黄铜料盒）
      function buildGunsmithBench(withWeldArc = false) {
        const g = new THREE.Group();
        const w = 1.64, d = 0.74, h = 0.86;
        // 钢制桌腿与横梁
        [[-w/2+0.08, -d/2+0.08], [w/2-0.08, -d/2+0.08], [-w/2+0.08, d/2-0.08], [w/2-0.08, d/2-0.08]].forEach(([x, z]) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.06, 0.06), M.darkSteel);
          leg.position.set(x, (h - 0.06) / 2, z); leg.castShadow = true;
          g.add(leg);
        });
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.04, d - 0.14), M.darkSteel);
        shelf.position.set(0, 0.22, 0);
        // 厚重深色原木台面
        const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d), M.darkWood);
        top.position.set(0, h - 0.035, 0); top.castShadow = true; top.receiveShadow = true;
        // 背部工具挂板
        const backPostL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.78, 0.04), M.darkSteel);
        backPostL.position.set(-w/2 + 0.08, h + 0.39, -d/2 + 0.04);
        const backPostR = backPostL.clone(); backPostR.position.x = w/2 - 0.08;
        const pegboard = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.62, 0.03), new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.85 }));
        pegboard.position.set(0, h + 0.42, -d/2 + 0.04);
        // 工具轮廓（扳手/螺丝刀/锤子）
        for (let i = 0; i < 6; i++) {
          const tool = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22 + (i % 2) * 0.08, 0.015), i % 2 === 0 ? M.brightSteel : M.yellowPaint);
          tool.position.set(-0.55 + i * 0.18, h + 0.44, -d/2 + 0.068);
          g.add(tool);
        }
        // 台虎钳微缩件
        const viseBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.14), M.midSteel);
        viseBase.position.set(-0.52, h + 0.025, 0.14);
        const viseJaw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.05), M.darkSteel);
        viseJaw.position.set(-0.52, h + 0.09, 0.18);
        const viseJaw2 = viseJaw.clone(); viseJaw2.position.z = 0.08;
        // 装满黄铜弹壳的小料盒
        [-0.08, 0.20, 0.48].forEach((bx) => {
          const bin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.18), M.oliveCrate);
          bin.position.set(bx, h + 0.04, -0.08);
          const pile = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 0.14), M.brass);
          pile.position.set(bx, h + 0.085, -0.08);
          g.add(bin, pile);
        });
        // 台面步枪机匣微缩模型
        const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.06), M.darkSteel);
        receiver.position.set(0.18, h + 0.03, 0.18);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.34, 8), M.midSteel);
        barrel.rotation.z = Math.PI / 2;
        barrel.position.set(0.56, h + 0.035, 0.18);

        g.add(shelf, top, backPostL, backPostR, pegboard, viseBase, viseJaw, viseJaw2, receiver, barrel);

        if (withWeldArc) {
          const arcCore = new THREE.Mesh(
            new THREE.SphereGeometry(0.038, 10, 10),
            new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.92 })
          );
          arcCore.position.set(-0.46, h + 0.15, 0.13);
          g.add(arcCore);
          registry.weldArcs.push({ core: arcCore, light: null, phase: Math.random() * 10 });
        }
        return g;
      }

      // (4) buildAmmoConveyor() — 滚筒弹药传送带流水线
      function buildAmmoConveyor(length = 2.6) {
        const g = new THREE.Group();
        const beltH = 0.78, beltD = 0.48;
        // 钢架支撑腿
        const legCount = Math.max(2, Math.floor(length / 1.1) + 1);
        for (let i = 0; i < legCount; i++) {
          const x = -length / 2 + 0.15 + (i / (legCount - 1)) * (length - 0.30);
          const legF = new THREE.Mesh(new THREE.BoxGeometry(0.06, beltH - 0.08, 0.06), M.darkSteel);
          legF.position.set(x, (beltH - 0.08) / 2, beltD / 2 - 0.05);
          const legB = legF.clone(); legB.position.z = -beltD / 2 + 0.05;
          g.add(legF, legB);
        }
        // 传送带导槽与黑胶皮带
        const railF = new THREE.Mesh(new THREE.BoxGeometry(length, 0.10, 0.04), M.oliveMach);
        railF.position.set(0, beltH - 0.05, beltD / 2);
        const railB = railF.clone(); railB.position.z = -beltD / 2;
        const beltTop = new THREE.Mesh(new THREE.BoxGeometry(length - 0.04, 0.05, beltD - 0.08), M.beltRubber);
        beltTop.position.set(0, beltH - 0.03, 0); beltTop.receiveShadow = true;
        g.add(railF, railB, beltTop);

        // 缓慢移动的弹药箱/黄铜弹壳托盘
        const items = [];
        const spacing = 0.56;
        const count = Math.max(3, Math.floor(length / spacing));
        for (let i = 0; i < count; i++) {
          const item = new THREE.Group();
          if (i % 2 === 0) {
            // 军绿弹药箱
            const box = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.22), M.oliveCrate);
            box.position.y = 0.09; box.castShadow = true;
            const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.03, 0.04), M.brass);
            clasp.position.y = 0.14;
            item.add(box, clasp);
          } else {
            // 黄铜弹壳料盘
            const tray = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.22), M.darkSteel);
            tray.position.y = 0.025;
            item.add(tray);
            for (let rx = -1; rx <= 1; rx++) {
              for (let rz = -1; rz <= 1; rz++) {
                const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.09, 8), M.brass);
                shell.position.set(rx * 0.06, 0.08, rz * 0.055);
                item.add(shell);
              }
            }
          }
          const t = i / count;
          item.position.set(-length / 2 + t * length, beltH, 0);
          g.add(item);
          items.push({ mesh: item, t });
        }
        registry.conveyors.push({ items, length });
        return g;
      }

      // (5) buildSafetyFumeHood() & buildIndustrialLamp()
      function buildSafetyFumeHood() {
        const g = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.50, 0.88), M.darkSteel);
        const screenMat = new THREE.MeshStandardMaterial({
          map: exhaustTex, emissiveMap: exhaustTex, emissive: 0xffffff,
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

      function buildIndustrialLamp(withSpot = true) {
        const g = new THREE.Group();
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8), M.darkSteel);
        cord.position.y = -0.18;
        const shade = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.28, 0.22, 16, 1, true),
          new THREE.MeshStandardMaterial({ color: 0x2d3236, side: THREE.DoubleSide, metalness: 0.65, roughness: 0.45 })
        );
        shade.position.y = -0.44;
        const bulbMat = new THREE.MeshStandardMaterial({
          color: 0xffd180, emissive: 0xf59e0b, emissiveIntensity: state.emissiveIntensity, roughness: 0.2
        });
        registry.emissiveMats.push(bulbMat);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), bulbMat);
        bulb.position.y = -0.48;
        g.add(cord, shade, bulb);
        if (withSpot) {
          /* PointLight stripped for mobile WebGL light budget */
        }
        return g;
      }

      // 辅助构件：木箱堆、弹药货架、台钻/铣床、火药桶、防爆柜
      function buildCrateStack(tall = false) {
        const g = new THREE.Group();
        const crateGeo = new THREE.BoxGeometry(0.58, 0.36, 0.44);
        const positions = tall
          ? [[0,0.18,0], [0.62,0.18,0], [0,0.54,0], [0.62,0.54,0], [0.30,0.90,0]]
          : [[0,0.18,0], [0.60,0.18,0], [0.28,0.54,0]];
        positions.forEach(([x,y,z], idx) => {
          const c = new THREE.Mesh(crateGeo, idx % 2 === 0 ? M.oliveCrate : M.darkWood);
          c.position.set(x - 0.30, y, z); c.castShadow = true; c.receiveShadow = true;
          const strap = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.04, 0.46), M.brass);
          strap.position.set(x - 0.30, y + 0.06, z);
          g.add(c, strap);
        });
        return g;
      }

      function buildDrillMill() {
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.62), M.darkSteel);
        base.position.y = 0.07; base.castShadow = true;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 1.85, 12), M.midSteel);
        post.position.set(0, 1.00, -0.18); post.castShadow = true;
        const table = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.42), M.midSteel);
        table.position.set(0, 0.92, 0.04);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.62), M.oliveMach);
        head.position.set(0, 1.66, 0.02); head.castShadow = true;
        const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.012, 0.32, 10), M.brightSteel);
        spindle.position.set(0, 1.28, 0.14);
        g.add(base, post, table, head, spindle);
        return g;
      }

      function buildBrassRodRack() {
        const g = new THREE.Group();
        [[-0.58,-0.22], [0.58,-0.22], [-0.58,0.22], [0.58,0.22]].forEach(([x,z]) => {
          const p = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.92, 0.05), M.darkSteel);
          p.position.set(x, 0.96, z); g.add(p);
        });
        [0.42, 0.98, 1.54].forEach((y) => {
          const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.04, 0.48), M.darkSteel);
          shelf.position.set(0, y, 0); g.add(shelf);
          for (let r = 0; r < 4; r++) {
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.08, 8), M.brass);
            rod.rotation.z = Math.PI / 2;
            rod.position.set(0, y + 0.05, -0.14 + r * 0.09);
            g.add(rod);
          }
        });
        return g;
      }

      function buildPowderCabinet() {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.96, 0.56), M.powderDrum);
        body.position.y = 0.98; body.castShadow = true; body.receiveShadow = true;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.14, 0.58), M.yellowPaint);
        stripe.position.y = 1.48;
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.06), M.brightSteel);
        handle.position.set(0.32, 1.02, 0.30);
        g.add(body, stripe, handle);
        return g;
      }

      function buildPowderDrum(x = 0, z = 0) {
        const d = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.72, 16), M.powderDrum);
        d.position.set(x, 0.36, z); d.castShadow = true;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.015, 8, 16), M.yellowPaint);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(x, 0.70, z);
        const g = new THREE.Group(); g.add(d, rim); return g;
      }

      function buildOverheadDuct(len, y = 2.52, z = 1.05) {
        const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, len, 14), M.midSteel);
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

      // 紫色虚线隔墙标记（0.25m）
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

      // 1.65m 参考人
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

      // 3D 尺寸标尺
      function buildRuler(outerW, innerW) {
        const g = new THREE.Group();
        const sp = makeLabelSprite(`${Math.round(innerW / 4.25) || 1}格 外宽 ${outerW.toFixed(2)}m (净 ${innerW.toFixed(2)}m)`, '#f59e0b');
        sp.position.set(innerW / 2, 0.42, SPEC.depth + 0.55);
        g.add(sp);
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(outerW, 0.025, 0.025),
          new THREE.MeshBasicMaterial({ color: 0xf59e0b })
        );
        bar.position.set(innerW / 2, 0.05, SPEC.depth + 0.28);
        g.add(bar);
        return g;
      }

      // ============================================================
      // 6. 构建 1 / 2 / 3 格武器与弹药制作车间
      // ============================================================
      const refHumanGroups = [];
      const rulerGroups = [];

      function buildRoomShell(cfg, hasAdjLeft, hasAdjRight, leftDoorKey, rightDoorKey) {
        const root = new THREE.Group();
        root.position.set(cfg.offsetX - cfg.innerW / 2, 0, -SPEC.depth / 2);
        const { wallMat, floorMat, ceilMat } = createRoomMaterials(cfg.innerW);

        // 基础楼板（顶面 -0.025）
        const floorBase = new THREE.Mesh(new THREE.BoxGeometry(cfg.outerW, SPEC.slabThick, SPEC.depth + 0.25), ceilMat);
        floorBase.position.set(cfg.innerW / 2, -0.025 - SPEC.slabThick / 2, SPEC.depth / 2 - 0.125);
        floorBase.receiveShadow = true;
        root.add(floorBase);

        // 背墙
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
        // 左右标准工业气密滑门外墙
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

        // 标题铭牌
        const titleSp = makeLabelSprite(cfg.title, '#f59e0b');
        titleSp.scale.set(cfg.cells === 1 ? 2.4 : (cfg.cells === 2 ? 3.2 : 4.0), 0.48, 1);
        titleSp.position.set(cfg.innerW / 2, SPEC.clearH + 0.56, 0.2);
        /* titleSp omitted in Vault 42 */

        // 左墙后段实墙挂墙防爆排风面板 (0.025, 1.48, 1.25)
        const fumeHood = buildSafetyFumeHood();
        fumeHood.position.set(0.025, 1.48, 1.25);
        root.add(fumeHood);

        // 按规格布局
        if (cfg.cells === 1) {
          // 1格（净宽 4.00m，手工复装间）
          const lathe = buildMetalLathe(0.92);
          lathe.position.set(1.05, 0, 0.42);
          root.add(lathe);

          const press = buildAmmoPress(0);
          press.position.set(3.12, 0, 0.45);
          root.add(press);

          const bench = buildGunsmithBench(true);
          bench.position.set(1.26, 0, 2.25);
          root.add(bench);

          const crates = buildCrateStack(false);
          crates.position.set(3.08, 0, 2.25);
          root.add(crates);

          const lamp = buildIndustrialLamp(true);
          lamp.position.set(2.00, SPEC.clearH, 1.95);
          root.add(lamp);

          root.add(buildHazardStrip(3.6, 2.00, 1.25));
        } else if (cfg.cells === 2) {
          // 2格（净宽 8.25m，机加工与冲压车间）
          addPartitionMarker(root, 4.125);
          root.add(buildOverheadDuct(cfg.innerW, 2.52, 0.85));
          root.add(buildHazardStrip(3.4, 4.125, 1.90, Math.PI / 2));

          // 左半区：武器机加工区
          const lathe = buildMetalLathe(1.0);
          lathe.position.set(1.18, 0, 0.46);
          const drill = buildDrillMill();
          drill.position.set(3.10, 0, 0.48);
          const bench = buildGunsmithBench(true);
          bench.position.set(1.85, 0, 2.25);
          root.add(lathe, drill, bench);

          // 右半区：弹药冲压包装区
          const press1 = buildAmmoPress(0);
          press1.position.set(5.15, 0, 0.48);
          const press2 = buildAmmoPress(Math.PI);
          press2.position.set(6.75, 0, 0.48);
          const conv = buildAmmoConveyor(2.2);
          conv.position.set(5.95, 0, 1.92);
          const crates = buildCrateStack(true);
          crates.position.set(7.45, 0, 2.75);
          root.add(press1, press2, conv, crates, buildPowderDrum(4.78, 2.86));

          [2.0, 6.2].forEach((lx) => {
            const lamp = buildIndustrialLamp(true);
            lamp.position.set(lx, SPEC.clearH, 1.85);
            root.add(lamp);
          });
        } else {
          // 3格（净宽 12.75m，全自动弹药流水线工厂）
          addPartitionMarker(root, 4.125);
          addPartitionMarker(root, 8.625);
          root.add(buildOverheadDuct(cfg.innerW, 2.52, 0.80));
          root.add(buildHazardStrip(3.4, 4.125, 1.90, Math.PI / 2));
          root.add(buildHazardStrip(3.4, 8.625, 1.90, Math.PI / 2));

          // 左格：重型原料与熔铸加工区
          const l1 = buildMetalLathe(1.0); l1.position.set(1.12, 0, 0.46);
          const l2 = buildMetalLathe(1.0); l2.position.set(2.96, 0, 0.46);
          const rack = buildBrassRodRack(); rack.position.set(1.05, 0, 2.15);
          const weldBench = buildGunsmithBench(true); weldBench.position.set(2.85, 0, 2.25);
          root.add(l1, l2, rack, weldBench);

          // 中格：全自动弹药冲压流水线
          const p1 = buildAmmoPress(0); p1.position.set(5.05, 0, 0.50);
          const p2 = buildAmmoPress(Math.PI * 0.66); p2.position.set(6.38, 0, 0.50);
          const p3 = buildAmmoPress(Math.PI * 1.33); p3.position.set(7.71, 0, 0.50);
          const mainConv = buildAmmoConveyor(3.75); mainConv.position.set(6.38, 0, 1.88);
          root.add(p1, p2, p3, mainConv);

          // 背墙超大型日产弹药量与设备负荷看板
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

          // 右格：质检封装与成品区
          const qcBench = buildGunsmithBench(false); qcBench.position.set(9.85, 0, 2.18);
          const tallCrates = buildCrateStack(true); tallCrates.position.set(11.68, 0, 2.12);
          const cab1 = buildPowderCabinet(); cab1.position.set(9.65, 0, 0.36);
          const cab2 = buildPowderCabinet(); cab2.position.set(10.75, 0, 0.36);
          root.add(qcBench, tallCrates, cab1, cab2, buildPowderDrum(11.95, 0.62));

          [2.0, 6.38, 10.75].forEach((lx) => {
            const lamp = buildIndustrialLamp(true);
            lamp.position.set(lx, SPEC.clearH, 1.85);
            root.add(lamp);
          });
        }

        // 1.65m 参考人
        const human = buildRefHuman();
        human.position.set(cfg.cells === 1 ? 2.15 : cfg.innerW * 0.52, 0, 3.15);
        /* refHuman omitted in Vault 42 */
        refHumanGroups.push(human);

        // 3D 尺寸标尺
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

  return buildRoomWorkshop3D;
}
