  // === LAZY-LOADED SPINE 2D SKELETAL CHARACTER: 希儿 (SeeleSpine01, Spine 4.1.24) ===
  const SEELE_SPINE_ASSETS = {
    atlasUrl: 'assets/spine/SeeleSpine01.atlas',
    skelUrl: 'assets/spine/SeeleSpine01.skel',
    webpUrl: 'assets/spine/SeeleSpine01.webp'
  };

  const seeleSpine = {
    ready: false,
    loading: false,
    failed: false,
    canvas: null,
    ctx: null,
    renderer: null,
    skeleton: null,
    state: null,
    lastT: 0,
    bounds: null,
    animName: 'Attack'
  };

  function initSeeleSpine() {
    if (seeleSpine.ready || seeleSpine.loading || seeleSpine.failed) return;
    if (typeof spine === 'undefined' || !spine.TextureAtlas || !spine.SkeletonBinary) {
      // Retry softly if CDN script is still loading
      setTimeout(() => { if (!seeleSpine.ready && !seeleSpine.failed) initSeeleSpine(); }, 800);
      return;
    }
    seeleSpine.loading = true;
    const loadImg = url => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });

    Promise.all([
      fetch(SEELE_SPINE_ASSETS.atlasUrl).then(r => { if (!r.ok) throw new Error('atlas HTTP ' + r.status); return r.text(); }),
      fetch(SEELE_SPINE_ASSETS.skelUrl).then(r => { if (!r.ok) throw new Error('skel HTTP ' + r.status); return r.arrayBuffer(); }),
      loadImg(SEELE_SPINE_ASSETS.webpUrl)
    ]).then(([atlasTxt, skelBuf, img]) => {
      try {
        const c = document.createElement('canvas');
        c.width = 280; c.height = 280;
        const cctx = c.getContext('2d');

        // Build Spine 4.1 TextureAtlas backed by lazily fetched WebP image
        const atlas = new spine.TextureAtlas(atlasTxt);
        for (const page of atlas.pages) {
          page.setTexture(new spine.CanvasTexture(img));
        }

        const atlasLoader = new spine.AtlasAttachmentLoader(atlas);
        const skelBin = new spine.SkeletonBinary(atlasLoader);
        skelBin.scale = 0.25;
        const skelData = skelBin.readSkeletonData(new Uint8Array(skelBuf));

        const skeleton = new spine.Skeleton(skelData);
        const stateData = new spine.AnimationStateData(skelData);
        const animState = new spine.AnimationState(stateData);

        const preferred = skelData.animations.find(a => /attack|idle|stand|loop/i.test(a.name)) || skelData.animations[0];
        const animName = preferred ? preferred.name : '';
        if (animName) animState.setAnimation(0, animName, true);

        skeleton.setToSetupPose();
        skeleton.updateWorldTransform();
        const offset = new spine.Vector2();
        const size = new spine.Vector2();
        skeleton.getBounds(offset, size, []);

        const renderer = new spine.SkeletonRenderer(cctx);
        renderer.triangleRendering = true;

        seeleSpine.canvas = c;
        seeleSpine.ctx = cctx;
        seeleSpine.bounds = { x: offset.x, y: offset.y, w: Math.max(10, size.x), h: Math.max(10, size.y) };
        seeleSpine.animName = animName;

        // Bake a single crisp static pose ONCE (zero per-frame Spine CPU triangle overhead!)
        if (animName) { animState.update(0.18); animState.apply(skeleton); }
        skeleton.updateWorldTransform();
        const b = seeleSpine.bounds;
        const sc = Math.min((c.width * 0.86) / b.w, (c.height * 0.88) / b.h);
        const cx = b.x + b.w * 0.5;
        cctx.setTransform(1, 0, 0, 1, 0, 0);
        cctx.clearRect(0, 0, c.width, c.height);
        cctx.save();
        cctx.translate(c.width * 0.5, c.height - 12);
        cctx.scale(sc, -sc);
        cctx.translate(-cx, -b.y);
        renderer.draw(skeleton);
        cctx.restore();

        // Release runtime objects so GC can reclaim them immediately
        seeleSpine.renderer = null;
        seeleSpine.skeleton = null;
        seeleSpine.state = null;
        seeleSpine.lastT = performance.now();
        seeleSpine.loading = false;
        seeleSpine.ready = true;
      } catch (err) {
        console.warn('Seele Spine init failed:', err);
        seeleSpine.loading = false;
        seeleSpine.failed = true;
      }
    }).catch(err => {
      console.warn('Seele Spine asset fetch failed:', err);
      seeleSpine.loading = false;
      seeleSpine.failed = true;
    });
  }

  function stepSeeleSpineCanvas() {
    if (!seeleSpine.ready || !seeleSpine.state || !seeleSpine.skeleton || !seeleSpine.renderer) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - seeleSpine.lastT) / 1000));
    seeleSpine.lastT = now;

    const cctx = seeleSpine.ctx;
    const cw = seeleSpine.canvas.width, ch = seeleSpine.canvas.height;
    cctx.setTransform(1, 0, 0, 1, 0, 0);
    cctx.clearRect(0, 0, cw, ch);

    seeleSpine.state.update(dt);
    seeleSpine.state.apply(seeleSpine.skeleton);
    seeleSpine.skeleton.updateWorldTransform();

    // Auto-frame skeleton inside the 280x280 offscreen canvas with feet near bottom
    const b = seeleSpine.bounds;
    const sc = Math.min((cw * 0.86) / b.w, (ch * 0.88) / b.h);
    const cx = b.x + b.w * 0.5;
    cctx.save();
    cctx.translate(cw * 0.5, ch - 12);
    cctx.scale(sc, -sc);
    cctx.translate(-cx, -b.y);
    seeleSpine.renderer.draw(seeleSpine.skeleton);
    cctx.restore();
  }

  function drawSeeleDweller(d, x, y, highlight = false) {
    ctx.save();
    const dh = getDwellerVisualHeight() * 1.18;
    const bob = Math.abs(Math.sin(d.walkPhase || 0)) * 1.6;
    const py = y - bob;

    // Ground contact shadow
    ctx.fillStyle = highlight ? 'rgba(96,165,250,0.48)' : 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(x, y + 1, 14, 4.2, 0, 0, Math.PI * 2); ctx.fill();

    if (highlight) {
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(x, y + 1, 18, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    }

    if (seeleSpine.ready && seeleSpine.canvas) {
      ctx.save();
      ctx.translate(x, py + 4);
      if (d.dir && d.dir < 0) ctx.scale(-1, 1);
      ctx.drawImage(seeleSpine.canvas, -dh * 0.62, -dh, dh * 1.24, dh * 1.12);
      ctx.restore();
    } else {
      // Crisp stylized fallback while Spine 4.1 assets finish lazy-loading
      ctx.save();
      ctx.translate(x, py);
      ctx.fillStyle = '#1e293b'; ctx.fillRect(-5, -dh * 0.55, 10, dh * 0.55);
      ctx.fillStyle = '#38bdf8'; ctx.fillRect(-7, -dh * 0.42, 14, dh * 0.14);
      ctx.fillStyle = '#f5e1d0'; ctx.beginPath(); ctx.arc(0, -dh * 0.68, 7.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#312e81'; ctx.beginPath(); ctx.arc(0, -dh * 0.72, 7.6, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
      ctx.restore();
    }

    const headTop = py - dh * 0.96;
    ctx.fillStyle = '#93c5fd'; ctx.font = 'bold 10.5px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('🦋★', x, headTop - 3);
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

  function ensureSeeleInVault() {
    if (state.dwellers.some(d => d.uniqueLook === 'seele' || d.name === '希儿')) return;
    const room = state.rooms.find(r => r.type === 'science') || state.rooms.find(r => r.type === 'power') || state.rooms.find(r => r.type !== 'elevator' && r.type !== 'door') || state.rooms[0];
    const seele = makeDweller({
      name: '希儿',
      gender: 'F',
      legend: true,
      uniqueLook: 'seele',
      roomId: room ? room.id : null,
      special: { S:8, P:7, E:6, C:6, I:7, A:9, L:8 },
      weapon: 'seele_scythe',
      outfit: 'vault'
    });
    seele.uniqueLook = 'seele';
    seele.weapon = 'seele_scythe';
    seele.special = { S:8, P:7, E:6, C:6, I:7, A:9, L:8 };
    seele.say = '随蝴蝶一起消散吧…';
    seele.sayTimer = 5.5;
    state.dwellers.push(seele);
    if (state.codex && state.codex.dweller && !state.codex.dweller.includes('希儿')) {
      state.codex.dweller.push('希儿');
    }
    if (state.codex && state.codex.weapon && !state.codex.weapon.includes('seele_scythe')) {
      state.codex.weapon.push('seele_scythe');
    }
  }

  function ensureEllenInVault() {
    if (state.dwellers.some(d => d.uniqueLook === 'ellen' || d.name === '艾莲')) return;
    const room = state.rooms.find(r => r.type === 'diner') || state.rooms.find(r => r.type === 'quarters') || state.rooms.find(r => r.type !== 'elevator' && r.type !== 'door') || state.rooms[0];
    const ellen = makeDweller({
      name: '艾莲',
      gender: 'F',
      legend: true,
      uniqueLook: 'ellen',
      roomId: room ? room.id : null,
      special: { S:7, P:6, E:5, C:6, I:5, A:9, L:7 },
      weapon: 'ellen_shears',
      outfit: 'vault'
    });
    ellen.uniqueLook = 'ellen';
    ellen.weapon = 'ellen_shears';
    ellen.special = { S:7, P:6, E:5, C:6, I:5, A:9, L:7 };
    ellen.say = '真麻烦…快点收工吧';
    ellen.sayTimer = 5;
    state.dwellers.push(ellen);
    if (state.codex && state.codex.dweller && !state.codex.dweller.includes('艾莲')) {
      state.codex.dweller.push('艾莲');
    }
  }

  window.addEventListener('load', () => {
    if (!loadGame()) createInitialState();
    autoLandscapeCheck();
    ensureEllenInVault();
    ensureSeeleInVault();
    if (typeof runOfflineProgressIfNeeded === 'function') runOfflineProgressIfNeeded();
    ensureCodex(); updateCodexBadge();
    initElev3D();
    resize(); updateUI(); render();
    if (rafId) cancelAnimationFrame(rafId);
    lastT = performance.now();
    rafId = requestAnimationFrame(loop);
    // Lazy-load Spine assets after first frame paints so initial boot stays instantaneous
    setTimeout(initSeeleSpine, 60);
  });
