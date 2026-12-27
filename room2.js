(function () {
  "use strict";

  const T = THREE;
  const canvas = document.getElementById("game-canvas");
  const infoBtn = document.getElementById("r1-info-btn");
  const controlsPanel = document.getElementById("r1-controls-panel");
  const crosshairEl = document.getElementById("crosshair");
  const itemLabelEl = document.getElementById("r1-item-label");

  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = T.SRGBColorSpace;

  const scene = new T.Scene();
  scene.background = new T.Color(0x1b1d22);
  scene.fog = new T.FogExp2(0x1b1d22, 0.018);

  const camera = new T.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.04, 80);
  camera.rotation.order = "YXZ";

  // Even clay-style lighting so every plain-grey plank, beam, window and doorway is clearly readable
  const hemi = new T.HemisphereLight(0xd8dfe8, 0x3b3e45, 1.05);
  scene.add(hemi);

  const keyLight = new T.DirectionalLight(0xfff4e2, 0.95);
  keyLight.position.set(8, 12, -5);
  scene.add(keyLight);

  const fillLight = new T.DirectionalLight(0xa8bdd8, 0.55);
  fillLight.position.set(-8, 6, -12);
  scene.add(fillLight);

  const centerLight = new T.PointLight(0xfff0d8, 12, 22, 1.4);
  centerLight.position.set(0, 5.2, -9.4);
  scene.add(centerLight);

  const player = {
    x: 0.0,
    y: 1.62,
    z: -12.8,
    yaw: Math.PI, // face toward Room 1 plank doorway (-Z = -3.44 -> +Z direction)
    pitch: -0.06,
    keys: {}
  };

  let playerBaseY = 0.0;
  let flyOffset = 0.0;
  let batteryMesh = null, batteryCollected = false;
  let woodLogMesh = null, woodLogCollected = false;
  let gunHandleGroup = null, gunHandleMeshes = [], gunHandleCollected = false;
  let door3 = null, door3Open = false, door3Angle = 0;
  let deerAnimator = null;
  const r2Raycaster = new T.Raycaster();
  const r2RayCenter = new T.Vector2(0, 0);
  const r2LabelPos = new T.Vector3();
  const r2Proj = new T.Vector3();
  const r2Occluders = [];

  function resetPlayer() {
    player.x = 0.0;
    player.y = 1.62;
    player.z = -12.8;
    player.yaw = Math.PI;
    player.pitch = -0.06;
    playerBaseY = 0.0;
    flyOffset = 0.0;
    if (batteryMesh) { batteryMesh.visible = true; batteryCollected = false; }
    if (woodLogMesh) { woodLogMesh.visible = true; woodLogCollected = false; }
    if (gunHandleGroup) { gunHandleGroup.visible = true; gunHandleCollected = false; }
    door3Open = false;
    door3Angle = 0;
    if (door3 && door3.doorGroup) door3.doorGroup.rotation.y = 0;
  }

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  // Helper to build wall segments cleanly around door/window openings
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

  function wallFrame(x, z, yaw) {
    const m = new T.Matrix4().makeRotationY(yaw);
    m.setPosition(x, 0, z);
    return { m, x, z, yaw };
  }

  // Apply Room 1's wall textures (wall_front, wall_back, wall_left, wall_right) onto Room 2's inner walls
  function addRoom2TexturedWalls() {
    if (!window.GiftRoomTextures) return;
    const W = 10.0, D = 12.0, H = 6.0;
    const hw = W * 0.5, hd = D * 0.5;
    const cz = -9.44;
    const opts = { offset: 0.005, color: 0xc2b8aa, renderer };

    // Front wall (z = -3.68, facing -Z into Room 2) with Room 1 doorway opening
    GiftRoomTextures.createWall(scene, wallFrame(0, -3.68, Math.PI), W, H, "wall_front",
      rectSegments(-hw, hw, 0, H, [[-0.64, 0.64, 0, 2.24]]), opts);

    // Back wall (z = -15.44, facing +Z into Room 2)
    GiftRoomTextures.createWall(scene, wallFrame(0, -15.44, 0), W, H, "wall_back",
      [[-hw, hw, 0, H]], opts);

    // Left wall (x = -5.00, facing +X) with 3 wider & deeper cage alcoves + balcony doorway to Room 3
    GiftRoomTextures.createWall(scene, wallFrame(-5.00, cz, Math.PI / 2), D, H, "wall_left",
      rectSegments(-hd, hd, 0, H, [
        [4.45 - 9.44, 6.65 - 9.44, 0.0, 2.45],
        [7.65 - 9.44, 9.85 - 9.44, 0.0, 2.45],
        [10.85 - 9.44, 13.05 - 9.44, 0.0, 2.45],
        [14.00 - 9.44, 15.24 - 9.44, 2.60, 4.84]
      ]), opts);

    // Right wall (x = +5.00, facing -X, solid wall)
    GiftRoomTextures.createWall(scene, wallFrame(5.00, cz, -Math.PI / 2), D, H, "wall_right",
      [[-hd, hd, 0, H]], opts);

    // Room 1 style wooden plank door at the left end of the balcony leading to Room 3
    door3 = GiftRoomTextures.createPlankDoor(scene, renderer, {
      x: -5.00,
      y: 2.60,
      z: -14.62,
      yaw: Math.PI / 2,
      interactType: "door3"
    });
  }
  addRoom2TexturedWalls();

  function addRoom2TexturedFloor() {
    if (!window.GiftRoomTextures) return;
    GiftRoomTextures.createFloor(scene, {
      width: 10.0,
      depth: 12.0,
      cx: 0,
      cz: -9.44,
      y: 0.001,
      along: "z",
      seed: 955,
      renderer
    });
    GiftRoomTextures.createFloor(scene, {
      width: 1.36,
      depth: 0.14,
      cx: 0,
      cz: -3.37,
      y: 0.001,
      along: "z",
      seed: 956,
      renderer
    });
  }
  addRoom2TexturedFloor();

  // Load exported Blender Room 2 GLB
  const loader = new T.GLTFLoader();
  loader.load("assets/room2.glb", (gltf) => {
    const root = gltf.scene;
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (o.name === "Room2_Floor_Planks" && window.GiftRoomTextures) {
        o.visible = false;
        return;
      }
      o.material = new T.MeshStandardMaterial({
        color: 0x808286,
        roughness: 0.78,
        metalness: 0.04,
        flatShading: true
      });
    });
    if (window.GiftRoomTextures) {
      GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Ceiling", {
        map: GiftRoomTextures.loadWoodTexture("wood_2", renderer),
        scale: 0.72,
        vertexColors: false,
        color: 0x7c7268
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Ceiling_Beams", {
        map: GiftRoomTextures.loadWoodTexture("wood_1", renderer),
        scale: 0.78,
        vertexColors: false,
        color: 0x9c8876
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
      GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Toy_Train", {
        map: GiftRoomTextures.loadWoodTexture("wood_1", renderer),
        scale: 2.2,
        vertexColors: true,
        color: 0xffffff
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Landing_Boxes", {
        map: GiftRoomTextures.loadCardboardTexture(renderer),
        scale: 1.05,
        vertexColors: false,
        color: 0xe6ddd0
      });
      const brickTex = GiftRoomTextures.loadBrickTexture("fireplace_brick", renderer);
      const stoneTex = GiftRoomTextures.loadStoneTexture("fireplace_stone", renderer);
      const metalTex = GiftRoomTextures.loadMetalTexture("metal_1", renderer);
      const trainWoodTex = GiftRoomTextures.loadWoodTexture("wood_1", renderer);
      const cardboardTex = GiftRoomTextures.loadCardboardTexture(renderer);
      const colRed = new T.Color(0xc42822), colGreen = new T.Color(0x246e38), colBlack = new T.Color(0x26282c);
      root.traverse((o) => {
        if (!o.isMesh) return;
        if (o.name === "Room2_Ceiling") {
          o.material = GiftRoomTextures.createWoodMaterial("wood_2", { color: 0x7c7268, renderer });
        } else if (o.name === "Room2_Ceiling_Beams") {
          o.material = GiftRoomTextures.createWoodMaterial("wood_1", { color: 0x9c8876, renderer });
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
        } else if (o.name === "Room2_Toy_Train") {
          const geo = o.geometry;
          const pos = geo.attributes.position;
          const cols = new Float32Array(pos.count * 3);
          for (let i = 0; i < pos.count; i++) {
            const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
            const ang = Math.atan2(-pz, px);
            let c;
            if (py < 0.095) {
              c = colBlack;
            } else if (ang > 0.20) {
              c = (py > 0.352 || py > 0.255) ? colBlack : colRed;
            } else if (ang >= -0.35) {
              c = py > 0.215 ? colRed : colGreen;
            } else {
              c = py > 0.215 ? colGreen : colRed;
            }
            cols[i * 3] = c.r;
            cols[i * 3 + 1] = c.g;
            cols[i * 3 + 2] = c.b;
          }
          geo.setAttribute("color", new T.BufferAttribute(cols, 3));
          o.material = new T.MeshStandardMaterial({
            color: 0xffffff,
            map: trainWoodTex,
            vertexColors: true,
            roughness: 0.52,
            metalness: 0.14
          });
        } else if (o.name === "Room2_Landing_Boxes") {
          o.material = new T.MeshLambertMaterial({
            color: 0xe6ddd0,
            map: cardboardTex
          });
        } else if (o.name === "Room2_Room3_Vestibule") {
          o.material = new T.MeshLambertMaterial({ color: 0x0b0a09 });
        } else if (o.name === "Room2_Battery") {
          batteryMesh = o;
        } else if (o.name === "Room2_Wood_Log") {
          woodLogMesh = o;
        }
        r2Occluders.push(o);
      });
      GiftRoomTextures.applySantaSockCloth(root, renderer);
      GiftRoomTextures.applyStairShelfTextures(root, renderer);
      GiftRoomTextures.applyBatteryAndNotesTextures(root, renderer);
      GiftRoomTextures.applyCageReindeerBoys(root, renderer);
      GiftRoomTextures.applyTableAndLogTextures(root, renderer, { topIntensity: 5.5, underIntensity: 3.0 });
      GiftRoomTextures.applyCage3CarrotsStyle(root);
      const gunRes = GiftRoomTextures.setupGunHandleGroup(root);
      if (gunRes) {
        gunHandleGroup = gunRes.group;
        gunHandleMeshes = gunRes.meshes;
      }
      deerAnimator = GiftRoomTextures.createCage3DeerAnimator(root);
    }
    scene.add(root);
  }, undefined, (err) => {
    console.error("Failed to load assets/room2.glb:", err);
  });

  // Pointer lock & drag look + keyboard walk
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
    player.pitch = clamp(player.pitch - dy * sens, -1.35, 1.35);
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

  function findRoom2Pickup() {
    const list = door3 && door3.hitTarget ? r2Occluders.concat(door3.hitTarget) : r2Occluders;
    if (!list.length) return null;
    r2Raycaster.setFromCamera(r2RayCenter, camera);
    r2Raycaster.near = 0.04;
    r2Raycaster.far = 2.6;
    const hits = r2Raycaster.intersectObjects(list, false);
    if (!hits.length) return null;
    const obj = hits[0].object;
    const dist = hits[0].distance;
    if (door3 && obj === door3.hitTarget && dist <= 2.50) return { obj, isDoor3: true, label: "Door", dy: 0.14 };
    if (dist > 2.40) return null;
    if (obj === batteryMesh && !batteryCollected) return { obj, label: "Battery", dy: 0.20 };
    if (obj === woodLogMesh && !woodLogCollected) return { obj, label: "Wood Log", dy: 0.14 };
    if (!gunHandleCollected && gunHandleGroup && gunHandleMeshes.indexOf(obj) !== -1) return { obj: gunHandleGroup, label: "Gun Handle", dy: 0.14 };
    return null;
  }

  window.addEventListener("keydown", (e) => {
    player.keys[e.code] = true;
    if (e.repeat) return;
    if (e.code === "KeyI") toggleControls();
    if (e.code === "KeyR") resetPlayer();
    if (e.code === "KeyE") {
      const hit = findRoom2Pickup();
      if (hit) {
        if (hit.isDoor3) door3Open = !door3Open;
        else if (hit.obj === batteryMesh) { batteryCollected = true; batteryMesh.visible = false; }
        else if (hit.obj === woodLogMesh) { woodLogCollected = true; woodLogMesh.visible = false; }
        else if (hit.obj === gunHandleGroup) { gunHandleCollected = true; gunHandleGroup.visible = false; }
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

  const SOLID_GROUND_BOXES = [
    { x0: -1.10, x1: 1.10, z0: -11.00, z1: -6.60 },   // center worktable
    { x0: 4.02, x1: 5.02, z0: -10.08, z1: -7.32 },    // fireplace hearth & body
    { x0: -4.93, x1: -4.75, z0: -13.83, z1: -13.65 }, // balcony post 1
    { x0: -1.69, x1: -1.51, z0: -13.83, z1: -13.65 }, // balcony post 2
    { x0: 1.90, x1: 2.04, z0: -13.83, z1: -13.65 },   // balcony post 3 (flush outside left stair rail)
    { x0: 3.94, x1: 4.06, z0: -13.83, z1: -13.65 },   // balcony post 4 (flush outside right stair rail)
    { x0: 3.94, x1: 4.06, z0: -15.44, z1: -15.26 },   // balcony back post
    { x0: 1.98, x1: 2.12, z0: -13.64, z1: -10.24 },   // left stair stringer & rail (wide clear tread channel)
    { x0: 3.94, x1: 4.10, z0: -13.64, z1: -10.24 },   // right stair stringer & rail
    { x0: 4.02, x1: 5.02, z0: -15.44, z1: -11.05 },   // cardboard boxes behind stair landing
    { x0: -3.86, x1: -2.58, z0: -15.44, z1: -15.04 }  // wall shelf under balcony
  ];
  const SOLID_BALCONY_BOXES = [
    { x0: -5.00, x1: 2.08, z0: -13.84, z1: -13.64 },  // front balcony railing (clears stair lane x>=2.36)
    { x0: 1.98, x1: 2.12, z0: -13.64, z1: -10.24 },   // left stair rail (matches ground stair rail seamlessly)
    { x0: 3.94, x1: 4.10, z0: -15.44, z1: -10.24 },   // right balcony + stair rail (matches ground rail seamlessly)
    { x0: 2.65, x1: 4.06, z0: -15.44, z1: -14.70 },   // boxes on back edge of landing
    { x0: 4.48, x1: 5.02, z0: -9.78, z1: -7.62 }      // upper chimney shaft
  ];

  function hitsBoxes(x, z, r, boxes) {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1);
      if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < r * r) return true;
    }
    return false;
  }

  function stairHeightAt(z) {
    return clamp((-10.20 - z) / 3.44, 0, 1) * 2.60;
  }

  function room2Blocked(x, z, baseY) {
    const r = 0.24;
    const inDoor3Gap = door3Open && baseY > 1.85 && z >= -15.05 && z <= -14.19;
    const minX = inDoor3Gap ? -5.08 : -4.70;
    if (x < minX || x > 4.70 || z < -15.14 || z > -3.76) return true;
    if (baseY > 1.85) {
      if (hitsBoxes(x, z, r, SOLID_BALCONY_BOXES)) return true;
      if (z > -10.16) return true;
      return false;
    }
    if (hitsBoxes(x, z, r, SOLID_GROUND_BOXES)) return true;
    // Circular train track + toy train collider
    const tdx = x - 3.15, tdz = z + 5.45;
    if (tdx * tdx + tdz * tdz < (1.28 + r) * (1.28 + r)) return true;
    // Stair underside only blocks when walking under low steps from behind/under balcony
    if (baseY < 0.15 && x > 2.15 && x < 3.95 && z > -12.45 && z < -11.10) {
      return true;
    }
    return false;
  }

  function computeGroundY(x, z, curBaseY) {
    if (x >= 2.12 && x <= 3.96 && z >= -13.68 && z <= -10.16) {
      const sh = stairHeightAt(z);
      if (curBaseY > 0.15 || z >= -10.95) return sh;
    }
    if (curBaseY >= 1.85 && z <= -13.64 && x <= 4.00) return 2.60;
    return 0.0;
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (deerAnimator) deerAnimator(dt);
    if (door3 && door3.doorGroup) {
      const target = door3Open ? door3.openAngle : 0;
      if (door3Angle < target) door3Angle = Math.min(target, door3Angle + dt * 2.2);
      else if (door3Angle > target) door3Angle = Math.max(target, door3Angle - dt * 2.2);
      door3.doorGroup.rotation.y = door3Angle;
    }

    const k = player.keys;
    let mf = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
    let mr = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    let mu = (k.Space ? 1 : 0) - (k.KeyC ? 1 : 0);

    if (mf !== 0 || mr !== 0) {
      const len = Math.hypot(mf, mr);
      mf /= len;
      mr /= len;
      const spd = (k.ShiftLeft || k.ShiftRight ? 5.6 : 3.2) * dt;
      const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
      const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
      const dx = (fx * mf + rx * mr) * spd;
      const dz = (fz * mf + rz * mr) * spd;
      const checkFree = flyOffset > 1.2;
      if (checkFree) {
        player.x = clamp(player.x + dx, -4.68, 4.68);
        player.z = clamp(player.z + dz, -15.12, -3.76);
      } else {
        if (!room2Blocked(player.x + dx, player.z, playerBaseY)) player.x += dx;
        if (!room2Blocked(player.x, player.z + dz, playerBaseY)) player.z += dz;
        playerBaseY = computeGroundY(player.x, player.z, playerBaseY);
      }
    }
    if (mu !== 0) {
      const spd = (k.ShiftLeft || k.ShiftRight ? 4.0 : 2.2) * dt;
      flyOffset = clamp(flyOffset + mu * spd, 0.0, 3.8);
    }
    player.y = clamp(playerBaseY + 1.62 + flyOffset, 0.45, 5.45);

    camera.position.set(player.x, player.y, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0, "YXZ");
    if (crosshairEl && itemLabelEl) {
      const hit = findRoom2Pickup();
      if (hit) {
        hit.obj.getWorldPosition(r2LabelPos);
        r2LabelPos.y += hit.dy;
        r2Proj.copy(r2LabelPos).project(camera);
        const w = window.innerWidth || 1, h = window.innerHeight || 1;
        itemLabelEl.textContent = hit.label;
        itemLabelEl.style.left = clamp((r2Proj.x * 0.5 + 0.5) * w, 72, w - 72).toFixed(1) + "px";
        itemLabelEl.style.top = clamp((-r2Proj.y * 0.5 + 0.5) * h, 42, h - 42).toFixed(1) + "px";
      }
      crosshairEl.classList.toggle("grab", !!hit);
      itemLabelEl.classList.toggle("hidden", !hit);
    }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
})();
