// Auto-ported from uploads/房间1.zip (ShelterDataCenter) for Vault 42 Three.js r128 engine
// Adapted with addStdFloorCeilingSlabs3D, buildAirlockSideWall3D, srgbTex, calEmissive, and zero extra PointLights.
import {
  srgbTex,
  calEmissive,
  buildAirlockSideWall3D,
  addStdFloorCeilingSlabs3D,
  mountRoomModel3D,
} from './room-adapter';

export function createDataCenter3D(THREE, ctx) {
  const {
    elev3d,
    addRoomUpgradeTrim,
    addIncidentEffects3D,
    hasAdjacentRoom,
  } = ctx;

  function buildRoomDataCenter3D(room, w, h, d) {
    const g = new THREE.Group();
    const cells = Math.max(1, Math.min(3, Math.round(room.width || 1)));
    const hasAdjLeft = hasAdjacentRoom ? hasAdjacentRoom(room, 'left') : false;
    const hasAdjRight = hasAdjacentRoom ? hasAdjacentRoom(room, 'right') : false;
    const leftDoorKey = `door:${room.row}:${room.col}`;
    const rightDoorKey = `door:${room.row}:${room.col + cells}`;
    const _roomMode = (room.mode === 'overload' ? 'overload' : 'normal');
    const _roomLevel = Math.max(1, Math.min(3, Math.round(room.level || 1)));

// ============================================================
      // 1. 统一建筑、门洞与分层防闪烁规范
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
        doorRearEnd: 1.90,
        doorFrontStart: 3.00,
        doorThickness: 0.06,
        doorOpenRatio: 0.85,
        backGap: 0.05,
        floorY: 0.00,
        floorBaseTopY: -0.025,
        dividerY: 0.005,
        grilleY: 0.012,
        thresholdY: 0.016,
        aisleLightY: 0.020,
        refHumanRingY: 0.032
      };

      const CELL_CONFIGS = [
        { cells: 1, innerW: 4.00, outerW: 4.50, title: '1格 边缘机房', offsetX: -12.00 },
        { cells: 2, innerW: 8.25, outerW: 8.75, title: '2格 双排冷通道机房', offsetX: -4.25 },
        { cells: 3, innerW: 12.75, outerW: 13.25, title: '3格 超算核心数据中心', offsetX: 8.75 }
      ];

      const state = {
        viewMode: 'all',      // '1' | '2' | '3' | 'all'
        loadMode: 'normal',   // 'normal' | 'overload'
        surfaceStyle: 'dark', // 'dark' | 'white'
        showRefHuman: false,
        showRulers: false,
        emissiveIntensity: calEmissive(0.84),
        panelExpanded: true
      };

      const registry = {
        doors: [],
        leds: [],
        fans: [],
        fiberMats: [],
        pulseRings: [],
        aisleMats: [],
        emissiveMats: [],
        roomWallMats: [],
        floorMats: [],
        ceilingMats: []
      };

      const refHumanGroups = [];
      const rulerGroups = [];
      // ============================================================
      // 3. 程序化 Canvas 纹理
      // ============================================================
      function makeTexture(w, h, drawFn, repeatX = 1, repeatY = 1) {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        drawFn(ctx, w, h);
        const tex = new THREE.CanvasTexture(canvas);
        srgbTex(THREE, tex);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.needsUpdate = true;
        return tex;
      }

      // 深海蓝 / 曜石黑防静电护墙板
      const dcWallTex = makeTexture(512, 512, (ctx, w, h) => {
        ctx.fillStyle = '#182230';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#0d141f';
        ctx.lineWidth = 4;
        for (let x = 0; x <= w; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let y = 0; y <= h; y += 128) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(0, h * 0.56, w, 6);
        ctx.fillStyle = '#1e2f44';
        ctx.fillRect(0, h * 0.58, w, h * 0.42);
      }, 2, 1);

      // 曜石黑防静电架空地板
      const dcFloorTex = makeTexture(512, 512, (ctx, w, h) => {
        ctx.fillStyle = '#101620';
        ctx.fillRect(0, 0, w, h);
        const s = 64;
        for (let y = 0; y < h; y += s) {
          for (let x = 0; x < w; x += s) {
            const alt = ((x / s + y / s) % 2) === 0;
            ctx.fillStyle = alt ? '#18212e' : '#131b26';
            ctx.fillRect(x + 2, y + 2, s - 4, s - 4);
          }
        }
        ctx.strokeStyle = '#070b12';
        ctx.lineWidth = 3;
        for (let i = 0; i <= w; i += s) {
          ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
        }
      }, 2, 2);

      // 防静电冲孔冷风循环格栅
      const grilleTex = makeTexture(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#020617';
        for (let y = 10; y < h; y += 16) {
          for (let x = 10; x < w; x += 16) {
            ctx.fillRect(x, y, 8, 8);
          }
        }
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.strokeRect(4, 4, w - 8, h - 8);
      }, 2, 1);

      // 黄黑防滑门槛条纹理
      const hazardStripeTex = makeTexture(256, 64, (ctx, w, h) => {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#14171c';
        for (let x = -h; x < w + h; x += 36) {
          ctx.beginPath();
          ctx.moveTo(x, h); ctx.lineTo(x + 18, h);
          ctx.lineTo(x + 18 + h * 0.75, 0); ctx.lineTo(x + h * 0.75, 0);
          ctx.closePath(); ctx.fill();
        }
      }, 4, 1);

      // 精密空调屏幕 Canvas
      const acCanvas = document.createElement('canvas');
      acCanvas.width = 256;
      acCanvas.height = 128;
      const acCtx = acCanvas.getContext('2d');
      function drawAcScreen(isOverload) {
        acCtx.fillStyle = '#06101a';
        acCtx.fillRect(0, 0, 256, 128);
        acCtx.strokeStyle = isOverload ? '#f59e0b' : '#22d3ee';
        acCtx.lineWidth = 4;
        acCtx.strokeRect(6, 6, 244, 116);
        acCtx.fillStyle = isOverload ? '#f87171' : '#22d3ee';
        acCtx.font = 'bold 40px monospace';
        acCtx.fillText(isOverload ? '36°C !' : '19°C', 20, 62);
        acCtx.fillStyle = isOverload ? '#fbbf24' : '#34d399';
        acCtx.font = 'bold 22px Inter, sans-serif';
        acCtx.fillText(isOverload ? 'HIGH LOAD FAN MAX' : 'OPTIMAL COOLING', 20, 102);
      }
      drawAcScreen(false);
      const acScreenTex = new THREE.CanvasTexture(acCanvas);
      srgbTex(THREE, acScreenTex);

      // 挂墙环控面板 Canvas
      const envCanvas = document.createElement('canvas');
      envCanvas.width = 256;
      envCanvas.height = 160;
      const envCtx = envCanvas.getContext('2d');
      function drawEnvPanel(isOverload) {
        envCtx.fillStyle = '#08101c';
        envCtx.fillRect(0, 0, 256, 160);
        envCtx.strokeStyle = isOverload ? '#ef4444' : '#22d3ee';
        envCtx.lineWidth = 4;
        envCtx.strokeRect(6, 6, 244, 148);
        envCtx.fillStyle = '#94a3b8';
        envCtx.font = 'bold 15px Inter, sans-serif';
        envCtx.fillText('ENV / UPS POWER MONITOR', 18, 32);
        envCtx.fillStyle = isOverload ? '#ef4444' : '#34d399';
        envCtx.font = 'bold 28px monospace';
        envCtx.fillText(isOverload ? 'LOAD 97% !' : 'LOAD 42%', 18, 78);
        envCtx.fillStyle = isOverload ? '#fbbf24' : '#38bdf8';
        envCtx.font = 'bold 22px monospace';
        envCtx.fillText(isOverload ? 'TEMP 36°C / WARN' : 'TEMP 19°C / 45%', 18, 122);
      }
      drawEnvPanel(false);
      const envScreenTex = new THREE.CanvasTexture(envCanvas);
      srgbTex(THREE, envScreenTex);

      // KVM 工作台双屏 Canvas（网络拓扑 + CPU 负载曲线）
      const kvmTex = makeTexture(512, 220, (ctx, w, h) => {
        ctx.fillStyle = '#050b14';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 3;
        ctx.strokeRect(6, 6, w / 2 - 12, h - 12);
        ctx.strokeRect(w / 2 + 6, 6, w / 2 - 12, h - 12);
        // 左屏：节点拓扑
        const pts = [[60, 60], [125, 110], [190, 58], [80, 165], [175, 165]];
        ctx.strokeStyle = '#0ea5e9'; ctx.lineWidth = 2;
        pts.forEach((p, i) => {
          pts.forEach((q, j) => {
            if (j > i && (i + j) % 2 === 1) {
              ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
            }
          });
        });
        pts.forEach((p) => {
          ctx.fillStyle = '#34d399';
          ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, Math.PI * 2); ctx.fill();
        });
        // 右屏：负载曲线
        ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const x = w / 2 + 20 + i * 14;
          const y = 150 - Math.sin(i * 0.6) * 38 - (i % 3) * 14;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = '#a5f3fc';
        ctx.font = 'bold 16px monospace';
        ctx.fillText('NODE MATRIX OK', 22, 32);
        ctx.fillText('CPU / RAM CURVE', w / 2 + 22, 32);
      });

      // 3格中格：全局网络拓扑与算力节点 LED 大屏
      const bigWallTex = makeTexture(640, 320, (ctx, w, h) => {
        ctx.fillStyle = '#060c17';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 5;
        ctx.strokeRect(8, 8, w - 16, h - 16);
        ctx.fillStyle = '#0c4a6e';
        ctx.fillRect(14, 14, w - 28, 44);
        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 22px Inter, PingFang SC, sans-serif';
        ctx.fillText('GLOBAL COMPUTE TOPOLOGY · 算力节点矩阵', 26, 44);

        // 矩阵点与连线
        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < 8; c++) {
            const x = 66 + c * 72;
            const y = 104 + r * 52;
            ctx.fillStyle = (r + c) % 5 === 0 ? '#34d399' : '#22d3ee';
            ctx.fillRect(x - 18, y - 10, 36, 20);
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 11px monospace';
            ctx.fillText(`N${r}${c}`, x - 8, y + 4);
          }
        }
      });

      function makeLabelSprite(text, bgColor = 'rgba(11,17,28,0.88)', textColor = '#a5f3fc', borderColor = 'rgba(34,211,238,0.65)') {
        const canvas = document.createElement('canvas');
        canvas.width = 360;
        canvas.height = 72;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = bgColor;
        ctx.beginPath(); ctx.roundRect(6, 6, 348, 60, 14); ctx.fill();
        ctx.strokeStyle = borderColor; ctx.lineWidth = 4; ctx.stroke();
        ctx.fillStyle = textColor;
        ctx.font = 'bold 26px Inter, PingFang SC, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(text, 180, 38);
        const tex = new THREE.CanvasTexture(canvas);
        srgbTex(THREE, tex);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
        sp.scale.set(1.75, 0.35, 1);
        sp.renderOrder = 10;
        return sp;
      }

      // ============================================================
      // 4. 共享材质库
      // ============================================================
      const mats = {
        obsidian: new THREE.MeshStandardMaterial({ color: 0x161c24, metalness: 0.62, roughness: 0.38 }),
        darkSteel: new THREE.MeshStandardMaterial({ color: 0x26303d, metalness: 0.72, roughness: 0.38 }),
        midSteel: new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.68, roughness: 0.35 }),
        blade: new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.32 }),
        safetyYellow: new THREE.MeshStandardMaterial({ color: 0xd99100, metalness: 0.22, roughness: 0.46 }),
        grille: new THREE.MeshStandardMaterial({
          map: grilleTex, roughness: 0.52, metalness: 0.68,
          polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
        }),
        hazard: new THREE.MeshStandardMaterial({
          map: hazardStripeTex, roughness: 0.65, metalness: 0.1,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        }),
        purpleFloor: new THREE.MeshBasicMaterial({
          color: 0x9333ea, transparent: true, opacity: 0.34,
          polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
        })
      };

      function createRoomMaterials() {
        const wallMat = new THREE.MeshStandardMaterial({ map: dcWallTex, color: 0xffffff, roughness: 0.78, metalness: 0.12 });
        const floorMat = new THREE.MeshStandardMaterial({ map: dcFloorTex, color: 0xffffff, roughness: 0.68, metalness: 0.20 });
        const ceilMat = new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: 0.85, metalness: 0.15 });
        registry.roomWallMats.push(wallMat);
        registry.floorMats.push(floorMat);
        registry.ceilingMats.push(ceilMat);
        return { wallMat, floorMat, ceilMat };
      }

      // ============================================================
      // 5. 核心公共构件：标准工业气密滑门 buildSideWallWithDoor()
      // ============================================================
      
      // ============================================================
      // 6. 五大核心子构件构建函数
      // ============================================================

      /**
       * 1) buildServerRack() — 42U 高密度服务器机柜 + 刀片层 + 呼吸闪烁 LED 矩阵
       */
      function buildServerRack(h = 2.08) {
        const g = new THREE.Group();
        const w = 0.68, d = 0.80;
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.obsidian);
        body.position.y = h / 2;
        body.castShadow = true; body.receiveShadow = true;
        g.add(body);

        // 顶部散热网孔饰边
        const vent = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.04, d - 0.16), mats.midSteel);
        vent.position.y = h + 0.02;
        g.add(vent);

        // 多层刀片服务器面板 + 冰蓝/翡翠绿 LED 状态灯条
        const rows = h < 1.6 ? 5 : 8;
        for (let i = 0; i < rows; i++) {
          const y = 0.22 + i * ((h - 0.36) / rows);
          const blade = new THREE.Mesh(new THREE.BoxGeometry(w - 0.10, 0.11, 0.03), mats.blade);
          blade.position.set(0, y, d / 2 + 0.016);
          g.add(blade);

          const isGreen = (i % 3 === 0);
          const ledMat = new THREE.MeshStandardMaterial({
            color: isGreen ? 0x34d399 : 0x22d3ee,
            emissive: isGreen ? 0x34d399 : 0x22d3ee,
            emissiveIntensity: state.emissiveIntensity,
            roughness: 0.2
          });
          const led = new THREE.Mesh(new THREE.BoxGeometry(w - 0.22, 0.022, 0.012), ledMat);
          led.position.set(0, y, d / 2 + 0.036);
          g.add(led);
          registry.leds.push({ mat: ledMat, isGreen, phase: Math.random() * Math.PI * 2 });
          registry.emissiveMats.push(ledMat);
        }
        return g;
      }

      /**
       * 2) buildCoolingUnit() — 精密空调散热机组（旋转扇叶 + 19°C OPTIMAL 微光屏）
       */
      function buildCoolingUnit() {
        const g = new THREE.Group();
        const w = 0.92, h = 2.08, d = 0.72;
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.darkSteel);
        body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true;
        g.add(body);

        // 内置旋转散热扇叶
        const fanPivot = new THREE.Group();
        fanPivot.position.set(0, 1.48, d / 2 + 0.02);
        const bladeMat = mats.midSteel;
        for (let i = 0; i < 4; i++) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.02), bladeMat);
          b.rotation.z = (i * Math.PI) / 4;
          fanPivot.add(b);
        }
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12), mats.obsidian);
        hub.rotation.x = Math.PI / 2;
        fanPivot.add(hub);
        g.add(fanPivot);
        registry.fans.push(fanPivot);

        // 19°C / OPTIMAL 微光屏
        const scrMat = new THREE.MeshStandardMaterial({
          map: acScreenTex, emissiveMap: acScreenTex, emissive: 0xffffff,
          emissiveIntensity: state.emissiveIntensity, roughness: 0.25,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.34), scrMat);
        scr.position.set(0, 0.86, d / 2 + 0.015);
        g.add(scr);
        registry.emissiveMats.push(scrMat);
        return g;
      }

      /**
       * 3) buildKvmConsole() — 运维监控双屏工作台
       */
      function buildKvmConsole(isDual = false) {
        const g = new THREE.Group();
        const w = isDual ? 1.85 : 1.05;
        const desk = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.56), mats.darkSteel);
        desk.position.y = 0.82; desk.castShadow = true;
        g.add(desk);

        [-w / 2 + 0.12, w / 2 - 0.12].forEach((x) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.80, 0.44), mats.midSteel);
          leg.position.set(x, 0.40, 0);
          g.add(leg);
        });

        const monitorBox = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.48, 0.05), mats.obsidian);
        monitorBox.position.set(0, 1.16, -0.14);
        const scrMat = new THREE.MeshStandardMaterial({
          map: kvmTex, emissiveMap: kvmTex, emissive: 0xffffff,
          emissiveIntensity: state.emissiveIntensity, roughness: 0.22,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.24, 0.40), scrMat);
        scr.position.set(0, 1.16, -0.102);
        g.add(monitorBox, scr);
        registry.emissiveMats.push(scrMat);
        return g;
      }

      /**
       * 4) buildFiberCableTray() — 顶置蓝色光纤走线桥架
       */
      function buildFiberCableTray(len = 3.2) {
        const g = new THREE.Group();
        const tray = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.34), mats.darkSteel);
        g.add(tray);

        const fiberMat = new THREE.MeshStandardMaterial({
          color: 0x0ea5e9, emissive: 0x22d3ee, emissiveIntensity: state.emissiveIntensity, roughness: 0.2
        });
        const strip1 = new THREE.Mesh(new THREE.BoxGeometry(len - 0.08, 0.035, 0.08), fiberMat);
        strip1.position.set(0, 0.04, -0.07);
        const strip2 = strip1.clone(); strip2.position.z = 0.07;
        g.add(strip1, strip2);
        registry.fiberMats.push(fiberMat);
        registry.emissiveMats.push(fiberMat);

        // 垂直下挂线缆
        [-len / 3, 0, len / 3].forEach((x) => {
          const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.38, 8), fiberMat);
          drop.position.set(x, -0.22, 0);
          g.add(drop);
        });
        return g;
      }

      /**
       * 5) buildEnvMonitorPanel() & buildFloorGrille() — 挂墙环控面板 & 地面冷风循环格栅
       */
      function buildEnvMonitorPanel() {
        const g = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.42, 0.56), mats.darkSteel);
        const scrMat = new THREE.MeshStandardMaterial({
          map: envScreenTex, emissiveMap: envScreenTex, emissive: 0xffffff,
          emissiveIntensity: state.emissiveIntensity, roughness: 0.25,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.30), scrMat);
        face.rotation.y = Math.PI / 2;
        face.position.x = 0.062;
        g.add(box, face);
        registry.emissiveMats.push(scrMat);
        return g;
      }

      function buildFloorGrille(w = 2.8, d = 0.78) {
        const g = new THREE.Group();
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), mats.grille);
        m.position.y = SPEC.grilleY;
        m.renderOrder = 2;
        g.add(m);
        return g;
      }

      // 大型 UPS 蓄电池柜
      function buildUpsCabinet() {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.98, 0.72), mats.midSteel);
        body.position.y = 0.99; body.castShadow = true;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.99, 0.09, 0.75), mats.hazard);
        stripe.position.y = 1.82;
        g.add(body, stripe);
        return g;
      }

      // 3格中格：八角形发光核心量子/主干路由柱
      function buildCoreRouterPillar() {
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.76, 0.24, 8), mats.darkSteel);
        base.position.y = 0.12;
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.95, 8), mats.obsidian);
        core.position.y = 1.20;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.60, 0.20, 8), mats.darkSteel);
        cap.position.y = 2.26;
        g.add(base, core, cap);

        [0.68, 1.20, 1.72].forEach((y, i) => {
          const rMat = new THREE.MeshStandardMaterial({
            color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: state.emissiveIntensity, roughness: 0.2
          });
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.035, 10, 8), rMat);
          ring.rotation.x = Math.PI / 2;
          ring.position.y = y;
          g.add(ring);
          registry.pulseRings.push({ mat: rMat, phase: i * 1.4 });
          registry.emissiveMats.push(rMat);
        });
        return g;
      }

      function buildPartitionMarker(xCenter) {
        const g = new THREE.Group();
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(SPEC.wallThick, SPEC.depth), mats.purpleFloor);
        strip.rotation.x = -Math.PI / 2;
        strip.position.set(xCenter, SPEC.dividerY, SPEC.depth / 2);
        strip.renderOrder = 1;
        g.add(strip);

        const lineGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(xCenter - SPEC.wallThick / 2, 0.02, 0.02),
          new THREE.Vector3(xCenter - SPEC.wallThick / 2, 0.02, SPEC.depth),
          new THREE.Vector3(xCenter - SPEC.wallThick / 2, SPEC.clearH, SPEC.depth),
          new THREE.Vector3(xCenter + SPEC.wallThick / 2, SPEC.clearH, SPEC.depth),
          new THREE.Vector3(xCenter + SPEC.wallThick / 2, 0.02, SPEC.depth),
          new THREE.Vector3(xCenter + SPEC.wallThick / 2, 0.02, 0.02)
        ]);
        const line = new THREE.Line(lineGeo, new THREE.LineDashedMaterial({ color: 0xa855f7, dashSize: 0.18, gapSize: 0.12 }));
        line.computeLineDistances();
        g.add(line);
        return g;
      }

      function buildRefHuman() {
        const g = new THREE.Group();
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65, metalness: 0.1 });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 24), new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = SPEC.refHumanRingY; ring.renderOrder = 4;
        const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.80, 10), bodyMat); legs.position.y = 0.42;
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.56, 12), bodyMat); torso.position.y = 1.08;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 14), bodyMat); head.position.y = 1.52;
        g.add(ring, legs, torso, head);
        return g;
      }

      function buildRoomRulers(cfg) {
        const g = new THREE.Group();
        const zFront = SPEC.depth + 0.58;
        const p1 = new THREE.Vector3(-SPEC.wallThick, 0.03, zFront);
        const p2 = new THREE.Vector3(cfg.innerW + SPEC.wallThick, 0.03, zFront);
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p1, p2]), new THREE.LineBasicMaterial({ color: 0x22d3ee })));
        const sp = makeLabelSprite(`${cfg.cells}格 外宽 ${cfg.outerW.toFixed(2)}m (净 ${cfg.innerW.toFixed(2)}m)`);
        sp.position.set(cfg.innerW / 2, 0.22, zFront);
        g.add(sp);
        return g;
      }

      // ============================================================
      // 7. 房间外壳与 1/2/3 格精确布局
      // ============================================================
      function buildRoomShell(cfg, hasAdjLeft, hasAdjRight, leftDoorKey, rightDoorKey) {
        const root = new THREE.Group();
        root.position.x = cfg.offsetX;
        const { wallMat, floorMat, ceilMat } = createRoomMaterials();

        const floorBase = new THREE.Mesh(new THREE.BoxGeometry(cfg.outerW, 0.175, SPEC.depth + 0.25), mats.obsidian);
        floorBase.position.set(cfg.innerW / 2, -0.1125, SPEC.depth / 2 - 0.125);
        floorBase.receiveShadow = true; root.add(floorBase);

        const backWall = new THREE.Mesh(new THREE.BoxGeometry(cfg.outerW, SPEC.clearH, SPEC.wallThick), wallMat);
        backWall.position.set(cfg.innerW / 2, SPEC.clearH / 2, -SPEC.wallThick / 2);
        backWall.castShadow = true; backWall.receiveShadow = true; root.add(backWall);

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

        const titleSp = makeLabelSprite(cfg.title, 'rgba(7,11,18,0.9)', '#a5f3fc', 'rgba(34,211,238,0.75)');
        titleSp.position.set(cfg.innerW / 2, SPEC.clearH + 0.56, SPEC.depth * 0.55);
        titleSp.scale.set(2.35, 0.44, 1);
        /* titleSp omitted in Vault 42 */

        if (cfg.cells === 1) {
          // ■ 1格（边缘机房）
          const env = buildEnvMonitorPanel(); env.position.set(0.025, 1.48, 1.25); root.add(env);

          [0.82, 1.55, 2.28].forEach((x) => {
            const rk = buildServerRack(2.08); rk.position.set(x, 0, 0.48); root.add(rk);
          });
          const ac = buildCoolingUnit(); ac.position.set(3.36, 0, 0.41); root.add(ac);

          const grille = buildFloorGrille(2.90, 0.72); grille.position.set(2.00, 0, 1.38); root.add(grille);
          const kvm = buildKvmConsole(false); kvm.position.set(2.00, 0, 2.25); root.add(kvm);
          const tray = buildFiberCableTray(3.0); tray.position.set(1.85, SPEC.clearH - 0.28, 0.48); root.add(tray);

          const ref = buildRefHuman(); ref.position.set(2.85, 0, 3.05); /* refHuman omitted in Vault 42 */ refHumanGroups.push(ref);
        } else if (cfg.cells === 2) {
          // ■ 2格（双排冷通道机房）
          root.add(buildPartitionMarker(4.125));
          const env = buildEnvMonitorPanel(); env.position.set(0.025, 1.48, 1.25); root.add(env);

          // 左半区：4组服务器机柜矩阵 A
          [0.68, 1.42, 2.16, 2.90].forEach((x) => {
            const rk = buildServerRack(2.08); rk.position.set(x, 0, 0.48); root.add(rk);
          });
          const trayA = buildFiberCableTray(3.2); trayA.position.set(1.85, SPEC.clearH - 0.28, 0.48); root.add(trayA);

          // 中线跨接主干桥架 + 冷通道灯带
          const trayMid = buildFiberCableTray(2.2); trayMid.position.set(4.125, SPEC.clearH - 0.28, 0.48); root.add(trayMid);
          const aisleMat = new THREE.MeshStandardMaterial({
            color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: state.emissiveIntensity, roughness: 0.2,
            polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
          });
          const aisleStrip = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.008, 0.08), aisleMat);
          aisleStrip.position.set(4.125, SPEC.aisleLightY, 1.42);
          aisleStrip.renderOrder = 3;
          root.add(aisleStrip);
          registry.aisleMats.push(aisleMat);
          registry.emissiveMats.push(aisleMat);

          // 右半区：2组机柜 + 精密空调 + UPS 蓄电池柜 + KVM 工作台
          [4.92, 5.66].forEach((x) => {
            const rk = buildServerRack(2.08); rk.position.set(x, 0, 0.48); root.add(rk);
          });
          const ac = buildCoolingUnit(); ac.position.set(6.58, 0, 0.42); root.add(ac);
          const ups = buildUpsCabinet(); ups.position.set(7.58, 0, 0.42); root.add(ups);

          const grille = buildFloorGrille(6.6, 0.72); grille.position.set(4.125, 0, 1.38); root.add(grille);
          const kvm = buildKvmConsole(true); kvm.position.set(5.95, 0, 2.38); root.add(kvm);

          const ref = buildRefHuman(); ref.position.set(4.12, 0, 3.12); /* refHuman omitted in Vault 42 */ refHumanGroups.push(ref);
        } else {
          // ■ 3格（超算核心数据中心）
          root.add(buildPartitionMarker(4.125));
          root.add(buildPartitionMarker(8.625));
          const env = buildEnvMonitorPanel(); env.position.set(0.025, 1.48, 1.25); root.add(env);

          // 左格：4组高密度机柜 + 前景2组面对面矮机柜
          [0.68, 1.42, 2.16, 2.90].forEach((x) => {
            const rk = buildServerRack(2.08); rk.position.set(x, 0, 0.48); root.add(rk);
          });
          [1.25, 2.25].forEach((x) => {
            const rkShort = buildServerRack(1.32); rkShort.position.set(x, 0, 2.48); rkShort.rotation.y = Math.PI; root.add(rkShort);
          });
          const gL = buildFloorGrille(3.1, 0.76); gL.position.set(1.85, 0, 1.50); root.add(gL);
          const trayL = buildFiberCableTray(3.2); trayL.position.set(1.85, SPEC.clearH - 0.28, 0.48); root.add(trayL);

          // 中格：全局拓扑 LED 大屏 + 核心量子/路由柱 + 双联监控席位
          const bigFrame = new THREE.Mesh(new THREE.BoxGeometry(3.45, 1.72, 0.08), mats.darkSteel);
          bigFrame.position.set(6.375, 1.66, SPEC.backGap + 0.04);
          const bigFace = new THREE.Mesh(
            new THREE.PlaneGeometry(3.30, 1.58),
            new THREE.MeshStandardMaterial({
              map: bigWallTex, emissiveMap: bigWallTex, emissive: 0xffffff,
              emissiveIntensity: state.emissiveIntensity, roughness: 0.22,
              polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
            })
          );
          bigFace.position.set(6.375, 1.66, SPEC.backGap + 0.095);
          root.add(bigFrame, bigFace);
          registry.emissiveMats.push(bigFace.material);

          const pillar = buildCoreRouterPillar(); pillar.position.set(6.375, 0, 1.85); root.add(pillar);
          const kvmDual = buildKvmConsole(true); kvmDual.position.set(6.375, 0, 3.05); root.add(kvmDual);

          // 右格：2组精密空调 + 3组机柜 + UPS + 主干光纤桥架
          const ac1 = buildCoolingUnit(); ac1.position.set(9.38, 0, 0.42);
          const ac2 = buildCoolingUnit(); ac2.position.set(10.36, 0, 0.42);
          root.add(ac1, ac2);
          [11.24, 11.96].forEach((x) => {
            const rk = buildServerRack(2.08); rk.position.set(x, 0, 0.48); root.add(rk);
          });
          const rkR = buildServerRack(2.08); rkR.position.set(11.35, 0, 2.38); rkR.rotation.y = Math.PI; root.add(rkR);
          const upsR = buildUpsCabinet(); upsR.position.set(9.85, 0, 2.48); root.add(upsR);
          const gR = buildFloorGrille(3.1, 0.72); gR.position.set(10.75, 0, 1.48); root.add(gR);
          const trayR = buildFiberCableTray(3.4); trayR.position.set(10.75, SPEC.clearH - 0.28, 0.48); root.add(trayR);

          const ref = buildRefHuman(); ref.position.set(8.25, 0, 3.15); /* refHuman omitted in Vault 42 */ refHumanGroups.push(ref);
        }

        const ruler = buildRoomRulers(cfg);
        /* ruler omitted in Vault 42 */ rulerGroups.push(ruler);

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

  return buildRoomDataCenter3D;
}
