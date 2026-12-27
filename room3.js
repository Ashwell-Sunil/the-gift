(function () {
  "use strict";

  const T = THREE;
  const canvas = document.getElementById("game-canvas");
  const infoBtn = document.getElementById("r1-info-btn");
  const controlsPanel = document.getElementById("r1-controls-panel");
  const objectiveEl = document.getElementById("r1-objective");
  const crosshairEl = document.getElementById("crosshair");
  const itemLabelEl = document.getElementById("r1-item-label");

  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = false;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  const scene = new T.Scene();
  scene.background = new T.Color(0x161412);
  scene.fog = new T.FogExp2(0x161412, 0.014);

  const camera = new T.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.04, 260);
  camera.rotation.order = "YXZ";

  // Warm interior lighting so wall, floor, ceiling, and beam textures read clearly in every room
  const hemi = new T.HemisphereLight(0xffe8cc, 0x2c2620, 0.95);
  scene.add(hemi);

  const keyLight = new T.DirectionalLight(0xfff0da, 0.65);
  keyLight.position.set(8, 16, -6);
  scene.add(keyLight);

  const extSunLight = new T.DirectionalLight(0xfff4e2, 0.0);
  extSunLight.position.set(22, 24, 18);
  extSunLight.target.position.set(-9.24, 2.60, 12.0);
  extSunLight.castShadow = true;
  extSunLight.shadow.mapSize.set(1024, 1024);
  extSunLight.shadow.radius = 4.0;
  extSunLight.shadow.bias = -0.0012;
  extSunLight.shadow.normalBias = 0.045;
  extSunLight.shadow.camera.left = -36;
  extSunLight.shadow.camera.right = 36;
  extSunLight.shadow.camera.top = 36;
  extSunLight.shadow.camera.bottom = -36;
  extSunLight.shadow.camera.near = 2;
  extSunLight.shadow.camera.far = 96;
  scene.add(extSunLight);
  scene.add(extSunLight.target);

  const MAX_POINT_LIGHTS = 6;
  const virtualLights = [];
  const pointPool = [];
  for (let i = 0; i < MAX_POINT_LIGHTS; i++) {
    const pl = new T.PointLight(0xffdfb8, 0, 10, 1.4);
    scene.add(pl);
    pointPool.push(pl);
  }

  function addRoomLight(x, y, z, intensity, dist, color = 0xffdfb8, decay = 1.4) {
    const vl = { position: new T.Vector3(x, y, z), color, intensity, distance: dist, decay, _score: 0 };
    virtualLights.push(vl);
    return vl;
  }

  const rankedLights = [];
  function syncActiveLights(px, py, pz) {
    rankedLights.length = 0;
    for (let i = 0; i < virtualLights.length; i++) {
      const vl = virtualLights[i];
      if (vl.intensity <= 0.01) continue;
      const dx = vl.position.x - px;
      const dy = vl.position.y - py;
      const dz = vl.position.z - pz;
      const reach = vl.distance * vl.distance + 4.0;
      vl._score = (vl.intensity * reach) / (dx * dx + dy * dy + dz * dz + 2.0);
      rankedLights.push(vl);
    }
    rankedLights.sort((a, b) => b._score - a._score);
    for (let i = 0; i < MAX_POINT_LIGHTS; i++) {
      const pl = pointPool[i];
      if (i < rankedLights.length) {
        const src = rankedLights[i];
        pl.position.copy(src.position);
        pl.color.setHex(src.color);
        pl.intensity = src.intensity;
        pl.distance = src.distance;
        pl.decay = src.decay;
      } else {
        pl.intensity = 0;
      }
    }
  }

  addRoomLight(-9.24, 5.10, -10.44, 12, 18); // Upstairs Hall ceiling dome fill
  addRoomLight(-7.45, 4.15, -10.30, 8.5, 11); // Christmas Tree warm glow
  addRoomLight(-5.70, 4.28, -7.75, 5.5, 9);   // East Sconce 1
  addRoomLight(-5.70, 4.28, -9.95, 5.5, 9);   // East Sconce 2
  addRoomLight(-15.48, 5.10, -12.56, 7.5, 11); // Gift Store fill
  const giftLanternLight = addRoomLight(-14.08, 4.25, -14.28, 8.5, 10, 0xffcf82, 1.45);
  const pinkPotionLight = addRoomLight(-15.10, 3.00, -14.72, 0, 4.2, 0xff4da6, 1.5);
  addRoomLight(-16.73, 5.10, -7.88, 12, 14); // Kitchen
  const fridgeLight = addRoomLight(-15.88, 3.62, -9.85, 0, 2.4, 0xdff5ff, 1.5);
  addRoomLight(-9.24, 5.10, -18.43, 8, 12);  // Bedroom fill
  const bedLampPt = addRoomLight(-11.94, 4.02, -19.50, 8.5, 7.5, 0xffcf82, 1.5);
  addRoomLight(0.0, 5.10, -9.44, 12, 22);    // Room 2 Hall

  const player = {
    x: -3.1,
    y: 4.22,
    z: -14.62,
    yaw: Math.PI / 2, // face -X straight through the balcony doorway into Upstairs Hall
    pitch: -0.05,
    keys: {}
  };

  let playerBaseY = 2.60;
  let flyOffset = 0.0;
  let upstairsCeilingObj = null;
  let upstairsBeamsObj = null;

  const DOOR_DEFS = {
    Upstairs_Main_Door: { label: "Main Door", openAngle: -1.55, partner: "Upstairs_Main_Door_R" },
    Upstairs_Main_Door_R: { label: "Main Door", openAngle: 1.55, partner: "Upstairs_Main_Door" },
    Kitchen_Door: { label: "Kitchen Door", openAngle: 1.60 },
    GiftStore_Door: { label: "Gift Store Door", openAngle: 1.60 },
    Bedroom_Door: { label: "Bedroom Door", openAngle: 1.60 },
    Bedroom_Vault_Door: { label: "Vault Door", openAngle: -1.75 },
    GiftStore_Vault_Door: { label: "Vault Door", openAngle: -1.75 },
    Hall_Wardrobe_Door_L: { label: "Wardrobe Door", openAngle: -1.55, partner: "Hall_Wardrobe_Door_R" },
    Hall_Wardrobe_Door_R: { label: "Wardrobe Door", openAngle: 1.55, partner: "Hall_Wardrobe_Door_L" },
    Hall_Clock_Door: { label: "Clock Door", openAngle: -1.50 },
    Kitchen_Cab_Door_1: { label: "Cabinet Door", openAngle: -1.65 },
    Kitchen_Cab_Door_2: { label: "Cabinet Door", openAngle: 1.65 },
    Kitchen_Cab_Door_3: { label: "Cabinet Door", openAngle: -1.65 },
    Kitchen_Cab_Door_4: { label: "Cabinet Door", openAngle: -1.65 },
    Kitchen_Cab_Door_5: { label: "Cabinet Door", openAngle: 1.65 },
    Kitchen_Fridge_Door_Top: { label: "Freezer Door", openAngle: 1.70 },
    Kitchen_Fridge_Door_Bot: { label: "Fridge Door", openAngle: 1.70 }
  };
  const DOOR_FRAMES = new Set([
    "Upstairs_Main_Door_Frame",
    "Kitchen_Door_Frame",
    "GiftStore_Door_Frame",
    "Bedroom_Door_Frame"
  ]);

  let pillowObj = null, pillowMoved = false, pillowT = 0;
  const pillowRestPos = new T.Vector3();
  let frameObj = null, frameMoved = false, frameRestingOnFloor = false;
  let frameVx = 0, frameVy = 0, frameVz = 0;
  const frameRestPos = new T.Vector3();
  let portraitMat = null, portraitSet = null;
  let carrotBodyObj = null, carrotLeavesObj = null, carrotTaken = false;
  let giftBoxObj = null, giftBoxMoved = false, giftBoxT = 0;
  const giftBoxRestPos = new T.Vector3();
  let antideerPotionObj = null, antideerPotionSprite = null, potionTaken = false;
  let gunBarrelObj = null, barrelTaken = false;
  let ammoBoxObj = null, ammoTaken = false;
  let clockPendulumObj = null;
  let activeHideSpot = null;
  const hideSavedState = { x: 0, y: 0, z: 0, baseY: 2.60, fly: 0, yaw: 0, pitch: 0 };
  const propMeshes = [];

  const doors = {};
  const doorMeshes = [];
  const raycaster = new T.Raycaster();
  const rayCenter = new T.Vector2(0, 0);
  const labelPos = new T.Vector3();
  const labelProj = new T.Vector3();
  const tmpBox = new T.Box3();

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  function resetPlayer() {
    player.x = -3.1;
    player.y = 4.22;
    player.z = -14.62;
    player.yaw = Math.PI / 2;
    player.pitch = -0.05;
    playerBaseY = 2.60;
    flyOffset = 0.0;
    for (const k in doors) {
      doors[k].open = false;
      doors[k].angle = 0;
      doors[k].obj.rotation.y = 0;
    }
    pillowMoved = false; pillowT = 0;
    if (pillowObj) { pillowObj.position.copy(pillowRestPos); pillowObj.rotation.set(0, 0, -0.10); }
    frameMoved = false; frameRestingOnFloor = false;
    frameVx = 0; frameVy = 0; frameVz = 0;
    if (frameObj) { frameObj.position.copy(frameRestPos); frameObj.rotation.set(0, 0, 0); }
    setPortraitEvil(false);
    carrotTaken = false;
    if (carrotBodyObj) carrotBodyObj.visible = true;
    if (carrotLeavesObj) carrotLeavesObj.visible = true;
    giftBoxMoved = false; giftBoxT = 0;
    if (giftBoxObj) { giftBoxObj.position.copy(giftBoxRestPos); giftBoxObj.rotation.set(0, 0, 0); }
    potionTaken = false;
    if (antideerPotionObj) antideerPotionObj.visible = true;
    if (antideerPotionSprite) antideerPotionSprite.visible = false;
    barrelTaken = false;
    if (gunBarrelObj) gunBarrelObj.visible = true;
    ammoTaken = false;
    if (ammoBoxObj) ammoBoxObj.visible = true;
    activeHideSpot = null;
  }

  function setPortraitEvil(evil) {
    if (!portraitMat || !portraitSet) return;
    portraitMat.map = evil ? portraitSet.evilMap : portraitSet.normalMap;
    portraitMat.emissiveMap = evil ? portraitSet.evilEmissiveMap : null;
    portraitMat.emissive.setHex(evil ? 0xff1e1e : 0x000000);
    portraitMat.emissiveIntensity = evil ? 2.4 : 0.0;
    portraitMat.needsUpdate = true;
  }

  function createPortraitTextureSet() {
    const W = 512, H = 560;
    const normCanvas = document.createElement("canvas");
    normCanvas.width = W; normCanvas.height = H;
    const normCtx = normCanvas.getContext("2d");

    const evilCanvas = document.createElement("canvas");
    evilCanvas.width = W; evilCanvas.height = H;
    const evilCtx = evilCanvas.getContext("2d");

    const glowCanvas = document.createElement("canvas");
    glowCanvas.width = W; glowCanvas.height = H;
    const glowCtx = glowCanvas.getContext("2d");

    const normalMap = new T.CanvasTexture(normCanvas);
    normalMap.colorSpace = T.SRGBColorSpace;
    normalMap.flipY = false;

    const evilMap = new T.CanvasTexture(evilCanvas);
    evilMap.colorSpace = T.SRGBColorSpace;
    evilMap.flipY = false;

    const evilEmissiveMap = new T.CanvasTexture(glowCanvas);
    evilEmissiveMap.colorSpace = T.SRGBColorSpace;
    evilEmissiveMap.flipY = false;

    const drawEvilOverlay = (ctx, isEmissiveMask) => {
      // Exact eye coordinates measured on assets/bedroom_cat_portrait.jpg (387x445)
      const eyes = [
        { cx: 0.520 * W, cy: 0.352 * H, rx: 0.056 * W, ry: 0.036 * H },
        { cx: 0.736 * W, cy: 0.317 * H, rx: 0.044 * W, ry: 0.038 * H }
      ];
      eyes.forEach(({ cx, cy, rx, ry }) => {
        const g = ctx.createRadialGradient(cx, cy, rx * 0.15, cx, cy, rx * 1.9);
        g.addColorStop(0, "rgba(255, 40, 20, 1.0)");
        g.addColorStop(0.5, "rgba(255, 10, 10, 0.92)");
        g.addColorStop(1, "rgba(220, 0, 0, 0.0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, rx * 1.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ff241c";
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, -0.14, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ff8060";
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * 0.55, ry * 0.60, -0.14, 0, Math.PI * 2);
        ctx.fill();

        if (!isEmissiveMask) {
          ctx.fillStyle = "#0b0202";
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx * 0.22, ry * 0.85, -0.14, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Sinister wide fanged grin right under pink nose (0.672, 0.386)
      if (!isEmissiveMask) {
        ctx.save();
        ctx.translate(0.655 * W, 0.422 * H);
        ctx.rotate(-0.14);
        const mw = 0.115 * W;
        const mh = 0.036 * H;
        ctx.fillStyle = "#0e0204";
        ctx.beginPath();
        ctx.moveTo(-mw, -mh * 0.75);
        ctx.quadraticCurveTo(0, mh * 0.30, mw, -mh * 0.75);
        ctx.quadraticCurveTo(0, mh * 1.45, -mw, -mh * 0.75);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#fff4eb";
        const nTeeth = 6;
        for (let i = 0; i < nTeeth; i++) {
          const tx = -mw * 0.82 + (i + 0.5) * (mw * 1.64 / nTeeth);
          const tw = (mw * 1.35) / nTeeth;
          ctx.beginPath();
          ctx.moveTo(tx - tw * 0.45, -mh * 0.15);
          ctx.lineTo(tx + tw * 0.45, -mh * 0.15);
          ctx.lineTo(tx, mh * 0.55);
          ctx.closePath();
          ctx.fill();
        }
        ctx.strokeStyle = "#5a060a";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
    };

    normCtx.fillStyle = "#2b2b2e"; normCtx.fillRect(0, 0, W, H);
    evilCtx.fillStyle = "#2b2b2e"; evilCtx.fillRect(0, 0, W, H);
    glowCtx.fillStyle = "#000000"; glowCtx.fillRect(0, 0, W, H);
    drawEvilOverlay(evilCtx, false);
    drawEvilOverlay(glowCtx, true);

    const img = new Image();
    img.onload = () => {
      normCtx.drawImage(img, 0, 0, W, H);
      evilCtx.drawImage(img, 0, 0, W, H);
      glowCtx.fillStyle = "#000000";
      glowCtx.fillRect(0, 0, W, H);
      drawEvilOverlay(evilCtx, false);
      drawEvilOverlay(glowCtx, true);
      normalMap.needsUpdate = true;
      evilMap.needsUpdate = true;
      evilEmissiveMap.needsUpdate = true;
    };
    img.src = "assets/bedroom_cat_portrait.jpg";

    return { normalMap, evilMap, evilEmissiveMap };
  }

  function createSnowWindowTexture() {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 512;
    const ctx = c.getContext("2d");
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;

    const applyFrostEffect = () => {
      // Soft icy frost wash + frosted edge vignette + gentle mist
      const wash = ctx.createRadialGradient(256, 256, 60, 256, 256, 360);
      wash.addColorStop(0, "rgba(225, 238, 250, 0.24)");
      wash.addColorStop(0.68, "rgba(228, 240, 252, 0.38)");
      wash.addColorStop(1, "rgba(238, 247, 255, 0.72)");
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, 512, 512);

      // Subtle crystalline frost speckles near edges/corners
      for (let i = 0; i < 160; i++) {
        const fx = ((i * 97 + 13) % 504) + 4;
        const fy = ((i * 193 + 29) % 504) + 4;
        const edgeDist = Math.min(fx, 512 - fx, fy, 512 - fy);
        const alpha = edgeDist < 120 ? (0.08 + (1 - edgeDist / 120) * 0.22) : 0.04;
        ctx.fillStyle = `rgba(246, 251, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(fx, fy, (i % 3) + 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      tex.needsUpdate = true;
    };

    ctx.fillStyle = "#b8cde0";
    ctx.fillRect(0, 0, 512, 512);
    applyFrostEffect();

    const img = new Image();
    img.onload = () => {
      ctx.save();
      ctx.clearRect(0, 0, 512, 512);
      if ("filter" in ctx) ctx.filter = "blur(2.4px) saturate(0.88) brightness(1.06)";
      ctx.drawImage(img, -8, -8, 528, 528);
      ctx.restore();
      applyFrostEffect();
    };
    img.src = "assets/bedroom_window_bg.jpg";
    return tex;
  }

  function createPinkPotionTextures(renderer) {
    const W = 512, H = 512;
    const diffCv = document.createElement("canvas");
    diffCv.width = W; diffCv.height = H;
    const emCv = document.createElement("canvas");
    emCv.width = W; emCv.height = H;
    const dx = diffCv.getContext("2d");
    const ex = emCv.getContext("2d");
    ex.fillStyle = "#000000";
    ex.fillRect(0, 0, W, H);

    // 1. Cork stopper (top band y=0..72)
    dx.fillStyle = "#966944";
    dx.fillRect(0, 0, W, 72);
    for (let i = 0; i < 160; i++) {
      dx.fillStyle = i % 2 ? "#734d2e" : "#b5855c";
      dx.fillRect(((i * 73) % W), ((i * 19) % 68), 4 + (i % 5), 3 + (i % 3));
    }

    // 2. Frosted glass neck (y=72..149)
    const nGrad = dx.createLinearGradient(0, 72, 0, 149);
    nGrad.addColorStop(0, "#e6dce6");
    nGrad.addColorStop(0.5, "#baaaba");
    nGrad.addColorStop(1, "#f2dce9");
    dx.fillStyle = nGrad;
    dx.fillRect(0, 72, W, 77);
    ex.fillStyle = "#3a0e28";
    ex.fillRect(0, 130, W, 19);

    // 3. Vivid smooth pink liquid belly (y=149..512)
    const gGrad = dx.createLinearGradient(0, 149, 0, 512);
    gGrad.addColorStop(0.0, "#d4649c");
    gGrad.addColorStop(0.20, "#ff5eb2");
    gGrad.addColorStop(0.52, "#ffa8da");
    gGrad.addColorStop(0.85, "#e84292");
    gGrad.addColorStop(1.0, "#9c1e5c");
    dx.fillStyle = gGrad;
    dx.fillRect(0, 149, W, 363);

    const egGrad = ex.createLinearGradient(0, 165, 0, 505);
    egGrad.addColorStop(0.0, "#380922");
    egGrad.addColorStop(0.22, "#ea2e8c");
    egGrad.addColorStop(0.55, "#ff7ec6");
    egGrad.addColorStop(0.88, "#df2882");
    egGrad.addColorStop(1.0, "#5c0c34");
    ex.fillStyle = egGrad;
    ex.fillRect(0, 165, W, 340);

    // 4. Crisp deer head & branching antler logo on front & back
    const drawAntlerCrest = (ctx, cx, cy, sc, strokeCol, fillCol) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);
      ctx.strokeStyle = strokeCol;
      ctx.fillStyle = fillCol;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(0, 32); ctx.lineTo(-14, 10); ctx.lineTo(-18, -6); ctx.lineTo(-32, -16);
      ctx.lineTo(-14, -18); ctx.lineTo(0, -22); ctx.lineTo(14, -18); ctx.lineTo(32, -16);
      ctx.lineTo(18, -6); ctx.lineTo(14, 10); ctx.closePath(); ctx.fill();
      for (const sx of [-1, 1]) {
        ctx.lineWidth = 4.6;
        ctx.beginPath(); ctx.moveTo(sx * 9, -18); ctx.quadraticCurveTo(sx * 24, -34, sx * 30, -64); ctx.stroke();
        ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(sx * 16, -28); ctx.lineTo(sx * 6, -42); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sx * 24, -42); ctx.lineTo(sx * 13, -55); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sx * 27, -50); ctx.lineTo(sx * 40, -60); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sx * 29, -56); ctx.lineTo(sx * 22, -68); ctx.stroke();
      }
      ctx.restore();
    };
    for (const lx of [128, 384]) {
      drawAntlerCrest(dx, lx, 345, 1.32, "#4a0c28", "#581030");
      drawAntlerCrest(ex, lx, 345, 1.32, "#1c030e", "#1c030e");
    }

    const map = new T.CanvasTexture(diffCv);
    map.flipY = false; map.colorSpace = T.SRGBColorSpace;
    map.wrapS = T.RepeatWrapping; map.wrapT = T.ClampToEdgeWrapping;
    const emissiveMap = new T.CanvasTexture(emCv);
    emissiveMap.flipY = false; emissiveMap.colorSpace = T.SRGBColorSpace;
    emissiveMap.wrapS = T.RepeatWrapping; emissiveMap.wrapT = T.ClampToEdgeWrapping;
    if (renderer && renderer.capabilities) {
      const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      map.anisotropy = aniso; emissiveMap.anisotropy = aniso;
    }
    return { map, emissiveMap };
  }

  function createPinkBloomTexture() {
    const sz = 256;
    const cv = document.createElement("canvas");
    cv.width = sz; cv.height = sz;
    const cx = cv.getContext("2d");
    const gr = cx.createRadialGradient(sz * 0.5, sz * 0.5, 4, sz * 0.5, sz * 0.5, sz * 0.5);
    gr.addColorStop(0.0, "rgba(255, 196, 232, 0.92)");
    gr.addColorStop(0.28, "rgba(255, 102, 186, 0.52)");
    gr.addColorStop(0.64, "rgba(245, 58, 152, 0.16)");
    gr.addColorStop(1.0, "rgba(235, 36, 130, 0.0)");
    cx.fillStyle = gr;
    cx.fillRect(0, 0, sz, sz);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function createGiftWrapTexture(kind) {
    const S = 256;
    const cv = document.createElement("canvas");
    cv.width = S; cv.height = S;
    const ctx = cv.getContext("2d");
    if (kind === "red") {
      ctx.fillStyle = "#b82422";
      ctx.fillRect(0, 0, S, S);
      // Subtle woven diagonal paper stripe + festive gold diamond stars
      ctx.strokeStyle = "rgba(255, 228, 175, 0.22)";
      ctx.lineWidth = 3;
      for (let i = -S; i < S * 2; i += 32) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + S, S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(i, S); ctx.lineTo(i + S, 0); ctx.stroke();
      }
      ctx.fillStyle = "#f2cc68";
      for (let y = 16; y < S; y += 32) {
        for (let x = 16; x < S; x += 32) {
          ctx.beginPath();
          ctx.moveTo(x, y - 5); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 4, y);
          ctx.closePath(); ctx.fill();
        }
      }
    } else if (kind === "green") {
      ctx.fillStyle = "#226831";
      ctx.fillRect(0, 0, S, S);
      // Tartan plaid weave with dark evergreen + crimson + gold accent lines
      ctx.fillStyle = "rgba(18, 52, 24, 0.55)";
      for (let i = 0; i < S; i += 64) {
        ctx.fillRect(i, 0, 22, S);
        ctx.fillRect(0, i, S, 22);
      }
      ctx.strokeStyle = "rgba(218, 56, 48, 0.65)";
      ctx.lineWidth = 4;
      for (let i = 36; i < S; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(S, i); ctx.stroke();
      }
      ctx.strokeStyle = "rgba(244, 206, 108, 0.55)";
      ctx.lineWidth = 2;
      for (let i = 10; i < S; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(S, i); ctx.stroke();
      }
    } else if (kind === "blue") {
      ctx.fillStyle = "#234e88";
      ctx.fillRect(0, 0, S, S);
      // Winter snowflake stars & snow dots
      ctx.strokeStyle = "rgba(225, 240, 255, 0.72)";
      ctx.lineWidth = 2.2;
      for (let y = 24; y < S; y += 48) {
        for (let x = ((y / 48) % 2 ? 24 : 0) + 12; x < S; x += 48) {
          for (let a = 0; a < 3; a++) {
            const ang = (a * Math.PI) / 3;
            ctx.beginPath();
            ctx.moveTo(x - Math.cos(ang) * 9, y - Math.sin(ang) * 9);
            ctx.lineTo(x + Math.cos(ang) * 9, y + Math.sin(ang) * 9);
            ctx.stroke();
          }
        }
      }
      ctx.fillStyle = "rgba(240, 248, 255, 0.55)";
      for (let i = 0; i < 40; i++) {
        ctx.beginPath();
        ctx.arc(((i * 67 + 11) % (S - 8)) + 4, ((i * 113 + 7) % (S - 8)) + 4, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Satin ribbon weave sheen + stitched edge stripe
      const base = kind === "rib_gold" ? "#d9a32c" : (kind === "rib_red" ? "#d22422" : "#257a34");
      const hi   = kind === "rib_gold" ? "#ffe382" : (kind === "rib_red" ? "#ff6860" : "#56ba66");
      const edge = kind === "rib_gold" ? "#996912" : (kind === "rib_red" ? "#841010" : "#12491c");
      const g = ctx.createLinearGradient(0, 0, S, 0);
      g.addColorStop(0.0, edge); g.addColorStop(0.16, base); g.addColorStop(0.5, hi); g.addColorStop(0.84, base); g.addColorStop(1.0, edge);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = "rgba(255,255,255,0.18)";
      ctx.lineWidth = 2;
      for (let y = 0; y < S; y += 6) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke();
      }
    }
    // Fine paper/fabric tooth across entire tile
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = (i % 2 === 0) ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.05)";
      ctx.fillRect((i * 53) % S, (i * 97) % S, 2, 2);
    }
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    if (renderer && renderer.capabilities) tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    return tex;
  }

  function createKraftParcelTexture(baseCardboard) {
    const S = 256;
    const cv = document.createElement("canvas");
    cv.width = S; cv.height = S;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#c59e6d";
    ctx.fillRect(0, 0, S, S);
    // Corrugated kraft grain + packing tape strip + North Pole shipping stamp
    for (let y = 0; y < S; y += 4) {
      ctx.fillStyle = (y % 8 === 0) ? "rgba(95,64,34,0.09)" : "rgba(255,235,205,0.06)";
      ctx.fillRect(0, y, S, 2);
    }
    ctx.fillStyle = "rgba(218, 186, 134, 0.72)";
    ctx.fillRect(104, 0, 48, S);
    ctx.strokeStyle = "rgba(120, 82, 42, 0.45)";
    ctx.lineWidth = 2;
    ctx.strokeRect(22, 34, 62, 38);
    ctx.fillStyle = "rgba(148, 36, 32, 0.65)";
    ctx.fillRect(28, 42, 50, 6);
    ctx.fillRect(28, 54, 34, 5);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    if (renderer && renderer.capabilities) tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    if (baseCardboard && baseCardboard.image) {
      try {
        ctx.globalAlpha = 0.45;
        ctx.drawImage(baseCardboard.image, 0, 0, S, S);
        ctx.globalAlpha = 1.0;
        tex.needsUpdate = true;
      } catch (_e) {}
    }
    return tex;
  }

  function createDoorSignTexture(label) {
    const cv = document.createElement("canvas");
    cv.width = 512; cv.height = 128;
    const ctx = cv.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "#4c321e");
    g.addColorStop(1, "#332012");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = "#8a603a";
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = "#f2dfb8";
    ctx.font = "bold 54px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 256, 66);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.flipY = false;
    return tex;
  }

  function createPlaidTexture(primaryHex, altHex) {
    const S = 256;
    const cv = document.createElement("canvas");
    cv.width = S; cv.height = S;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = primaryHex;
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = altHex;
    for (let i = 0; i < S; i += 64) {
      ctx.globalAlpha = 0.45;
      ctx.fillRect(i, 0, 26, S);
      ctx.fillRect(0, i, S, 26);
    }
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = "#e8c468";
    ctx.lineWidth = 3;
    for (let i = 44; i < S; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(S, i); ctx.stroke();
    }
    ctx.globalAlpha = 1.0;
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping; tex.wrapT = T.RepeatWrapping;
    return tex;
  }

  function createWickerTexture() {
    const S = 256;
    const cv = document.createElement("canvas");
    cv.width = S; cv.height = S;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#9c784c";
    ctx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 16) {
      for (let x = 0; x < S; x += 16) {
        const horiz = (((x >> 4) + (y >> 4)) & 1) === 0;
        ctx.fillStyle = horiz ? "#ba9260" : "#7e5d38";
        ctx.fillRect(x + 1, y + 1, 14, 14);
        ctx.fillStyle = "rgba(255,235,195,0.18)";
        if (horiz) ctx.fillRect(x + 2, y + 3, 12, 3);
        else ctx.fillRect(x + 3, y + 2, 3, 12);
      }
    }
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping; tex.wrapT = T.RepeatWrapping;
    return tex;
  }

  function createBurlapTexture() {
    const S = 256;
    const cv = document.createElement("canvas");
    cv.width = S; cv.height = S;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#b5966c";
    ctx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 8) {
      for (let x = 0; x < S; x += 8) {
        const horiz = (((x >> 3) + (y >> 3)) & 1) === 0;
        ctx.fillStyle = horiz ? "#c3a479" : "#9c7e56";
        ctx.fillRect(x, y, 7, 7);
      }
    }
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    if (renderer && renderer.capabilities) tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    return tex;
  }

  function createHallRugTexture() {
    const S = 256;
    const cv = document.createElement("canvas");
    cv.width = S; cv.height = S;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#8a2220";
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = "#265a28";
    ctx.lineWidth = 18;
    ctx.strokeRect(20, 20, S - 40, S - 40);
    ctx.strokeStyle = "#e6c87a";
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 32, S - 64, S - 64);
    ctx.fillStyle = "#e8d29c";
    for (let i = 0; i < 400; i++) {
      ctx.fillRect((i * 53) % S, (i * 89) % S, 2, 2);
    }
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping; tex.wrapT = T.RepeatWrapping;
    return tex;
  }

  function wallFrame(x, y, z, yaw) {
    const m = new T.Matrix4().makeRotationY(yaw);
    m.setPosition(x, y, z);
    return { m, x, y, z, yaw };
  }

  function rectSegments(uMin, uMax, vMin, vMax, holes) {
    const us = Array.from(new Set([uMin, uMax].concat(...holes.map((h) => [h[0], h[1]])))).sort((a, b) => a - b);
    const vs = Array.from(new Set([vMin, vMax].concat(...holes.map((h) => [h[2], h[3]])))).sort((a, b) => a - b);
    const segs = [];
    for (let i = 0; i < us.length - 1; i++) {
      const ua = us[i], ub = us[i + 1];
      if (ub - ua < 1e-4) continue;
      for (let j = 0; j < vs.length - 1; j++) {
        const va = vs[j], vb = vs[j + 1];
        if (vb - va < 1e-4) continue;
        const um = 0.5 * (ua + ub), vm = 0.5 * (va + vb);
        if (!holes.some((h) => um >= h[0] && um <= h[1] && vm >= h[2] && vm <= h[3])) {
          segs.push([ua, ub, va, vb]);
        }
      }
    }
    return segs;
  }

  let upstairsWallTex = null;
  let upstairsFloorTex = null;
  let upstairsDoorWoodTex = null;
  let upstairsCeilPlankTex = null;
  let upstairsCeilBeamTex = null;
  let upstairsPineTex = null;
  let upstairsFurnWoodTex = null;
  let upstairsCarpetTex = null;
  let giftWrapTexPool = null;
  let upstairsFortPlaidTex = null;
  let upstairsClockDialTex = null;
  function loadUpstairsTextures() {
    if (!upstairsWallTex) {
      upstairsWallTex = new T.TextureLoader().load("assets/upstairs_wall.jpg");
      upstairsWallTex.colorSpace = T.SRGBColorSpace;
      upstairsWallTex.wrapS = T.RepeatWrapping;
      upstairsWallTex.wrapT = T.ClampToEdgeWrapping;
      if (renderer && renderer.capabilities) {
        upstairsWallTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      }
    }
    if (!upstairsFloorTex) {
      upstairsFloorTex = new T.TextureLoader().load("assets/upstairs_floor.jpg");
      upstairsFloorTex.colorSpace = T.SRGBColorSpace;
      upstairsFloorTex.wrapS = T.RepeatWrapping;
      upstairsFloorTex.wrapT = T.RepeatWrapping;
      if (renderer && renderer.capabilities) {
        upstairsFloorTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      }
    }
    if (!upstairsDoorWoodTex) {
      upstairsDoorWoodTex = new T.TextureLoader().load("assets/upstairs_door_wood.jpg");
      upstairsDoorWoodTex.colorSpace = T.SRGBColorSpace;
      upstairsDoorWoodTex.wrapS = T.RepeatWrapping;
      upstairsDoorWoodTex.wrapT = T.RepeatWrapping;
      if (renderer && renderer.capabilities) {
        upstairsDoorWoodTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      }
    }
    if (!upstairsCeilPlankTex) {
      upstairsCeilPlankTex = new T.TextureLoader().load("assets/upstairs_ceiling_planks.jpg");
      upstairsCeilPlankTex.colorSpace = T.SRGBColorSpace;
      upstairsCeilPlankTex.wrapS = T.RepeatWrapping;
      upstairsCeilPlankTex.wrapT = T.RepeatWrapping;
      if (renderer && renderer.capabilities) {
        upstairsCeilPlankTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      }
    }
    if (!upstairsCeilBeamTex) {
      upstairsCeilBeamTex = new T.TextureLoader().load("assets/upstairs_ceiling_beam.jpg");
      upstairsCeilBeamTex.colorSpace = T.SRGBColorSpace;
      upstairsCeilBeamTex.wrapS = T.RepeatWrapping;
      upstairsCeilBeamTex.wrapT = T.RepeatWrapping;
      if (renderer && renderer.capabilities) {
        upstairsCeilBeamTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      }
    }
    if (!upstairsPineTex) {
      upstairsPineTex = new T.TextureLoader().load("assets/upstairs_pine_foliage.jpg");
      upstairsPineTex.colorSpace = T.SRGBColorSpace;
      upstairsPineTex.wrapS = T.RepeatWrapping;
      upstairsPineTex.wrapT = T.RepeatWrapping;
      if (renderer && renderer.capabilities) {
        upstairsPineTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      }
    }
    if (!upstairsFurnWoodTex) {
      upstairsFurnWoodTex = new T.TextureLoader().load("assets/upstairs_furniture_wood.jpg");
      upstairsFurnWoodTex.colorSpace = T.SRGBColorSpace;
      upstairsFurnWoodTex.wrapS = T.RepeatWrapping;
      upstairsFurnWoodTex.wrapT = T.RepeatWrapping;
      if (renderer && renderer.capabilities) {
        upstairsFurnWoodTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      }
    }
    if (!upstairsCarpetTex) {
      upstairsCarpetTex = new T.TextureLoader().load("assets/upstairs_hall_carpet.jpg");
      upstairsCarpetTex.colorSpace = T.SRGBColorSpace;
      upstairsCarpetTex.wrapS = T.ClampToEdgeWrapping;
      upstairsCarpetTex.wrapT = T.ClampToEdgeWrapping;
      if (renderer && renderer.capabilities) {
        upstairsCarpetTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      }
    }
    if (!giftWrapTexPool) {
      giftWrapTexPool = [];
      for (let i = 1; i <= 6; i++) {
        const gt = new T.TextureLoader().load(`assets/gift_wrap_${i}.jpg`);
        gt.colorSpace = T.SRGBColorSpace;
        gt.wrapS = T.RepeatWrapping;
        gt.wrapT = T.RepeatWrapping;
        if (renderer && renderer.capabilities) {
          gt.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        }
        giftWrapTexPool.push(gt);
      }
    }
    if (!upstairsFortPlaidTex) {
      upstairsFortPlaidTex = new T.TextureLoader().load("assets/upstairs_fort_plaid.jpg");
      upstairsFortPlaidTex.colorSpace = T.SRGBColorSpace;
      upstairsFortPlaidTex.wrapS = T.RepeatWrapping;
      upstairsFortPlaidTex.wrapT = T.RepeatWrapping;
      if (renderer && renderer.capabilities) {
        upstairsFortPlaidTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      }
    }
    if (!upstairsClockDialTex) {
      upstairsClockDialTex = new T.TextureLoader().load("assets/upstairs_clock_dial.jpg");
      upstairsClockDialTex.colorSpace = T.SRGBColorSpace;
      upstairsClockDialTex.wrapS = T.ClampToEdgeWrapping;
      upstairsClockDialTex.wrapT = T.ClampToEdgeWrapping;
      if (renderer && renderer.capabilities) {
        upstairsClockDialTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      }
    }
  }

  // Maps uploaded wainscot + cream plaster wall (1582x1117) across 3m wall height with natural horizontal tiling
  function createUpstairsWall(frame, wallW, wallH, segments, opts) {
    loadUpstairsTextures();
    const o = opts || {};
    const offset = o.offset != null ? o.offset : 0.006;
    const tileW = wallH * (1582 / 1117);
    const pos = [], norm = [], uv = [];
    const n = new T.Vector3(0, 0, 1).transformDirection(frame.m);
    const toWorld = (u, v) => new T.Vector3(u, v, offset).applyMatrix4(frame.m);

    for (let i = 0; i < segments.length; i++) {
      const [u0, u1, v0, v1] = segments[i];
      const tx0 = (u0 + wallW * 0.5) / tileW;
      const tx1 = (u1 + wallW * 0.5) / tileW;
      const ty0 = v0 / wallH;
      const ty1 = v1 / wallH;

      const p00 = toWorld(u0, v0);
      const p10 = toWorld(u1, v0);
      const p11 = toWorld(u1, v1);
      const p01 = toWorld(u0, v1);
      const tris = [
        [p00, tx0, ty0], [p10, tx1, ty0], [p11, tx1, ty1],
        [p00, tx0, ty0], [p11, tx1, ty1], [p01, tx0, ty1]
      ];
      for (let k = 0; k < tris.length; k++) {
        const [p, tu, tv] = tris[k];
        pos.push(p.x, p.y, p.z);
        norm.push(n.x, n.y, n.z);
        uv.push(tu, tv);
      }
    }

    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new T.Float32BufferAttribute(norm, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    const mat = new T.MeshLambertMaterial({
      color: o.color != null ? o.color : 0xebe4d9,
      map: upstairsWallTex
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.name = "Upstairs_Tex_Wall";
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }

  // Maps uploaded warm plank floor (2000x1011, 9 rows) continuously in world space across Upper Floor rooms
  function createUpstairsFloor(opts) {
    loadUpstairsTextures();
    const o = opts || {};
    const width = o.width || 4.0;
    const depth = o.depth || 4.0;
    const cx = o.cx || 0;
    const cz = o.cz || 0;
    const y = o.y != null ? o.y : 2.602;
    const x0 = cx - width * 0.5, x1 = cx + width * 0.5;
    const z0 = cz - depth * 0.5, z1 = cz + depth * 0.5;

    // 9 plank rows = ~1.62m across (X), ~3.20m plank pattern length along (Z)
    const u0 = (z0 + 10.44) / 3.20, u1 = (z1 + 10.44) / 3.20;
    const v0 = (x0 + 9.24) / 1.62,  v1 = (x1 + 9.24) / 1.62;

    const p00 = [x0, y, z0], p10 = [x0, y, z1], p11 = [x1, y, z1], p01 = [x1, y, z0];
    const tris = [
      [p00, u0, v0], [p10, u1, v0], [p11, u1, v1],
      [p00, u0, v0], [p11, u1, v1], [p01, u0, v1]
    ];
    const pos = [], norm = [], uv = [];
    for (let k = 0; k < tris.length; k++) {
      const [p, tu, tv] = tris[k];
      pos.push(p[0], p[1], p[2]);
      norm.push(0, 1, 0);
      uv.push(tu, tv);
    }

    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new T.Float32BufferAttribute(norm, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    const mat = new T.MeshLambertMaterial({
      color: o.color != null ? o.color : 0xeee4d8,
      map: upstairsFloorTex
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.name = "Upstairs_Tex_Floor";
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }

  // Apply Room 2 wall/floor textures on Room 2 ONLY, and new uploaded textures on Upper Floor ONLY
  function addRoom2AndUpstairsSurfaces() {
    if (!window.GiftRoomTextures) return;
    const upWallOpts = { offset: 0.006, color: 0xebe4d9 };

    // Room 2 inner walls (identical to room2.js)
    const r2Opts = { offset: 0.005, color: 0xc2b8aa, renderer };
    GiftRoomTextures.createWall(scene, wallFrame(0, 0, -3.68, Math.PI), 10.0, 6.0, "wall_front",
      rectSegments(-5.0, 5.0, 0, 6.0, [[-0.64, 0.64, 0, 2.24]]), r2Opts);
    GiftRoomTextures.createWall(scene, wallFrame(0, 0, -15.44, 0), 10.0, 6.0, "wall_back",
      [[-5.0, 5.0, 0, 6.0]], r2Opts);
    GiftRoomTextures.createWall(scene, wallFrame(-5.00, 0, -9.44, Math.PI / 2), 12.0, 6.0, "wall_left",
      rectSegments(-6.0, 6.0, 0, 6.0, [
        [4.45 - 9.44, 6.65 - 9.44, 0.0, 2.45],
        [7.65 - 9.44, 9.85 - 9.44, 0.0, 2.45],
        [10.85 - 9.44, 13.05 - 9.44, 0.0, 2.45],
        [14.00 - 9.44, 15.24 - 9.44, 2.60, 4.84]
      ]), r2Opts);
    GiftRoomTextures.createWall(scene, wallFrame(5.00, 0, -9.44, -Math.PI / 2), 12.0, 6.0, "wall_right",
      [[-6.0, 6.0, 0, 6.0]], r2Opts);

    // Room 2 main plank floor
    GiftRoomTextures.createFloor(scene, { width: 10.0, depth: 12.0, cx: 0, cz: -9.44, y: 0.001, along: "z", seed: 955, renderer });

    // Upstairs Main Hall walls (Y = 2.60..5.60)
    const uy = 2.60, uh = 3.00;
    createUpstairsWall(wallFrame(-9.24, uy, -5.44, Math.PI), 8.0, uh,
      rectSegments(-4.0, 4.0, 0, uh, [[-0.90, 0.90, 0, 2.50]]), upWallOpts);
    createUpstairsWall(wallFrame(-9.24, uy, -15.44, 0), 8.0, uh,
      rectSegments(-4.0, 4.0, 0, uh, [[-0.60, 0.60, 0, 2.24]]), upWallOpts);
    createUpstairsWall(wallFrame(-13.24, uy, -10.44, Math.PI / 2), 10.0, uh,
      rectSegments(-5.0, 5.0, 0, uh, [[1.52, 2.72, 0, 2.24], [-2.72, -1.52, 0, 2.24]]), upWallOpts);
    createUpstairsWall(wallFrame(-5.24, uy, -10.44, -Math.PI / 2), 10.0, uh,
      rectSegments(-5.0, 5.0, 0, uh, [[-4.80, -3.56, 0, 2.24]]), upWallOpts);

    // Gift Store walls (X=[-17.48,-13.48], Z=[-14.56,-10.56]) — cut vault alcove in North wall behind movable gift box
    createUpstairsWall(wallFrame(-13.48, uy, -12.56, -Math.PI / 2), 4.0, uh,
      rectSegments(-2.0, 2.0, 0, uh, [[-0.60, 0.60, 0, 2.24]]), upWallOpts);
    createUpstairsWall(wallFrame(-17.48, uy, -12.56, Math.PI / 2), 4.0, uh,
      [[-2.0, 2.0, 0, uh]], upWallOpts);
    createUpstairsWall(wallFrame(-15.48, uy, -14.56, 0), 4.0, uh,
      rectSegments(-2.0, 2.0, 0, uh, [[0.00, 0.76, 0.08, 0.84]]), upWallOpts);
    createUpstairsWall(wallFrame(-15.48, uy, -10.56, Math.PI), 4.0, uh,
      [[-2.0, 2.0, 0, uh]], upWallOpts);

    // Kitchen walls (X=[-19.98,-13.48], Z=[-10.32,-5.44])
    createUpstairsWall(wallFrame(-13.48, uy, -7.88, -Math.PI / 2), 4.88, uh,
      rectSegments(-2.44, 2.44, 0, uh, [[-1.04, 0.16, 0, 2.24]]), upWallOpts);
    createUpstairsWall(wallFrame(-19.98, uy, -7.88, Math.PI / 2), 4.88, uh,
      [[-2.44, 2.44, 0, uh]], upWallOpts);
    createUpstairsWall(wallFrame(-16.73, uy, -10.32, 0), 6.50, uh,
      [[-3.25, 3.25, 0, uh]], upWallOpts);
    createUpstairsWall(wallFrame(-16.73, uy, -5.44, Math.PI), 6.50, uh,
      [[-3.25, 3.25, 0, uh]], upWallOpts);

    // Bedroom walls (X=[-12.24,-6.24], Z=[-21.18,-15.68]) — cut North wall vault alcove behind Photo Frame
    createUpstairsWall(wallFrame(-9.24, uy, -15.68, Math.PI), 6.0, uh,
      rectSegments(-3.0, 3.0, 0, uh, [[-0.60, 0.60, 0, 2.24]]), upWallOpts);
    createUpstairsWall(wallFrame(-9.24, uy, -21.18, 0), 6.0, uh,
      rectSegments(-3.0, 3.0, 0, uh, [[0.49, 1.29, 1.10, 1.84]]), upWallOpts);
    createUpstairsWall(wallFrame(-12.24, uy, -18.43, Math.PI / 2), 5.50, uh,
      [[-2.75, 2.75, 0, uh]], upWallOpts);
    createUpstairsWall(wallFrame(-6.24, uy, -18.43, -Math.PI / 2), 5.50, uh,
      [[-2.75, 2.75, 0, uh]], upWallOpts);

    // Upstairs plank floors + doorway thresholds (upper floor only)
    createUpstairsFloor({ width: 8.0, depth: 10.0, cx: -9.24, cz: -10.44, y: 2.602 });
    createUpstairsFloor({ width: 4.0, depth: 4.0, cx: -15.48, cz: -12.56, y: 2.602 });
    createUpstairsFloor({ width: 6.50, depth: 4.88, cx: -16.73, cz: -7.88, y: 2.602 });
    createUpstairsFloor({ width: 6.0, depth: 5.50, cx: -9.24, cz: -18.43, y: 2.602 });
    createUpstairsFloor({ width: 0.28, depth: 1.24, cx: -5.12, cz: -14.62, y: 2.602 });
    createUpstairsFloor({ width: 0.28, depth: 1.20, cx: -13.36, cz: -12.56, y: 2.602 });
    createUpstairsFloor({ width: 0.28, depth: 1.20, cx: -13.36, cz: -8.32, y: 2.602 });
    createUpstairsFloor({ width: 1.20, depth: 0.28, cx: -9.24, cz: -15.56, y: 2.602 });
  }
  addRoom2AndUpstairsSurfaces();

  if (typeof T.GLTFLoader === "function") {
    const loader = new T.GLTFLoader();
    loader.load(
      "assets/room3_preview.glb",
      (gltf) => {
        try {
        const root = gltf.scene;
        const woodTex = window.GiftRoomTextures ? GiftRoomTextures.loadWoodTexture("wood_1", renderer) : null;
        const wood2Tex = window.GiftRoomTextures ? GiftRoomTextures.loadWoodTexture("wood_2", renderer) : null;
        const metalTex = window.GiftRoomTextures ? GiftRoomTextures.loadMetalTexture("metal_1", renderer) : null;
        const fabTex = window.GiftRoomTextures ? GiftRoomTextures.loadFabricTexture("fabric_1", renderer) : null;
        const redTex = window.GiftRoomTextures ? GiftRoomTextures.loadClothTexture("santa_red", renderer) : null;
        const furTex = window.GiftRoomTextures ? GiftRoomTextures.loadClothTexture("santa_fur", renderer) : null;
        const portraitTexSet = createPortraitTextureSet();
        portraitSet = portraitTexSet;
        const snowWinTex = createSnowWindowTexture();
        const pinkPotTex = createPinkPotionTextures(renderer);
        const pinkBloomTex = createPinkBloomTexture();
        const cardboardTex = window.GiftRoomTextures ? GiftRoomTextures.loadCardboardTexture(renderer) : null;
        const refWoodTex = window.GiftRoomTextures ? GiftRoomTextures.loadTableRefWoodTexture(renderer) : woodTex;
        const burlapTex = (window.GiftRoomTextures && typeof GiftRoomTextures.loadBurlapTexture === "function")
          ? GiftRoomTextures.loadBurlapTexture(renderer)
          : createBurlapTexture();
        const wrapRedTex = createGiftWrapTexture("red");
        const wrapGrnTex = createGiftWrapTexture("green");
        const wrapBluTex = createGiftWrapTexture("blue");
        const ribGldTex  = createGiftWrapTexture("rib_gold");
        const ribRedTex  = createGiftWrapTexture("rib_red");
        const ribGrnTex  = createGiftWrapTexture("rib_green");
        const kraftTex   = createKraftParcelTexture(cardboardTex);
        const plaidRedTex = createPlaidTexture("#a42822", "#1e4b28");
        const plaidGrnTex = createPlaidTexture("#224c28", "#9c2824");
        const wickerTex   = createWickerTexture();
        const hallRugTex  = createHallRugTexture();
        const signTexMap = {
          Hall_Sign_Kitchen: createDoorSignTexture("KITCHEN"),
          Hall_Sign_Store:   createDoorSignTexture("GIFT STORE"),
          Hall_Sign_Bedroom: createDoorSignTexture("BEDROOM"),
          Hall_Sign_Main:    createDoorSignTexture("MAIN DOOR")
        };

        loadUpstairsTextures();
        const groupWrapPerm = new Map();
        const pickRandomWrapTex = (obj, matName) => {
          const pool = giftWrapTexPool || [wrapRedTex, wrapGrnTex, wrapBluTex, kraftTex];
          const grpKey = (obj.parent && obj.parent.name) ? obj.parent.name : (obj.name || "default");
          if (!groupWrapPerm.has(grpKey)) {
            const arr = pool.slice();
            for (let i = arr.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
            }
            groupWrapPerm.set(grpKey, arr);
          }
          const perm = groupWrapPerm.get(grpKey);
          const mNum = matName.match(/^Gift_Wrap_(\d+)$/);
          if (mNum) return perm[(parseInt(mNum[1], 10) - 1) % perm.length];
          return perm[Math.floor(Math.random() * perm.length)];
        };

        const applyFlatWoodMat = (o, hex, useAlt) => {
          o.material = new T.MeshStandardMaterial({
            color: hex,
            map: useAlt ? wood2Tex : woodTex,
            roughness: 0.78,
            metalness: 0.03,
            flatShading: true
          });
        };
        const applyUpstairsWoodMat = (o, hex) => {
          loadUpstairsTextures();
          o.material = new T.MeshStandardMaterial({
            color: hex,
            map: upstairsFurnWoodTex,
            roughness: 0.74,
            metalness: 0.03,
            flatShading: true
          });
        };
        const applyDoorIronMat = (o) => {
          o.material = new T.MeshStandardMaterial({
            color: 0x3b3f44,
            map: metalTex,
            roughness: 0.45,
            metalness: 0.62,
            flatShading: true
          });
        };

        root.traverse((obj) => {
          if (!obj.isMesh) return;
          const n = obj.name || "";
          if (n === "Room2_Floor_Planks" && window.GiftRoomTextures) {
            obj.visible = false;
            return;
          }
          if (n === "Upstairs_Ceiling") upstairsCeilingObj = obj;
          if (n === "Upstairs_Ceiling_Beams") upstairsBeamsObj = obj;

          // Keep exported door & bedroom multi-material primitives styled per slot
          const matName = obj.material && obj.material.name ? obj.material.name : "";
          if (matName.startsWith("Door_") || DOOR_FRAMES.has(n)) {
            loadUpstairsTextures();
            const dMap = matName === "Door_Iron" ? metalTex : (upstairsDoorWoodTex || woodTex);
            if (window.GiftRoomTextures) {
              GiftRoomTextures.applyTriplanarTexture(obj, null, {
                map: dMap,
                scale: matName === "Door_Iron" ? 2.2 : 1.05,
                vertexColors: false
              });
            }
            if (matName === "Door_Iron") {
              applyDoorIronMat(obj);
            } else {
              const col = matName === "Door_Wood_PlankB" ? 0xfff0dc
                : matName === "Door_Wood_PlankA" ? 0xf4dec5
                : matName === "Door_Wood_Groove" ? 0xc89e74
                : 0xead0b4;
              const rgh = matName === "Door_Wood_Groove" ? 0.80 : (matName === "Door_Wood_PlankB" ? 0.70 : 0.74);
              obj.material = new T.MeshStandardMaterial({
                color: col,
                map: dMap,
                roughness: rgh,
                metalness: 0.03,
                flatShading: true
              });
            }
            return;
          }

          if (matName.startsWith("Bed_") || matName.startsWith("Vault_")) {
            loadUpstairsTextures();
            if (matName !== "Bed_Portrait_Art" && window.GiftRoomTextures) {
              const isBedWood = matName.startsWith("Bed_Wood_") || matName === "Vault_Gun_Wood";
              GiftRoomTextures.applyTriplanarTexture(obj, null, {
                map: isBedWood ? upstairsFurnWoodTex : (matName === "Vault_Ammo_Box" ? kraftTex : woodTex),
                scale: matName === "Vault_Gun_Wood" ? 2.8 : (matName === "Vault_Ammo_Box" ? 2.6 : (matName.startsWith("Vault_") ? 1.8 : (isBedWood ? 0.95 : 1.0))),
                vertexColors: false
              });
            }
            if (matName === "Bed_Wood_Warm") applyUpstairsWoodMat(obj, 0xf2dfc8);
            else if (matName === "Bed_Wood_Dark") applyUpstairsWoodMat(obj, 0xc2a282);
            else if (matName === "Bed_Wood_Light") applyUpstairsWoodMat(obj, 0xfff0dc);
            else if (matName === "Bed_Santa_Red") {
              obj.material = new T.MeshStandardMaterial({ color: 0xe62e2c, map: redTex, roughness: 0.88, flatShading: true });
            } else if (matName === "Bed_White_Linen") {
              obj.material = new T.MeshStandardMaterial({ color: 0xf4f0e8, map: fabTex, roughness: 0.90, flatShading: true });
            } else if (matName === "Bed_White_Fur") {
              obj.material = new T.MeshStandardMaterial({ color: 0xf8f6f2, map: furTex, roughness: 0.95, flatShading: true });
            } else if (matName === "Bed_Boot_Black") {
              obj.material = new T.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.56, metalness: 0.08, flatShading: true });
            } else if (matName === "Bed_Gold" || matName === "Vault_Dial_Brass") {
              obj.material = new T.MeshStandardMaterial({ color: 0xd9a83c, roughness: 0.32, metalness: 0.78, flatShading: true });
            } else if (matName === "Bed_Paper") {
              obj.material = new T.MeshLambertMaterial({ color: 0xf4ebcf });
            } else if (matName === "Bed_Pen_Blue") {
              obj.material = new T.MeshStandardMaterial({ color: 0x2657b0, roughness: 0.35, metalness: 0.25 });
            } else if (matName === "Bed_Lamp_Glow") {
              obj.material = new T.MeshStandardMaterial({
                color: 0xffe6a6, emissive: 0xffd078, emissiveIntensity: 1.45, roughness: 0.55, flatShading: true
              });
            } else if (matName === "Bed_Window_Glow") {
              const g = obj.geometry;
              if (g && g.attributes && g.attributes.position) {
                g.computeBoundingBox();
                const bb = g.boundingBox;
                const dz = Math.max(0.01, bb.max.z - bb.min.z);
                const dy = Math.max(0.01, bb.max.y - bb.min.y);
                const posAttr = g.attributes.position;
                const uvs = new Float32Array(posAttr.count * 2);
                for (let i = 0; i < posAttr.count; i++) {
                  uvs[i * 2] = 1.0 - (posAttr.getZ(i) - bb.min.z) / dz;
                  uvs[i * 2 + 1] = (posAttr.getY(i) - bb.min.y) / dy;
                }
                g.setAttribute("uv", new T.BufferAttribute(uvs, 2));
              }
              obj.material = new T.MeshStandardMaterial({
                color: 0xeaf2fa, map: snowWinTex, emissive: 0xffffff, emissiveMap: snowWinTex, emissiveIntensity: 0.48, roughness: 0.48
              });
            } else if (matName === "Bed_Rug_Base") {
              obj.material = new T.MeshStandardMaterial({ color: 0xf8f6f2, map: furTex, roughness: 0.94, flatShading: true });
            } else if (matName === "Bed_Rug_Inner") {
              obj.material = new T.MeshStandardMaterial({ color: 0xe62e2c, map: redTex, roughness: 0.88, flatShading: true });
            } else if (matName === "Bed_Cord_Hemp") {
              obj.material = new T.MeshLambertMaterial({ color: 0x8c7352 });
            } else if (matName === "Bed_Portrait_Art") {
              portraitMat = new T.MeshStandardMaterial({
                color: 0xffffff,
                map: portraitTexSet.normalMap,
                emissive: 0x000000,
                emissiveIntensity: 0.0,
                roughness: 0.65
              });
              obj.material = portraitMat;
            } else if (matName === "Vault_Steel") {
              obj.material = new T.MeshStandardMaterial({ color: 0x454a52, map: metalTex, roughness: 0.44, metalness: 0.72, flatShading: true });
            } else if (matName === "Vault_Steel_Dark") {
              obj.material = new T.MeshStandardMaterial({ color: 0x23262b, map: metalTex, roughness: 0.54, metalness: 0.65, flatShading: true });
            } else if (matName === "Vault_Gun_Steel") {
              obj.material = new T.MeshStandardMaterial({ color: 0x5c646e, map: metalTex, roughness: 0.36, metalness: 0.78, flatShading: true });
            } else if (matName === "Vault_Gun_Bore") {
              obj.material = new T.MeshStandardMaterial({ color: 0x16181c, roughness: 0.85, metalness: 0.12, flatShading: true });
            } else if (matName === "Vault_Gun_Wood") {
              applyUpstairsWoodMat(obj, 0xa87148);
            } else if (matName === "Vault_Ammo_Box") {
              obj.material = new T.MeshStandardMaterial({ color: 0xeed9ba, map: kraftTex, roughness: 0.82, metalness: 0.02, flatShading: true });
            } else if (matName === "Vault_Shell_Red") {
              obj.material = new T.MeshStandardMaterial({ color: 0xc82a26, roughness: 0.46, metalness: 0.08, flatShading: true });
            } else if (matName === "Vault_Shell_Brass") {
              obj.material = new T.MeshStandardMaterial({ color: 0xd9a838, roughness: 0.28, metalness: 0.84, flatShading: true });
            }
            return;
          }

          if (matName.startsWith("Kit_")) {
            loadUpstairsTextures();
            if (matName !== "Kit_Window_Glow" && matName !== "Kit_Carrot_VC" && matName !== "Kit_Carrot_Body" && matName !== "Kit_Carrot_Leaves" && window.GiftRoomTextures) {
              const isKitWood = matName.startsWith("Kit_Wood_");
              GiftRoomTextures.applyTriplanarTexture(obj, null, {
                map: isKitWood ? upstairsFurnWoodTex : woodTex,
                scale: isKitWood ? 0.95 : 1.0,
                vertexColors: false
              });
            }
            if (matName === "Kit_Wood_Cab") applyUpstairsWoodMat(obj, 0xedd6be);
            else if (matName === "Kit_Wood_Top") applyUpstairsWoodMat(obj, 0xfff0dc);
            else if (matName === "Kit_Wood_Dark") applyUpstairsWoodMat(obj, 0xb89674);
            else if (matName === "Kit_Sage_Door") {
              obj.material = new T.MeshStandardMaterial({ color: 0x909c79, roughness: 0.70, metalness: 0.02, flatShading: true });
            } else if (matName === "Kit_Sage_Inset") {
              obj.material = new T.MeshStandardMaterial({ color: 0x7c8866, roughness: 0.74, metalness: 0.02, flatShading: true });
            } else if (matName === "Kit_Fridge_Mint") {
              obj.material = new T.MeshStandardMaterial({ color: 0x9cd3ce, roughness: 0.34, metalness: 0.08, flatShading: true });
            } else if (matName === "Kit_Fridge_White") {
              obj.material = new T.MeshStandardMaterial({ color: 0xeff7fa, emissive: 0xd0eeff, emissiveIntensity: 0.22, roughness: 0.42, flatShading: true });
            } else if (matName === "Kit_Stove_White") {
              obj.material = new T.MeshStandardMaterial({ color: 0xe9e6dd, roughness: 0.42, metalness: 0.06, flatShading: true });
            } else if (matName === "Kit_Metal_Chrome") {
              obj.material = new T.MeshStandardMaterial({ color: 0xc2c7cc, map: metalTex, roughness: 0.26, metalness: 0.80, flatShading: true });
            } else if (matName === "Kit_Dark_Iron") {
              obj.material = new T.MeshStandardMaterial({ color: 0x2c2f34, map: metalTex, roughness: 0.48, metalness: 0.65, flatShading: true });
            } else if (matName === "Kit_Sink_Porc") {
              obj.material = new T.MeshStandardMaterial({ color: 0xe4e7ea, roughness: 0.28, metalness: 0.04, flatShading: true });
            } else if (matName === "Kit_Oven_Glass") {
              obj.material = new T.MeshStandardMaterial({ color: 0x15181d, roughness: 0.16, metalness: 0.18 });
            } else if (matName === "Kit_Window_Glow") {
              const g = obj.geometry;
              if (g && g.attributes && g.attributes.position) {
                g.computeBoundingBox();
                const bb = g.boundingBox;
                const dz = Math.max(0.01, bb.max.z - bb.min.z);
                const dy = Math.max(0.01, bb.max.y - bb.min.y);
                const posAttr = g.attributes.position;
                const uvs = new Float32Array(posAttr.count * 2);
                for (let i = 0; i < posAttr.count; i++) {
                  uvs[i * 2] = 1.0 - (posAttr.getZ(i) - bb.min.z) / dz;
                  uvs[i * 2 + 1] = (posAttr.getY(i) - bb.min.y) / dy;
                }
                g.setAttribute("uv", new T.BufferAttribute(uvs, 2));
              }
              obj.material = new T.MeshStandardMaterial({
                color: 0xeaf2fa, map: snowWinTex, emissive: 0xffffff, emissiveMap: snowWinTex, emissiveIntensity: 0.56, roughness: 0.45
              });
            } else if (matName === "Kit_Carrot_VC" || matName === "Kit_Carrot_Body" || matName === "Kit_Carrot_Leaves") {
              const isLeaf = n.includes("Leaves") || matName === "Kit_Carrot_Leaves";
              if (obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color_1) {
                obj.geometry.setAttribute("color", obj.geometry.attributes.color_1);
              }
              obj.material = new T.MeshStandardMaterial({
                color: obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color ? 0xffffff : (isLeaf ? 0x3b8c22 : 0xe86518),
                vertexColors: !!(obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color),
                roughness: isLeaf ? 0.76 : 0.68,
                metalness: 0.02,
                flatShading: true,
                side: isLeaf ? T.DoubleSide : T.FrontSide
              });
            }
            return;
          }

          if (matName.startsWith("Gift_")) {
            loadUpstairsTextures();
            const isGiftWrap = matName.startsWith("Gift_Wrap_");
            const pickedWrapTex = isGiftWrap ? pickRandomWrapTex(obj, matName) : null;
            if (matName !== "Gift_Window_Glow" && matName !== "Gift_Antideer_Potion" && window.GiftRoomTextures) {
              const isGiftWood = matName.startsWith("Gift_Wood_");
              const uvScale = isGiftWood ? 0.95
                : isGiftWrap ? 1.55
                : matName === "Gift_Burlap" ? 3.4
                : matName === "Gift_Iron" ? 2.8
                : matName.startsWith("Gift_Ribbon_") ? 3.2 : 2.6;
              GiftRoomTextures.applyTriplanarTexture(obj, null, {
                map: isGiftWood ? upstairsFurnWoodTex : (isGiftWrap ? pickedWrapTex : woodTex),
                scale: uvScale,
                vertexColors: false
              });
            }
            if (matName === "Gift_Wood_Warm") {
              applyUpstairsWoodMat(obj, 0xf4e0c8);
            } else if (matName === "Gift_Wood_Dark") {
              applyUpstairsWoodMat(obj, 0xc4a280);
            } else if (isGiftWrap) {
              obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: pickedWrapTex, roughness: 0.54, metalness: 0.06, flatShading: true });
            } else if (matName === "Gift_Ribbon_Gold") {
              obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: ribGldTex, roughness: 0.34, metalness: 0.42, flatShading: true });
            } else if (matName === "Gift_Ribbon_Red") {
              obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: ribRedTex, roughness: 0.38, metalness: 0.16, flatShading: true });
            } else if (matName === "Gift_Ribbon_Grn") {
              obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: ribGrnTex, roughness: 0.38, metalness: 0.16, flatShading: true });
            } else if (matName === "Gift_Burlap") {
              obj.material = new T.MeshStandardMaterial({ color: 0xd0b084, map: burlapTex, roughness: 0.94, metalness: 0.0, flatShading: true });
            } else if (matName === "Gift_Iron") {
              obj.material = new T.MeshStandardMaterial({ color: 0x35393e, map: metalTex, roughness: 0.44, metalness: 0.72, flatShading: true });
            } else if (matName === "Gift_Lantern_Glow") {
              obj.material = new T.MeshStandardMaterial({ color: 0xffe49c, emissive: 0xffc658, emissiveIntensity: 1.65, roughness: 0.38, flatShading: true });
            } else if (matName === "Gift_Window_Glow") {
              const g = obj.geometry;
              if (g && g.attributes && g.attributes.position) {
                g.computeBoundingBox();
                const bb = g.boundingBox;
                const dz = Math.max(0.01, bb.max.z - bb.min.z);
                const dy = Math.max(0.01, bb.max.y - bb.min.y);
                const posAttr = g.attributes.position;
                const uvs = new Float32Array(posAttr.count * 2);
                for (let i = 0; i < posAttr.count; i++) {
                  uvs[i * 2] = 1.0 - (posAttr.getZ(i) - bb.min.z) / dz;
                  uvs[i * 2 + 1] = (posAttr.getY(i) - bb.min.y) / dy;
                }
                g.setAttribute("uv", new T.BufferAttribute(uvs, 2));
              }
              obj.material = new T.MeshStandardMaterial({
                color: 0xeaf2fa, map: snowWinTex, emissive: 0xffffff, emissiveMap: snowWinTex, emissiveIntensity: 0.56, roughness: 0.45
              });
            } else if (matName === "Gift_Antideer_Potion") {
              obj.material = new T.MeshStandardMaterial({
                color: 0xffffff,
                map: pinkPotTex.map,
                emissive: 0xff52a8,
                emissiveMap: pinkPotTex.emissiveMap,
                emissiveIntensity: 1.65,
                roughness: 0.22,
                metalness: 0.08,
                flatShading: true
              });
            }
            return;
          }

          if (matName.startsWith("Hall_")) {
            loadUpstairsTextures();
            if (!matName.startsWith("Hall_Sign_") && matName !== "Hall_Rug" && matName !== "Hall_Fort_Plaid" && matName !== "Hall_Clock_Dial" && matName !== "Hall_Clock_Glass" && matName !== "Hall_Clock_Moon" && window.GiftRoomTextures) {
              const isHallWood = matName.startsWith("Hall_Wood_");
              const uvSc = isHallWood ? 0.95
                : matName === "Hall_Cardboard" ? 2.4
                : matName === "Hall_Burlap" ? 3.2
                : matName === "Hall_Wicker" ? 3.0
                : matName.startsWith("Hall_Plaid_") ? 2.2
                : (matName === "Hall_Pine_Green" || matName === "Hall_Pine_Deep")
                  ? (n.startsWith("Hall_Garlands") ? 2.35 : 1.65)
                : 2.0;
              GiftRoomTextures.applyTriplanarTexture(obj, null, {
                map: (matName === "Hall_Pine_Green" || matName === "Hall_Pine_Deep") ? upstairsPineTex : (isHallWood ? upstairsFurnWoodTex : woodTex),
                scale: uvSc,
                vertexColors: false
              });
            }
            if (signTexMap[matName]) {
              obj.material = new T.MeshLambertMaterial({ color: 0xffffff, map: signTexMap[matName] });
            } else if (matName === "Hall_Wood_Warm") {
              applyUpstairsWoodMat(obj, 0xf2dfc8);
            } else if (matName === "Hall_Wood_Dark") {
              applyUpstairsWoodMat(obj, 0xc09e7c);
            } else if (matName === "Hall_Wood_Light") {
              applyUpstairsWoodMat(obj, 0xfff0dc);
            } else if (matName === "Hall_Pine_Green") {
              obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: upstairsPineTex, roughness: 0.82, metalness: 0.02, flatShading: true });
            } else if (matName === "Hall_Pine_Deep") {
              obj.material = new T.MeshStandardMaterial({ color: 0xc2d8c4, map: upstairsPineTex, roughness: 0.86, metalness: 0.02, flatShading: true });
            } else if (matName === "Hall_Velvet_Red") {
              obj.material = new T.MeshStandardMaterial({ color: 0xdc2826, map: redTex, roughness: 0.82, flatShading: true });
            } else if (matName === "Hall_Pillow_Grn") {
              obj.material = new T.MeshStandardMaterial({ color: 0x2d7033, map: fabTex, roughness: 0.88, flatShading: true });
            } else if (matName === "Hall_Plaid_Red") {
              obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: plaidRedTex, roughness: 0.88, flatShading: true });
            } else if (matName === "Hall_Plaid_Grn") {
              obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: plaidGrnTex, roughness: 0.88, flatShading: true });
            } else if (matName === "Hall_Fort_Plaid") {
              obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: upstairsFortPlaidTex, roughness: 0.88, flatShading: true });
            } else if (matName === "Hall_Straw") {
              obj.material = new T.MeshStandardMaterial({ color: 0xd9b066, map: fabTex, roughness: 0.90, flatShading: true });
            } else if (matName === "Hall_Bear_Fur") {
              obj.material = new T.MeshStandardMaterial({ color: 0x8d5b34, map: fabTex, roughness: 0.90, flatShading: true });
            } else if (matName === "Hall_Bear_Belly") {
              obj.material = new T.MeshStandardMaterial({ color: 0xd6b084, map: fabTex, roughness: 0.90, flatShading: true });
            } else if (matName === "Hall_Mat_Tan") {
              obj.material = new T.MeshStandardMaterial({ color: 0xc49c6e, map: fabTex, roughness: 0.90, flatShading: true });
            } else if (matName === "Hall_Shirt_Slate") {
              obj.material = new T.MeshStandardMaterial({ color: 0x3b4d5e, map: fabTex, roughness: 0.88, flatShading: true });
            } else if (matName === "Hall_Shirt_Sage") {
              obj.material = new T.MeshStandardMaterial({ color: 0x6f7952, map: fabTex, roughness: 0.88, flatShading: true });
            } else if (matName === "Hall_Clock_Dial") {
              obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: upstairsClockDialTex, roughness: 0.56, metalness: 0.02 });
            } else if (matName === "Hall_Clock_Glass") {
              obj.material = new T.MeshStandardMaterial({ color: 0xdff0f8, transparent: true, opacity: 0.18, roughness: 0.10, metalness: 0.12, depthWrite: false });
            } else if (matName === "Hall_Clock_Moon") {
              obj.material = new T.MeshStandardMaterial({ color: 0x263b66, roughness: 0.45, metalness: 0.25, flatShading: true });
            } else if (matName === "Hall_Gold") {
              obj.material = new T.MeshStandardMaterial({ color: 0xf0be3c, roughness: 0.28, metalness: 0.78, flatShading: true });
            } else if (matName === "Hall_Blue_Orn") {
              obj.material = new T.MeshStandardMaterial({ color: 0x3574cc, roughness: 0.28, metalness: 0.50, flatShading: true });
            } else if (matName === "Hall_Bulb_Warm") {
              obj.material = new T.MeshStandardMaterial({ color: 0xffe49e, emissive: 0xffc652, emissiveIntensity: 2.0, roughness: 0.30, flatShading: true });
            } else if (matName === "Hall_Star_Glow") {
              obj.material = new T.MeshStandardMaterial({ color: 0xffdf68, emissive: 0xffcf40, emissiveIntensity: 2.4, roughness: 0.24, metalness: 0.25, flatShading: true });
            } else if (matName === "Hall_Wicker") {
              obj.material = new T.MeshStandardMaterial({ color: 0xd4b48a, map: wickerTex, roughness: 0.88, flatShading: true });
            } else if (matName === "Hall_Burlap") {
              obj.material = new T.MeshStandardMaterial({ color: 0xd2b386, map: burlapTex, roughness: 0.94, flatShading: true });
            } else if (matName === "Hall_Cardboard") {
              obj.material = new T.MeshStandardMaterial({ color: 0xf0dfc6, map: kraftTex, roughness: 0.80, flatShading: true });
            } else if (matName === "Hall_Leather") {
              obj.material = new T.MeshStandardMaterial({ color: 0x73442a, map: fabTex, roughness: 0.58, metalness: 0.12, flatShading: true });
            } else if (matName === "Hall_Iron") {
              obj.material = new T.MeshStandardMaterial({ color: 0x2e3136, map: metalTex, roughness: 0.45, metalness: 0.72, flatShading: true });
            } else if (matName === "Hall_Cream") {
              obj.material = new T.MeshStandardMaterial({ color: 0xf2ebe0, map: furTex, roughness: 0.88, flatShading: true });
            } else if (matName === "Hall_Terracotta") {
              obj.material = new T.MeshStandardMaterial({ color: 0xb25a34, roughness: 0.80, flatShading: true });
            } else if (matName === "Hall_Rug") {
              const g = obj.geometry;
              if (g && g.attributes && g.attributes.position) {
                g.computeBoundingBox();
                const bb = g.boundingBox;
                const dx = Math.max(0.01, bb.max.x - bb.min.x);
                const dz = Math.max(0.01, bb.max.z - bb.min.z);
                const posAttr = g.attributes.position;
                const uvs = new Float32Array(posAttr.count * 2);
                for (let i = 0; i < posAttr.count; i++) {
                  uvs[i * 2] = (posAttr.getX(i) - bb.min.x) / dx;
                  uvs[i * 2 + 1] = (posAttr.getZ(i) - bb.min.z) / dz;
                }
                g.setAttribute("uv", new T.BufferAttribute(uvs, 2));
              }
              obj.material = new T.MeshStandardMaterial({ color: 0xffffff, map: upstairsCarpetTex, roughness: 0.92, flatShading: true });
            }
            return;
          }

          if (matName === "Room2_Table_VC") {
            if (obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color_1) {
              obj.geometry.setAttribute("color", obj.geometry.attributes.color_1);
            }
            obj.material = new T.MeshStandardMaterial({
              color: 0xffffff,
              vertexColors: !!(obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color),
              roughness: 0.78,
              metalness: 0.04,
              flatShading: true
            });
            return;
          }

          const isUpWall = !n.startsWith("Room2_") && (n.includes("_Wall") || n === "GiftStore_Kitchen_Divider");
          const isUpFloor = !n.startsWith("Room2_") && n.includes("_Floor");
          obj.material = new T.MeshStandardMaterial({
            color: isUpWall ? 0xd6cbb8 : (isUpFloor ? 0xa87d52 : (n.includes("_Wall") ? 0x5c534a : 0x7a756f)),
            roughness: 0.86,
            metalness: 0.04,
            flatShading: true
          });
        });

        // Register all hinged door nodes + interactive Bedroom Photo Frame & separate Pillow
        for (const k in DOOR_DEFS) {
          const dObj = root.getObjectByName(k);
          if (!dObj) continue;
          doors[k] = {
            obj: dObj,
            label: DOOR_DEFS[k].label,
            openAngle: DOOR_DEFS[k].openAngle,
            partner: DOOR_DEFS[k].partner || null,
            open: false,
            angle: 0
          };
          dObj.traverse((ch) => {
            if (!ch.isMesh) return;
            ch.userData.doorKey = k;
            doorMeshes.push(ch);
          });
        }
        pillowObj = root.getObjectByName("Bedroom_Pillow");
        if (pillowObj) {
          pillowRestPos.copy(pillowObj.position);
          pillowObj.traverse((ch) => {
            if (!ch.isMesh) return;
            ch.userData.propKey = "pillow";
            propMeshes.push(ch);
          });
        }
        frameObj = root.getObjectByName("Bedroom_Photo_Frame");
        if (frameObj) {
          frameRestPos.copy(frameObj.position);
          frameObj.traverse((ch) => {
            if (!ch.isMesh) return;
            ch.userData.propKey = "frame";
            propMeshes.push(ch);
          });
        }
        carrotBodyObj = root.getObjectByName("Kitchen_Carrot_Body");
        carrotLeavesObj = root.getObjectByName("Kitchen_Carrot_Leaves");
        [carrotBodyObj, carrotLeavesObj].forEach((co) => {
          if (!co) return;
          co.traverse((ch) => {
            if (!ch.isMesh) return;
            ch.userData.propKey = "carrot";
            propMeshes.push(ch);
          });
        });
        giftBoxObj = root.getObjectByName("GiftStore_Movable_GiftBox");
        if (giftBoxObj) {
          giftBoxRestPos.copy(giftBoxObj.position);
          giftBoxObj.traverse((ch) => {
            if (!ch.isMesh) return;
            ch.userData.propKey = "giftbox";
            propMeshes.push(ch);
          });
        }
        antideerPotionObj = root.getObjectByName("GiftStore_Antideer_Potion");
        if (antideerPotionObj) {
          antideerPotionObj.traverse((ch) => {
            if (!ch.isMesh) return;
            ch.userData.propKey = "antideer_potion";
            propMeshes.push(ch);
          });
          antideerPotionSprite = new T.Sprite(new T.SpriteMaterial({
            map: pinkBloomTex,
            color: 0xff70bd,
            transparent: true,
            opacity: 0.85,
            blending: T.AdditiveBlending,
            depthWrite: false
          }));
          antideerPotionSprite.position.set(-15.10, 2.94, -14.76);
          antideerPotionSprite.scale.set(0.85, 0.85, 0.85);
          antideerPotionSprite.visible = false;
          scene.add(antideerPotionSprite);
        }

        // Register Hall interactive hiding spots
        const registerHideProp = (objName, spotId, label) => {
          const ho = root.getObjectByName(objName);
          if (!ho) return;
          ho.traverse((ch) => {
            if (!ch.isMesh) return;
            ch.userData.hideId = spotId;
            ch.userData.hideLabel = label;
            ch.userData.hideObj = ho;
            propMeshes.push(ch);
          });
        };
        registerHideProp("Hall_Wardrobe", "wardrobe", "Wardrobe (E Hide Inside)");
        registerHideProp("Hall_Blanket_Fort", "fort", "Blanket Fort (E Hide Inside)");
        registerHideProp("Hall_East_Decor", "luggage", "Luggage Nook (E Hide Behind)");
        clockPendulumObj = root.getObjectByName("Hall_Clock_Pendulum");
        gunBarrelObj = root.getObjectByName("Bedroom_Gun_Barrel");
        if (gunBarrelObj) {
          gunBarrelObj.traverse((ch) => {
            if (!ch.isMesh) return;
            ch.userData.propKey = "gun_barrel";
            propMeshes.push(ch);
          });
        }
        ammoBoxObj = root.getObjectByName("Bedroom_Ammo_Box");
        if (ammoBoxObj) {
          ammoBoxObj.traverse((ch) => {
            if (!ch.isMesh) return;
            ch.userData.propKey = "ammo_box";
            propMeshes.push(ch);
          });
        }

        if (window.GiftRoomTextures) {
          loadUpstairsTextures();
          GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Upstairs_Ceiling", {
            map: upstairsCeilPlankTex,
            scale: 0.42,
            vertexColors: false,
            color: 0xf7e3d0
          });
          GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Upstairs_Ceiling_Beams", {
            map: upstairsCeilBeamTex,
            scale: 0.65,
            vertexColors: false,
            color: 0xebd2bc
          });
          GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Worktable", {
            map: GiftRoomTextures.loadWoodTexture("wood_1", renderer),
            scale: 0.85,
            vertexColors: false,
            color: 0xb49c84
          });
          GiftRoomTextures.applyTriplanarTexture(root, (o) => /^(Room2_Stairs|Room2_Balcony|Room2_Balcony_Railing)$/.test(o.name), {
            map: GiftRoomTextures.loadWoodTexture("wood_2", renderer),
            scale: 0.82,
            vertexColors: false,
            color: 0xa48e78
          });
          GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Fireplace_Body", {
            map: GiftRoomTextures.loadBrickTexture("fireplace_brick", renderer),
            scale: 0.72,
            vertexColors: false,
            color: 0xd6cfc8
          });
          GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Fireplace_Hearth" || o.name === "Room2_Fireplace_Chimney", {
            map: GiftRoomTextures.loadStoneTexture("fireplace_stone", renderer),
            scale: 0.68,
            vertexColors: false,
            color: 0xd6cfc8
          });
          GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Fireplace_Mantel", {
            map: GiftRoomTextures.loadWoodTexture("wood_1", renderer),
            scale: 0.85,
            vertexColors: false,
            color: 0x9c8672
          });
          GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Fireplace_Logs", {
            map: GiftRoomTextures.loadWoodTexture("wood_2", renderer),
            scale: 1.65,
            vertexColors: false,
            color: 0x8e7763
          });
          GiftRoomTextures.applyTriplanarTexture(root, (o) => /^Room2_Cage_[123]_(Frame|Door|Padlock)$/.test(o.name) || o.name === "Room2_Train_Track", {
            map: GiftRoomTextures.loadMetalTexture("metal_1", renderer),
            scale: 1.45,
            vertexColors: false,
            color: 0x9ea2a8
          });
          GiftRoomTextures.applyTriplanarTexture(root, (o) => /^Room2_Cage_[123]_Alcove$/.test(o.name), {
            map: GiftRoomTextures.loadStoneTexture("fireplace_stone", renderer),
            scale: 0.72,
            vertexColors: false,
            color: 0x7a7670
          });
          GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Landing_Boxes", {
            map: GiftRoomTextures.loadCardboardTexture(renderer),
            scale: 1.05,
            vertexColors: false,
            color: 0xe6ddd0
          });

          const brickTex = GiftRoomTextures.loadBrickTexture("fireplace_brick", renderer);
          const stoneTex = GiftRoomTextures.loadStoneTexture("fireplace_stone", renderer);
          const cardboardTex = GiftRoomTextures.loadCardboardTexture(renderer);
          root.traverse((o) => {
            if (!o.isMesh) return;
            if (o.name === "Upstairs_Ceiling") {
              o.material = new T.MeshStandardMaterial({
                color: 0xf7e3d0,
                map: upstairsCeilPlankTex,
                roughness: 0.78,
                metalness: 0.03,
                flatShading: true
              });
            } else if (o.name === "Upstairs_Ceiling_Beams") {
              o.material = new T.MeshStandardMaterial({
                color: 0xebd2bc,
                map: upstairsCeilBeamTex,
                roughness: 0.76,
                metalness: 0.04,
                flatShading: true
              });
            } else if (o.name === "Room2_Worktable") {
              o.material = GiftRoomTextures.createWoodMaterial("wood_1", { color: 0xb49c84, renderer });
            } else if (/^(Room2_Stairs|Room2_Balcony|Room2_Balcony_Railing)$/.test(o.name)) {
              o.material = GiftRoomTextures.createWoodMaterial("wood_2", { color: 0xa48e78, renderer });
            } else if (o.name === "Room2_Fireplace_Body") {
              o.material = new T.MeshLambertMaterial({ color: 0xd6cfc8, map: brickTex });
            } else if (o.name === "Room2_Fireplace_Hearth" || o.name === "Room2_Fireplace_Chimney") {
              o.material = new T.MeshLambertMaterial({ color: 0xd6cfc8, map: stoneTex });
            } else if (o.name === "Room2_Fireplace_Mantel") {
              o.material = GiftRoomTextures.createWoodMaterial("wood_1", { color: 0x9c8672, renderer });
            } else if (o.name === "Room2_Fireplace_Logs") {
              o.material = GiftRoomTextures.createWoodMaterial("wood_2", { color: 0x8e7763, renderer });
            } else if (/^Room2_Cage_[123]_(Frame|Door|Padlock)$/.test(o.name) || o.name === "Room2_Train_Track") {
              o.material = GiftRoomTextures.createMetalMaterial({ color: 0x9ea2a8, roughness: 0.56, metalness: 0.58, renderer });
            } else if (/^Room2_Cage_[123]_Alcove$/.test(o.name)) {
              o.material = new T.MeshLambertMaterial({ color: 0x7a7670, map: stoneTex });
            } else if (o.name === "Room2_Landing_Boxes") {
              o.material = new T.MeshLambertMaterial({ color: 0xe6ddd0, map: cardboardTex });
            }
          });
        }

        scene.add(root);
        } catch (err) {
          console.error("Failed to initialize room3_preview.glb:", err);
          if (objectiveEl) objectiveEl.textContent = "Scene setup error: " + (err && err.message ? err.message : err);
        }
      },
      undefined,
      (err) => {
        if (objectiveEl) objectiveEl.textContent = "Failed to load assets/room3_preview.glb";
        console.error(err);
      }
    );

    // Load view_from_door.glb + exact Scene 1 3D pine tree model + Cage-3 deer sleigh outside Upstairs Main Door
    const loadGlbP = (url) => new Promise((res) => loader.load(url, res, undefined, () => res(null)));
    Promise.all([
      loadGlbP("assets/view_from_door.glb"),
      loadGlbP("assets/town_pine_3d.glb"),
      loadGlbP("assets/deer_sleigh.glb")
    ]).then(([vGltf, pineGltf, sleighGltf]) => {
      if (!vGltf) return;
      const vRoot = vGltf.scene;
      if (window.GiftRoomTextures && GiftRoomTextures.populateViewFromDoor) {
        sleighCtrl = GiftRoomTextures.populateViewFromDoor(
          renderer, vRoot, outRoadCenterX,
          pineGltf ? pineGltf.scene : null,
          sleighGltf ? sleighGltf.scene : null
        );
      }
      viewFromDoorRoot = vRoot;
      scene.add(vRoot);
    }).catch((err) => { console.warn("Failed to load outside view assets:", err); });
  } else if (objectiveEl) {
    objectiveEl.textContent = "THREE.GLTFLoader unavailable";
  }

  // Pointer lock & drag look + keyboard controls
  let pointerLocked = false;
  let dragging = false;
  let lastMX = 0, lastMY = 0;

  document.addEventListener("pointerlockchange", () => {
    pointerLocked = document.pointerLockElement === canvas;
    if (pointerLocked) dragging = false;
  });

  canvas.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    if (!pointerLocked && canvas.requestPointerLock) {
      try { canvas.requestPointerLock(); } catch (_e) {}
    }
    if (!pointerLocked) {
      dragging = true;
      lastMX = e.clientX;
      lastMY = e.clientY;
    }
  });

  window.addEventListener("mouseup", () => { dragging = false; });

  document.addEventListener("mousemove", (e) => {
    const sens = pointerLocked ? 0.0021 : 0.0036;
    if (!pointerLocked && !dragging) return;
    const dx = pointerLocked ? (e.movementX || 0) : clamp(e.clientX - lastMX, -80, 80);
    const dy = pointerLocked ? (e.movementY || 0) : clamp(e.clientY - lastMY, -80, 80);
    lastMX = e.clientX;
    lastMY = e.clientY;
    player.yaw -= dx * sens;
    player.pitch = clamp(player.pitch - dy * sens, -1.45, 1.45);
  });

  function toggleControls() {
    if (!controlsPanel || !infoBtn) return;
    const open = controlsPanel.classList.contains("hidden");
    controlsPanel.classList.toggle("hidden", !open);
    infoBtn.classList.toggle("open", open);
  }

  if (infoBtn) {
    infoBtn.addEventListener("mousedown", (e) => e.stopPropagation());
    infoBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleControls();
    });
  }
  if (controlsPanel) {
    controlsPanel.addEventListener("mousedown", (e) => e.stopPropagation());
  }

  const HIDE_SPOTS = {
    wardrobe: { name: "Wardrobe", x: -12.22, y: 3.88, z: -14.88, yaw: Math.PI, pitch: -0.05 },
    fort:     { name: "Blanket Fort", x: -7.30, y: 3.10, z: -6.36, yaw: 0.0, pitch: -0.04 },
    luggage:  { name: "Luggage Nook", x: -6.12, y: 3.28, z: -6.92, yaw: Math.PI * 0.68, pitch: -0.02 }
  };

  function toggleHideSpot(spotId) {
    if (activeHideSpot) {
      player.x = hideSavedState.x;
      player.y = hideSavedState.y;
      player.z = hideSavedState.z;
      playerBaseY = hideSavedState.baseY;
      flyOffset = hideSavedState.fly;
      player.yaw = hideSavedState.yaw;
      player.pitch = hideSavedState.pitch;
      activeHideSpot = null;
      return;
    }
    const sp = HIDE_SPOTS[spotId];
    if (!sp) return;
    hideSavedState.x = player.x;
    hideSavedState.y = player.y;
    hideSavedState.z = player.z;
    hideSavedState.baseY = playerBaseY;
    hideSavedState.fly = flyOffset;
    hideSavedState.yaw = player.yaw;
    hideSavedState.pitch = player.pitch;
    activeHideSpot = sp;
    player.x = sp.x;
    player.y = sp.y;
    player.z = sp.z;
    player.yaw = sp.yaw;
    player.pitch = sp.pitch;
    if (spotId === "wardrobe") {
      if (doors.Hall_Wardrobe_Door_L) doors.Hall_Wardrobe_Door_L.open = false;
      if (doors.Hall_Wardrobe_Door_R) doors.Hall_Wardrobe_Door_R.open = false;
    }
  }

  function findInteractTarget() {
    if (activeHideSpot) return null;
    const list = doorMeshes.concat(propMeshes);
    if (!list.length) return null;
    raycaster.setFromCamera(rayCenter, camera);
    raycaster.near = 0.04;
    raycaster.far = 3.0;
    const hits = raycaster.intersectObjects(list, false);
    if (!hits.length) return null;
    const obj = hits[0].object;
    if (obj.userData.hideId) {
      return { kind: "hide", hideId: obj.userData.hideId, obj: obj.userData.hideObj || obj, label: obj.userData.hideLabel };
    }
    if (obj.userData.propKey === "frame") {
      return { kind: "frame", obj: frameObj, label: frameMoved ? "Photo Frame (E Hang Back)" : "Photo Frame (E Move)" };
    }
    if (obj.userData.propKey === "pillow") {
      return { kind: "pillow", obj: pillowObj, label: pillowMoved ? "Pillow (E Put Back)" : "Pillow (E Lift)" };
    }
    if (obj.userData.propKey === "carrot") {
      const fOpen = doors.Kitchen_Fridge_Door_Bot && doors.Kitchen_Fridge_Door_Bot.angle > 0.7;
      if (!fOpen || carrotTaken) return null;
      return { kind: "carrot", obj: carrotBodyObj || obj, label: "Carrot (E Take)" };
    }
    if (obj.userData.propKey === "giftbox") {
      return { kind: "giftbox", obj: giftBoxObj, label: giftBoxMoved ? "Gift Box (E Put Back)" : "Gift Box (E Move)" };
    }
    if (obj.userData.propKey === "antideer_potion") {
      const vOpen = doors.GiftStore_Vault_Door && doors.GiftStore_Vault_Door.angle < -0.7;
      if (!vOpen || potionTaken) return null;
      return { kind: "antideer_potion", obj: antideerPotionObj, label: "Antideer Potion (E Take)" };
    }
    if (obj.userData.propKey === "gun_barrel") {
      const bOpen = doors.Bedroom_Vault_Door && doors.Bedroom_Vault_Door.angle < -0.7;
      if (!bOpen || barrelTaken) return null;
      return { kind: "gun_barrel", obj: gunBarrelObj, label: "Gun Barrel (E Take)" };
    }
    if (obj.userData.propKey === "ammo_box") {
      const bOpen = doors.Bedroom_Vault_Door && doors.Bedroom_Vault_Door.angle < -0.7;
      if (!bOpen || ammoTaken) return null;
      return { kind: "ammo_box", obj: ammoBoxObj, label: "Shotgun Shells (E Take)" };
    }
    const d = doors[obj.userData.doorKey || obj.name];
    if (!d) return null;
    if (d === doors.Bedroom_Vault_Door && !frameMoved) return null; // hidden behind photo frame until moved
    if (d === doors.GiftStore_Vault_Door && !giftBoxMoved) return null; // hidden behind gift box until moved
    return { kind: "door", door: d, obj: d.obj, label: d.label + (d.open ? " (E Close)" : " (E Open)") };
  }

  window.addEventListener("keydown", (e) => {
    player.keys[e.code] = true;
    if (e.repeat) return;
    if (e.code === "KeyI") toggleControls();
    if (e.code === "KeyR") resetPlayer();
    if (e.code === "KeyE") {
      if (activeHideSpot) {
        toggleHideSpot(null);
        return;
      }
      const target = findInteractTarget();
      if (!target) return;
      if (target.kind === "hide") {
        toggleHideSpot(target.hideId);
      } else if (target.kind === "frame") {
        frameMoved = !frameMoved;
        if (frameMoved) {
          frameRestingOnFloor = false;
          frameVx = -0.14;
          frameVy = 0.72;
          frameVz = 0.68;
          setPortraitEvil(true);
        } else {
          frameRestingOnFloor = false;
          frameVx = 0; frameVy = 0; frameVz = 0;
          if (frameObj) {
            frameObj.position.copy(frameRestPos);
            frameObj.rotation.set(0, 0, 0);
          }
          setPortraitEvil(false);
        }
      } else if (target.kind === "pillow") {
        pillowMoved = !pillowMoved;
      } else if (target.kind === "carrot") {
        carrotTaken = true;
        if (carrotBodyObj) carrotBodyObj.visible = false;
        if (carrotLeavesObj) carrotLeavesObj.visible = false;
      } else if (target.kind === "giftbox") {
        giftBoxMoved = !giftBoxMoved;
      } else if (target.kind === "antideer_potion") {
        potionTaken = true;
        if (antideerPotionObj) antideerPotionObj.visible = false;
        if (antideerPotionSprite) antideerPotionSprite.visible = false;
      } else if (target.kind === "gun_barrel") {
        barrelTaken = true;
        if (gunBarrelObj) gunBarrelObj.visible = false;
      } else if (target.kind === "ammo_box") {
        ammoTaken = true;
        if (ammoBoxObj) ammoBoxObj.visible = false;
      } else if (target.kind === "door") {
        target.door.open = !target.door.open;
        if (target.door.partner && doors[target.door.partner]) {
          doors[target.door.partner].open = target.door.open;
        }
      }
    }
  });
  window.addEventListener("keyup", (e) => {
    player.keys[e.code] = false;
  });
  window.addEventListener("blur", () => {
    dragging = false;
    player.keys = {};
  });

  window.addEventListener("resize", () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });

  function stairHeightAt(z) {
    return clamp((-10.20 - z) / 3.44, 0, 1) * 2.60;
  }

  function pointInRects(x, z, rects) {
    for (let i = 0; i < rects.length; i++) {
      const b = rects[i];
      if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return true;
    }
    return false;
  }

  function hitsBoxes(x, z, r, boxes) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1);
      if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < r * r) return true;
    }
    return false;
  }

  const SOLID_GROUND_BOXES = [
    { x0: -1.10, x1: 1.10, z0: -11.00, z1: -6.60 },
    { x0: 4.02, x1: 5.02, z0: -10.08, z1: -7.32 },
    { x0: 1.98, x1: 2.12, z0: -13.64, z1: -10.24 },
    { x0: 3.94, x1: 4.10, z0: -13.64, z1: -10.24 },
    { x0: 4.02, x1: 5.02, z0: -15.44, z1: -11.05 }
  ];

  const SOLID_BALCONY_BOXES = [
    { x0: -5.00, x1: 2.08, z0: -13.84, z1: -13.64 },
    { x0: 1.98, x1: 2.12, z0: -13.64, z1: -10.24 },
    { x0: 3.94, x1: 4.10, z0: -15.44, z1: -10.24 },
    { x0: 2.65, x1: 4.06, z0: -15.44, z1: -14.70 }
  ];

  const SOLID_BEDROOM_BOXES = [
    { x0: -12.22, x1: -10.05, z0: -18.55, z1: -17.02 }, // Santa's Bed
    { x0: -12.22, x1: -11.15, z0: -20.92, z1: -19.22 }, // Writing Desk
    { x0: -11.18, x1: -10.52, z0: -20.48, z1: -19.82 }, // Wooden Chair
    { x0: -10.12, x1: -9.62,  z0: -17.02, z1: -16.65 }  // Santa Boots
  ];

  const SOLID_KITCHEN_BOXES = [
    { x0: -19.98, x1: -19.16, z0: -10.32, z1: -6.26 }, // West counter + sink
    { x0: -19.98, x1: -16.42, z0: -10.32, z1: -9.50 }, // North counter + stove
    { x0: -16.40, x1: -15.32, z0: -10.32, z1: -9.40 }, // Retro Fridge
    { x0: -17.90, x1: -16.60, z0: -7.72,  z1: -6.26 }  // Center Table & Chair
  ];

  const SOLID_GIFTSTORE_BOXES = [
    { x0: -17.46, x1: -16.80, z0: -12.18, z1: -10.70 }, // West shelf
    { x0: -17.32, x1: -15.86, z0: -14.54, z1: -13.90 }, // North shelf
    { x0: -16.80, x1: -16.22, z0: -12.40, z1: -11.92 }, // Hand-truck & boxes
    { x0: -17.25, x1: -16.65, z0: -13.68, z1: -13.08 }, // West burlap sack
    { x0: -14.48, x1: -13.84, z0: -14.50, z1: -13.94 }, // Step ladder
    { x0: -14.42, x1: -13.64, z0: -11.96, z1: -10.68 }, // SE crate & sack
    { x0: -15.92, x1: -14.92, z0: -11.65, z1: -10.80 }  // Floor gift cluster
  ];

  const SOLID_HALL_BOXES = [
    { x0: -8.35,  x1: -6.55,  z0: -11.20, z1: -9.40 },  // Christmas Tree + gifts base
    { x0: -13.22, x1: -12.22, z0: -11.58, z1: -8.92 },  // Red Sofa + blanket basket
    { x0: -11.82, x1: -10.94, z0: -11.08, z1: -9.82 },  // Coffee Table
    { x0: -13.20, x1: -12.56, z0: -6.68,  z1: -5.98 },  // Grandfather Clock
    { x0: -12.94, x1: -11.52, z0: -15.40, z1: -14.52 }, // Double Wardrobe
    { x0: -8.28,  x1: -6.22,  z0: -7.22,  z1: -5.50 },  // Blanket Fort (left of Main Door)
    { x0: -6.12,  x1: -5.28,  z0: -9.48,  z1: -6.32 }   // East Suitcases + Wicker + Potted Pine
  ];

  function upperWalkRects() {
    const rects = [
      { x0: -5.00, x1: 4.00, z0: -15.44, z1: -13.64 },  // Room 2 Balcony
      { x0: 2.12, x1: 3.96, z0: -13.68, z1: -10.20 },   // Room 2 Stairs top/run
      { x0: -5.26, x1: -4.98, z0: -15.24, z1: -14.00 }, // Open balcony -> Hall doorway
      { x0: -13.24, x1: -5.24, z0: -15.44, z1: -5.44 }, // Upstairs Main Hall
      { x0: -17.48, x1: -13.48, z0: -14.56, z1: -10.56 }, // Gift Store (4.00 x 4.00 m)
      { x0: -19.98, x1: -13.48, z0: -10.32, z1: -5.44 },  // Kitchen (6.50 x 4.88 m)
      { x0: -12.24, x1: -6.24, z0: -21.18, z1: -15.68 }   // Bedroom (6.00 x 5.50 m)
    ];
    if (doors.GiftStore_Door && doors.GiftStore_Door.angle > 0.7) {
      rects.push({ x0: -13.50, x1: -13.22, z0: -13.16, z1: -11.96 });
    }
    if (doors.Kitchen_Door && doors.Kitchen_Door.angle > 0.7) {
      rects.push({ x0: -13.50, x1: -13.22, z0: -8.92, z1: -7.72 });
    }
    if (doors.Bedroom_Door && doors.Bedroom_Door.angle > 0.7) {
      rects.push({ x0: -9.84, x1: -8.64, z0: -15.70, z1: -15.42 });
    }
    if (doors.Upstairs_Main_Door && doors.Upstairs_Main_Door.angle < -0.7) {
      rects.push({ x0: -10.14, x1: -8.34, z0: -5.46, z1: -4.25 });
    }
    return rects;
  }

  let viewFromDoorRoot = null;
  let sleighCtrl = null;
  function outRoadCenterX(z) {
    const d = Math.max(0.0, z + 4.90);
    if (d < 10.0) return -9.24;
    const t = d - 10.0;
    return -9.24 - 5.8 * Math.sin(t * 0.056) + 2.2 * Math.sin(t * 0.112) - 0.02 * t;
  }
  function outRoadHalfW(z) {
    const d = Math.max(0.0, z + 4.90);
    return d < 12.0 ? 2.75 : (2.45 + 0.28 * Math.sin(d * 0.08));
  }
  function outRoadY(z) {
    const d = Math.max(0.0, z + 4.90);
    if (d < 14.0) return 2.60;
    return 2.60 - 0.24 * Math.sin(Math.min(1.0, (d - 14.0) / 95.0) * Math.PI) + 0.002 * (d - 14.0);
  }

  function worldBlocked(x, z, baseY) {
    const r = 0.21;
    if (baseY < 1.85) {
      if (x < -4.76 || x > 4.76 || z < -15.20 || z > -3.92) return true;
      if (hitsBoxes(x, z, r, SOLID_GROUND_BOXES)) return true;
      return false;
    }
    if (z > -5.36 && x < -4.5 && doors.Upstairs_Main_Door && doors.Upstairs_Main_Door.angle < -0.7) {
      if (z > 106.0) return true;
      if (z <= -4.6) return x < -10.04 || x > -8.44;
      if (Math.abs(x - (-9.24)) < 0.80 && z > -0.75 && z < 6.85) return true;
      const cx = outRoadCenterX(z);
      const hw = outRoadHalfW(z);
      return Math.abs(x - cx) > hw - 0.18;
    }
    if (x > -5.02 && hitsBoxes(x, z, r, SOLID_BALCONY_BOXES)) return true;
    if (z < -15.65 && hitsBoxes(x, z, r, SOLID_BEDROOM_BOXES)) return true;
    if (x < -13.48 && z >= -10.35 && hitsBoxes(x, z, r, SOLID_KITCHEN_BOXES)) return true;
    if (x < -13.48 && z < -10.50 && hitsBoxes(x, z, r, SOLID_GIFTSTORE_BOXES)) return true;
    if (x >= -13.24 && x <= -5.24 && z >= -15.44 && z <= -5.44 && hitsBoxes(x, z, r, SOLID_HALL_BOXES)) return true;
    if (x < -13.48 && z < -10.50 && giftBoxObj) {
      const gx = giftBoxObj.position.x, gz = giftBoxObj.position.z;
      if (hitsBoxes(x, z, r, [{ x0: gx - 0.46, x1: gx + 0.46, z0: gz - 0.40, z1: gz + 0.40 }])) return true;
    }
    const rects = upperWalkRects();
    return !(
      pointInRects(x, z, rects) &&
      pointInRects(x - r, z - r, rects) &&
      pointInRects(x + r, z - r, rects) &&
      pointInRects(x - r, z + r, rects) &&
      pointInRects(x + r, z + r, rects)
    );
  }

  function computeGroundY(x, z, curBaseY) {
    if (curBaseY >= 1.85 && z > -5.36 && x < -4.5) return outRoadY(z);
    if (x < -4.98) return 2.60;
    if (x >= 2.12 && x <= 3.96 && z >= -13.68 && z <= -10.16) {
      const sh = stairHeightAt(z);
      if (curBaseY > 0.15 || z >= -10.95) return sh;
    }
    if (curBaseY >= 1.85 && z <= -13.64 && x <= 4.00) return 2.60;
    return 0.0;
  }

  function currentZoneLabel(x, z, baseY) {
    if (baseY >= 1.85 && z > -5.36 && x < -4.5) return "Outside Road (View From Door)";
    if (baseY < 1.85) return "Room 2 (Ground Floor)";
    if (x >= -5.00) return "Room 2 Balcony";
    if (x < -13.48 && z < -10.44) return "Gift Store (4 x 4 m)";
    if (x < -13.48 && z >= -10.44) return "Kitchen (6.5 x 4.9 m)";
    if (z < -15.68) return "Bedroom (6.0 x 5.5 m)";
    if (z > -5.20) return "Main Door Threshold";
    return "Upstairs Main Hall (8 x 10 m)";
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    for (const k in doors) {
      const d = doors[k];
      const target = d.open ? d.openAngle : 0;
      d.angle += (target - d.angle) * Math.min(1, dt * 8.5);
      d.obj.rotation.y = d.angle;
    }
    if (doors.Kitchen_Fridge_Door_Bot) {
      fridgeLight.intensity = doors.Kitchen_Fridge_Door_Bot.angle > 0.25 ? 2.6 : 0;
    }
    if (clockPendulumObj) {
      clockPendulumObj.rotation.x = Math.sin(now * 0.0028) * 0.14;
    }
    if (giftBoxObj) {
      giftBoxT += ((giftBoxMoved ? 1 : 0) - giftBoxT) * Math.min(1, dt * 6.5);
      giftBoxObj.position.set(
        giftBoxRestPos.x - giftBoxT * 0.42,
        giftBoxRestPos.y,
        giftBoxRestPos.z + giftBoxT * 1.18
      );
      giftBoxObj.rotation.y = giftBoxT * 0.28;
    }
    const gVaultOpen = doors.GiftStore_Vault_Door && doors.GiftStore_Vault_Door.angle < -0.25;
    const showPink = !!(gVaultOpen && !potionTaken);
    pinkPotionLight.intensity = showPink ? (4.8 + Math.sin(now * 0.004) * 0.6) : 0;
    if (antideerPotionSprite) {
      antideerPotionSprite.visible = showPink;
      const sc = 0.85 + Math.sin(now * 0.004) * 0.06;
      antideerPotionSprite.scale.set(sc, sc, sc);
    }
    if (pillowObj) {
      pillowT += ((pillowMoved ? 1 : 0) - pillowT) * Math.min(1, dt * 8.0);
      pillowObj.position.set(
        pillowRestPos.x + pillowT * 0.42,
        pillowRestPos.y + Math.sin(pillowT * Math.PI) * 0.14 + pillowT * 0.02,
        pillowRestPos.z + pillowT * 0.34
      );
      pillowObj.rotation.set(pillowT * 0.18, pillowT * 0.35, -0.10 * (1 - pillowT));
    }
    if (frameObj && frameMoved && !frameRestingOnFloor) {
      // Fall under gravity onto the bedroom floor, pitching face-up toward the player
      frameVy -= 9.8 * dt;
      frameObj.position.x += frameVx * dt;
      frameObj.position.y += frameVy * dt;
      frameObj.position.z += frameVz * dt;
      const targetPitch = -Math.PI * 0.485;
      frameObj.rotation.x += (targetPitch - frameObj.rotation.x) * Math.min(1, dt * 6.5);
      frameObj.rotation.z += (-0.14 - frameObj.rotation.z) * Math.min(1, dt * 4.5);
      const floorStopY = 2.642;
      if (frameObj.position.y <= floorStopY) {
        frameObj.position.y = floorStopY;
        if (Math.abs(frameVy) > 1.2) {
          frameVy = -frameVy * 0.24;
          frameVx *= 0.45;
          frameVz *= 0.45;
        } else {
          frameVy = 0; frameVx = 0; frameVz = 0;
          frameObj.rotation.x = targetPitch;
          frameRestingOnFloor = true;
        }
      }
    }

    const k = player.keys;
    let mf = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
    let mr = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    let mu = (k.Space ? 1 : 0) - (k.KeyC ? 1 : 0);

    if (!activeHideSpot && (mf !== 0 || mr !== 0)) {
      const len = Math.hypot(mf, mr);
      mf /= len;
      mr /= len;
      const spd = (k.ShiftLeft || k.ShiftRight ? 6.8 : 3.6) * dt;
      const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
      const dx = (fx * mf + rx * mr) * spd;
      const dz = (fz * mf + rz * mr) * spd;
      if (flyOffset > 0.8) {
        player.x = clamp(player.x + dx, -24, 12);
        player.z = clamp(player.z + dz, -26, 4);
      } else {
        if (!worldBlocked(player.x + dx, player.z, playerBaseY)) player.x += dx;
        if (!worldBlocked(player.x, player.z + dz, playerBaseY)) player.z += dz;
        playerBaseY = computeGroundY(player.x, player.z, playerBaseY);
      }
    }
    if (!activeHideSpot && mu !== 0) {
      const spd = (k.ShiftLeft || k.ShiftRight ? 6.5 : 3.2) * dt;
      flyOffset = clamp(flyOffset + mu * spd, 0.0, 18.0);
    }
    if (!activeHideSpot) {
      player.y = clamp(playerBaseY + 1.62 + flyOffset, 0.45, 22.0);
    }

    // Hide roof shell automatically only when flying above the Upstairs ceiling for top-down view
    const showCeil = player.y < 5.75;
    if (upstairsCeilingObj) upstairsCeilingObj.visible = showCeil;
    if (upstairsBeamsObj) upstairsBeamsObj.visible = showCeil;

    camera.position.set(player.x, player.y, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0, "YXZ");

    if (objectiveEl) {
      objectiveEl.textContent = activeHideSpot
        ? "Hiding: " + activeHideSpot.name + " (E Exit)"
        : (flyOffset > 0.8
          ? "Free Fly Overview (" + player.y.toFixed(1) + " m)"
          : currentZoneLabel(player.x, player.z, playerBaseY));
    }

    if (crosshairEl && itemLabelEl) {
      const target = findInteractTarget();
      if (target) {
        tmpBox.setFromObject(target.obj).getCenter(labelPos);
        labelPos.y += 0.25;
        labelProj.copy(labelPos).project(camera);
        const w = window.innerWidth || 1, h = window.innerHeight || 1;
        itemLabelEl.textContent = target.label;
        itemLabelEl.style.left = clamp((labelProj.x * 0.5 + 0.5) * w, 84, w - 84).toFixed(1) + "px";
        itemLabelEl.style.top = clamp((-labelProj.y * 0.5 + 0.5) * h, 42, h - 42).toFixed(1) + "px";
      }
      crosshairEl.classList.toggle("grab", !!target);
      itemLabelEl.classList.toggle("hidden", !target);
    }

    if (viewFromDoorRoot) {
      viewFromDoorRoot.visible = playerBaseY >= 1.85 || flyOffset > 0.8;
    }
    if (sleighCtrl) sleighCtrl.animate(dt, 0, now);
    const doorOpenFrac = doors.Upstairs_Main_Door ? Math.min(1, Math.abs(doors.Upstairs_Main_Door.angle) / 1.55) : 0;
    const isOutView = (playerBaseY >= 1.85 && player.z > -5.4) ? 1.0 : (playerBaseY >= 1.85 && doorOpenFrac > 0.05 && player.z > -14.5 ? Math.max(0.55, doorOpenFrac) : 0.0);
    extSunLight.intensity = 1.45 * isOutView;
    const wantShadow = isOutView > 0.05;
    if (renderer.shadowMap.enabled !== wantShadow) renderer.shadowMap.enabled = wantShadow;
    hemi.intensity = 0.95 + 0.35 * isOutView;
    hemi.groundColor.setRGB(
      (0x2c / 255) + ((0x78 - 0x2c) / 255) * isOutView,
      (0x26 / 255) + ((0x82 - 0x26) / 255) * isOutView,
      (0x20 / 255) + ((0x90 - 0x20) / 255) * isOutView
    );
    const bR = (0x16 / 255) + ((0xb8 - 0x16) / 255) * isOutView;
    const bG = (0x14 / 255) + ((0xc6 - 0x14) / 255) * isOutView;
    const bB = (0x12 / 255) + ((0xd4 - 0x12) / 255) * isOutView;
    scene.background.setRGB(bR, bG, bB);
    scene.fog.color.setRGB(bR, bG, bB);
    scene.fog.density = 0.014 - 0.0108 * isOutView;

    syncActiveLights(player.x, player.y, player.z);
    renderer.render(scene, camera);
  }
  syncActiveLights(player.x, player.y, player.z);
  requestAnimationFrame(frame);
})();
