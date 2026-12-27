// ROOM 1 — The Basement. Self-contained low-poly Three.js scene for THE GIFT.
// The opening scene lives in game.js/models.js; this module takes over the renderer
// after the DAY card and exposes a small API to game.js.

(function () {
  "use strict";

  const T = THREE;
  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------------------
  // Room dimensions & fixed anchors
  // ---------------------------------------------------------------------------
  const ROOM = { w: 7.4, d: 6.6, h: 3.05, hw: 3.7, hd: 3.3 };
  const START = { x: 0.12, z: 1.72, yaw: 0.0, pitch: -0.035 };
  const EYE_H = 1.62;
  const TV_POS = { x: 3.0, y: 0.675, z: -2.9 };
  const TOY_POS = { x: -3.05, y: 0.0, z: 2.75 };
  const LANTERN_WALL = { x: 3.345, y: 1.70, z: -1.35 };
  const TABLE = { cx: 1.5, cz: 2.92, topY: 0.89, w: 1.26, d: 0.60 };
  const CABINET = { cx: 3.0, cz: -2.9, topY: 0.675, w: 1.22, d: 0.58 };
  const DOOR = { cx: 0.0, hingeX: -0.554, z: -3.225, w: 1.108, h: 2.14, bottom: 0.03 };
  const COLLIDERS = [
    { x0: -3.7, x1: -1.94, z0: -1.98, z1: 1.04 },   // bed
    { x0: 0.84, x1: 2.16, z0: 2.52, z1: 3.3 },      // table (front wall)
    { x0: 2.34, x1: 3.7, z0: -3.3, z1: -2.52 }      // TV cabinet
  ];
  const C = {
    wall: 0x7b6c5c, peelA: 0x91826d, peelB: 0x857662, peelC: 0xa09079, peelD: 0x6b5e50, peelE: 0x746756,
    recess: 0x1e1714, mortar: 0x4e4238,
    brick: [0x7d5c49, 0x8b6853, 0x6b5346, 0x94715a, 0x634b40, 0x806755, 0x5c4b41, 0x87644e],
    woodDark: 0x33251c, wood: 0x4c3728, woodMid: 0x5e4531, woodLight: 0x72573d, woodPale: 0x866849,
    floorBase: 0x1e1612,
    floor: [0x4a3629, 0x523c2d, 0x3e2e24, 0x58402f, 0x463327, 0x5e4532, 0x3a2b22, 0x503a2c],
    mattress: 0xb6aa94, mattressStain: 0x8c7f69, sheet: 0xa39783, pillow: 0xb1a793,
    iron: 0x2c2522, ironLight: 0x443830, rust: 0x6a4634, rustLight: 0x80583e,
    plasterDebris: 0xa29786, brickDebris: 0x7a5948, woodDebris: 0x4a3527
  };

  // ---------------------------------------------------------------------------
  // Small math / deterministic RNG helpers
  // ---------------------------------------------------------------------------
  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function damp(cur, target, lambda, dt) { return lerp(cur, target, 1 - Math.exp(-lambda * dt)); }
  function angleLerp(a, b, t) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }
  function composeM(x, y, z, rx, ry, rz) {
    const e = new T.Euler(rx || 0, ry || 0, rz || 0, "XYZ");
    return new T.Matrix4().compose(new T.Vector3(x || 0, y || 0, z || 0), new T.Quaternion().setFromEuler(e), new T.Vector3(1, 1, 1));
  }

  // ---------------------------------------------------------------------------
  // Geometry merge buckets (one vertex-coloured mesh for all static room geometry)
  // ---------------------------------------------------------------------------
  function newBucket(withUv) { return withUv ? { pos: [], norm: [], col: [], uv: [] } : { pos: [], norm: [], col: [] }; }
  const _col = new T.Color();

  function pushGeo(bucket, geometry, color, matrix) {
    let g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (matrix) g.applyMatrix4(matrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const u = bucket.uv && g.attributes.uv ? g.attributes.uv.array : null;
    _col.set(color);
    for (let i = 0, j = 0; i < p.length; i += 3, j += 2) {
      bucket.pos.push(p[i], p[i + 1], p[i + 2]);
      bucket.norm.push(n[i], n[i + 1], n[i + 2]);
      bucket.col.push(_col.r, _col.g, _col.b);
      if (bucket.uv) bucket.uv.push(u ? u[j] : 0, u ? u[j + 1] : 0);
    }
    if (g !== geometry) g.dispose();
    geometry.dispose();
  }
  function bucketMesh(bucket, material) {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(bucket.pos, 3));
    geo.setAttribute("normal", new T.Float32BufferAttribute(bucket.norm, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(bucket.col, 3));
    if (bucket.uv) geo.setAttribute("uv", new T.Float32BufferAttribute(bucket.uv, 2));
    return new T.Mesh(geo, material);
  }

  let bucketMatte, bucketMetal, bucketWood1, bucketWood2, bucketFabric;

  function woodTint(hex) {
    const c = new T.Color(hex);
    c.r = clamp(c.r / 0.42, 0.45, 1.0);
    c.g = clamp(c.g / 0.32, 0.45, 1.0);
    c.b = clamp(c.b / 0.23, 0.45, 1.0);
    return c;
  }

  function metalTint(hex) {
    const c = new T.Color(hex);
    c.r = clamp(c.r / 0.40, 0.42, 1.0);
    c.g = clamp(c.g / 0.39, 0.42, 1.0);
    c.b = clamp(c.b / 0.39, 0.42, 1.0);
    return c;
  }

  function fabricTint(hex) {
    const c = new T.Color(hex);
    c.r = clamp(c.r / 0.88, 0.45, 1.0);
    c.g = clamp(c.g / 0.87, 0.45, 1.0);
    c.b = clamp(c.b / 0.84, 0.45, 1.0);
    return c;
  }

  function addFabricBox(color, w, h, d, x, y, z, rx, ry, rz) {
    const geo = GiftRoomTextures.makeWoodBoxGeo(w, h, d, {
      tileU: 0.72, tileV: 0.42,
      offU: ((x || 0) * 0.29 + (z || 0) * 0.19) % 1,
      offV: ((y || 0) * 0.31) % 1
    });
    pushGeo(bucketFabric, geo, fabricTint(color), composeM(x, y, z, rx, ry, rz));
  }

  function scaleGeoUv(geo, su, sv, offU, offV) {
    const uvAttr = geo.attributes.uv;
    if (!uvAttr) return geo;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, uvAttr.getX(i) * su + (offU || 0), uvAttr.getY(i) * sv + (offV || 0));
    }
    uvAttr.needsUpdate = true;
    return geo;
  }

  // World-space helpers
  function addBox(color, w, h, d, x, y, z, rx, ry, rz, bucket) {
    const b = bucket || bucketMatte;
    if (b === bucketMetal) {
      const geo = GiftRoomTextures.makeWoodBoxGeo(w, h, d, {
        tileU: 1.1, tileV: 0.7,
        offU: ((x || 0) * 0.31 + (z || 0) * 0.23) % 1,
        offV: ((y || 0) * 0.37) % 1
      });
      pushGeo(b, geo, metalTint(color), composeM(x, y, z, rx, ry, rz));
      return;
    }
    pushGeo(b, new T.BoxGeometry(w, h, d), color, composeM(x, y, z, rx, ry, rz));
  }
  function addWoodBox(color, w, h, d, x, y, z, rx, ry, rz, alt) {
    const offU = ((x || 0) * 0.37 + (z || 0) * 0.29) % 1;
    const offV = ((y || 0) * 0.41 + (x || 0) * 0.19) % 1;
    const geo = GiftRoomTextures.makeWoodBoxGeo(w, h, d, { offU, offV });
    pushGeo(alt ? bucketWood2 : bucketWood1, geo, woodTint(color), composeM(x, y, z, rx, ry, rz));
  }
  function wWoodBox(wall, color, w, h, depth, u, v, d, alt) {
    const geo = GiftRoomTextures.makeWoodBoxGeo(w, h, depth || 0.03, { offU: (u || 0) * 0.31, offV: (v || 0) * 0.23 });
    const local = composeM(u, v, d || 0.02);
    pushGeo(alt ? bucketWood2 : bucketWood1, geo, woodTint(color), wall.m.clone().multiply(local));
  }
  function addCylX(color, r, len, x, y, z, seg) {
    const geo = scaleGeoUv(new T.CylinderGeometry(r, r, len, seg || 8), Math.max(0.4, r * 6), Math.max(0.5, len * 0.9), (x || 0) * 0.27, (z || 0) * 0.33);
    pushGeo(bucketMetal, geo, metalTint(color), composeM(x, y, z, 0, 0, Math.PI / 2));
  }
  function addCylZ(color, r, len, x, y, z, seg) {
    const geo = scaleGeoUv(new T.CylinderGeometry(r, r, len, seg || 8), Math.max(0.4, r * 6), Math.max(0.5, len * 0.9), (z || 0) * 0.27, (x || 0) * 0.33);
    pushGeo(bucketMetal, geo, metalTint(color), composeM(x, y, z, Math.PI / 2, 0, 0));
  }
  function addCylY(color, rTop, rBot, len, x, y, z, seg, bucket) {
    const b = bucket || bucketMetal;
    const r = Math.max(rTop, rBot);
    const geo = scaleGeoUv(new T.CylinderGeometry(rTop, rBot, len, seg || 8), Math.max(0.4, r * 6), Math.max(0.5, len * 0.9), (x || 0) * 0.31, (z || 0) * 0.29);
    pushGeo(b, geo, b === bucketMetal ? metalTint(color) : color, composeM(x, y, z));
  }
  function addSphere(color, r, x, y, z, ws, hs, bucket) {
    const b = bucket || bucketMatte;
    pushGeo(b, new T.SphereGeometry(r, ws || 8, hs || 6), b === bucketMetal ? metalTint(color) : color, composeM(x, y, z));
  }

  // Wall-local helpers: local (u = along wall, v = up, d = into room)
  function wallFrame(x, z, yaw) {
    const m = new T.Matrix4().makeRotationY(yaw);
    m.setPosition(x, 0, z);
    return { m, x, z, yaw };
  }
  const WALL = {
    back: wallFrame(0, -3.3, 0),
    left: wallFrame(-3.7, 0, Math.PI / 2),
    right: wallFrame(3.7, 0, -Math.PI / 2),
    front: wallFrame(0, 3.3, Math.PI)
  };
  function wallToWorld(wall, u, v, d) {
    return new T.Vector3(u, v, d).applyMatrix4(wall.m);
  }
  function wadd(bucket, wall, geo, color, u, v, d, rx, ry, rz) {
    const local = composeM(u, v, d, rx, ry, rz);
    pushGeo(bucket, geo, color, wall.m.clone().multiply(local));
  }
  function wbox(bucket, wall, color, w, h, depth, u, v, d, rx, ry, rz) {
    wadd(bucket, wall, new T.BoxGeometry(w, h, depth || 0.03), color, u, v, d || 0.02, rx, ry, rz);
  }
  // ---------------------------------------------------------------------------
  // Static room shell & architecture
  // ---------------------------------------------------------------------------
  function buildFloor() {
    // dark underlayment beneath the textured plank floor
    addBox(C.floorBase, ROOM.w, 0.06, ROOM.d, 0, -0.04, 0);
    GiftRoomTextures.createFloor(scene, {
      width: ROOM.w,
      depth: ROOM.d,
      y: 0,
      along: "z",
      renderer
    });
  }

  function addWallBase(wall, u, w, opts) {
    const o = opts || {};
    wbox(bucketMatte, wall, o.color || C.wall, w, o.h || ROOM.h, 0.14, u, (o.v != null ? o.v : ROOM.h * 0.5), -0.075);
  }

  function buildWalls() {
    const H = ROOM.h;

    // ---- SOLID BACKING SHELL (keeps doorway & corners light-tight) ----------
    addWallBase(WALL.back, -2.17, 3.06);
    addWallBase(WALL.back, 2.17, 3.06);
    addWallBase(WALL.back, 0.0, 1.28, { h: H - 2.24, v: (H + 2.24) * 0.5 });
    addWallBase(WALL.left, 0.0, 6.6);
    addWallBase(WALL.right, 0.0, 6.6);
    addWallBase(WALL.front, 0.0, 7.4);

    // ---- TEXTURED WALL IMAGES -----------------------------------------------
    GiftRoomTextures.createWall(scene, WALL.back, ROOM.w, H, "wall_back", [
      [-ROOM.hw, -0.64, 0, H],
      [0.64, ROOM.hw, 0, H],
      [-0.64, 0.64, 2.24, H]
    ], { renderer });
    GiftRoomTextures.createWall(scene, WALL.left, ROOM.d, H, "wall_left", [[-ROOM.hd, ROOM.hd, 0, H]], { renderer });
    GiftRoomTextures.createWall(scene, WALL.right, ROOM.d, H, "wall_right", [[-ROOM.hd, ROOM.hd, 0, H]], { renderer });
    GiftRoomTextures.createWall(scene, WALL.front, ROOM.w, H, "wall_front", [[-ROOM.hw, ROOM.hw, 0, H]], { renderer });

    // thin dark skirting boards (wooden)
    wWoodBox(WALL.back, 0x3c2d22, 3.0, 0.14, 0.055, -2.17, 0.07, 0.022);
    wWoodBox(WALL.back, 0x3c2d22, 3.0, 0.14, 0.055, 2.17, 0.07, 0.022);
    wWoodBox(WALL.left, 0x3c2d22, 6.55, 0.14, 0.055, 0, 0.07, 0.022);
    wWoodBox(WALL.right, 0x3c2d22, 6.55, 0.14, 0.055, 0, 0.07, 0.022);
    wWoodBox(WALL.front, 0x3c2d22, 7.3, 0.14, 0.055, 0, 0.07, 0.022);
  }

  function buildCeiling() {
    const H = ROOM.h;
    // dark ceiling slab / boards
    addWoodBox(0x221912, 7.4, 0.1, 6.6, 0, H + 0.05, 0, 0, 0, 0, true);
    // ceiling boards along X at slightly varied tones
    const rng = makeRng(771);
    for (let z = -3.1; z < 3.25; z += 0.44) {
      const len = 7.4;
      addWoodBox(rng() > 0.5 ? 0x30231a : 0x2a1f18, len, 0.035, 0.40, 0, H - 0.015, z, 0, 0, 0, true);
    }
    // heavy cross-beams (spanning x) with warm worn wood tones
    const beamZ = [-2.5, -0.82, 0.86, 2.46];
    beamZ.forEach((z, i) => {
      addWoodBox(i % 2 ? 0x3a291e : 0x422f22, 7.4, 0.34, 0.20, 0, H - 0.16, z);
      // chamfer strips under the beam for chunky low-poly silhouette
      addWoodBox(0x2c1f18, 7.4, 0.09, 0.30, 0, H - 0.36, z);
    });
    // long joists
    addWoodBox(0x2f2119, 0.15, 0.16, 6.6, -1.72, H - 0.10, 0);
    addWoodBox(0x2f2119, 0.15, 0.16, 6.6, 1.78, H - 0.10, 0);
    // back wall header beam
    addWoodBox(0x3b2a1f, 7.25, 0.2, 0.23, 0, H - 0.24, -3.11);
    // corner posts & braces
    addWoodBox(0x3a2a1f, 0.17, H, 0.18, -3.50, H * 0.5, -3.10);
    addWoodBox(0x3a2a1f, 0.17, H, 0.18, 3.50, H * 0.5, -3.10);
    addWoodBox(0x3a2a1f, 0.13, 0.92, 0.15, -3.11, 2.34, -3.07, 0, 0, -0.72);
    addWoodBox(0x3a2a1f, 0.13, 0.92, 0.15, 3.11, 2.34, -3.07, 0, 0, 0.72);
    addWoodBox(0x33241b, 0.16, H, 0.16, -3.48, H * 0.5, 2.42);
    addWoodBox(0x33241b, 0.16, H, 0.16, 3.48, H * 0.5, 2.42);

    // ---- RUSTY PIPES ---------------------------------------------------------
    // main pipe across the back-left ceiling with elbow
    addCylX(0x5b4437, 0.055, 3.25, -2.02, 2.70, -1.63);
    addCylX(0x3c2c24, 0.073, 0.085, -2.85, 2.70, -1.63);
    addCylX(0x3c2c24, 0.073, 0.085, -1.85, 2.70, -1.63);
    addCylX(0x3c2c24, 0.073, 0.085, -0.92, 2.70, -1.63);
    addSphere(0x5b4437, 0.075, -0.41, 2.70, -1.63, 8, 6, bucketMetal);
    addCylZ(0x5b4437, 0.055, 1.05, -0.35, 2.70, -1.10);
    addCylZ(0x3c2c24, 0.073, 0.08, -0.35, 2.70, -0.75);
    addSphere(0x5b4437, 0.07, -0.35, 2.70, -0.56, 8, 6, bucketMetal);
    // second pipe hugging the left ceiling edge, with a downpipe
    addCylZ(0x665046, 0.046, 4.9, -3.36, 2.71, -0.80);
    addCylZ(0x3c2c24, 0.064, 0.075, -3.36, 2.71, -2.35);
    addCylZ(0x3c2c24, 0.064, 0.075, -3.36, 2.71, -0.15);
    addCylZ(0x3c2c24, 0.064, 0.075, -3.36, 2.71, 1.35);
    addSphere(0x665046, 0.06, -3.36, 2.71, 1.68, 8, 6, bucketMetal);
    addCylY(0x665046, 0.044, 0.044, 0.62, -3.36, 2.41, 1.68, 8);
    // hanger straps
    addBox(0x2c221d, 0.035, 0.28, 0.08, -1.85, 2.92, -1.63);
    addBox(0x2c221d, 0.035, 0.28, 0.08, -2.85, 2.92, -1.63);
    addBox(0x2c221d, 0.08, 0.27, 0.035, -3.36, 2.92, -2.35);
    addBox(0x2c221d, 0.08, 0.27, 0.035, -3.36, 2.92, -0.15);
  }


  // ---------------------------------------------------------------------------
  // Furniture & props (static geometry)
  // ---------------------------------------------------------------------------
  function buildDoorCasing() {
    // chunky wooden casing around the doorway hole
    addWoodBox(0x4a3527, 0.12, 2.34, 0.20, -0.66, 1.17, -3.205);
    addWoodBox(0x4a3527, 0.12, 2.34, 0.20, 0.66, 1.17, -3.205);
    addWoodBox(0x4a3527, 1.46, 0.15, 0.22, 0.0, 2.29, -3.20);
    addWoodBox(0x32241b, 0.055, 2.42, 0.235, -0.755, 1.21, -3.20, 0, 0, 0, true);
    addWoodBox(0x32241b, 0.055, 2.42, 0.235, 0.755, 1.21, -3.20, 0, 0, 0, true);
    addWoodBox(0x32241b, 1.56, 0.06, 0.26, 0.0, 2.385, -3.195, 0, 0, 0, true);
    // worn threshold
    addWoodBox(0x36271e, 1.18, 0.05, 0.18, 0.0, 0.018, -3.205, 0, 0, 0, true);
  }

  function buildBed() {
    const steel = 0x3b2f2a;
    const rust = 0x6f4b38;
    const rustL = 0x8d6045;
    // thick square corner posts/legs
    const heads = [[-3.34, -1.82], [-2.14, -1.82]];
    const foots = [[-3.34, 0.88], [-2.14, 0.88]];
    heads.forEach(([x, z], i) => {
      const col = i ? steel : rust;
      addBox(col, 0.105, 0.97, 0.105, x, 0.485, z, 0, 0, 0, bucketMetal);
      addBox(rustL, 0.125, 0.045, 0.125, x, 0.99, z, 0, 0, 0, bucketMetal);
      addBox(steel, 0.120, 0.040, 0.120, x, 0.02, z, 0, 0, 0, bucketMetal);
    });
    foots.forEach(([x, z], i) => {
      const col = i ? rust : steel;
      addBox(col, 0.100, 0.86, 0.100, x, 0.43, z, 0, 0, 0, bucketMetal);
      addBox(rustL, 0.120, 0.042, 0.120, x, 0.88, z, 0, 0, 0, bucketMetal);
      addBox(steel, 0.115, 0.040, 0.115, x, 0.02, z, 0, 0, 0, bucketMetal);
    });
    // headboard bars + spindles
    addCylX(rustL, 0.028, 1.26, -2.74, 0.955, -1.82);
    addCylX(steel, 0.022, 1.22, -2.74, 0.70, -1.82);
    for (let i = 0; i < 5; i++) {
      addCylY(i % 2 ? rust : steel, 0.014, 0.014, 0.255, -3.18 + i * 0.22, 0.8275, -1.82, 6);
    }
    // footboard bars + spindles
    addCylX(rustL, 0.027, 1.26, -2.74, 0.855, 0.88);
    addCylX(steel, 0.021, 1.22, -2.74, 0.58, 0.88);
    for (let i = 0; i < 5; i++) {
      addCylY(i % 2 ? steel : rust, 0.013, 0.013, 0.275, -3.18 + i * 0.22, 0.7175, 0.88, 6);
    }
    // side rails
    addCylZ(steel, 0.026, 2.72, -3.34, 0.455, -0.47, 8);
    addCylZ(rust, 0.026, 2.72, -2.14, 0.455, -0.47, 8);
    addBox(steel, 0.04, 0.04, 2.7, -2.74, 0.44, -0.47, 0, 0, 0, bucketMetal);
    // rust patches / braces
    addCylZ(rustL, 0.017, 0.55, -2.14, 0.50, -0.95, 6);
    addCylZ(rustL, 0.017, 0.42, -3.34, 0.50, 0.25, 6);

    // sagging old mattress (bed fabric texture)
    addFabricBox(C.mattress, 1.26, 0.20, 2.64, -2.74, 0.585, -0.47, 0, 0.018, 0);
    // side lip / piping
    addFabricBox(0x8f846f, 1.28, 0.055, 2.65, -2.74, 0.50, -0.47, 0, 0.018, 0);
    // discoloured stains & seams on the mattress
    addFabricBox(C.mattressStain, 0.52, 0.012, 0.7, -2.92, 0.692, -0.05, 0, 0.25, 0);
    addFabricBox(0x7c705d, 0.38, 0.011, 0.46, -2.48, 0.699, 0.42, 0, -0.2, 0);
    addFabricBox(0x7f7462, 0.62, 0.012, 0.34, -2.82, 0.694, -0.72, 0, 0.08, 0);
    // rumpled sheet over the lower half
    addFabricBox(C.sheet, 1.25, 0.035, 1.15, -2.74, 0.692, 0.34, 0, 0.035, 0);
    addFabricBox(0x938773, 1.1, 0.028, 0.34, -2.72, 0.718, 0.86, 0.05, 0.04, 0.02);
    // pillow
    addFabricBox(C.pillow, 0.74, 0.125, 0.45, -2.76, 0.752, -1.28, 0.05, 0.05, 0.02);
    addFabricBox(0x9e9482, 0.66, 0.045, 0.36, -2.76, 0.82, -1.29, 0.08, 0.05, -0.02);
    addFabricBox(0x867b69, 0.34, 0.012, 0.2, -2.62, 0.846, -1.23, 0.05, 0.2, 0);
  }

  function buildTable() {
    const top = 0x6d5139, leg = 0x58402f, rail = 0x4a3628;
    // top slab with rounded-ish overhang
    addWoodBox(top, 1.26, 0.06, 0.60, TABLE.cx, 0.86, TABLE.cz);
    addWoodBox(0x765940, 1.22, 0.02, 0.56, TABLE.cx, 0.895, TABLE.cz);
    addWoodBox(0x3d2c20, 1.18, 0.035, 0.52, TABLE.cx, 0.818, TABLE.cz);
    // legs
    [[0.93, 3.16], [2.07, 3.16], [0.93, 2.68], [2.07, 2.68]].forEach(([x, z]) => {
      addWoodBox(leg, 0.065, 0.82, 0.065, x, 0.41, z);
      addWoodBox(0x463224, 0.075, 0.045, 0.075, x, 0.025, z);
    });
    // aprons (front split around the drawer opening x 1.27..1.73, facing -Z)
    addWoodBox(rail, 0.35, 0.105, 0.04, 1.095, 0.775, 2.64);
    addWoodBox(rail, 0.35, 0.105, 0.04, 1.905, 0.775, 2.64);
    addWoodBox(rail, 1.1, 0.105, 0.04, TABLE.cx, 0.775, 3.19);
    addWoodBox(rail, 0.045, 0.105, 0.5, 0.94, 0.775, TABLE.cz);
    addWoodBox(rail, 0.045, 0.105, 0.5, 2.06, 0.775, TABLE.cz);
    addWoodBox(rail, 0.46, 0.025, 0.035, TABLE.cx, 0.712, 2.642); // lower drawer rail
  }

  function buildCabinet() {
    const body = 0x5a4030, door = 0x634734, panel = 0x51392b, top = 0x6c5038;
    // top slab
    addWoodBox(top, 1.28, 0.05, 0.63, CABINET.cx, CABINET.topY - 0.025, CABINET.cz, 0, 0, 0, true);
    addWoodBox(0x3c2b20, 1.17, 0.04, 0.54, CABINET.cx, CABINET.topY - 0.07, CABINET.cz, 0, 0, 0, true);
    // side panels
    addWoodBox(body, 0.055, 0.55, 0.56, CABINET.cx - 0.59, 0.365, CABINET.cz, 0, 0, 0, true);
    addWoodBox(body, 0.055, 0.55, 0.56, CABINET.cx + 0.59, 0.365, CABINET.cz, 0, 0, 0, true);
    // back panel
    addWoodBox(0x33241b, 1.12, 0.55, 0.035, CABINET.cx, 0.365, -3.185, 0, 0, 0, true);
    // bottom board & shelf
    addWoodBox(panel, 1.14, 0.045, 0.55, CABINET.cx, 0.10, CABINET.cz, 0, 0, 0, true);
    addWoodBox(panel, 1.14, 0.04, 0.55, CABINET.cx, 0.505, CABINET.cz, 0, 0, 0, true);
    // legs
    [[2.45, -3.14], [3.55, -3.14], [2.45, -2.66], [3.55, -2.66]].forEach(([x, z]) => {
      addWoodBox(0x35261d, 0.075, 0.085, 0.075, x, 0.042, z, 0, 0, 0, true);
    });
    // two lower doors with inset panels & knobs
    [-0.285, 0.285].forEach((dx) => {
      addWoodBox(door, 0.535, 0.38, 0.045, CABINET.cx + dx, 0.30, -2.595, 0, 0, 0, true);
      addWoodBox(panel, 0.39, 0.25, 0.025, CABINET.cx + dx, 0.30, -2.568, 0, 0, 0, true);
      addWoodBox(door, 0.42, 0.275, 0.02, CABINET.cx + dx, 0.30, -2.558, 0, 0, 0, true);
      // knob toward the centre seam
      addSphere(0x9b8a72, 0.028, CABINET.cx + dx * 0.3, 0.34, -2.54, 8, 6, bucketMetal);
      addBox(0x6b5c4a, 0.016, 0.04, 0.02, CABINET.cx + dx * 0.3, 0.34, -2.55);
    });
    // VCR / receiver on the open shelf
    addBox(0x1d1b1a, 0.46, 0.085, 0.27, CABINET.cx - 0.03, 0.567, CABINET.cz + 0.09);
    addBox(0x2b2826, 0.44, 0.035, 0.06, CABINET.cx - 0.03, 0.565, CABINET.cz - 0.045);
    addBox(0x0b0b0c, 0.21, 0.03, 0.02, CABINET.cx - 0.16, 0.57, CABINET.cz + 0.228);
    addBox(0x393532, 0.11, 0.02, 0.02, CABINET.cx + 0.1, 0.57, CABINET.cz + 0.228);
    addBox(0x521b14, 0.032, 0.015, 0.018, CABINET.cx + 0.205, 0.59, CABINET.cz + 0.23);
    // small stack of tapes beside the VCR
    addBox(0x2a2523, 0.11, 0.032, 0.19, CABINET.cx + 0.41, 0.54, CABINET.cz + 0.06, 0, 0.15, 0);
    addBox(0x37302c, 0.11, 0.03, 0.19, CABINET.cx + 0.4, 0.572, CABINET.cz + 0.065, 0, -0.08, 0);
  }

  function buildDebris() {
    const rng = makeRng(6133);
    const clusters = [
      [-2.3, -2.8, 6], [2.35, -2.15, 6], [-1.65, 0.55, 5], [0.4, -2.55, 5],
      [1.75, 2.45, 4], [-0.9, 2.65, 4], [-1.35, -1.2, 4], [2.65, 1.65, 4],
      [-3.0, 1.45, 3], [0.15, 0.9, 3]
    ];
    const cols = [C.plasterDebris, 0x938775, C.brickDebris, C.plasterDebris, 0x8c8171, C.woodDebris];
    clusters.forEach(([cx, cz, count]) => {
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2;
        const rad = rng() * 0.5;
        const x = clamp(cx + Math.cos(a) * rad, -3.42, 3.42);
        const z = clamp(cz + Math.sin(a) * rad * 0.8, -3.02, 3.02);
        // keep the middle of the walking lane and the bed footprint mostly clear
        if (x > -1.9 && x < 0.4 && z > -1.6 && z < 1.0 && rng() < 0.7) continue;
        if (x < -2.0 && z > -1.9 && z < 0.95) continue;
        const isSlab = rng() < 0.35;
        const w = isSlab ? 0.10 + rng() * 0.14 : 0.045 + rng() * 0.07;
        const d = isSlab ? 0.08 + rng() * 0.10 : 0.035 + rng() * 0.06;
        const h = 0.015 + rng() * 0.035;
        const color = cols[Math.floor(rng() * cols.length)];
        const tiltX = isSlab ? (rng() - 0.5) * 0.25 : (rng() - 0.5) * 0.7;
        const tiltZ = (rng() - 0.5) * 0.6;
        const y = h * 0.5 + (isSlab && rng() < 0.35 ? 0.05 + rng() * 0.04 : 0);
        if (color === C.woodDebris) {
          addWoodBox(color, w, h, d, x, y, z, tiltX, rng() * Math.PI, tiltZ, true);
        } else {
          addBox(color, w, h, d, x, y, z, tiltX, rng() * Math.PI, tiltZ);
        }
      }
    });
    // broken / fallen wooden boards
    addWoodBox(0x5a4331, 0.115, 0.024, 0.82, -0.35, 0.075, 0.25, 0.02, 0.62, 0.12, true);
    addWoodBox(0x4f3a2b, 0.10, 0.022, 0.66, -0.95, 0.05, 0.02, -0.04, -0.42, -0.08, true);
    addWoodBox(0x654c37, 0.12, 0.026, 0.58, 0.78, 0.035, 2.1, 0.02, 1.12, 0.04, true);
    addWoodBox(0x463326, 0.11, 0.022, 0.74, 2.22, 0.12, 0.95, -0.05, 0.25, 0.1, true);
    addWoodBox(0x584130, 0.085, 0.02, 0.45, 1.32, 0.03, -1.72, 0.02, -0.75, 0.03, true);
    addWoodBox(0x4a3628, 0.09, 0.022, 0.52, -1.55, 0.028, 1.62, 0.02, 0.38, 0.03, true);
    // loose nails / tiny grit
    for (let i = 0; i < 16; i++) {
      const x = (rng() - 0.5) * 6.3;
      const z = (rng() - 0.5) * 5.6;
      if (x < -1.95 && z > -1.95 && z < 1.0) continue;
      const isNail = rng() > 0.5;
      addBox(isNail ? 0x2b241f : 0x7e7465, 0.025 + rng() * 0.035, 0.018, 0.025 + rng() * 0.03, x, 0.012, z, rng(), rng() * 3, rng(), isNail ? bucketMetal : bucketMatte);
    }
  }

  // additive cold light stripes cast through the door gaps onto the floor
  let doorStripes = null, doorOpenPool = null;

  function stripeQuad(arrPos, arrCol, x0, w0, z0, x1, w1, z1, c0, c1) {
    const y = 0.013;
    const a = [x0 - w0, y, z0], b = [x0 + w0, y, z0], c = [x1 + w1, y, z1], d = [x1 - w1, y, z1];
    // two triangles: a,b,c and a,c,d
    const pushV = (v, col) => { arrPos.push(v[0], v[1], v[2]); arrCol.push(col[0], col[1], col[2]); };
    pushV(a, c0); pushV(b, c0); pushV(c, c1);
    pushV(a, c0); pushV(c, c1); pushV(d, c1);
  }

  function buildDoorLight() {
    const pos = [], col = [];
    const gapCenters = [-0.339, -0.113, 0.113, 0.339];
    const bright = [0.15, 0.10, 0.055];
    const brightSoft = [0.085, 0.056, 0.030];
    // soft warm under-door glow + gentle gap stripes fading into the room
    stripeQuad(pos, col, 0.0, 0.47, -3.17, 0.0, 0.60, -1.90, brightSoft, [0, 0, 0]);
    stripeQuad(pos, col, 0.0, 0.48, -3.18, 0.0, 0.72, -1.05, [0.065, 0.043, 0.022], [0, 0, 0]);
    gapCenters.forEach((gx, i) => {
      const skew = [-0.30, -0.09, 0.12, 0.34][i];
      stripeQuad(pos, col, gx, 0.018, -3.19, gx + skew, 0.095, -0.85, bright, [0, 0, 0]);
      // short faint extension
      stripeQuad(pos, col, gx + skew, 0.095, -0.85, gx + skew * 1.2, 0.13, -0.15, [0.035, 0.022, 0.011], [0, 0, 0]);
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(col, 3));
    const mat = new T.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending,
      depthWrite: false, toneMapped: false, fog: false, side: T.DoubleSide
    });
    doorStripes = new T.Mesh(geo, mat);
    doorStripes.visible = false;
    doorStripes.renderOrder = 3;
    doorStripes.frustumCulled = false;

    // soft warm pooled light that fades in when the door actually swings open
    const p2 = [], c2 = [];
    const b2 = [0.24, 0.16, 0.088];
    stripeQuad(p2, c2, -0.30, 0.35, -3.15, -0.72, 1.05, -0.35, b2, [0, 0, 0]);
    stripeQuad(p2, c2, 0.30, 0.35, -3.15, 0.72, 1.05, -0.35, b2, [0, 0, 0]);
    stripeQuad(p2, c2, 0.0, 0.34, -3.15, 0.0, 0.95, 0.45, b2, [0, 0, 0]);
    const geo2 = new T.BufferGeometry();
    geo2.setAttribute("position", new T.Float32BufferAttribute(p2, 3));
    geo2.setAttribute("color", new T.Float32BufferAttribute(c2, 3));
    const mat2 = new T.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending,
      depthWrite: false, toneMapped: false, fog: false, side: T.DoubleSide
    });
    doorOpenPool = new T.Mesh(geo2, mat2);
    doorOpenPool.visible = false;
    doorOpenPool.renderOrder = 4;
    doorOpenPool.frustumCulled = false;
  }


  // ---------------------------------------------------------------------------
  // GLB loader helper (shares assets/glb_bundle.js for file://, loads assets/*.glb on http)
  // ---------------------------------------------------------------------------
  const gltfLoader = new T.GLTFLoader();
  let glbBundlePromise = null;
  function glbBase64ToBuf(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  function loadRoomGLB(name) {
    if (window.location.protocol === "file:") {
      if (!glbBundlePromise) {
        glbBundlePromise = window.GIFT_GLB_DATA
          ? Promise.resolve(window.GIFT_GLB_DATA)
          : new Promise((resolve, reject) => {
              const s = document.createElement("script");
              s.src = "assets/glb_bundle.js";
              s.onload = () => resolve(window.GIFT_GLB_DATA || {});
              s.onerror = reject;
              document.head.appendChild(s);
            });
      }
      return glbBundlePromise.then((data) => new Promise((resolve, reject) => {
        if (!data || !data[name]) return reject(new Error("Missing bundled GLB: " + name));
        gltfLoader.parse(glbBase64ToBuf(data[name]), "", resolve, reject);
      }));
    }
    return new Promise((resolve, reject) => {
      gltfLoader.load(`assets/${name}.glb`, resolve, undefined, reject);
    });
  }

  // ---------------------------------------------------------------------------
  // Dynamic prop helpers & shared materials
  // ---------------------------------------------------------------------------
  const matCache = new Map();
  function matL(color) {
    const k = "L" + color;
    if (!matCache.has(k)) matCache.set(k, new T.MeshLambertMaterial({ color }));
    return matCache.get(k);
  }
  function matS(color, roughness, metalness) {
    const k = "S" + color + ":" + roughness + ":" + metalness;
    if (!matCache.has(k)) {
      matCache.set(k, GiftRoomTextures.createMetalMaterial({
        color: metalTint(color),
        roughness,
        metalness,
        renderer
      }));
    }
    return matCache.get(k);
  }
  function addM(parent, geo, mat, x, y, z, rx, ry, rz) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
    parent.add(m);
    return m;
  }
  function matWood(color, key) {
    const k = "W" + (key || "wood_1") + ":" + color;
    if (!matCache.has(k)) {
      matCache.set(k, GiftRoomTextures.createWoodMaterial(key || "wood_1", {
        color: woodTint(color),
        renderer
      }));
    }
    return matCache.get(k);
  }
  function mwood(parent, color, key, w, h, d, x, y, z, rx, ry, rz) {
    const geo = GiftRoomTextures.makeWoodBoxGeo(w, h, d, {
      offU: ((x || 0) * 0.37 + (z || 0) * 0.23) % 1,
      offV: ((y || 0) * 0.41 + (x || 0) * 0.17) % 1
    });
    return addM(parent, geo, matWood(color, key), x, y, z, rx, ry, rz);
  }
  function mbox(parent, mat, w, h, d, x, y, z, rx, ry, rz) {
    return addM(parent, new T.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz);
  }
  function mcyl(parent, mat, rt, rb, h, seg, x, y, z, rx, ry, rz) {
    return addM(parent, new T.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, rx, ry, rz);
  }
  function msph(parent, mat, r, ws, hs, x, y, z, sx, sy, sz) {
    const m = addM(parent, new T.SphereGeometry(r, ws, hs), mat, x, y, z);
    if (sx != null) m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz);
    return m;
  }

  // ---------------------------------------------------------------------------
  // Door leaf (hinged on the left, opens outward)
  // ---------------------------------------------------------------------------
  let doorGroup = null;

  function createDoor() {
    const g = new T.Group();
    g.position.set(DOOR.hingeX, 0, DOOR.z);
    const plankCols = [0x6f573f, 0x755c43, 0x6a523b, 0x71583f, 0x6b533c];
    const pW = 0.204, pGap = 0.022, pH = 2.14;
    const iron = matS(0x241f1c, 0.55, 0.6);
    const ironL = matS(0x4a3c32, 0.6, 0.5);
    for (let i = 0; i < 5; i++) {
      const cx = pW * 0.5 + i * (pW + pGap);
      mwood(g, plankCols[i], "wood_2", pW, pH, 0.052, cx, DOOR.bottom + pH * 0.5, 0);
    }
    // horizontal braces (front + back)
    [0.42, 1.72].forEach((y) => {
      mwood(g, 0x5e4835, "wood_1", 1.04, 0.115, 0.04, 0.554, y, 0.043);
      mwood(g, 0x4c3a2b, "wood_1", 1.04, 0.115, 0.035, 0.554, y, -0.043);
    });
    // diagonal brace rising from lower left to upper right
    mwood(g, 0x604a36, "wood_1", 0.115, 1.52, 0.042, 0.556, 1.065, 0.044, 0, 0, -0.632);
    mwood(g, 0x4c3a2b, "wood_1", 0.10, 1.50, 0.03, 0.556, 1.065, -0.042, 0, 0, -0.632);
    // iron strap hinges on the hinge edge
    [0.42, 1.72].forEach((y) => {
      mbox(g, iron, 0.43, 0.052, 0.022, 0.21, y, 0.069);
      mbox(g, iron, 0.045, 0.095, 0.026, 0.022, y, 0.07);
      [0.10, 0.22, 0.35].forEach((x) => {
        msph(g, ironL, 0.013, 6, 4, x, y, 0.083, 1, 1, 0.55);
      });
    });
    // latch plate & keyhole lock (right side, around y = 1.03)
    const lockY = 1.03, lockX = 0.995;
    mbox(g, iron, 0.115, 0.30, 0.024, lockX, lockY, 0.072);
    mbox(g, matS(0x342c27, 0.5, 0.6), 0.20, 0.045, 0.035, 0.90, lockY + 0.075, 0.086);
    // bolt tongue to the right edge
    mbox(g, iron, 0.06, 0.045, 0.03, 1.075, lockY + 0.075, 0.082);
    // ring pull handle
    const ring = new T.Mesh(new T.TorusGeometry(0.048, 0.011, 6, 10), ironL);
    ring.position.set(0.955, lockY - 0.035, 0.092);
    g.add(ring);
    mbox(g, ironL, 0.05, 0.022, 0.025, 0.955, lockY + 0.018, 0.09);
    // keyhole (circle + tapered slot)
    const keyMat = matL(0x080706);
    addM(g, new T.CylinderGeometry(0.020, 0.020, 0.016, 8), keyMat, lockX, lockY - 0.055, 0.089, Math.PI / 2, 0, 0);
    mbox(g, keyMat, 0.022, 0.055, 0.016, lockX, lockY - 0.088, 0.089);
    // small rivets on lock plate
    [[-0.04, 0.12], [0.04, 0.12], [-0.04, -0.12], [0.04, -0.12]].forEach(([dx, dy]) => {
      msph(g, ironL, 0.011, 6, 4, lockX + dx, lockY + dy, 0.086, 1, 1, 0.5);
    });
    // exposed hinge barrels
    [0.42, 1.72].forEach((y) => mcyl(g, iron, 0.02, 0.02, 0.11, 6, 0.0, y, 0.03));
    const doorHit = addM(g, new T.BoxGeometry(1.12, 2.16, 0.16), hitMat, 0.554, 1.10, 0.02);
    doorHit.userData.interactType = "door";
    hitTargets.door = doorHit;
    scene.add(g);
    doorGroup = g;
  }

  // ---------------------------------------------------------------------------
  // Lantern (wall + held in left hand)
  // ---------------------------------------------------------------------------
  let lanternParts = null, lanternWallParts = null, heldRoot = null, lanternWallObj = null;
  let deadLanternParts = null, deadLanternObj = null;
  const lanternDeadDrop = { active: false, t: 0, dur: 0.42, from: new T.Vector3(), to: new T.Vector3(), rotY: 0 };

  function buildLanternModel() {
    const g = new T.Group();
    const rustM = matS(0x5c4335, 0.62, 0.5);
    const darkM = matS(0x352923, 0.66, 0.45);
    const brassM = matS(0x7e6342, 0.48, 0.6);
    const glassMat = new T.MeshStandardMaterial({
      color: 0x8d8472, roughness: 0.28, metalness: 0.05, transparent: true, opacity: 0.55,
      emissive: 0xff9440, emissiveIntensity: 0, depthWrite: false, side: T.DoubleSide, flatShading: true
    });
    const flameMat = new T.MeshBasicMaterial({ color: 0xffcf76, transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false });
    const coreMat = new T.MeshBasicMaterial({ color: 0xfff0b8, toneMapped: false });
    const haloMat = new T.MeshBasicMaterial({ color: 0xffb45a, transparent: true, opacity: 0.30, toneMapped: false, depthWrite: false, blending: T.AdditiveBlending });

    mcyl(g, rustM, 0.115, 0.120, 0.03, 8, 0, 0.015, 0);
    mcyl(g, rustM, 0.105, 0.095, 0.07, 8, 0, 0.064, 0);
    mcyl(g, brassM, 0.085, 0.074, 0.022, 8, 0, 0.108, 0);
    mcyl(g, darkM, 0.060, 0.068, 0.05, 8, 0, 0.14, 0);
    mcyl(g, brassM, 0.073, 0.073, 0.016, 8, 0, 0.171, 0);
    const glass = addM(g, new T.CylinderGeometry(0.058, 0.074, 0.17, 8, 1, true), glassMat, 0, 0.263, 0);
    const flame = addM(g, new T.ConeGeometry(0.024, 0.075, 6), flameMat, 0, 0.25, 0);
    flame.visible = false;
    const core = addM(g, new T.SphereGeometry(0.021, 6, 4), coreMat, 0, 0.238, 0);
    core.visible = false;
    const halo = addM(g, new T.SphereGeometry(0.048, 8, 6), haloMat, 0, 0.25, 0);
    halo.visible = false;
    mcyl(g, darkM, 0.064, 0.086, 0.055, 8, 0, 0.37, 0);
    mcyl(g, rustM, 0.040, 0.046, 0.05, 8, 0, 0.422, 0);
    mcyl(g, darkM, 0.048, 0.048, 0.012, 8, 0, 0.453, 0);
    [-1, 1].forEach((sx) => {
      mcyl(g, rustM, 0.014, 0.014, 0.255, 6, sx * 0.103, 0.242, 0);
      mcyl(g, brassM, 0.019, 0.019, 0.022, 6, sx * 0.103, 0.125, 0);
      mcyl(g, brassM, 0.019, 0.019, 0.022, 6, sx * 0.103, 0.36, 0);
    });
    const ring = addM(g, new T.TorusGeometry(0.083, 0.0075, 5, 10), rustM, 0, 0.263, 0, Math.PI / 2, 0, 0);
    const ring2 = addM(g, new T.TorusGeometry(0.076, 0.007, 5, 10), rustM, 0, 0.195, 0, Math.PI / 2, 0, 0);
    const handle = addM(g, new T.TorusGeometry(0.118, 0.010, 5, 12, Math.PI), rustM, 0, 0.372, 0);
    const loop = addM(g, new T.TorusGeometry(0.026, 0.008, 5, 8), rustM, 0, 0.49, 0);
    return { group: g, glassMat, flame, core, halo };
  }

  function buildLanternBracket() {
    // wall bracket for the lantern on the right wall (goes into the static metal merge bucket)
    addBox(0x2d2622, 0.035, 0.26, 0.11, 3.675, 2.17, -1.35, 0, 0, 0, bucketMetal);
    addBox(0x322924, 0.36, 0.035, 0.035, 3.505, 2.287, -1.35, 0, 0, 0, bucketMetal);
    addBox(0x322924, 0.035, 0.12, 0.035, 3.335, 2.25, -1.35, 0, 0, 0, bucketMetal);
    addBox(0x2a221f, 0.30, 0.028, 0.028, 3.535, 2.21, -1.35, 0, 0, -0.64, bucketMetal);
    addSphere(0x3c3029, 0.028, 3.675, 2.17, -1.35, 6, 4, bucketMetal);
  }

  function createLantern() {
    // lantern hanging on the wall bracket (dark until lit with the lighter)
    const wallModel = buildLanternModel();
    lanternWallParts = wallModel;
    const wg = wallModel.group;
    wg.position.set(LANTERN_WALL.x, LANTERN_WALL.y, LANTERN_WALL.z);
    wg.rotation.y = -Math.PI / 2;
    wg.scale.setScalar(1.22);
    const lanternHit = addM(wg, new T.CylinderGeometry(0.15, 0.15, 0.52, 8), hitMat, 0, 0.25, 0);
    lanternHit.userData.interactType = "lantern";
    hitTargets.lantern = lanternHit;
    scene.add(wg);
    lanternWallObj = wg;

    // separate model carried in the player's left hand
    heldRoot = new T.Group();
    heldRoot.position.set(-0.43, -0.50, -0.86);
    heldRoot.scale.setScalar(0.80);
    heldRoot.rotation.set(0.04, 0.28, 0.08);
    heldRoot.visible = false;
    lanternParts = buildLanternModel();
    heldRoot.add(lanternParts.group);
    camera.add(heldRoot);

    deadLanternParts = buildLanternModel();
    deadLanternObj = deadLanternParts.group;
    deadLanternObj.scale.setScalar(0.86);
    deadLanternObj.visible = false;
    updateLanternVisual(deadLanternParts, false, 0);
    scene.add(deadLanternObj);
  }

  // ---------------------------------------------------------------------------
  // Table drawer + lighter
  // ---------------------------------------------------------------------------
  let drawerGroup = null, lighterGroup = null, lighterFloorGlow = null, matchboxHeld = null;
  let batteryObj = null, batteryHeld = null;
  let woodLogObj = null, woodLogHeld = null;
  let gunHandleGroup = null, gunHandleHeld = null;
  let door3Obj = null;
  let upstairs = null;
  let r2Root = null;
  let r2ReadyP = null, upReadyP = null, outReadyP = null;
  let allPreloaded = false;
  const r2Cages = [
    { door: null, padlock: null, antlers: null, doorHit: null, kidHit: null, doorMeshes: [], padlockMeshes: [], angle: 0, open: false },
    { door: null, padlock: null, antlers: null, doorHit: null, kidHit: null, doorMeshes: [], padlockMeshes: [], angle: 0, open: false },
    { door: null, padlock: null, antlers: null, doorHit: null, kidHit: null, doorMeshes: [], padlockMeshes: [], angle: 0, open: false }
  ];
  let fireFxGroup = null;
  let noteObj = null, codePaperObj = null, potionObj = null, trainObj = null;
  let r2DeerAnimator = null;
  const batteryOrigin = { pos: new T.Vector3(), rot: new T.Euler(), parent: null };
  const batteryDrop = { active: false, t: 0, dur: 0.36, from: new T.Vector3(), to: new T.Vector3(), rotY: 0 };
  const woodLogOrigin = { pos: new T.Vector3(), rot: new T.Euler(), parent: null };
  const woodLogDrop = { active: false, t: 0, dur: 0.36, from: new T.Vector3(), to: new T.Vector3(), rotY: 0 };
  const gunHandleOrigin = { pos: new T.Vector3(), rot: new T.Euler(), parent: null };
  const gunHandleDrop = { active: false, t: 0, dur: 0.36, from: new T.Vector3(), to: new T.Vector3(), rotY: 0 };
  function createWoodLogModel() {
    const mat = new T.MeshStandardMaterial({
      color: 0xd8c8b6,
      map: GiftRoomTextures.loadTableRefWoodTexture(renderer),
      roughness: 0.84,
      metalness: 0.02,
      flatShading: true
    });
    if (woodLogObj && woodLogObj.geometry) {
      const m = new T.Mesh(woodLogObj.geometry.clone(), mat);
      m.position.y = -0.05;
      return m;
    }
    const g = new T.Mesh(new T.CylinderGeometry(0.058, 0.062, 0.36, 7), mat);
    g.rotation.z = Math.PI * 0.5;
    return g;
  }
  const DRAWER_CLOSED_Z = 2.615, DRAWER_TRAVEL = -0.36;
  const matchboxDrop = { active: false, t: 0, dur: 0.36, from: new T.Vector3(), to: new T.Vector3(), rotY: 0 };

  function buildMatchboxModel() {
    const lg = new T.Group();
    const coverMat = new T.MeshLambertMaterial({ map: GiftRoomTextures.loadMatchboxTexture(renderer) });
    const trayMat = matL(0xcfc6b2);
    const woodStickMat = matL(0xd7b377);
    const matchHeadMat = matL(0x942420);
    const strikerMat = matL(0x3a2119);
    // red outer sleeve
    mbox(lg, coverMat, 0.088, 0.026, 0.068, -0.018, 0.013, 0);
    // striker strip along the front edge
    mbox(lg, strikerMat, 0.084, 0.018, 0.004, -0.018, 0.013, 0.035);
    // open inner cream tray slid out to +X
    mbox(lg, trayMat, 0.064, 0.005, 0.060, 0.036, 0.003, 0);
    mbox(lg, trayMat, 0.005, 0.021, 0.060, 0.066, 0.011, 0);
    mbox(lg, trayMat, 0.062, 0.021, 0.005, 0.036, 0.011, -0.028);
    mbox(lg, trayMat, 0.062, 0.021, 0.005, 0.036, 0.011, 0.028);
    // wooden matchsticks with red heads visible inside the open tray
    for (let i = 0; i < 7; i++) {
      const mz = -0.021 + i * 0.007;
      mbox(lg, woodStickMat, 0.044, 0.005, 0.0045, 0.034, 0.010, mz);
      mbox(lg, matchHeadMat, 0.009, 0.006, 0.0055, 0.058, 0.0105, mz);
    }
    return lg;
  }

  function createDrawer() {
    const g = new T.Group();
    g.position.set(TABLE.cx, 0.75, DRAWER_CLOSED_Z);
    g.rotation.y = Math.PI;
    const knobM = matS(0x8d7c66, 0.45, 0.55);
    // front face
    mwood(g, 0x6c5139, "wood_1", 0.45, 0.135, 0.035, 0, 0, 0.018);
    mwood(g, 0x5a4231, "wood_2", 0.36, 0.082, 0.012, 0, 0, 0.04);
    mcyl(g, knobM, 0.024, 0.028, 0.036, 8, 0, 0, 0.065, Math.PI / 2, 0, 0);
    msph(g, knobM, 0.03, 8, 5, 0, 0, 0.09, 1, 1, 0.6);
    // tray
    mwood(g, 0x473426, "wood_2", 0.39, 0.018, 0.31, 0, -0.045, -0.145);
    mwood(g, 0x5a4231, "wood_2", 0.018, 0.085, 0.31, -0.195, -0.004, -0.145);
    mwood(g, 0x5a4231, "wood_2", 0.018, 0.085, 0.31, 0.195, -0.004, -0.145);
    mwood(g, 0x5a4231, "wood_2", 0.39, 0.085, 0.018, 0, -0.004, -0.295);
    // a little dust/cloth in the drawer corner
    mbox(g, matL(0x8a8072), 0.10, 0.018, 0.07, -0.11, -0.03, -0.22, 0, 0.3, 0);
    const drawerHit = addM(g, new T.BoxGeometry(0.46, 0.15, 0.14), hitMat, 0, 0, 0.04);
    drawerHit.userData.interactType = "drawer";
    hitTargets.drawer = drawerHit;
    scene.add(g);
    drawerGroup = g;

    // matchbox (slid partially open inside the drawer tray, textured from matchbox_1.jpg)
    const lg = buildMatchboxModel();
    lg.position.set(0.025, -0.034, -0.155);
    lg.rotation.set(0, -0.32, 0);
    const lGlowMat = new T.MeshBasicMaterial({ color: 0xffc680, transparent: true, opacity: 0.11, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    lighterFloorGlow = new T.Mesh(new T.PlaneGeometry(0.24, 0.18), lGlowMat);
    lighterFloorGlow.rotation.x = -Math.PI / 2;
    lighterFloorGlow.position.set(0.01, -0.008, 0);
    lighterFloorGlow.visible = false;
    lg.add(lighterFloorGlow);
    const lighterHit = addM(lg, new T.BoxGeometry(0.17, 0.10, 0.14), hitMat, 0.015, 0.02, 0);
    lighterHit.userData.interactType = "lighter";
    hitTargets.lighter = lighterHit;
    g.add(lg);
    lighterGroup = lg;

    matchboxHeld = buildMatchboxModel();
    matchboxHeld.scale.setScalar(1.25);
    matchboxHeld.rotation.set(0.32, -0.45, 0.12);
    matchboxHeld.visible = false;
    camera.add(matchboxHeld);
  }

  // ---------------------------------------------------------------------------
  // Santa toy (table, held, thrown)
  // ---------------------------------------------------------------------------
  let toyTable = null, toyHeld = null, toyThrown = null;

  function matCloth(key, color) {
    const k = "CL" + key + ":" + color;
    if (!matCache.has(k)) {
      matCache.set(k, GiftRoomTextures.createClothMaterial(key, { color, renderer }));
    }
    return matCache.get(k);
  }
  function buildToyModel() {
    const g = new T.Group();
    const red = matCloth("santa_red", 0xeee8e2), redD = matCloth("santa_red", 0xd6ceca);
    const fur = matCloth("santa_fur", 0xf5f0ea), furD = matCloth("santa_fur", 0xe4ddd5);
    const white = matL(0xe8e0d3);
    const skin = matL(0xdcae8c), brown = matL(0x4d3325), black = matL(0x1d1817), gold = matL(0xc7983d);
    // boots & legs
    [-1, 1].forEach((sx) => {
      mbox(g, red, 0.085, 0.085, 0.11, sx * 0.074, 0.078, 0.055, -0.10, 0, 0);
      mbox(g, brown, 0.092, 0.058, 0.135, sx * 0.082, 0.032, 0.112, 0, sx * 0.12, 0);
      mbox(g, fur, 0.092, 0.026, 0.118, sx * 0.074, 0.082, 0.06, -0.10, 0, 0);
    });
    // coat body
    const body = mcyl(g, red, 0.115, 0.145, 0.19, 7, 0, 0.2, 0);
    body.scale.z = 0.82;
    mcyl(g, fur, 0.128, 0.128, 0.026, 8, 0, 0.126, 0).scale.z = 0.82;
    mcyl(g, black, 0.130, 0.130, 0.036, 7, 0, 0.172, 0).scale.z = 0.84;
    mbox(g, gold, 0.052, 0.05, 0.024, 0, 0.172, 0.113);
    mbox(g, black, 0.026, 0.026, 0.012, 0, 0.172, 0.128);
    // collar
    mcyl(g, fur, 0.09, 0.10, 0.03, 7, 0, 0.30, 0.005).scale.z = 0.88;
    // arms + fur cuffs + mittens
    mbox(g, red, 0.058, 0.145, 0.068, -0.152, 0.225, 0.035, 0, 0, 0.55);
    mbox(g, red, 0.058, 0.145, 0.068, 0.152, 0.225, 0.035, 0, 0, -0.55);
    mbox(g, fur, 0.064, 0.03, 0.074, -0.178, 0.185, 0.045, 0, 0, 0.55);
    mbox(g, fur, 0.064, 0.03, 0.074, 0.178, 0.185, 0.045, 0, 0, -0.55);
    msph(g, brown, 0.038, 6, 4, -0.185, 0.15, 0.065, 1, 1, 0.9);
    msph(g, brown, 0.038, 6, 4, 0.185, 0.15, 0.065, 1, 1, 0.9);
    // head
    const head = msph(g, skin, 0.079, 7, 5, 0, 0.357, 0.008, 1, 0.96, 0.92);
    // beard
    const beard = mcyl(g, white, 0.070, 0.024, 0.118, 6, 0, 0.302, 0.058);
    beard.scale.z = 0.62;
    msph(g, white, 0.036, 6, 4, -0.055, 0.33, 0.045, 1, 0.82, 0.6);
    msph(g, white, 0.036, 6, 4, 0.055, 0.33, 0.045, 1, 0.82, 0.6);
    const musL = addM(g, new T.ConeGeometry(0.022, 0.06, 5), white, -0.031, 0.346, 0.086, 0, 0, -1.35);
    const musR = addM(g, new T.ConeGeometry(0.022, 0.06, 5), white, 0.031, 0.346, 0.086, 0, 0, 1.35);
    msph(g, matL(0xd58a72), 0.018, 6, 4, 0, 0.357, 0.1, 1, 1, 0.9);
    // eyes & cracked face
    msph(g, black, 0.010, 5, 4, -0.029, 0.381, 0.071, 1, 1, 0.7);
    msph(g, black, 0.010, 5, 4, 0.029, 0.383, 0.071, 1, 1, 0.7);
    mbox(g, white, 0.034, 0.010, 0.012, -0.03, 0.4, 0.071, 0, 0, -0.25);
    mbox(g, white, 0.034, 0.010, 0.012, 0.03, 0.402, 0.071, 0, 0, 0.25);
    // the crack that makes this Santa "broken"
    mbox(g, matL(0x3a2820), 0.010, 0.092, 0.012, 0.011, 0.378, 0.068, 0, 0, -0.4);
    mbox(g, matL(0x3a2820), 0.008, 0.038, 0.011, -0.012, 0.405, 0.066, 0, 0, 0.55);
    // torn patch on coat + loose cotton
    mbox(g, furD, 0.045, 0.036, 0.018, -0.074, 0.235, 0.088, 0, 0, 0.25);
    msph(g, furD, 0.022, 5, 4, 0.10, 0.11, 0.07, 1, 0.8, 0.8);
    // hat (askew)
    mcyl(g, fur, 0.090, 0.098, 0.04, 8, 0, 0.426, 0.002, 0, 0, -0.05).scale.z = 0.94;
    const cone = addM(g, new T.ConeGeometry(0.089, 0.175, 7), red, 0.026, 0.513, 0, 0, 0, -0.23);
    cone.scale.z = 0.94;
    msph(g, fur, 0.033, 6, 4, 0.07, 0.584, 0);
    // tiny patch/crack on hat
    mbox(g, redD, 0.035, 0.04, 0.02, -0.02, 0.475, 0.058, 0, 0, 0.2);
    return g;
  }

  function createToys() {
    toyTable = buildToyModel();
    toyTable.scale.setScalar(0.84);
    toyTable.position.set(TOY_POS.x, TOY_POS.y, TOY_POS.z);
    toyTable.rotation.y = 2.35;
    const toyHit = addM(toyTable, new T.CylinderGeometry(0.18, 0.18, 0.62, 8), hitMat, 0, 0.30, 0);
    toyHit.userData.interactType = "toy";
    hitTargets.toy = toyHit;
    scene.add(toyTable);

    toyHeld = buildToyModel();
    toyHeld.scale.setScalar(0.60);
    toyHeld.position.set(0.36, -0.47, -0.68);
    toyHeld.rotation.set(0.18, -0.42, -0.12);
    toyHeld.visible = false;
    camera.add(toyHeld);

    toyThrown = buildToyModel();
    toyThrown.scale.setScalar(0.84);
    toyThrown.visible = false;
    scene.add(toyThrown);
  }


  // ---------------------------------------------------------------------------
  // Vintage CRT television + live canvas screen
  // ---------------------------------------------------------------------------
  const tv = {
    group: null, screen: null, screenMat: null, tex: null, canvas: null, ctx: null, light: null,
    phase: "off", t: 0, lastView: "", lastDraw: -1, lookX: 0, lookY: 0,
    nextBlink: 2.4, blinkStart: -10, viewChanged: true
  };
  const TV_W = 384, TV_H = 288;

  function drawTVOff() {
    const c = tv.ctx;
    c.fillStyle = "#050608";
    c.fillRect(0, 0, TV_W, TV_H);
    const g = c.createLinearGradient(0, 0, TV_W, TV_H);
    g.addColorStop(0, "rgba(84,96,112,0.20)");
    g.addColorStop(0.32, "rgba(26,30,36,0.07)");
    g.addColorStop(0.6, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(24, 20); c.quadraticCurveTo(180, 4, 360, 30); c.lineTo(340, 250); c.quadraticCurveTo(170, 270, 30, 248); c.closePath();
    c.fill();
    c.strokeStyle = "rgba(135,145,160,0.11)";
    c.lineWidth = 4;
    c.strokeRect(8, 8, TV_W - 16, TV_H - 16);
    tv.tex.needsUpdate = true;
  }

  function tvNoise(c, alpha, redBias) {
    c.fillStyle = "#080203";
    c.fillRect(0, 0, TV_W, TV_H);
    const r = Math.random;
    for (let i = 0; i < 46; i++) {
      const y = r() * TV_H, h = 2 + r() * 16;
      const v = Math.floor(r() * 120 * alpha);
      c.fillStyle = redBias ? `rgba(${Math.min(255, 90 + v * 2)},${v * 0.45},${v * 0.4},${0.25 + r() * 0.45})` : `rgba(${v},${v},${v},${0.2 + r() * 0.45})`;
      c.fillRect(r() * 60 - 30, y, TV_W * (0.3 + r() * 0.8), h);
    }
  }

  function tvScanlines(c, alpha) {
    c.fillStyle = `rgba(0,0,0,${alpha})`;
    for (let y = 0; y < TV_H; y += 4) c.fillRect(0, y, TV_W, 1.6);
  }

  function drawTVGlitch(now) {
    const c = tv.ctx, r = Math.random;
    tvNoise(c, 0.9, true);
    // tear bars
    for (let i = 0; i < 5; i++) {
      const y = r() * TV_H, h = 5 + r() * 22;
      c.fillStyle = i % 2 ? "rgba(255,70,48,0.42)" : "rgba(235,225,215,0.28)";
      c.fillRect(r() * 120 - 40, y, TV_W, h);
    }
    c.fillStyle = "rgba(238,232,224,0.8)";
    for (let i = 0; i < 16; i++) c.fillRect(r() * TV_W, r() * TV_H, 3 + r() * 22, 2 + r() * 5);
    tvScanlines(c, 0.25);
    tv.tex.needsUpdate = true;
  }

  function drawTVMessage(now) {
    const c = tv.ctx, r = Math.random;
    tvNoise(c, 0.55, true);
    c.fillStyle = "rgba(12,2,2,0.50)";
    c.fillRect(0, 0, TV_W, TV_H);
    const jx = (r() - 0.5) * 5, jy = (r() - 0.5) * 3;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 52px Georgia, 'Times New Roman', serif";
    // red offset ghost + pale foreground
    c.globalAlpha = 0.75;
    c.fillStyle = "#d8261c";
    c.fillText("I am", TV_W / 2 + 4 + jx, 98 + jy);
    c.fillText("watching you", TV_W / 2 + 4 - jx, 164 - jy);
    // soft red bleed behind the pale text (cheap offset copies instead of canvas shadowBlur,
    // which stalls slow GPUs for half a second the first time it rasterises)
    c.globalAlpha = 0.30;
    c.fillStyle = "#ff3a24";
    for (let g = 0; g < 4; g++) {
      const ox = [-3, 3, 0, 0][g], oy = [0, 0, -3, 3][g];
      c.fillText("I am", TV_W / 2 + jx + ox, 98 + jy + oy);
      c.fillText("watching you", TV_W / 2 - jx + ox, 164 - jy + oy);
    }
    c.globalAlpha = 1;
    c.fillStyle = "#ffe9df";
    c.fillText("I am", TV_W / 2 + jx, 98 + jy);
    c.fillText("watching you", TV_W / 2 - jx, 164 - jy);
    if (Math.random() < 0.3) {
      c.fillStyle = "rgba(255,190,170,0.20)";
      c.fillRect(0, 84 + r() * 90, TV_W, 5 + r() * 12);
    }
    // little blocky footer tick marks
    c.fillStyle = "rgba(255,120,96,0.55)";
    for (let i = 0; i < 9; i++) c.fillRect(100 + i * 22, 234, 12 + r() * 8, 4);
    tvScanlines(c, 0.22);
    tv.tex.needsUpdate = true;
  }

  function drawTVEye(now) {
    const c = tv.ctx;
    const cx = TV_W / 2, cy = TV_H / 2 + 2;
    // background glow
    c.fillStyle = "#120203";
    c.fillRect(0, 0, TV_W, TV_H);
    const bg = c.createRadialGradient(cx, cy, 20, cx, cy, 240);
    bg.addColorStop(0, "#4c0b08");
    bg.addColorStop(0.55, "#220404");
    bg.addColorStop(1, "#080101");
    c.fillStyle = bg;
    c.fillRect(0, 0, TV_W, TV_H);

    // blink timing
    let open = 1;
    if (now > tv.nextBlink) { tv.blinkStart = now; tv.nextBlink = now + 2.6 + Math.random() * 3.0; }
    const bp = (now - tv.blinkStart) / 0.15;
    if (bp >= 0 && bp <= 1) open = Math.max(0.06, 1 - Math.sin(bp * Math.PI) * 0.96);

    // eye almond (glow comes from wide translucent strokes — no shadowBlur)
    const halfW = 146, tiltL = (1.0 + tv.lookY * 0.35) * 104 * open;
    c.save();
    c.beginPath();
    c.moveTo(cx - halfW, cy + 4);
    c.quadraticCurveTo(cx - 66, cy - tiltL, cx, cy - 104 * open);
    c.quadraticCurveTo(cx + 66, cy - tiltL, cx + halfW, cy + 4);
    c.quadraticCurveTo(cx + 66, cy + 118 * open, cx, cy + 104 * open);
    c.quadraticCurveTo(cx - 66, cy + 118 * open, cx - halfW, cy + 4);
    c.closePath();
    c.lineJoin = "round";
    c.strokeStyle = "rgba(255,58,26,0.14)";
    c.lineWidth = 38;
    c.stroke();
    c.strokeStyle = "rgba(255,74,36,0.26)";
    c.lineWidth = 20;
    c.stroke();
    const scl = c.createRadialGradient(cx, cy, 10, cx, cy, 150);
    scl.addColorStop(0, "#ffe1c5");
    scl.addColorStop(0.45, "#ff8b5d");
    scl.addColorStop(0.8, "#e13c22");
    scl.addColorStop(1, "#8a140e");
    c.fillStyle = scl;
    c.fill();
    c.lineJoin = "miter";
    c.lineWidth = 9;
    c.strokeStyle = "#360606";
    c.stroke();
    // bloodshot veins
    c.strokeStyle = "rgba(120,12,8,0.55)";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(cx - 140, cy - 2); c.quadraticCurveTo(cx - 110, cy - 22, cx - 84, cy - 12);
    c.moveTo(cx + 138, cy + 0); c.quadraticCurveTo(cx + 108, cy + 28, cx + 82, cy + 14);
    c.moveTo(cx - 118, cy + 26); c.quadraticCurveTo(cx - 92, cy + 38, cx - 70, cy + 42);
    c.moveTo(cx + 118, cy - 24); c.quadraticCurveTo(cx + 92, cy - 40, cx + 72, cy - 38);
    c.stroke();

    if (open > 0.18) {
      c.save();
      c.beginPath();
      c.rect(cx - halfW + 5, cy - 108, halfW * 2 - 10, 216);
      c.clip();
      // iris tracks the player
      const ix = cx + tv.lookX * 48, iy = cy + tv.lookY * 34 - 2;
      const ir = 58;
      const irg = c.createRadialGradient(ix - 8, iy - 10, 6, ix, iy, ir);
      irg.addColorStop(0, "#ffcf78");
      irg.addColorStop(0.42, "#ff6a32");
      irg.addColorStop(0.82, "#b22210");
      irg.addColorStop(1, "#3f0705");
      const halo = c.createRadialGradient(ix, iy, ir * 0.62, ix, iy, ir + 30);
      halo.addColorStop(0, "rgba(255,112,56,0.5)");
      halo.addColorStop(1, "rgba(255,60,28,0)");
      c.fillStyle = halo;
      c.beginPath(); c.arc(ix, iy, ir + 30, 0, Math.PI * 2); c.fill();
      c.fillStyle = irg;
      c.beginPath(); c.arc(ix, iy, ir, 0, Math.PI * 2); c.fill();
      c.lineWidth = 5; c.strokeStyle = "rgba(58,6,5,0.85)";
      c.stroke();
      // iris fibres
      c.strokeStyle = "rgba(110,18,8,0.45)";
      c.lineWidth = 2;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        c.beginPath();
        c.moveTo(ix + Math.cos(a) * 28, iy + Math.sin(a) * 28);
        c.lineTo(ix + Math.cos(a) * 52, iy + Math.sin(a) * 52);
        c.stroke();
      }
      // pupil
      c.fillStyle = "#0a0202";
      c.beginPath(); c.arc(ix, iy, 25, 0, Math.PI * 2); c.fill();
      // specular highlights
      c.fillStyle = "rgba(255,238,220,0.9)";
      c.beginPath(); c.arc(ix - 12, iy - 13, 6, 0, Math.PI * 2); c.fill();
      c.fillStyle = "rgba(255,150,110,0.55)";
      c.beginPath(); c.arc(ix + 10, iy + 11, 3.5, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    // heavy upper/lower lids
    c.strokeStyle = "#2a0404";
    c.lineWidth = 12;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(cx - halfW, cy + 4);
    c.quadraticCurveTo(cx - 66, cy - tiltL, cx, cy - 104 * open);
    c.quadraticCurveTo(cx + 66, cy - tiltL, cx + halfW, cy + 4);
    c.stroke();
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(cx - halfW, cy + 4);
    c.quadraticCurveTo(cx - 66, cy + 118 * open, cx, cy + 104 * open);
    c.quadraticCurveTo(cx + 66, cy + 118 * open, cx + halfW, cy + 4);
    c.stroke();
    c.lineCap = "butt";
    // scanlines + red vignette
    tvScanlines(c, 0.20);
    const vg = c.createRadialGradient(cx, cy, 120, cx, cy, 260);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.72)");
    c.fillStyle = vg;
    c.fillRect(0, 0, TV_W, TV_H);
    tv.tex.needsUpdate = true;
  }

  function drawTVTimer(now, pulse) {
    const c = tv.ctx;
    c.fillStyle = "#100202";
    c.fillRect(0, 0, TV_W, TV_H);
    const bg = c.createRadialGradient(TV_W / 2, TV_H / 2, 20, TV_W / 2, TV_H / 2, 240);
    bg.addColorStop(0, "#4a0906");
    bg.addColorStop(0.7, "#1a0303");
    bg.addColorStop(1, "#070101");
    c.fillStyle = bg;
    c.fillRect(0, 0, TV_W, TV_H);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "rgba(255,150,124,0.82)";
    c.font = "600 20px Consolas, 'Courier New', monospace";
    c.fillText("T I M E   L E F T", TV_W / 2, 48);
    const total = Math.max(0, Math.ceil(state.timer - 0.0001));
    const mm = Math.floor(total / 60), ss = total % 60;
    const txt = String(mm).padStart(2, "0") + ":" + String(ss).padStart(2, "0");
    const urgent = total <= 5;
    // radial bloom behind the digits instead of shadowBlur
    const bloom = c.createRadialGradient(TV_W / 2, 130, 16, TV_W / 2, 130, 170);
    bloom.addColorStop(0, urgent ? "rgba(255,96,56,0.46)" : "rgba(255,84,48,0.34)");
    bloom.addColorStop(0.6, urgent ? "rgba(255,70,40,0.16)" : "rgba(255,64,36,0.10)");
    bloom.addColorStop(1, "rgba(255,50,20,0)");
    c.fillStyle = bloom;
    c.fillRect(0, 22, TV_W, 216);
    c.font = "bold 96px Consolas, 'Courier New', monospace";
    c.fillStyle = urgent && pulse > 0.5 ? "#ffe0d6" : "#ff5b3e";
    c.fillText(txt, TV_W / 2, 134);
    // progress bar
    const bx = 52, bw = TV_W - 104, by = 212;
    c.fillStyle = "rgba(255,255,255,0.12)";
    c.fillRect(bx, by, bw, 12);
    const frac = clamp(state.timer / 30, 0, 1);
    const pg = c.createLinearGradient(bx, 0, bx + bw, 0);
    pg.addColorStop(0, "#ff3a24");
    pg.addColorStop(1, "#ff9b4b");
    c.fillStyle = pg;
    c.fillRect(bx, by, bw * frac, 12);
    c.strokeStyle = "rgba(255,190,160,0.35)";
    c.lineWidth = 2;
    c.strokeRect(bx, by, bw, 12);
    c.fillStyle = "rgba(255,160,136,0.65)";
    c.font = "600 15px Consolas, 'Courier New', monospace";
    c.fillText("DON'T LET IT HIT ZERO", TV_W / 2, 250);
    tvScanlines(c, 0.22);
    // vignette
    const vg = c.createRadialGradient(TV_W / 2, TV_H / 2, 110, TV_W / 2, TV_H / 2, 260);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.68)");
    c.fillStyle = vg;
    c.fillRect(0, 0, TV_W, TV_H);
    tv.tex.needsUpdate = true;
  }

  function addRod(parent, mat, radius, len, bx, by, bz, dx, dy, dz) {
    const d = new T.Vector3(dx, dy, dz).normalize();
    const m = new T.Mesh(new T.CylinderGeometry(radius * 0.6, radius, len, 6), mat);
    m.position.set(bx, by, bz).addScaledVector(d, len * 0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d);
    parent.add(m);
  }

  function createTV() {
    const g = new T.Group();
    g.position.set(TV_POS.x, TV_POS.y, TV_POS.z);
    g.rotation.y = -0.16;
    const bezel = matL(0x211915), black = matL(0x0d0c0d);
    const metal = matS(0x8f8679, 0.38, 0.75), metalD = matS(0x3c3530, 0.5, 0.65);
    // cabinet of the TV
    mwood(g, 0x5a3e2b, "wood_2", 0.86, 0.58, 0.46, 0, 0.34, 0);
    // wooden side trims
    mwood(g, 0x493123, "wood_1", 0.03, 0.56, 0.47, -0.435, 0.34, 0);
    mwood(g, 0x493123, "wood_1", 0.03, 0.56, 0.47, 0.435, 0.34, 0);
    // dark front bezel
    mbox(g, bezel, 0.84, 0.54, 0.03, 0, 0.34, 0.236);
    // screen recess frame
    mbox(g, black, 0.62, 0.47, 0.025, -0.105, 0.34, 0.246);
    // control strip on the right
    mbox(g, matL(0x2a1e18), 0.19, 0.48, 0.022, 0.318, 0.34, 0.252);
    // dials
    mcyl(g, metal, 0.040, 0.046, 0.036, 10, 0.318, 0.49, 0.275, Math.PI / 2, 0, 0);
    mcyl(g, metalD, 0.014, 0.016, 0.014, 8, 0.318, 0.49, 0.30, Math.PI / 2, 0, 0);
    mbox(g, metal, 0.014, 0.034, 0.012, 0.318, 0.512, 0.302);
    mcyl(g, metal, 0.034, 0.040, 0.034, 10, 0.318, 0.395, 0.275, Math.PI / 2, 0, 0);
    mcyl(g, metalD, 0.012, 0.014, 0.014, 8, 0.318, 0.395, 0.30, Math.PI / 2, 0, 0);
    // speaker grille
    mbox(g, matL(0x181210), 0.155, 0.155, 0.018, 0.318, 0.205, 0.264);
    for (let i = 0; i < 5; i++) mbox(g, matL(0x4a3a30), 0.125, 0.010, 0.014, 0.318, 0.158 + i * 0.024, 0.276);
    // feet
    [-0.34, 0.34].forEach((x) => { [-0.15, 0.15].forEach((z) => mbox(g, black, 0.07, 0.035, 0.07, x, 0.018, z)); });
    // top antenna base + rabbit ears
    mbox(g, metalD, 0.11, 0.045, 0.09, 0.07, 0.635, 0.02);
    addRod(g, metal, 0.011, 0.62, 0.04, 0.65, 0.02, -0.55, 0.82, -0.28);
    addRod(g, metal, 0.011, 0.58, 0.10, 0.65, 0.02, 0.62, 0.78, -0.22);
    msph(g, metal, 0.018, 6, 4, -0.31, 1.15, -0.15);
    msph(g, metal, 0.018, 6, 4, 0.46, 1.10, -0.105);
    scene.add(g);

    // canvas texture + flat screen
    tv.canvas = document.createElement("canvas");
    tv.canvas.width = TV_W; tv.canvas.height = TV_H;
    tv.ctx = tv.canvas.getContext("2d");
    tv.tex = new T.CanvasTexture(tv.canvas);
    tv.tex.colorSpace = T.SRGBColorSpace;
    tv.tex.generateMipmaps = false;
    tv.tex.minFilter = T.LinearFilter;
    tv.tex.magFilter = T.LinearFilter;
    tv.screenMat = new T.MeshBasicMaterial({ map: tv.tex, toneMapped: false, fog: false });
    tv.screen = addM(g, new T.PlaneGeometry(0.562, 0.422), tv.screenMat, -0.105, 0.34, 0.263);
    drawTVOff();

    tv.light = new T.PointLight(0xff2b1b, 0, 7.0, 2.0);
    tv.light.position.set(-0.08, 0.38, 0.95);
    g.add(tv.light);
    tv.group = g;
  }

  // ---------------------------------------------------------------------------
  // First-person hands (Scene 1 hands.glb) + Scene 1 Santa (santa.glb + bat.glb)
  // ---------------------------------------------------------------------------
  const hands = { root: null, left: null, right: null, reachT: 0, ready: false };
  const _gripWorld = new T.Vector3();
  const _gripLocal = new T.Vector3();

  function collectHandSide(root, prefix) {
    const armPivot = root.getObjectByName(`${prefix}ArmPivot`);
    const wrist = root.getObjectByName(`${prefix}Wrist`);
    const fingers = [];
    for (let i = 0; i < 4; i++) {
      fingers.push({
        baseJoint: root.getObjectByName(`${prefix}Finger${i}_Base`),
        midJoint: root.getObjectByName(`${prefix}Finger${i}_Mid`),
        tipJoint: root.getObjectByName(`${prefix}Finger${i}_Tip`)
      });
    }
    return {
      armPivot,
      wrist,
      fingers,
      thumbBase: root.getObjectByName(`${prefix}Thumb_Base`),
      thumbTip: root.getObjectByName(`${prefix}Thumb_Tip`),
      side: prefix === "Right" ? 1 : -1
    };
  }

  function setHandCurl(h, baseCurl, phase) {
    if (!h || !h.fingers[0] || !h.fingers[0].baseJoint) return;
    for (let i = 0; i < h.fingers.length; i++) {
      const wave = Math.sin(phase - i * 0.62) * 0.28;
      const angle = Math.max(0.08, baseCurl + wave);
      h.fingers[i].baseJoint.rotation.x = -angle;
      h.fingers[i].midJoint.rotation.x = -angle * 1.1;
      h.fingers[i].tipJoint.rotation.x = -angle * 0.75;
    }
    if (h.thumbBase) h.thumbBase.rotation.x = -baseCurl * 0.35;
    if (h.thumbTip) h.thumbTip.rotation.x = -baseCurl * 0.4;
  }

  function triggerHandReach() {
    hands.reachT = 0.36;
  }

  function createHands() {
    const root = new T.Group();
    root.visible = false;
    camera.add(root);
    hands.root = root;

    // Subtle close-range hand fill so hands stay readable in pitch dark before the lantern is lit
    const handFill = new T.PointLight(0x8fa6c9, 0.26, 1.15, 2.0);
    handFill.position.set(0, 0.08, 0.04);
    camera.add(handFill);

    loadRoomGLB("hands").then((gltf) => {
      const s = gltf.scene;
      s.traverse((obj) => {
        if (obj.isMesh) obj.frustumCulled = false;
      });
      GiftRoomTextures.applyTriplanarSkin(s, null, { scale: 3.4, renderer });
      root.add(s);
      hands.left = collectHandSide(s, "Left");
      hands.right = collectHandSide(s, "Right");
      hands.ready = true;
    }).catch((err) => {
      console.warn("Room 1 hands.glb load failed:", err);
    });
  }

  const santa = {
    group: null, head: null, armL: null, armR: null,
    bootLParts: [], bootRParts: [], bat: null, eyeLight: null, ready: false
  };

  function setBootStep(parts, y) {
    for (let i = 0; i < parts.length; i++) {
      if (parts[i]) parts[i].position.y = y;
    }
  }

  function createSanta() {
    const g = new T.Group();
    g.visible = false;
    scene.add(g);
    santa.group = g;

    // Fallback dummy pivots so sequences never fail if GLB is still loading
    santa.head = new T.Group();
    santa.armL = new T.Group();
    santa.armR = new T.Group();

    const eyeLight = new T.PointLight(0xff261c, 0.95, 3.2, 1.8);
    eyeLight.position.set(0, 1.56, 0.34);
    g.add(eyeLight);
    santa.eyeLight = eyeLight;

    Promise.all([loadRoomGLB("santa"), loadRoomGLB("bat")]).then(([santaGltf, batGltf]) => {
      const santaScene = santaGltf.scene;
      GiftRoomTextures.applyTriplanarSkin(
        santaScene,
        (obj) => /SantaSkull_|SantaNose_/.test(obj.name),
        { scale: 2.8, renderer }
      );
      GiftRoomTextures.applySantaCloth(santaScene, renderer);
      santaScene.traverse((obj) => {
        if (!obj.isMesh) return;
        if (obj.name.includes("SantaEvilPupils")) {
          obj.material = obj.material.clone();
          obj.material.emissive = new THREE.Color(0xff1717);
          obj.material.emissiveIntensity = 2.6;
        }
      });

      // Switch to Evil Santa from Scene 1
      [
        "FriendlyBody", "SantaHead_Friendly",
        "SantaLeftArm_Friendly", "SantaRightArm_Friendly"
      ].forEach((n) => {
        const o = santaScene.getObjectByName(n);
        if (o) o.visible = false;
      });
      [
        "EvilBody", "SantaHead_Evil",
        "SantaLeftArm_Evil", "SantaRightArm_Evil"
      ].forEach((n) => {
        const o = santaScene.getObjectByName(n);
        if (o) o.visible = true;
      });

      santa.head = santaScene.getObjectByName("SantaHead") || santa.head;
      santa.armL = santaScene.getObjectByName("SantaLeftArm") || santa.armL;
      santa.armR = santaScene.getObjectByName("SantaRightArm") || santa.armR;
      santa.armL.rotation.set(0, 0, -0.24);
      santa.armR.rotation.set(0, 0, 0.24);

      santa.bootLParts = [
        santaScene.getObjectByName("EvilBody_Boot_-1"),
        santaScene.getObjectByName("EvilBody_Foot_-1")
      ].filter(Boolean);
      santa.bootRParts = [
        santaScene.getObjectByName("EvilBody_Boot_1"),
        santaScene.getObjectByName("EvilBody_Foot_1")
      ].filter(Boolean);

      // Attach the nailed bat from Scene 1 to Evil Santa's right arm
      const batScene = batGltf.scene;
      const batAnchor = santaScene.getObjectByName("SantaBatAnchor");
      if (batAnchor && batAnchor !== santa.armR) batAnchor.visible = false;
      const stainMat = new T.MeshStandardMaterial({ color: 0x3b090d, roughness: 0.82, metalness: 0.02 });
      batScene.traverse((obj) => {
        if (!obj.isMesh) return;
        if (obj.name.includes("BatHardware")) {
          obj.material = obj.material.clone();
          obj.material.color.set(0x8b8e94);
          obj.material.metalness = 0.86;
          obj.material.roughness = 0.27;
        } else if (obj.name.includes("BatWood")) {
          obj.material = obj.material.clone();
          obj.material.color.set(0x6b3a25);
          obj.material.roughness = 0.72;
        }
      });
      [[0.056, 0.30, 0.014, 0.055], [-0.054, 0.51, -0.012, 0.072], [0.055, 0.72, 0.018, 0.046]].forEach(([x, y, z, r]) => {
        const stain = new T.Mesh(new T.SphereGeometry(r, 8, 6), stainMat);
        stain.position.set(x, y, z);
        stain.scale.set(0.48, 1.0, 0.32);
        batScene.add(stain);
      });
      batScene.position.set(0, -0.60, 0.08);
      batScene.rotation.set(Math.PI * 0.38, 0, 0);
      batScene.scale.setScalar(1.45);
      santa.armR.add(batScene);
      santa.bat = batScene;

      g.add(santaScene);
      santa.ready = true;
    }).catch((err) => {
      console.warn("Room 1 santa/bat GLB load failed:", err);
    });
  }

  // ---------------------------------------------------------------------------
  // Lights & scene creation
  // ---------------------------------------------------------------------------
  const lights = {};
  let scene = null, camera = null, built = false;
  let doorGlowMat = null, doorStripeMat = null, doorPoolMat = null;

  function createLights() {
    lights.hemi = new T.HemisphereLight(0x4a3a2c, 0x100b08, 0.20);
    scene.add(lights.hemi);

    lights.doorCold = { intensity: 0, position: new T.Vector3() };
    lights.doorLow = { intensity: 0, position: new T.Vector3() };

    // faint moonlight inside Room 2 once Room 1 door is unlocked (stays dim until fireplace is lit)
    lights.room2 = new T.PointLight(0x5a6880, 0, 16.0, 1.55);
    lights.room2.position.set(0, 4.4, -10.4);
    scene.add(lights.room2);

    // warm flickering fireplace light (lights Room 2 once ignited)
    lights.firePoint = new T.PointLight(0xff8c38, 0, 20.0, 1.38);
    lights.firePoint.position.set(4.24, 0.68, -8.70);
    scene.add(lights.firePoint);

    // warm lantern light (position follows held lantern when picked up)
    lights.lantern = new T.PointLight(0xffb15e, 0, 10.0, 1.85);
    lights.lantern.position.set(LANTERN_WALL.x - 0.2, LANTERN_WALL.y + 0.25, LANTERN_WALL.z);
    scene.add(lights.lantern);

    // barely-there warm fill so silhouettes stay readable in the dark
    lights.fill = new T.PointLight(0x6b4b38, 0.35, 7.0, 2.0);
    lights.fill.position.set(-0.2, 1.7, 0.8);
    scene.add(lights.fill);
  }

  function ensureBuilt() {
    if (built) return;
    scene = new T.Scene();
    scene.background = new T.Color(0x020203);
    scene.fog = new T.FogExp2(0x020203, 0.052);

    camera = new T.PerspectiveCamera(68, 16 / 9, 0.04, 40);
    camera.rotation.order = "YXZ";
    scene.add(camera);

    bucketMatte = newBucket(false);
    bucketMetal = newBucket(true);
    bucketWood1 = newBucket(true);
    bucketWood2 = newBucket(true);
    bucketFabric = newBucket(true);

    buildFloor();
    buildWalls();
    buildCeiling();
    buildDoorCasing();
    buildBed();
    buildTable();
    buildCabinet();
    buildDebris();
    buildLanternBracket();
    buildDoorLight();

    const matteMat = new T.MeshLambertMaterial({ vertexColors: true });
    const metalMat = GiftRoomTextures.createMetalMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.46, renderer });
    const woodMat1 = GiftRoomTextures.createWoodMaterial("wood_1", { vertexColors: true, renderer });
    const woodMat2 = GiftRoomTextures.createWoodMaterial("wood_2", { vertexColors: true, renderer });
    const fabricMat = GiftRoomTextures.createFabricMaterial({ vertexColors: true, renderer });
    const matteMesh = bucketMesh(bucketMatte, matteMat);
    const metalMesh = bucketMesh(bucketMetal, metalMat);
    const woodMesh1 = bucketMesh(bucketWood1, woodMat1);
    const woodMesh2 = bucketMesh(bucketWood2, woodMat2);
    const fabricMesh = bucketMesh(bucketFabric, fabricMat);
    matteMesh.frustumCulled = false;
    metalMesh.frustumCulled = false;
    woodMesh1.frustumCulled = false;
    woodMesh2.frustumCulled = false;
    fabricMesh.frustumCulled = false;
    scene.add(matteMesh);
    scene.add(metalMesh);
    scene.add(woodMesh1);
    scene.add(woodMesh2);
    scene.add(fabricMesh);
    scene.add(doorStripes);
    scene.add(doorOpenPool);
    rayOccluders = [matteMesh, metalMesh, woodMesh1, woodMesh2, fabricMesh];
    scene.userData.r1RoomMeshes = [matteMesh, metalMesh, woodMesh1, woodMesh2, fabricMesh];
    const bedHit = new T.Mesh(new T.BoxGeometry(1.34, 1.00, 2.82), hitMat);
    bedHit.position.set(-2.74, 0.50, -0.47);
    bedHit.userData.interactType = "bed";
    hitTargets.bed = bedHit;
    scene.add(bedHit);

    // Connected Room 2 (The Hall, 10 x 12 x 6 m) directly beyond Room 1's plank doorway
    buildConnectedRoom2();

    createLights();
    createHands();
    createDoor();
    createLantern();
    createDrawer();
    createToys();
    createTV();
    createSanta();
    initMuzzleFx();

    // pre-warm the TV canvas painters & shaders (Santa, muzzle FX) so first appearances never hitch
    drawTVGlitch(0); drawTVMessage(0); drawTVEye(0); drawTVTimer(0, 0.5); drawTVOff();
    tv.phase = "off";

    built = true;
    warmupShaders(scene);
  }

  function warmupShaders(target) {
    if (!renderer || typeof renderer.compile !== "function" || !scene || !camera) return;
    const t = target || scene;
    const restore = [];
    const showTemp = (obj) => {
      if (!obj) return;
      restore.push([obj, obj.visible]);
      obj.visible = true;
    };
    if (t === scene) {
      showTemp(santa && santa.group);
      showTemp(fireFxGroup);
      showTemp(deadLanternObj);
      showTemp(muzzleFx.flashGroup);
      if (muzzleFx.sparks && muzzleFx.sparks[0]) showTemp(muzzleFx.sparks[0].mesh);
    } else {
      showTemp(t);
    }
    try {
      if (t === scene) renderer.compile(scene, camera);
      else renderer.compile(t, camera, scene);
    } catch (_e) { /* safe on headless/mock renderers */ }
    for (let i = 0; i < restore.length; i++) {
      restore[i][0].visible = restore[i][1];
    }
  }


  function r2Segments(uMin, uMax, vMin, vMax, holes) {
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

  function buildConnectedRoom2() {
    const W = 10.0, D = 12.0, H = 6.0;
    const hw = W * 0.5, hd = D * 0.5, cz = -9.44;
    const wOpts = { offset: 0.005, color: 0xbcb3a6, renderer };

    const wallMeshes = [
      GiftRoomTextures.createWall(scene, wallFrame(0, -3.68, Math.PI), W, H, "wall_front",
        r2Segments(-hw, hw, 0, H, [[-0.64, 0.64, 0, 2.24]]), wOpts),
      GiftRoomTextures.createWall(scene, wallFrame(0, -15.44, 0), W, H, "wall_back",
        [[-hw, hw, 0, H]], wOpts),
      GiftRoomTextures.createWall(scene, wallFrame(-5.00, cz, Math.PI / 2), D, H, "wall_left",
        r2Segments(-hd, hd, 0, H, [
          [4.45 - 9.44, 6.65 - 9.44, 0.0, 2.45],
          [7.65 - 9.44, 9.85 - 9.44, 0.0, 2.45],
          [10.85 - 9.44, 13.05 - 9.44, 0.0, 2.45],
          [14.00 - 9.44, 15.24 - 9.44, 2.60, 4.84]
        ]), wOpts),
      GiftRoomTextures.createWall(scene, wallFrame(5.00, cz, -Math.PI / 2), D, H, "wall_right",
        [[-hd, hd, 0, H]], wOpts)
    ];
    for (let i = 0; i < wallMeshes.length; i++) {
      if (wallMeshes[i]) rayOccluders.push(wallMeshes[i]);
    }

    // Matching Room 1 wooden plank floor flush at y = 0.001 + doorway threshold strip
    GiftRoomTextures.createFloor(scene, { width: W, depth: D, cx: 0, cz, y: 0.001, along: "z", seed: 955, renderer });
    GiftRoomTextures.createFloor(scene, { width: 1.36, depth: 0.14, cx: 0, cz: -3.37, y: 0.001, along: "z", seed: 956, renderer });

    // Room 1 style wooden plank door at the left end of the balcony leading to Room 3
    door3Obj = GiftRoomTextures.createPlankDoor(scene, renderer, {
      x: -5.00,
      y: 2.60,
      z: -14.62,
      yaw: Math.PI / 2,
      interactType: "door3"
    });
    if (door3Obj && door3Obj.hitTarget) hitTargets.door3 = door3Obj.hitTarget;

    // Fireplace interact collider & small flickering flame/glow sprites in Room 2
    const fireHit = new T.Mesh(new T.BoxGeometry(0.96, 1.36, 1.55), hitMat);
    fireHit.position.set(4.48, 0.68, -8.70);
    fireHit.userData.interactType = "fireplace";
    hitTargets.fireplace = fireHit;
    scene.add(fireHit);

    const flameCv = document.createElement("canvas");
    flameCv.width = 64; flameCv.height = 96;
    const fCtx = flameCv.getContext("2d");
    const fGrad = fCtx.createRadialGradient(32, 62, 2, 32, 54, 34);
    fGrad.addColorStop(0.0, "rgba(255, 252, 220, 1)");
    fGrad.addColorStop(0.28, "rgba(255, 186, 68, 0.92)");
    fGrad.addColorStop(0.65, "rgba(235, 84, 24, 0.42)");
    fGrad.addColorStop(1.0, "rgba(180, 32, 0, 0)");
    fCtx.fillStyle = fGrad;
    fCtx.fillRect(0, 0, 64, 96);
    const flameTex = new T.CanvasTexture(flameCv);
    flameTex.colorSpace = T.SRGBColorSpace;
    const fg = new T.Group();
    fg.position.set(4.56, 0.25, -8.70);
    fg.visible = false;
    const flameSpecs = [
      [0.0, 0.14, 0.0, 0.34, 0.48, 0xffd17a, 0.95],
      [-0.04, 0.11, -0.10, 0.26, 0.38, 0xff9a38, 0.88],
      [0.03, 0.11, 0.11, 0.26, 0.36, 0xffa844, 0.88],
      [-0.06, 0.04, 0.0, 0.62, 0.42, 0xff7b29, 0.48]
    ];
    const flameSprites = [];
    for (let i = 0; i < flameSpecs.length; i++) {
      const [fx, fy, fz, sx, sy, col, op] = flameSpecs[i];
      const sp = new T.Sprite(new T.SpriteMaterial({
        map: flameTex, color: col, transparent: true, opacity: op,
        blending: T.AdditiveBlending, depthWrite: false
      }));
      sp.position.set(fx, fy, fz);
      sp.scale.set(sx, sy, 1);
      sp.userData.base = { fx, fy, fz, sx, sy, op };
      fg.add(sp);
      flameSprites.push(sp);
    }
    fireFxGroup = fg;
    fireFxGroup.userData.sprites = flameSprites;
    scene.add(fg);

    // Load Room 2 architectural shell (ceiling, beams, window frames, doorframe, backing walls)
    r2ReadyP = loadRoomGLB("room2").then((gltf) => {
      const root = gltf.scene;
      root.traverse((o) => {
        if (!o.isMesh) return;
        if (o.name === "Room2_Floor_Planks") {
          o.visible = false;
          return;
        }
        if (o.name === "Room2_Doorframe" || o.name === "Room2_Window_Frames") {
          o.material = GiftRoomTextures.createWoodMaterial("wood_1", { color: 0x7c6858, renderer });
        } else if (o.name.startsWith("Room2_Wall_") || o.name === "Room2_Floor_Underlay") {
          o.material = new T.MeshLambertMaterial({ color: 0x26211e });
        } else if (o.name === "Room2_Room3_Vestibule") {
          o.visible = false;
          return;
        } else {
          o.material = new T.MeshLambertMaterial({ color: 0x7c7e82 });
        }
        rayOccluders.push(o);
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Ceiling", {
        map: GiftRoomTextures.loadWoodTexture("wood_2", renderer),
        scale: 0.72, vertexColors: false, color: 0x736960
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Ceiling_Beams", {
        map: GiftRoomTextures.loadWoodTexture("wood_1", renderer),
        scale: 0.78, vertexColors: false, color: 0x94806e
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Doorframe" || o.name === "Room2_Window_Frames", {
        map: GiftRoomTextures.loadWoodTexture("wood_1", renderer),
        scale: 0.85, vertexColors: false, color: 0x8a7462
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Worktable", {
        map: GiftRoomTextures.loadWoodTexture("wood_1", renderer),
        scale: 0.85, vertexColors: false, color: 0xb49c84
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => /^(Room2_Stairs|Room2_Balcony|Room2_Balcony_Railing)$/.test(o.name), {
        map: GiftRoomTextures.loadWoodTexture("wood_2", renderer),
        scale: 0.82, vertexColors: false, color: 0xa48e78
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Fireplace_Body", {
        map: GiftRoomTextures.loadBrickTexture("fireplace_brick", renderer),
        scale: 0.72, vertexColors: false, color: 0xd6cfc8
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Fireplace_Hearth" || o.name === "Room2_Fireplace_Chimney", {
        map: GiftRoomTextures.loadStoneTexture("fireplace_stone", renderer),
        scale: 0.68, vertexColors: false, color: 0xd6cfc8
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Fireplace_Mantel", {
        map: GiftRoomTextures.loadWoodTexture("wood_1", renderer),
        scale: 0.85, vertexColors: false, color: 0x9c8672
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Fireplace_Logs", {
        map: GiftRoomTextures.loadWoodTexture("wood_2", renderer),
        scale: 1.65, vertexColors: false, color: 0x8e7763
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => /^Room2_Cage_[123]_(Frame|Door|Padlock)$/.test(o.name) || o.name === "Room2_Train_Track", {
        map: GiftRoomTextures.loadMetalTexture("metal_1", renderer),
        scale: 1.45, vertexColors: false, color: 0x9ea2a8
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => /^Room2_Cage_[123]_Alcove$/.test(o.name), {
        map: GiftRoomTextures.loadStoneTexture("fireplace_stone", renderer),
        scale: 0.72, vertexColors: false, color: 0x7a7670
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Toy_Train", {
        map: GiftRoomTextures.loadWoodTexture("wood_1", renderer),
        scale: 2.2, vertexColors: true, color: 0xffffff
      });
      GiftRoomTextures.applyTriplanarTexture(root, (o) => o.name === "Room2_Landing_Boxes", {
        map: GiftRoomTextures.loadCardboardTexture(renderer),
        scale: 1.05, vertexColors: false, color: 0xe6ddd0
      });
      const r2BrickTex = GiftRoomTextures.loadBrickTexture("fireplace_brick", renderer);
      const r2StoneTex = GiftRoomTextures.loadStoneTexture("fireplace_stone", renderer);
      const r2TrainWoodTex = GiftRoomTextures.loadWoodTexture("wood_1", renderer);
      const r2CardboardTex = GiftRoomTextures.loadCardboardTexture(renderer);
      const colRed = new T.Color(0xc42822), colGreen = new T.Color(0x246e38), colBlack = new T.Color(0x26282c);
      root.traverse((o) => {
        if (!o.isMesh || !o.visible) return;
        if (o.name === "Room2_Ceiling") {
          o.material = GiftRoomTextures.createWoodMaterial("wood_2", { color: 0x736960, renderer });
        } else if (o.name === "Room2_Ceiling_Beams") {
          o.material = GiftRoomTextures.createWoodMaterial("wood_1", { color: 0x94806e, renderer });
        } else if (o.name === "Room2_Doorframe" || o.name === "Room2_Window_Frames") {
          o.material = GiftRoomTextures.createWoodMaterial("wood_1", { color: 0x8a7462, renderer });
        } else if (o.name === "Room2_Worktable") {
          o.material = GiftRoomTextures.createWoodMaterial("wood_1", { color: 0xb49c84, renderer });
        } else if (/^(Room2_Stairs|Room2_Balcony|Room2_Balcony_Railing)$/.test(o.name)) {
          o.material = GiftRoomTextures.createWoodMaterial("wood_2", { color: 0xa48e78, renderer });
        } else if (o.name === "Room2_Fireplace_Body") {
          o.material = new T.MeshLambertMaterial({ color: 0xd6cfc8, map: r2BrickTex });
        } else if (o.name === "Room2_Fireplace_Hearth" || o.name === "Room2_Fireplace_Chimney") {
          o.material = new T.MeshLambertMaterial({ color: 0xd6cfc8, map: r2StoneTex });
        } else if (o.name === "Room2_Fireplace_Mantel") {
          o.material = GiftRoomTextures.createWoodMaterial("wood_1", { color: 0x9c8672, renderer });
        } else if (o.name === "Room2_Fireplace_Logs") {
          o.material = GiftRoomTextures.createWoodMaterial("wood_2", { color: 0x8e7763, renderer });
        } else if (/^Room2_Cage_[123]_(Frame|Door|Padlock)$/.test(o.name) || o.name === "Room2_Train_Track") {
          o.material = GiftRoomTextures.createMetalMaterial({ color: 0x9ea2a8, roughness: 0.56, metalness: 0.58, renderer });
        } else if (/^Room2_Cage_[123]_Alcove$/.test(o.name)) {
          o.material = new T.MeshLambertMaterial({ color: 0x7a7670, map: r2StoneTex });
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
            map: r2TrainWoodTex,
            vertexColors: true,
            roughness: 0.52,
            metalness: 0.14
          });
          trainObj = o;
          o.userData.interactType = "train";
          return;
        } else if (o.name === "Room2_Landing_Boxes") {
          o.material = new T.MeshLambertMaterial({
            color: 0xe6ddd0,
            map: r2CardboardTex
          });
        } else if (o.name === "Room2_Battery") {
          batteryObj = o;
          o.userData.interactType = "battery";
          hitTargets.battery = o;
          return;
        } else if (o.name === "Room2_Wood_Log") {
          woodLogObj = o;
          o.userData.interactType = "woodlog";
          hitTargets.woodlog = o;
          return;
        } else if (o.name === "Room2_Table_Potion_Bottle") {
          potionObj = o;
          o.userData.interactType = "potion";
          hitTargets.potion = o;
          return;
        } else if (o.name === "Room2_Cage1_Note") {
          noteObj = o;
          return;
        } else if (o.name === "Room2_Code_Paper") {
          codePaperObj = o;
          return;
        } else if (/^Room2_Table_Gun_Handle_/.test(o.name)) {
          return;
        }
        rayOccluders.push(o);
      });
      GiftRoomTextures.applySantaSockCloth(root, renderer);
      GiftRoomTextures.applyStairShelfTextures(root, renderer);
      GiftRoomTextures.applyBatteryAndNotesTextures(root, renderer);
      GiftRoomTextures.applyCageReindeerBoys(root, renderer);
      GiftRoomTextures.applyTableAndLogTextures(root, renderer, { topIntensity: 1.55, underIntensity: 0.90 });
      r2Root = root;
      GiftRoomTextures.applyCage3CarrotsStyle(root);
      const kidSpots = [
        [-5.95, 0.72, -5.55],
        [-5.95, 0.72, -8.75],
        [-6.05, 0.65, -11.95]
      ];
      root.traverse((m) => {
        if (!m.isMesh || !m.name) return;
        const km = m.name.match(/^Room2_Cage([123])_(?:Boy|Deer)_/);
        if (km) m.userData.interactType = "r2_cage_kid_" + (parseInt(km[1], 10) - 1);
      });
      for (let i = 0; i < 3; i++) {
        const num = i + 1;
        const cDoor = root.getObjectByName("Room2_Cage_" + num + "_Door");
        const cPad = root.getObjectByName("Room2_Cage_" + num + "_Padlock");
        const cAnt = root.getObjectByName(num === 3 ? "Room2_Cage3_Deer_Antlers" : ("Room2_Cage" + num + "_Boy_Antlers"));
        r2Cages[i].door = cDoor;
        r2Cages[i].padlock = cPad;
        r2Cages[i].antlers = cAnt;
        r2Cages[i].doorMeshes = [];
        r2Cages[i].padlockMeshes = [];
        if (cDoor) {
          cDoor.traverse((m) => {
            if (!m.isMesh) return;
            if (m.material) m.material.side = T.DoubleSide;
            m.userData.interactType = "r2_cage_door_" + i;
            r2Cages[i].doorMeshes.push(m);
          });
        }
        if (cPad) {
          cPad.traverse((m) => {
            if (!m.isMesh) return;
            if (m.material) m.material.side = T.DoubleSide;
            m.userData.interactType = "r2_cage_door_" + i;
            r2Cages[i].padlockMeshes.push(m);
          });
        }
        if (!r2Cages[i].doorHit) {
          const dh = new T.Mesh(new T.BoxGeometry(0.24, 2.20, 2.10), hitMat);
          dh.position.set(-4.92, 1.15, kidSpots[i][2]);
          dh.userData.interactType = "r2_cage_door_" + i;
          scene.add(dh);
          dh.updateMatrixWorld(true);
          r2Cages[i].doorHit = dh;
        }
        if (!r2Cages[i].kidHit) {
          const kh = new T.Mesh(new T.BoxGeometry(1.25, 1.45, 1.30), hitMat);
          kh.position.set(kidSpots[i][0] + 0.35, kidSpots[i][1], kidSpots[i][2]);
          kh.userData.interactType = "r2_cage_kid_" + i;
          scene.add(kh);
          kh.updateMatrixWorld(true);
          r2Cages[i].kidHit = kh;
        }
        r2Cages[i].angle = state.cagesUnlocked[i] ? 1.65 : 0;
        r2Cages[i].open = !!state.cagesUnlocked[i];
        if (cDoor) cDoor.rotation.y = r2Cages[i].angle;
        if (cPad) cPad.visible = !state.cagesUnlocked[i];
        if (cAnt) cAnt.visible = !state.kidsCured[i];
      }
      const gunRes = GiftRoomTextures.setupGunHandleGroup(root);
      if (gunRes) {
        gunHandleGroup = gunRes.group;
        hitTargets.gunhandle = gunRes.meshes;
        for (let i = 0; i < gunRes.meshes.length; i++) {
          gunRes.meshes[i].userData.interactType = "gunhandle";
        }
        gunHandleOrigin.parent = gunHandleGroup.parent;
        gunHandleOrigin.pos.copy(gunHandleGroup.position);
        gunHandleOrigin.rot.copy(gunHandleGroup.rotation);
        gunHandleGroup.visible = !state.gunhandleTaken;
        if (!gunHandleHeld) {
          gunHandleHeld = gunHandleGroup.clone();
          gunHandleHeld.traverse((m) => { m.visible = true; });
          gunHandleHeld.scale.setScalar(0.55);
          gunHandleHeld.rotation.set(-0.14, Math.PI * 0.5 - 0.16, 0.04);
          gunHandleHeld.visible = false;
          camera.add(gunHandleHeld);
        }
      }
      r2DeerAnimator = GiftRoomTextures.createCage3DeerAnimator(root);
      if (batteryObj) {
        batteryOrigin.parent = batteryObj.parent;
        batteryOrigin.pos.copy(batteryObj.position);
        batteryOrigin.rot.copy(batteryObj.rotation);
        batteryObj.visible = !state.batteryTaken;
      }
      if (woodLogObj) {
        woodLogOrigin.parent = woodLogObj.parent;
        woodLogOrigin.pos.copy(woodLogObj.position);
        woodLogOrigin.rot.copy(woodLogObj.rotation);
        woodLogObj.visible = !state.woodlogTaken;
      }
      if (noteObj) {
        noteObj.visible = !state.noteTaken;
        if (!hitTargets.note) {
          const noteHit = new T.Mesh(new T.BoxGeometry(0.48, 0.22, 0.42), hitMat);
          noteHit.position.set(noteObj.position.x, noteObj.position.y + 0.06, noteObj.position.z);
          noteHit.userData.interactType = "note";
          hitTargets.note = noteHit;
          scene.add(noteHit);
        }
      }
      if (codePaperObj) {
        codePaperObj.visible = !state.codePaperTaken;
        if (!hitTargets.codepaper) {
          const codeHit = new T.Mesh(new T.BoxGeometry(0.38, 0.38, 0.40), hitMat);
          codeHit.position.set(codePaperObj.position.x - 0.04, codePaperObj.position.y, codePaperObj.position.z);
          codeHit.userData.interactType = "codepaper";
          hitTargets.codepaper = codeHit;
          scene.add(codeHit);
        }
      }
      if (trainObj && !hitTargets.train) {
        const trainHit = new T.Mesh(new T.CylinderGeometry(1.36, 1.36, 0.72, 16), hitMat);
        trainHit.position.set(trainObj.position.x, 0.36, trainObj.position.z);
        trainHit.userData.interactType = "train";
        hitTargets.train = trainHit;
        scene.add(trainHit);
      }
      if (!batteryHeld) {
        batteryHeld = GiftRoomTextures.createBatteryModel(renderer);
        batteryHeld.scale.setScalar(0.86);
        batteryHeld.rotation.set(0.20, -0.38, 0.10);
        batteryHeld.visible = false;
        camera.add(batteryHeld);
      }
      if (!woodLogHeld) {
        woodLogHeld = createWoodLogModel();
        woodLogHeld.scale.setScalar(0.62);
        woodLogHeld.rotation.set(0.24, 0.45, 0.18);
        woodLogHeld.visible = false;
        camera.add(woodLogHeld);
      }
      scene.add(root);
      if (upstairs && upstairs.ready) initUpstairsHeldModels();
      warmupShaders(root);
    }).catch((err) => {
      console.warn("Room 2 assets/room2.glb load failed:", err);
    });

    if (window.GiftUpstairs) {
      upstairs = window.GiftUpstairs.create(T, scene, renderer, { rayOccluders, buildKeyGeometry: buildKeyGeometryGroup });
      upstairs.setKitchenKeyCabIndex(state.bedroomKeyCabIdx);
      upReadyP = loadRoomGLB("room3_preview").then((gltf) => {
        if (upstairs) {
          upstairs.applyGLB(gltf.scene);
          initUpstairsHeldModels();
          warmupShaders(upstairs.root);
        }
      }).catch((err) => {
        console.warn("Upstairs assets/room3_preview.glb load failed:", err);
      });
      outReadyP = Promise.all([
        loadRoomGLB("view_from_door"),
        loadRoomGLB("town_pine_3d").catch(() => null),
        loadRoomGLB("deer_sleigh").catch(() => null)
      ]).then(([vGltf, pineGltf, sleighGltf]) => {
        if (upstairs && vGltf) {
          upstairs.attachOutsideView(vGltf.scene, pineGltf ? pineGltf.scene : null, sleighGltf ? sleighGltf.scene : null);
          warmupShaders(upstairs.outsideGroup);
        }
      }).catch((err) => {
        console.warn("Outside assets/view_from_door.glb load failed:", err);
      });
    } else {
      upReadyP = Promise.resolve();
      outReadyP = Promise.resolve();
    }
  }

  // ---------------------------------------------------------------------------
  // Small synthesized WebAudio layer (no extra assets, safe when muted/blocked)
  // ---------------------------------------------------------------------------
  function createRoomAudio() {
    const ga = () => (typeof window !== "undefined" ? window.GiftAudio : null);
    const noop = () => {};
    const silenceOpening = () => {
      const g = ga();
      if (g && typeof g.stopAll === "function") g.stopAll();
    };
    const playPickup = () => {
      const g = ga();
      if (g && typeof g.play === "function") {
        g.play("pickup", { volume: 0.82, offset: 0, duration: 1.2, fadeIn: 0.01, fadeOut: 0.08 });
      }
    };
    return {
      init: silenceOpening,
      unlock() {
        const g = ga();
        if (g && typeof g.unlock === "function") g.unlock();
      },
      unlockDoorWithKey() {
        const g = ga();
        if (g && typeof g.play === "function") g.play("door_unlock_key", { volume: 0.85 });
      },
      setAmbient: noop,
      stopAll: silenceOpening,
      setLoop(key, vol, fade) {
        const g = ga();
        if (g && typeof g.setLoopVolume === "function") g.setLoopVolume(key, vol, fade);
      },
      setWalking(surface, on, vol) {
        const g = ga();
        if (g && typeof g.setWalking === "function") g.setWalking(surface, on, vol);
      },
      drawer() {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("drawer", { volume: 0.80, offset: 0, duration: 2.2, fadeIn: 0.01, fadeOut: 0.18 });
        }
      },
      pickup: playPickup,
      lanternToggle: noop,
      matchStrike() {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("match", { volume: 0.85, offset: 0, duration: 3.4, fadeIn: 0.01, fadeOut: 0.15 });
        }
      },
      lanternTake() {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("cage_open", { volume: 0.78, offset: 0, duration: 5.0, fadeIn: 0.02, fadeOut: 0.25 });
        }
      },
      lanternDrop() {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("cage_open", { volume: 0.80, fromEnd: 5.0, duration: 5.0, fadeIn: 0.02, fadeOut: 0.25 });
        }
      },
      itemDrop() {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("photo_fall", { volume: 0.82 });
        }
      },
      whoosh: noop,
      hideShuffle: noop,
      wardrobe() {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("drawer", { volume: 0.80, offset: 0, duration: 2.2, fadeIn: 0.01, fadeOut: 0.18 });
        }
      },
      fridge: noop,
      vaultOpen() {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("vault_open", { volume: 0.86 });
        }
      },
      photoFall() {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("photo_fall", { volume: 0.84 });
        }
      },
      pushGift() {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("push_gift", { volume: 0.82 });
        }
      },
      batteryInsert() {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("battery", { volume: 0.85 });
        }
      },
      trainWhistle(vol) {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("train_whistle", { volume: vol != null ? vol : 0.70 });
        }
      },
      cageOpen() {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("cage_open", { volume: 0.82 });
        }
      },
      shotgunReload(delaySec) {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("shotgun_reload", { volume: 0.86, delay: delaySec || 0 });
        }
      },
      shotgunHit() {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("shotgun_hit", { volume: 0.94 });
        }
      },
      lockedDoor: noop,
      doorOpen() {
        const g = ga();
        if (g && typeof g.play === "function") g.play("door_open", { volume: 0.80 });
      },
      santaOpenDoor() {
        const g = ga();
        if (g && typeof g.play === "function") g.play("santa_door", { volume: 0.88 });
      },
      killScare() {
        const g = ga();
        if (!g) return;
        if (typeof g.playKillRoar === "function") g.playKillRoar({ volume: 0.92 });
        else if (typeof g.play === "function") g.play("santa_kill_vox", { volume: 0.92 });
      },
      headKill() {
        const g = ga();
        if (!g) return;
        if (typeof g.playHeadHit === "function") g.playHeadHit({ volume: 0.90, duration: 0.72 });
        else if (typeof g.play === "function") g.play("head_kill", { volume: 0.90, offset: 0, duration: 0.72 });
      },
      bodyFall: noop,
      tvOn: noop,
      tick: noop,
      trainChug: noop,
      bell(intensity) {
        const g = ga();
        if (!g || typeof g.play !== "function") return;
        const v = intensity == null ? 1 : intensity;
        g.play("santa_bell", {
          volume: clamp(0.20 + 0.62 * v, 0.14, 0.88),
          offset: 0,
          duration: 1.35,
          fadeIn: 0.015,
          fadeOut: 0.22
        });
      },
      heavyStep(vol) {
        const g = ga();
        if (g && typeof g.playSantaStep === "function") {
          g.playSantaStep(vol);
        }
      },
      upstairsReaction() {
        const g = ga();
        if (g && typeof g.playSantaStep === "function") {
          g.playSantaStep(0.90);
        }
      },
      smash() {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("shatter", { volume: 0.90 });
        }
      },
      keyDrop() {
        const g = ga();
        if (g && typeof g.play === "function") {
          g.play("key_fall", { volume: 0.85 });
        }
      },
      keyPickup: playPickup,
      doorCreak() {
        const g = ga();
        if (g && typeof g.play === "function") g.play("door_open", { volume: 0.80 });
      },
      doorSlam: noop,
      completeTone: noop,
      hit: noop,
      lunge: noop
    };
  }
  const audio = createRoomAudio();


  // ---------------------------------------------------------------------------
  // Module state, DOM, day overlay, player & camera
  // ---------------------------------------------------------------------------
  let renderer = null, hooks = {}, active = false, phase = "off";
  let ui = {};
  let dayOverlay = null;
  let pointerLocked = false, dragging = false, lastMX = 0, lastMY = 0;

  const state = {
    day: 1,
    scratches: 23,
    // props / inventory
    drawerOpening: false, drawerOpened: false, drawerT: 0, lighterTaken: false, matchboxHeld: false,
    batteryTaken: false, batteryHeld: false,
    woodlogTaken: false, woodlogHeld: false,
    gunhandleTaken: false, gunhandleHeld: false,
    lanternLitOnWall: false, lanternPicked: false, lanternOn: false,
    lanternDying: false, lanternDyingT: 0, lanternDiedInHall: false,
    woodLogPlaced: false, fireLit: false, fireGlow: 0,
    noteTaken: false, noteReadOnce: false, codePaperTaken: false, readingPaper: null,
    trainPowered: false, trainRunning: false, trainAngle: 0, trainSpeed: 0, trainChugT: 0, trainAudioTimer: 0, trainWhistlePulseT: 0,
    trainDistractionUsed: false, enteredRoom2: false, inRoom2: false, inUpstairs: false, inOutside: false,
    deerFed: false, sleighRiding: false, sleighZ: 1.65, sleighRideT: 0, sleighBellT: 0, sleighStepT: 0,
    sleighSeatX: -9.24, sleighSeatY: 4.02, sleighSeatZ: 1.69,
    bedroomUnlocked: false, giftStoreUnlocked: false, vaultUnlocked: false, mainDoorUnlocked: false,
    upstairsFrameMoved: false, upstairsGiftBoxMoved: false,
    bedroomKeyCabIdx: Math.floor(Math.random() * 5),
    bedroomKeyTaken: false, giftStoreKeyTaken: false, vaultKeyTaken: false, cageKeyTaken: false,
    carrotTaken: false, barrelTaken: false, ammoTaken: false, potionTaken: false,
    vaultCodeFound: false, gunCrafted: false, shells: 0, antidoteDoses: 0, hideSpotId: null,
    santaDowned: false, missRespawns: 0, cagesUnlocked: [false, false, false], kidsCured: [false, false, false],
    upSantaPhase: "idle", upPatrolIdx: 0, upSantaLostT: 0, upSantaBellT: 0, upSantaStepDist: 0, upSantaWalkT: 0,
    gunRecoilT: 0, muzzleFlashT: 0, enteringCode: false, keypadCode: "", missedAllShots: false,
    r2SantaPhase: "idle", r2EntranceT: 0, r2SantaWalkT: 0, r2SantaStepDist: 0, r2SantaBellT: 0, r2DistractTimer: 40, r2DistractTickSec: 41, r2StairsCleared: false,
    r2AmbushT: 0,
    santaHeld: false, santaThrown: false, throwT: -1,
    smashActive: false, smashT: 0, smashed: false, debrisT: 0,
    keyDropped: false, keyHeld: false, keyUsed: false, keyPickupT: 0,
    inventory: { lighter: false, santa: false, key: false, battery: false, woodlog: false, gunhandle: false },
    invSlots: [null, null, null], selectedSlot: -1,
    // tv & timer
    tvAwake: false, countdownStopped: false, timer: 30, timerTickSec: 31, warnedOnce: false,
    // door
    doorUnlocked: false, doorAngle: 0, doorTarget: 0, santaDoorT: -1, openPool: 0,
    door3Open: false, door3Angle: 0,
    // santa event
    eventPhase: "idle", eventT: 0, warnBeat: 0, eventSafe: false,
    hidden: false, hideBlend: 0, crouching: false, crouchBlend: 0, santaStepBeat: -1, santaBellBeat: 0,
    caughtT: 0, caughtReset: false, caughtHit: false, hitFlash: 0,
    subtitleUntil: 0, keyLanded: false, teachingOff: false, teachingKey: false,
    // misc
    wakeT: 1.4, hintText: "", hintUntil: 0, prompt: "", completedT: 0, completeShown: false
  };
  const initialScratches = 23;
  const MAX_DAYS = 5;
  const progress = {
    saved: false,
    drawerOpened: false,
    lighterTaken: false,
    batteryTaken: false,
    woodlogTaken: false,
    gunhandleTaken: false,
    lanternLitOnWall: false,
    lanternPicked: false,
    lanternDiedInHall: false,
    woodLogPlaced: false,
    fireLit: false,
    noteTaken: false,
    noteReadOnce: false,
    codePaperTaken: false,
    trainPowered: false,
    enteredRoom2: false,
    bedroomKeyCabIdx: 0,
    bedroomUnlocked: false,
    giftStoreUnlocked: false,
    vaultUnlocked: false,
    mainDoorUnlocked: false,
    upstairsFrameMoved: false,
    upstairsGiftBoxMoved: false,
    bedroomKeyTaken: false,
    giftStoreKeyTaken: false,
    vaultKeyTaken: false,
    cageKeyTaken: false,
    carrotTaken: false,
    barrelTaken: false,
    ammoTaken: false,
    potionTaken: false,
    vaultCodeFound: false,
    gunCrafted: false,
    shells: 0,
    antidoteDoses: 0,
    santaDowned: false,
    missRespawns: 0,
    door3Open: false,
    cagesUnlocked: [false, false, false],
    kidsCured: [false, false, false],
    santaThrown: false,
    smashed: false,
    keyDropped: false,
    keyLanded: false,
    keyUsed: false,
    room1Unlocked: false,
    invSlots: [null, null, null]
  };
  function resetProgress() {
    progress.saved = false;
    progress.drawerOpened = false;
    progress.lighterTaken = false;
    progress.batteryTaken = false;
    progress.woodlogTaken = false;
    progress.gunhandleTaken = false;
    progress.lanternLitOnWall = false;
    progress.lanternPicked = false;
    progress.lanternDiedInHall = false;
    progress.woodLogPlaced = false;
    progress.fireLit = false;
    progress.noteTaken = false;
    progress.noteReadOnce = false;
    progress.codePaperTaken = false;
    progress.trainPowered = false;
    progress.enteredRoom2 = false;
    progress.bedroomKeyCabIdx = Math.floor(Math.random() * 5);
    progress.bedroomUnlocked = false;
    progress.giftStoreUnlocked = false;
    progress.vaultUnlocked = false;
    progress.mainDoorUnlocked = false;
    progress.upstairsFrameMoved = false;
    progress.upstairsGiftBoxMoved = false;
    progress.bedroomKeyTaken = false;
    progress.giftStoreKeyTaken = false;
    progress.vaultKeyTaken = false;
    progress.cageKeyTaken = false;
    progress.carrotTaken = false;
    progress.barrelTaken = false;
    progress.ammoTaken = false;
    progress.potionTaken = false;
    progress.vaultCodeFound = false;
    progress.gunCrafted = false;
    progress.shells = 0;
    progress.antidoteDoses = 0;
    progress.santaDowned = false;
    progress.missRespawns = 0;
    progress.door3Open = false;
    progress.cagesUnlocked = [false, false, false];
    progress.kidsCured = [false, false, false];
    progress.santaThrown = false;
    progress.smashed = false;
    progress.keyDropped = false;
    progress.keyLanded = false;
    progress.keyUsed = false;
    progress.room1Unlocked = false;
    progress.invSlots = [null, null, null];
  }
  function saveProgressFromState() {
    progress.saved = true;
    progress.drawerOpened = !!state.drawerOpened || !!state.drawerOpening;
    progress.lighterTaken = !!state.lighterTaken;
    progress.batteryTaken = !!state.batteryTaken;
    progress.woodlogTaken = !!state.woodlogTaken;
    progress.gunhandleTaken = !!state.gunhandleTaken;
    progress.lanternLitOnWall = !!state.lanternLitOnWall;
    progress.lanternPicked = !!state.lanternPicked;
    progress.lanternDiedInHall = !!state.lanternDiedInHall;
    progress.woodLogPlaced = !!state.woodLogPlaced;
    progress.fireLit = !!state.fireLit;
    progress.noteTaken = !!state.noteTaken;
    progress.noteReadOnce = !!state.noteReadOnce;
    progress.codePaperTaken = !!state.codePaperTaken;
    progress.trainPowered = !!state.trainPowered;
    progress.enteredRoom2 = !!state.enteredRoom2 || !!progress.enteredRoom2;
    progress.bedroomKeyCabIdx = state.bedroomKeyCabIdx;
    progress.bedroomUnlocked = !!state.bedroomUnlocked || !!progress.bedroomUnlocked;
    progress.giftStoreUnlocked = !!state.giftStoreUnlocked || !!progress.giftStoreUnlocked;
    progress.vaultUnlocked = !!state.vaultUnlocked || !!progress.vaultUnlocked;
    progress.mainDoorUnlocked = !!state.mainDoorUnlocked || !!progress.mainDoorUnlocked;
    progress.upstairsFrameMoved = !!state.upstairsFrameMoved || !!progress.upstairsFrameMoved;
    progress.upstairsGiftBoxMoved = !!state.upstairsGiftBoxMoved || !!progress.upstairsGiftBoxMoved;
    progress.bedroomKeyTaken = !!state.bedroomKeyTaken;
    progress.giftStoreKeyTaken = !!state.giftStoreKeyTaken;
    progress.vaultKeyTaken = !!state.vaultKeyTaken;
    progress.cageKeyTaken = !!state.cageKeyTaken;
    progress.carrotTaken = !!state.carrotTaken;
    progress.barrelTaken = !!state.barrelTaken;
    progress.ammoTaken = !!state.ammoTaken;
    progress.potionTaken = !!state.potionTaken;
    progress.vaultCodeFound = !!state.vaultCodeFound || !!progress.vaultCodeFound;
    progress.gunCrafted = !!state.gunCrafted || !!progress.gunCrafted;
    progress.shells = state.shells;
    progress.antidoteDoses = state.antidoteDoses;
    progress.santaDowned = !!state.santaDowned || !!progress.santaDowned;
    progress.missRespawns = state.missRespawns | 0;
    progress.cagesUnlocked = state.cagesUnlocked.slice();
    progress.kidsCured = state.kidsCured.slice();
    progress.santaThrown = !!state.santaThrown;
    progress.smashed = !!state.smashed;
    progress.keyDropped = !!state.keyDropped;
    progress.keyLanded = !!state.keyLanded;
    progress.keyUsed = !!state.keyUsed;
    progress.room1Unlocked = !!state.doorUnlocked || !!progress.room1Unlocked;
    progress.invSlots = state.invSlots.slice();
  }

  const player = {
    x: START.x, z: START.z, baseY: 0, yaw: START.yaw, pitch: START.pitch,
    bob: 0, moveBlend: 0, stepDist: 0, keys: { w: false, a: false, s: false, d: false }
  };
  const hiddenPose = { x: -2.62, y: 0.285, z: -0.06, yaw: -1.42, pitch: 0.02 };
  const activeHidePose = { x: hiddenPose.x, y: hiddenPose.y, z: hiddenPose.z, yaw: hiddenPose.yaw, pitch: hiddenPose.pitch };
  const HIDDEN_ANCHOR = { x: -1.86, y: 0.46, z: -0.25 };

  // key world anchors (computed after scene build)
  let tvScreenWorld = new T.Vector3();
  let doorLockAnchor = new T.Vector3(0.3, 1.1, -3.16);
  let lanternAnchor = new T.Vector3(LANTERN_WALL.x - 0.20, LANTERN_WALL.y + 0.26, LANTERN_WALL.z + 0.05);
  let toyAnchor = new T.Vector3(TOY_POS.x, TOY_POS.y + 0.30, TOY_POS.z + 0.05);
  let drawerAnchor = new T.Vector3(TABLE.cx, 0.76, 2.55);

  // extra dynamic objects & tallies (created lazily in ensureBuiltExtras)
  let sceneBuiltExtras = false;

  function bindDom() {
    ui = {
      roomHud: $("room1-hud"), day: $("r1-day"), objective: $("r1-objective"),
      stance: $("r1-stance"), stanceStand: $("r1-stance-stand"), stanceCrouch: $("r1-stance-crouch"),
      crosshair: $("crosshair"), itemLabel: $("r1-item-label"),
      timer: $("r1-timer"), timerVal: $("r1-timer-value"), timerFill: $("r1-timer-fill"),
      timerPaused: $("r1-timer-paused"),
      warning: $("r1-warning"), warnTitle: $("r1-warning-title"), warnText: $("r1-warning-text"),
      warnCount: $("r1-warning-count"), warnFill: $("r1-warning-fill"),
      slots: [$("r1-slot-1"), $("r1-slot-2"), $("r1-slot-3")],
      shellsWrap: $("r1-shells"), shellsVal: $("r1-shells-val"),
      paperSlots: $("r1-paper-slots"), paperNoteBtn: $("r1-paper-note"), paperCodeBtn: $("r1-paper-code"),
      paperModal: $("r1-paper-modal"), paperBackdrop: $("r1-paper-backdrop"), paperSheet: $("r1-paper-sheet"),
      paperTitle: $("r1-paper-title"), paperBody: $("r1-paper-body"), paperCloseBtn: $("r1-paper-close"),
      keypadModal: $("r1-keypad-modal"), keypadBackdrop: $("r1-keypad-backdrop"),
      kpDisplay: $("r1-kp-display"), kpStatus: $("r1-kp-status"), kpClear: $("r1-kp-clear"),
      kpEnter: $("r1-kp-enter"), kpClose: $("r1-kp-close"),
      infoBtn: $("r1-info-btn"), controlsPanel: $("r1-controls-panel"),
      dayScreen: $("day-screen"), dayArt: $("day-art"), dayTitle: $("day-title"), daySub: $("day-sub"), dayBar: $("day-bar-fill"), dayContinue: $("day-continue"),
      roomComplete: $("room-complete"), rcReplayRoom: $("rc-replay-room"), rcReplayOpening: $("rc-replay-opening"),
      gameOver: $("game-over"), goTryAgain: $("go-try-again"), goStartOver: $("go-start-over"),
      hitFlash: $("room-hit-flash"), roomFade: $("room-fade")
    };
  }

  function toggleControlsPanel(forceState) {
    if (!ui.controlsPanel || !ui.infoBtn) return;
    const isHidden = ui.controlsPanel.classList.contains("hidden");
    const open = forceState != null ? !!forceState : isHidden;
    ui.controlsPanel.classList.toggle("hidden", !open);
    ui.infoBtn.classList.toggle("open", open);
  }

  function clearHoverUI() {
    if (ui.crosshair) ui.crosshair.classList.remove("grab");
    if (ui.itemLabel) ui.itemLabel.classList.add("hidden");
  }

  function setPromptSafe(text) {
    const t = text || "";
    if (!t) clearHoverUI();
    if (t === lastPrompt) return;
    lastPrompt = t;
    if (hooks.setPrompt) hooks.setPrompt(t);
    state.prompt = t;
    if (ui.roomHud) ui.roomHud.setAttribute("data-prompt", t);
  }
  let lastPrompt = "";
  let lastSubtitle = "";
  function setSubtitleSafe(speaker, cls, line) {
    const key = speaker + "|" + line;
    if (key === lastSubtitle) return;
    lastSubtitle = key;
    if (hooks.setSubtitle) hooks.setSubtitle(speaker || "", cls || "", line || "");
  }
  function flashHint(text, seconds) {
    state.hintText = text || "";
    state.hintUntil = nowSec + (seconds == null ? 3.2 : seconds);
    if (hooks.setHint) hooks.setHint(state.hintText);
  }
  function clearHint() {
    state.hintText = ""; state.hintUntil = 0;
    if (hooks.setHint) hooks.setHint("");
  }

  function inventoryCount() {
    let c = 0;
    for (let i = 0; i < 3; i++) if (state.invSlots[i]) c++;
    return c;
  }

  const SLOT_LABELS = {
    lighter: "Matchbox", santa: "Santa Toy", key: "Key", battery: "Battery", woodlog: "Wood Log", gunhandle: "Gun Handle",
    bedroomkey: "Bedrm Key", giftstorekey: "Store Key", vaultkey: "Vault Key", cagekey: "Cage Key",
    carrot: "Carrot", gunbarrel: "Barrel", gun: "Shotgun", antidote: "Antideer"
  };
  function slotLabel(item) {
    if (!item) return "";
    if (item === "antidote") return "Antideer (" + Math.max(0, state.antidoteDoses | 0) + ")";
    return SLOT_LABELS[item] || item;
  }
  function heldInvType() {
    return (state.selectedSlot >= 0 && state.selectedSlot < 3) ? state.invSlots[state.selectedSlot] : null;
  }
  function slotOfItem(type) {
    return state.invSlots.indexOf(type);
  }
  function syncHeldState() {
    const held = heldInvType();
    state.matchboxHeld = (held === "lighter");
    state.santaHeld = (held === "santa");
    state.keyHeld = (held === "key" && !state.keyUsed);
    state.batteryHeld = (held === "battery");
    state.woodlogHeld = (held === "woodlog");
    state.gunhandleHeld = (held === "gunhandle");
  }
  function addToInvSlot(type) {
    if (state.invSlots.indexOf(type) !== -1) return;
    const emptyIdx = state.invSlots.indexOf(null);
    if (emptyIdx !== -1) state.invSlots[emptyIdx] = type;
  }
  function removeFromInvSlot(type) {
    const idx = state.invSlots.indexOf(type);
    if (idx !== -1) {
      state.invSlots[idx] = null;
      if (state.selectedSlot === idx) state.selectedSlot = -1;
    }
  }
  function selectInventorySlot(idx) {
    if (!active || !built || phase !== "play") return;
    if (dayOverlay && dayOverlay.active) return;
    if (state.hidden || state.eventPhase === "santa" || state.eventPhase === "caught") return;
    if (idx < 0 || idx > 2) return;
    const item = state.invSlots[idx];
    if (!item) {
      state.selectedSlot = -1;
      syncHeldState();
      refreshInventoryUI();
      return;
    }
    if (state.selectedSlot === idx) {
      state.selectedSlot = -1;
    } else {
      state.selectedSlot = idx;
      triggerHandReach();
    }
    syncHeldState();
    refreshInventoryUI();
  }

  // ---------------------------------------------------------------------------
  // DAY title cards / fades
  // ---------------------------------------------------------------------------
  function showDay(n, instant, onReveal, onDone, holdSeconds) {
    ensureBuilt();
    ensureBuiltExtras();
    dayOverlay = {
      active: true, stage: instant ? "hold" : "in", t: 0, instant: !!instant,
      hold: holdSeconds == null ? 2.35 : holdSeconds, reveal: onReveal, done: onDone,
      revealed: false, opacity: instant ? 1 : 0
    };
    const dayNum = clamp(n | 0, 1, 5);
    ui.dayTitle.textContent = "DAY " + n;
    ui.daySub.textContent = dayNum === 5 ? "LAST NIGHT" : "THE BASEMENT";
    if (ui.dayArt) {
      ui.dayArt.src = "assets/day_" + dayNum + ".jpg";
      ui.dayArt.alt = dayNum === 5 ? "DAY 5 LAST NIGHT" : ("DAY " + dayNum);
    }
    ui.dayBar.style.transform = "scaleX(1)";
    ui.dayScreen.style.opacity = instant ? "1" : "0";
    ui.dayScreen.classList.remove("hidden", "fade-out");
    if (instant) startDayHold();
  }
  function startDayHold() {
    const o = dayOverlay;
    if (!o || o.revealed) return;
    o.revealed = true;
    if (hooks.onOpeningCovered) hooks.onOpeningCovered();
    if (o.reveal) o.reveal();
    o.stage = "hold";
    o.t = 0;
  }
  function updateDayOverlay(dt) {
    const o = dayOverlay;
    if (!o) return;
    if (o.stage === "in") {
      o.t += dt;
      o.opacity = clamp(o.t / 0.32, 0, 1);
      ui.dayScreen.style.opacity = o.opacity.toFixed(3);
      if (o.t >= 0.32) { o.opacity = 1; startDayHold(); }
    } else if (o.stage === "hold") {
      o.t += dt;
      const k = clamp(1 - o.t / o.hold, 0, 1);
      ui.dayBar.style.transform = "scaleX(" + k.toFixed(3) + ")";
      if (o.t >= o.hold) { o.stage = "out"; o.t = 0; }
    } else if (o.stage === "out") {
      o.t += dt;
      o.opacity = clamp(1 - o.t / 0.72, 0, 1);
      ui.dayScreen.style.opacity = o.opacity.toFixed(3);
      if (o.t >= 0.72) {
        ui.dayScreen.classList.add("hidden");
        const done = o.done;
        dayOverlay = null;
        if (done) done();
      }
    }
  }
  function skipDay() {
    const o = dayOverlay;
    if (!o) return;
    if (o.stage === "in") { o.t = 0.32; }
    else if (o.stage === "hold") { o.stage = "out"; o.t = 0; }
  }

  // ---------------------------------------------------------------------------
  // Pointer lock, mouse look & input listeners
  // ---------------------------------------------------------------------------
  function requestLockSafe() {
    const c = renderer ? renderer.domElement : null;
    if (!c || !c.requestPointerLock) return;
    try {
      const res = c.requestPointerLock();
      if (res && typeof res.catch === "function") res.catch(() => {});
    } catch (_e) { /* drag fallback remains */ }
  }
  function exitLockSafe() {
    const c = renderer ? renderer.domElement : null;
    if (!c) return;
    try {
      if (document.pointerLockElement === c && document.exitPointerLock) document.exitPointerLock();
    } catch (_e) { /* ignore */ }
  }
  function canLookNow() {
    return active && built && phase === "play" && !state.readingPaper && !state.enteringCode && !(dayOverlay && dayOverlay.active) && !state.hidden && state.r2SantaPhase !== "door3_ambush";
  }
  function canControlNow() {
    return active && built && phase === "play" && !state.readingPaper && !state.enteringCode && !(dayOverlay && dayOverlay.active) && state.wakeT > 0.4 &&
      !state.hidden && state.r2SantaPhase !== "door3_ambush" && (state.eventPhase === "idle" || state.eventPhase === "warning" || state.eventPhase === "santa_hunt");
  }
  function applyLook(dx, dy, sensitivity) {
    if (!canLookNow()) return;
    const k = sensitivity || 0.0021;
    player.yaw -= dx * k;
    player.pitch -= dy * k;
    player.pitch = clamp(player.pitch, -1.08, 1.08);
  }

  function attachInput() {
    const canvas = renderer.domElement;

    document.addEventListener("pointerlockchange", () => {
      pointerLocked = document.pointerLockElement === canvas;
      if (pointerLocked) dragging = false;
    });
    document.addEventListener("pointerlockerror", () => { pointerLocked = false; });

    canvas.addEventListener("mousedown", (e) => {
      if (!active || !built) return;
      audio.unlock();
      if (phase !== "play" || state.readingPaper || state.enteringCode || (dayOverlay && dayOverlay.active)) return;
      if (e.button !== 0) return;
      if (!pointerLocked) requestLockSafe();
      if (heldInvType() === "gun" && !state.hidden && (state.eventPhase === "idle" || state.eventPhase === "warning")) {
        fireShotgun();
        dragging = false;
        return;
      }
      if (heldInvType() === "santa" && !state.santaThrown && state.eventPhase === "idle") {
        startToyThrow();
        dragging = false;
        return;
      }
      if (!pointerLocked) {
        dragging = true;
        lastMX = e.clientX; lastMY = e.clientY;
      }
    });
    window.addEventListener("mouseup", () => { dragging = false; });
    document.addEventListener("mousemove", (e) => {
      if (!active || !built || !canLookNow()) return;
      if (pointerLocked) {
        applyLook(e.movementX || 0, e.movementY || 0, 0.0021);
      } else if (dragging) {
        const dx = clamp(e.clientX - lastMX, -80, 80);
        const dy = clamp(e.clientY - lastMY, -80, 80);
        lastMX = e.clientX; lastMY = e.clientY;
        applyLook(dx, dy, 0.0036);
      }
    });
    canvas.addEventListener("contextmenu", (e) => { if (active) e.preventDefault(); });

    window.addEventListener("keydown", (e) => {
      if (!active || !built) return;
      audio.unlock();
      const code = e.code;
      if (code === "KeyW" || code === "ArrowUp") player.keys.w = true;
      if (code === "KeyS" || code === "ArrowDown") player.keys.s = true;
      if (code === "KeyA" || code === "ArrowLeft") player.keys.a = true;
      if (code === "KeyD" || code === "ArrowRight") player.keys.d = true;
      if (e.repeat) return;
      if (state.enteringCode) {
        if (code === "Escape") { e.preventDefault(); closeKeypad(); }
        else if (code === "Enter") { e.preventDefault(); submitKeypad(); }
        else if (code === "Backspace") {
          e.preventDefault();
          state.keypadCode = state.keypadCode.slice(0, -1);
          refreshKeypadUI();
        } else {
          const dm = code.match(/^(?:Digit|Numpad)([0-9])$/);
          if (dm) { e.preventDefault(); pressKeypadDigit(dm[1]); }
        }
        return;
      }
      if (state.readingPaper) {
        if (code === "Escape" || code === "KeyE") {
          e.preventDefault();
          closePaper();
        } else if (code === "Digit4" || code === "Numpad4") {
          e.preventDefault();
          if (state.readingPaper === "note") closePaper();
          else if (state.noteTaken) { closePaper(); openPaper("note"); }
        } else if (code === "Digit5" || code === "Numpad5") {
          e.preventDefault();
          if (state.readingPaper === "codepaper") closePaper();
          else if (state.codePaperTaken || state.vaultCodeFound) { closePaper(); openPaper("codepaper"); }
        }
        return;
      }
      if (code === "KeyF") {
        if (phase === "play" && state.eventPhase !== "santa" && state.eventPhase !== "caught") {
          toggleLantern();
        }
      } else if (code === "KeyC") {
        if (phase === "play" && !(dayOverlay && dayOverlay.active) && !state.hidden && state.eventPhase !== "santa" && state.eventPhase !== "caught") {
          state.crouching = !state.crouching;
        }
      } else if (code === "KeyE") {
        handleInteract();
      } else if (code === "KeyQ") {
        dropOrThrowHeld();
      } else if (code === "KeyR") {
        if (phase === "play" && !(dayOverlay && dayOverlay.active) && !state.hidden && state.eventPhase !== "caught") {
          craftGun();
        }
      } else if (code === "KeyI") {
        toggleControlsPanel();
      } else if (code === "Digit1" || code === "Numpad1") {
        selectInventorySlot(0);
      } else if (code === "Digit2" || code === "Numpad2") {
        selectInventorySlot(1);
      } else if (code === "Digit3" || code === "Numpad3") {
        selectInventorySlot(2);
      } else if (code === "Digit4" || code === "Numpad4") {
        if (phase === "play" && !(dayOverlay && dayOverlay.active) && !state.hidden && state.eventPhase !== "santa" && state.eventPhase !== "caught" && state.noteTaken) {
          openPaper("note");
        }
      } else if (code === "Digit5" || code === "Numpad5") {
        if (phase === "play" && !(dayOverlay && dayOverlay.active) && !state.hidden && state.eventPhase !== "santa" && state.eventPhase !== "caught" && (state.codePaperTaken || state.vaultCodeFound)) {
          openPaper("codepaper");
        }
      }
    });
    if (ui.slots) {
      ui.slots.forEach((btn, i) => {
        if (!btn) return;
        btn.addEventListener("mousedown", (e) => { e.stopPropagation(); });
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          audio.unlock();
          selectInventorySlot(i);
        });
      });
    }
    if (ui.infoBtn) {
      ui.infoBtn.addEventListener("mousedown", (e) => { e.stopPropagation(); });
      ui.infoBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleControlsPanel();
      });
    }
    if (ui.controlsPanel) {
      ui.controlsPanel.addEventListener("mousedown", (e) => { e.stopPropagation(); });
    }
    if (ui.paperNoteBtn) {
      ui.paperNoteBtn.addEventListener("mousedown", (e) => { e.stopPropagation(); });
      ui.paperNoteBtn.addEventListener("click", (e) => { e.stopPropagation(); openPaper("note"); });
    }
    if (ui.paperCodeBtn) {
      ui.paperCodeBtn.addEventListener("mousedown", (e) => { e.stopPropagation(); });
      ui.paperCodeBtn.addEventListener("click", (e) => { e.stopPropagation(); openPaper("codepaper"); });
    }
    if (ui.paperCloseBtn) {
      ui.paperCloseBtn.addEventListener("mousedown", (e) => { e.stopPropagation(); });
      ui.paperCloseBtn.addEventListener("click", (e) => { e.stopPropagation(); closePaper(); });
    }
    if (ui.paperBackdrop) {
      ui.paperBackdrop.addEventListener("mousedown", (e) => { e.stopPropagation(); });
      ui.paperBackdrop.addEventListener("click", (e) => { e.stopPropagation(); closePaper(); });
    }
    if (ui.keypadModal) {
      ui.keypadModal.addEventListener("mousedown", (e) => { e.stopPropagation(); });
      const btns = document.querySelectorAll ? document.querySelectorAll(".r1-kp-btn[data-d]") : [];
      for (let i = 0; i < btns.length; i++) {
        const b = btns[i];
        b.addEventListener("click", (e) => { e.stopPropagation(); pressKeypadDigit(b.getAttribute("data-d")); });
      }
    }
    if (ui.kpClear) ui.kpClear.addEventListener("click", (e) => { e.stopPropagation(); state.keypadCode = ""; refreshKeypadUI(""); });
    if (ui.kpEnter) ui.kpEnter.addEventListener("click", (e) => { e.stopPropagation(); submitKeypad(); });
    if (ui.kpClose) ui.kpClose.addEventListener("click", (e) => { e.stopPropagation(); closeKeypad(); });
    if (ui.keypadBackdrop) ui.keypadBackdrop.addEventListener("click", (e) => { e.stopPropagation(); closeKeypad(); });
    window.addEventListener("keyup", (e) => {
      const code = e.code;
      if (code === "KeyW" || code === "ArrowUp") player.keys.w = false;
      if (code === "KeyS" || code === "ArrowDown") player.keys.s = false;
      if (code === "KeyA" || code === "ArrowLeft") player.keys.a = false;
      if (code === "KeyD" || code === "ArrowRight") player.keys.d = false;
    });
    window.addEventListener("blur", () => {
      if (!active) return;
      dragging = false;
      resetKeys();
    });

    ui.dayContinue.addEventListener("click", () => {
      skipDay();
      requestLockSafe();
    });
    ui.rcReplayRoom.addEventListener("click", () => {
      if (phase !== "complete") return;
      replayRoomNow();
    });
    ui.rcReplayOpening.addEventListener("click", () => {
      resetProgress();
      state.day = 1;
      state.scratches = initialScratches;
      if (hooks.onReturnHome) hooks.onReturnHome();
      else if (hooks.onReplayOpening) hooks.onReplayOpening();
    });
    if (ui.goTryAgain) {
      ui.goTryAgain.addEventListener("click", () => {
        if (phase !== "gameover") return;
        tryAgainFromDay1();
      });
    }
    if (ui.goStartOver) {
      ui.goStartOver.addEventListener("click", () => {
        if (phase !== "gameover") return;
        ui.gameOver.classList.add("hidden");
        resetProgress();
        state.day = 1;
        state.scratches = initialScratches;
        if (hooks.onReplayOpening) hooks.onReplayOpening();
        else beginDay(1);
      });
    }
  }

  function resetKeys() {
    player.keys.w = player.keys.a = player.keys.s = player.keys.d = false;
  }

  // ---------------------------------------------------------------------------
  // Player movement / collision / camera pose
  // ---------------------------------------------------------------------------
  function circleHits(x, z) {
    const r = 0.27;
    if (upstairs && state.mainDoorUnlocked && (state.inOutside || ((player.baseY || 0) >= 1.85 && x < -4.5 && z > -5.36))) {
      return upstairs.isOutsideBlocked(x, z);
    }
    if (state.doorAngle > 0.7) {
      // keep clear of the outward-swung plank door leaf at x = -0.554, z = -3.225..-4.333
      const cx = clamp(x, -0.64, -0.46), cz = clamp(z, -4.36, -3.20);
      if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < r * r) return true;
    }
    if (z > -3.12) {
      if (x < -3.32 || x > 3.32 || z > 2.94) return true;
      for (let i = 0; i < COLLIDERS.length; i++) {
        const c = COLLIDERS[i];
        const cx = clamp(x, c.x0, c.x1);
        const cz = clamp(z, c.z0, c.z1);
        const dx = x - cx, dz = z - cz;
        if (dx * dx + dz * dz < r * r) return true;
      }
      return false;
    }
    // Doorway threshold (z = -3.86..-3.12): pass only when door is unlocked and open
    if (!state.doorUnlocked || state.doorAngle < 0.95) return true;
    if (z > -3.86) {
      if (x < -0.34 || x > 0.34) return true;
      return false;
    }
    // Inside Room 2 Hall (x = -5..+5, z = -15.44..-3.68) and Upstairs (y >= 1.85, x < -4.98)
    const baseY = player.baseY || 0;
    if (upstairs && baseY > 1.85 && x < -4.98) {
      if (x >= -5.24) {
        if (!state.door3Open || state.door3Angle < 0.7 || z < -15.04 || z > -14.20) return true;
        return false;
      }
      return upstairs.isBlocked(x, z, baseY);
    }
    const inDoor3Gap = state.door3Open && baseY > 1.85 && z >= -15.05 && z <= -14.19;
    if (x < (inDoor3Gap ? -5.08 : -4.70) || x > 4.70 || z < -15.14) return true;
    const hitList = (boxes) => {
      for (let i = 0; i < boxes.length; i++) {
        const c = boxes[i];
        const cx = clamp(x, c.x0, c.x1), cz = clamp(z, c.z0, c.z1);
        if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < r * r) return true;
      }
      return false;
    };
    if (baseY > 1.85) {
      // On elevated Balcony / top of stairs: solid railings & chimney shaft aligned seamlessly with stair rails
      const balCols = [
        { x0: -5.00, x1: 2.08, z0: -13.84, z1: -13.64 },
        { x0: 1.98, x1: 2.12, z0: -13.64, z1: -10.24 },
        { x0: 3.94, x1: 4.10, z0: -15.44, z1: -10.24 },
        { x0: 2.65, x1: 4.06, z0: -15.44, z1: -14.70 },
        { x0: 4.48, x1: 5.02, z0: -9.78, z1: -7.62 }
      ];
      if (hitList(balCols)) return true;
      if (z > -10.16) return true;
      return false;
    }
    const r2Cols = [
      { x0: -1.10, x1: 1.10, z0: -11.00, z1: -6.60 },   // center worktable
      { x0: 4.02, x1: 5.02, z0: -10.08, z1: -7.32 },    // fireplace hearth & surround
      { x0: -4.93, x1: -4.75, z0: -13.83, z1: -13.65 }, // balcony post 1
      { x0: -1.69, x1: -1.51, z0: -13.83, z1: -13.65 }, // balcony post 2
      { x0: 1.90, x1: 2.04, z0: -13.83, z1: -13.65 },   // balcony post 3
      { x0: 3.94, x1: 4.06, z0: -13.83, z1: -13.65 },   // balcony post 4
      { x0: 3.94, x1: 4.06, z0: -15.44, z1: -15.26 },   // balcony back post
      { x0: 1.98, x1: 2.12, z0: -13.64, z1: -10.24 },   // left stair stringer & rail
      { x0: 3.94, x1: 4.10, z0: -13.64, z1: -10.24 },   // right stair stringer & rail
      { x0: 4.02, x1: 5.02, z0: -15.44, z1: -11.05 },   // cardboard boxes behind stair landing
      { x0: -3.86, x1: -2.58, z0: -15.44, z1: -15.04 }  // wall shelf under balcony
    ];
    if (hitList(r2Cols)) return true;
    // Circular train track + toy train solid collider
    const tdx = x - 3.15, tdz = z + 5.45;
    if (tdx * tdx + tdz * tdz < (1.28 + r) * (1.28 + r)) return true;
    // Block walking under low front stair steps when entering from beneath the balcony
    if (baseY < 0.15 && x > 2.15 && x < 3.95 && z > -12.45 && z < -11.10) {
      return true;
    }
    return false;
  }
  function updateGroundElevation() {
    if (upstairs && state.mainDoorUnlocked && (state.inOutside || ((player.baseY || 0) >= 1.85 && player.x < -4.5 && player.z > -5.36))) {
      player.baseY = upstairs.getOutsideFloorY(player.x, player.z);
      return;
    }
    if (player.z > -3.70) { player.baseY = 0; return; }
    if (player.x >= 2.12 && player.x <= 3.96 && player.z >= -13.68 && player.z <= -10.16) {
      const sh = clamp((-10.20 - player.z) / 3.44, 0, 1) * 2.60;
      if ((player.baseY || 0) > 0.15 || player.z >= -10.95) {
        player.baseY = sh;
        return;
      }
    }
    if ((player.baseY || 0) >= 1.85 && player.x <= 4.00 && (player.z <= -13.64 || player.x < -4.96)) {
      player.baseY = 2.60;
      return;
    }
    player.baseY = 0;
  }
  function movePlayer(dx, dz) {
    const nx = player.x + dx;
    if (!circleHits(nx, player.z)) player.x = nx;
    const nz = player.z + dz;
    if (!circleHits(player.x, nz)) player.z = nz;
    updateGroundElevation();
  }

  function updatePlayer(dt) {
    if (phase !== "play") {
      player.isWalking = false;
      return;
    }
    state.wakeT += dt;
    if (state.sleighRiding) {
      player.isWalking = false;
      player.moveBlend = damp(player.moveBlend, 0, 10, dt);
      if (state.hintText && nowSec > state.hintUntil) {
        state.hintText = "";
        if (hooks.setHint) hooks.setHint("");
      }
      return;
    }

    let moving = false;
    const can = canControlNow();
    if (can) {
      let mf = (player.keys.w ? 1 : 0) - (player.keys.s ? 1 : 0);
      let mr = (player.keys.d ? 1 : 0) - (player.keys.a ? 1 : 0);
      if (mf !== 0 || mr !== 0) {
        const len = Math.hypot(mf, mr);
        mf /= len; mr /= len;
        const speed = lerp(2.85, 1.65, state.crouchBlend || 0);
        const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
        const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
        const dx = (fx * mf + rx * mr) * speed * dt;
        const dz = (fz * mf + rz * mr) * speed * dt;
        const ox = player.x, oz = player.z;
        movePlayer(dx, dz);
        const movedDist = Math.hypot(player.x - ox, player.z - oz);
        if (movedDist > 0.0005) {
          moving = true;
          player.bob += dt * 8.6;
        }
      }
    }
    player.isWalking = moving;
    player.moveBlend = damp(player.moveBlend, moving ? 1 : 0, 11, dt);
    if (!moving) player.moveBlend = Math.min(player.moveBlend, 0.25);

    // fade transient hint
    if (state.hintText && nowSec > state.hintUntil) {
      state.hintText = "";
      if (hooks.setHint) hooks.setHint("");
    }
  }

  function smoothstep(t) { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); }

  function updateCameraPose(dt) {
    if (phase === "caught") return; // handled by the caught cinematic
    const wakeK = clamp(state.wakeT / 1.35, 0, 1);
    const wakeEase = 1 - Math.pow(1 - wakeK, 2);
    const hiddenTarget = state.hidden ? 1 : 0;
    state.hideBlend = damp(state.hideBlend, hiddenTarget, state.hidden ? 7.5 : 5.5, dt);
    const hb = smoothstep(state.hideBlend);
    const crouchTarget = (state.crouching && !state.hidden) ? 1 : 0;
    state.crouchBlend = damp(state.crouchBlend, crouchTarget, 10, dt);

    const bobY = Math.sin(player.bob) * 0.024 * player.moveBlend * lerp(1.0, 0.55, state.crouchBlend);
    let cx = player.x, cy = (player.baseY || 0) + EYE_H - 0.70 * state.crouchBlend + bobY + lerp(-0.55, 0, wakeEase), cz = player.z;
    let cyaw = player.yaw, cpitch = player.pitch + (1 - wakeEase) * 0.13, croll = 0;

    if (hb > 0.0001) {
      const breathe = Math.sin(nowSec * 1.9) * 0.003;
      cx = lerp(cx, activeHidePose.x, hb);
      cy = lerp(cy, activeHidePose.y + breathe, hb);
      cz = lerp(cz, activeHidePose.z, hb);
      cyaw = angleLerp(cyaw, activeHidePose.yaw, hb);
      cpitch = lerp(cpitch, activeHidePose.pitch, hb);
      croll = Math.sin(nowSec * 11.0) * 0.008 * hb;
    }
    if (state.sleighRiding) {
      cx = state.sleighSeatX;
      cy = state.sleighSeatY;
      cz = state.sleighSeatZ;
    }
    camera.position.set(cx, cy, cz);
    camera.rotation.set(cpitch, cyaw, croll, "YXZ");
    camera.updateMatrixWorld(true);
  }


  // ---------------------------------------------------------------------------
  // Dynamic extras: wall tally scratches, toy debris, dropped key
  // ---------------------------------------------------------------------------
  let nowSec = 0;
  let scratchMesh = null, scratchMat = null, scratchBucket = null;
  let debrisGroup = null, keyGroup = null, keyInner = null, keyHeldObj = null;
  let tvWorldPos = new T.Vector3(TV_POS.x, TV_POS.y + 0.34, TV_POS.z);
  const LANTERN_AIM = new T.Vector3(LANTERN_WALL.x - 0.22, LANTERN_WALL.y + 0.32, LANTERN_WALL.z);
  const DRAWER_AIM = new T.Vector3(TABLE.cx, 0.76, 2.56);
  const DOOR_AIM = new T.Vector3(0.44, 1.03, -3.10);
  const HIDE_AIM = new T.Vector3(-2.05, 0.78, -0.15);
  const TOY_AIM = new T.Vector3(TOY_POS.x, TOY_POS.y + 0.30, TOY_POS.z + 0.04);
  const LANTERN_LABEL = new T.Vector3(LANTERN_WALL.x - 0.14, LANTERN_WALL.y + 0.62, LANTERN_WALL.z);
  const DRAWER_LABEL = new T.Vector3(TABLE.cx, 0.96, 2.55);
  const DOOR_LABEL = new T.Vector3(DOOR_AIM.x, 1.28, DOOR_AIM.z);
  const DOOR3_LABEL = new T.Vector3(-4.92, 3.84, -14.62);
  const FIRE_LABEL = new T.Vector3(4.36, 0.92, -8.70);
  const HIDE_LABEL = new T.Vector3(HIDE_AIM.x, 1.02, HIDE_AIM.z);
  const TOY_LABEL = new T.Vector3(TOY_POS.x, TOY_POS.y + 0.60, TOY_POS.z);
  const keyAnchor = new T.Vector3();
  const keyLabelPos = new T.Vector3();
  const _labelProj = new T.Vector3();
  const keyDrop = { from: new T.Vector3(), to: new T.Vector3(), t: 0, dur: 0.72 };
  const _fwd = new T.Vector3(), _tmp = new T.Vector3(), _tmp2 = new T.Vector3(), _camPos = new T.Vector3();
  const FLOOR_Y = 0.062;

  function rebuildScratches() {
    if (!scratchMat) {
      scratchMat = new T.MeshLambertMaterial({
        vertexColors: true,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      });
    }
    if (scratchMesh) {
      scene.remove(scratchMesh);
      scratchMesh.geometry.dispose();
      scratchMesh = null;
    }
    const b = newBucket();
    // Left wall local u = -world z (valid inside room: -3.3..3.3, clear of corner post at 3.015).
    const colU = [1.65, 1.94, 2.23, 2.52, 2.81];
    const vert = [-0.076, -0.025, 0.025, 0.076];

    function addTallyRows(count, rows, dark, chip, chip2, seedOff) {
      let remaining = count;
      let g = 0;
      const maxGroups = colU.length * rows.length;
      while (remaining > 0 && g < maxGroups) {
        const col = g % colU.length;
        const row = Math.floor(g / colU.length);
        const u0 = colU[col], v0 = rows[row];
        const n = Math.min(5, remaining);
        const vertCount = Math.min(4, n);
        for (let i = 0; i < vertCount; i++) {
          const tilt = (i - 1.5) * 0.035 + (((g + seedOff) * 7 + i * 3) % 5 - 2) * 0.012;
          const du = vert[i] + ((g + i) % 3 - 1) * 0.005;
          wbox(b, WALL.left, dark, 0.015, 0.205 + (i === 1 ? 0.012 : 0), 0.008, u0 + du, v0 + (i % 2 ? 0.004 : -0.004), 0.013, 0, 0, tilt);
          wbox(b, WALL.left, chip, 0.007, 0.198, 0.005, u0 + du + 0.011, v0, 0.009, 0, 0, tilt);
        }
        if (n >= 5) {
          wbox(b, WALL.left, dark, 0.245, 0.018, 0.008, u0, v0 + 0.004, 0.016, 0, 0, 0.69);
          wbox(b, WALL.left, chip2, 0.24, 0.007, 0.005, u0, v0 - 0.004, 0.011, 0, 0, 0.69);
        }
        remaining -= n;
        g++;
      }
    }

    // Old weathered markings on the top row
    addTallyRows(initialScratches, [2.16], 0x2b201b, 0x8b7b6a, 0x9c8d7b, 0);
    // Player's current Day markings (starts at 1 on Day 1) below the old markings
    addTallyRows(state.day, [1.78, 1.47, 1.16], 0x160d0a, 0xb2a28e, 0xc2b29e, 13);

    scratchBucket = b;
    if (b.pos.length > 0) {
      scratchMesh = bucketMesh(b, scratchMat);
      scene.add(scratchMesh);
    }
  }

  function buildToyDebris() {
    debrisGroup = new T.Group();
    debrisGroup.visible = false;
    const rng = makeRng(4242);
    const reds = [0x8f201d, 0x7c1c19, 0x9a2a23];
    const whites = [0xe4dccf, 0xd4cabb, 0xeee7db];
    const browns = [0x4d3325, 0x3e2a1f, 0x5b4130];
    function chunk(geo, color, rx, rz, x, z, y, rotY, clothKey) {
      const m = new T.Mesh(geo, clothKey ? matCloth(clothKey, color) : matL(color));
      m.position.set(x, y, z);
      m.rotation.set(rx, rotY, rz);
      debrisGroup.add(m);
      return m;
    }
    // torn pieces of the suit and trim
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rng() * 0.5;
      const rad = 0.07 + rng() * 0.38;
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad * 0.85;
      const w = 0.05 + rng() * 0.09, h = 0.022 + rng() * 0.04, d = 0.04 + rng() * 0.065;
      const isWhite = i % 4 === 0 ? true : (i % 5 === 0 ? false : rng() < 0.26);
      let col = isWhite ? 0xf2ece5 : 0xeae4de;
      let clothKey = isWhite ? "santa_fur" : "santa_red";
      if (i === 3) { col = 0xc9983c; clothKey = null; } // belt buckle scrap
      if (i === 7) { col = 0xdcae8c; clothKey = null; } // cracked head / hand fragment
      if (i === 11) { col = 0x2c2320; clothKey = null; } // boot scrap
      chunk(new T.BoxGeometry(w, h, d), col, (rng() - 0.5) * 1.2, (rng() - 0.5) * 1.0, x, z, FLOOR_Y + h * 0.5 + (rng() < 0.3 ? 0.008 : 0), rng() * 3.1, clothKey);
    }
    // broken hat cone + its white pom / brim pieces
    const coneA = chunk(new T.ConeGeometry(0.058, 0.14, 6), 0xeee8e2, 1.22, 0.3, 0.27, 0.24, FLOOR_Y + 0.045, 0.7, "santa_red");
    coneA.scale.set(1, 0.8, 1);
    chunk(new T.ConeGeometry(0.048, 0.10, 5), 0xd6ceca, 1.3, -0.5, -0.24, -0.26, FLOOR_Y + 0.034, 1.9, "santa_red");
    // big cracked face / hat trim chunk
    const ball = new T.SphereGeometry(0.07, 6, 4, 0, Math.PI * 1.4, 0, Math.PI * 0.65);
    chunk(ball, 0xf2ece5, 0.4, 0.2, -0.12, 0.2, FLOOR_Y + 0.025, 0.6, "santa_fur");
    for (let i = 0; i < 9; i++) {
      const a = rng() * Math.PI * 2;
      const rad = 0.06 + rng() * 0.42;
      const s = 0.022 + rng() * 0.028;
      const fl = chunk(new T.IcosahedronGeometry(s, 0), whites[i % whites.length], rng(), rng(), Math.cos(a) * rad, Math.sin(a) * rad, FLOOR_Y + s * 0.75, rng() * 3);
      fl.scale.set(1, 0.8, 1);
    }
    // a few darker crumbs
    for (let i = 0; i < 6; i++) {
      const a = rng() * Math.PI * 2, rad = 0.12 + rng() * 0.36;
      chunk(new T.BoxGeometry(0.03 + rng() * 0.03, 0.018, 0.025 + rng() * 0.03), browns[i % 3], rng(), rng(), Math.cos(a) * rad, Math.sin(a) * rad, FLOOR_Y + 0.015, rng() * 3);
    }
    scene.add(debrisGroup);
  }

  function buildKeyGeometryGroup() {
    const kg = new T.Group();
    const metal = GiftRoomTextures.createMetalMaterial({ color: 0xe6d4b8, roughness: 0.34, metalness: 0.78, emissive: 0x3a2c15, emissiveIntensity: 0.55, renderer });
    const dark = matS(0x6c5c45, 0.45, 0.7);
    const shaft = new T.Mesh(new T.CylinderGeometry(0.0105, 0.0125, 0.175, 7), metal);
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = 0.018;
    kg.add(shaft);
    const bow = new T.Mesh(new T.TorusGeometry(0.038, 0.011, 6, 10), metal);
    bow.rotation.x = Math.PI / 2;
    bow.position.x = -0.105;
    kg.add(bow);
    const bowPin = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.028, 6), dark);
    bowPin.position.set(-0.076, 0, 0);
    kg.add(bowPin);
    const collar = new T.Mesh(new T.CylinderGeometry(0.019, 0.019, 0.022, 8), dark);
    collar.rotation.z = Math.PI / 2;
    collar.position.x = -0.045;
    kg.add(collar);
    const t1 = new T.Mesh(new T.BoxGeometry(0.028, 0.016, 0.05), metal);
    t1.position.set(0.088, 0, 0.033);
    kg.add(t1);
    const t2 = new T.Mesh(new T.BoxGeometry(0.022, 0.016, 0.034), dark);
    t2.position.set(0.058, 0, 0.026);
    kg.add(t2);
    const t3 = new T.Mesh(new T.BoxGeometry(0.016, 0.016, 0.026), metal);
    t3.position.set(0.108, 0, 0.022);
    kg.add(t3);
    return kg;
  }

  function buildKey() {
    keyGroup = new T.Group();
    keyInner = buildKeyGeometryGroup();
    keyGroup.add(keyInner);
    keyGroup.visible = false;
    // faint additive sheen so the key reads on the dark floor
    const glowMat = new T.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.11, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    const glow = new T.Mesh(new T.PlaneGeometry(0.34, 0.24), glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = -0.026;
    keyGroup.add(glow);
    const keyHit = new T.Mesh(new T.BoxGeometry(0.26, 0.12, 0.18), hitMat);
    keyHit.position.set(0, 0.02, 0);
    keyHit.userData.interactType = "key";
    hitTargets.key = keyHit;
    keyGroup.add(keyHit);
    scene.add(keyGroup);

    keyHeldObj = buildKeyGeometryGroup();
    keyHeldObj.scale.setScalar(0.85);
    keyHeldObj.rotation.set(0.15, 0.55, 0.2);
    keyHeldObj.visible = false;
    camera.add(keyHeldObj);
  }

  function ensureBuiltExtras() {
    if (sceneBuiltExtras) return;
    sceneBuiltExtras = true;
    rebuildScratches();
    buildToyDebris();
    buildKey();
  }

  // ---------------------------------------------------------------------------
  // Aiming / interaction target resolution
  // ---------------------------------------------------------------------------
  const hitMat = new T.MeshBasicMaterial({ visible: false });
  const hitTargets = {};
  let rayOccluders = [];
  const raycaster = new T.Raycaster();
  const rayCenter = new T.Vector2(0, 0);
  const _lighterWorld = new T.Vector3();
  const _batteryWorld = new T.Vector3();
  const _woodLogWorld = new T.Vector3();
  const _gunHandleWorld = new T.Vector3();
  const _potionWorld = new T.Vector3();
  const _noteWorld = new T.Vector3();
  const _codePaperWorld = new T.Vector3();
  const _upstairsLabel = new T.Vector3();
  const _trainLabel = new T.Vector3(3.15, 0.56, -5.45);
  const upHeldModels = {};
  const upKeyDropped = { bedroomkey: false, giftstorekey: false, vaultkey: false, cagekey: false };
  const upFloorObjs = { carrot: null, gunbarrel: null, antidote: null, gun: null };
  const upFloorMeshes = [];

  function getFloorDropY(x, z) {
    if (upstairs && upstairs.isInUpstairsArea(x, z, player.baseY || 0)) return 2.60;
    if ((player.baseY || 0) >= 1.85 && z <= -13.64) return 2.60;
    if (z <= -3.70) return 0.008;
    return FLOOR_Y;
  }

  function computeDropLanding(margin) {
    const tx = player.x + _fwd.x * 0.72;
    const tz = player.z + _fwd.z * 0.72;
    if (tz > -3.70 && !(upstairs && upstairs.isInUpstairsArea(tx, tz, player.baseY || 0))) {
      const spot = pushOutOfColliders(clamp(tx, -3.15, 3.15), clamp(tz, -2.92, 2.86), margin || 0.15);
      return { x: spot[0], y: getFloorDropY(spot[0], spot[1]), z: spot[1] };
    }
    if (!circleHits(tx, tz)) {
      return { x: tx, y: getFloorDropY(tx, tz), z: tz };
    }
    return { x: player.x, y: getFloorDropY(player.x, player.z), z: player.z };
  }

  function createUpFloorDrop(type, visObj) {
    if (!visObj || upFloorObjs[type]) return upFloorObjs[type];
    const g = new T.Group();
    g.add(visObj);
    const hb = new T.Mesh(new T.BoxGeometry(0.34, 0.24, 0.34), hitMat);
    hb.position.set(0, 0.08, 0);
    hb.userData.interactType = "up_floor_" + type;
    g.add(hb);
    g.visible = false;
    scene.add(g);
    upFloorObjs[type] = g;
    upFloorMeshes.push(hb);
    return g;
  }

  function initUpstairsHeldModels() {
    if (!camera || !upstairs) return;
    const keyTypes = ["bedroomkey", "giftstorekey", "vaultkey", "cagekey"];
    for (let i = 0; i < keyTypes.length; i++) {
      const kt = keyTypes[i];
      if (!upHeldModels[kt]) {
        const km = buildKeyGeometryGroup();
        km.scale.setScalar(0.85);
        km.rotation.set(0.15, 0.55, 0.2);
        km.visible = false;
        camera.add(km);
        upHeldModels[kt] = km;
      }
    }
    if (!upHeldModels.carrot) {
      const cm = upstairs.createCarrotModel();
      if (cm) {
        cm.scale.setScalar(0.62);
        cm.rotation.set(0.32, 0.45, -0.25);
        cm.visible = false;
        camera.add(cm);
        upHeldModels.carrot = cm;
      }
    }
    if (!upHeldModels.gunbarrel) {
      const bm = upstairs.createBarrelModel();
      if (bm) {
        bm.scale.setScalar(0.62);
        bm.rotation.set(-0.08, Math.PI * 0.5, 0.04);
        bm.visible = false;
        camera.add(bm);
        upHeldModels.gunbarrel = bm;
      }
    }
    if (!upHeldModels.antidote) {
      const pm = upstairs.createPotionModel();
      if (pm) {
        pm.scale.setScalar(0.55);
        pm.rotation.set(0.14, -0.4, 0.05);
        pm.visible = false;
        camera.add(pm);
        upHeldModels.antidote = pm;
      }
    }
    if (!upHeldModels.gun && gunHandleGroup && upstairs.ready) {
      const gm = buildCombinedShotgunModel();
      if (gm) {
        gm.scale.setScalar(0.55);
        gm.rotation.set(-0.10, Math.PI * 0.5 - 0.12, 0.03);
        gm.visible = false;
        camera.add(gm);
        upHeldModels.gun = gm;
      }
    }
  }

  function buildCombinedShotgunModel() {
    const g = new T.Group();
    if (gunHandleGroup) {
      const h = gunHandleGroup.clone();
      h.position.set(0, 0, 0); h.rotation.set(0, 0, 0); h.visible = true;
      h.traverse((m) => { m.visible = true; if (m.userData) delete m.userData.interactType; });
      g.add(h);
    }
    if (upstairs) {
      const b = upstairs.createBarrelModel();
      if (b) {
        b.position.set(0.36, 0.068, 0);
        b.rotation.set(0, Math.PI, 0);
        g.add(b);
      }
    }
    return g;
  }

  function craftGun() {
    if (state.gunCrafted || hasUpstairsSlotItem("gun")) {
      flashHint("Shotgun already crafted.", 2.0);
      return false;
    }
    const hi = slotOfItem("gunhandle");
    const bi = slotOfItem("gunbarrel");
    if (hi === -1 || bi === -1) {
      say("Me", "speaker-me", "I need both the gun handle and the barrel to put this together.", 3.0);
      return false;
    }
    const targetIdx = Math.min(hi, bi);
    state.invSlots[hi] = null;
    state.invSlots[bi] = null;
    state.invSlots[targetIdx] = "gun";
    state.selectedSlot = targetIdx;
    state.inventory.gunhandle = false;
    state.gunCrafted = true;
    if (!state.santaDowned) startUpstairsSantaClimb();
    initUpstairsHeldModels();
    syncHeldState();
    triggerHandReach();
    audio.shotgunReload();
    saveProgressFromState();
    refreshInventoryUI(true);
    refreshObjective();
    say("Me", "speaker-me", "Put it together. Now I just need a clear shot.", 3.2);
    return true;
  }

  function raycastSantaHit() {
    if (!santa.group || !santa.group.visible) return null;
    refreshCamVectors();
    raycaster.setFromCamera(rayCenter, camera);
    raycaster.near = 0.08;
    raycaster.far = 26.0;
    const sHits = raycaster.intersectObject(santa.group, true);
    if (!sHits.length) return null;
    const firstSanta = sHits[0];
    const blockers = rayOccluders.slice();
    if (upstairs && upstairs.doorMeshes) {
      for (let i = 0; i < upstairs.doorMeshes.length; i++) blockers.push(upstairs.doorMeshes[i]);
    }
    const bHits = raycaster.intersectObjects(blockers, false);
    if (bHits.length && bHits[0].distance < firstSanta.distance - 0.18) return null;
    return firstSanta;
  }

  const muzzleFx = { light: null, flashGroup: null, flashSprite: null, sparks: [] };
  const _muzzleOrigin = new T.Vector3();
  const _sparkTarget = new T.Vector3();

  function makeMuzzleGlowTex() {
    const cv = document.createElement("canvas");
    cv.width = 96; cv.height = 96;
    const ctx = cv.getContext("2d");
    const g = ctx.createRadialGradient(48, 48, 2, 48, 48, 48);
    g.addColorStop(0.0, "rgba(255, 252, 224, 1.0)");
    g.addColorStop(0.28, "rgba(255, 198, 92, 0.82)");
    g.addColorStop(0.62, "rgba(255, 118, 32, 0.30)");
    g.addColorStop(1.0, "rgba(255, 80, 12, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  function initMuzzleFx() {
    if (muzzleFx.light || !camera || !scene) return;
    muzzleFx.light = new T.PointLight(0xffb454, 0, 9.5, 1.75);
    muzzleFx.light.position.set(0.16, -0.06, -0.62);
    camera.add(muzzleFx.light);

    const fg = new T.Group();
    fg.visible = false;
    const spMat = new T.SpriteMaterial({
      map: makeMuzzleGlowTex(), color: 0xffd27a, transparent: true, opacity: 0.95,
      blending: T.AdditiveBlending, depthWrite: false
    });
    const sp = new T.Sprite(spMat);
    sp.scale.setScalar(0.46);
    fg.add(sp);
    const starGeo = new T.PlaneGeometry(0.28, 0.09);
    const starMat = new T.MeshBasicMaterial({
      color: 0xffe08a, transparent: true, opacity: 0.92,
      side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false
    });
    for (let i = 0; i < 3; i++) {
      const p = new T.Mesh(starGeo, starMat);
      p.rotation.z = (i * Math.PI) / 3;
      fg.add(p);
    }
    camera.add(fg);
    muzzleFx.flashGroup = fg;
    muzzleFx.flashSprite = sp;

    const sparkGeo = new T.BoxGeometry(0.014, 0.014, 0.11);
    for (let i = 0; i < 16; i++) {
      const sm = new T.Mesh(sparkGeo, new T.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xffd86b : 0xff8b28,
        transparent: true, opacity: 0,
        blending: T.AdditiveBlending, depthWrite: false
      }));
      sm.visible = false;
      scene.add(sm);
      muzzleFx.sparks.push({ mesh: sm, vel: new T.Vector3(), life: 0, maxLife: 0.22 });
    }
  }

  function spawnShotgunMuzzleFx(hitPoint) {
    initMuzzleFx();
    state.muzzleFlashT = 0.12;
    if (upHeldModels.gun) {
      upHeldModels.gun.updateWorldMatrix(true, false);
      _muzzleOrigin.set(0.18, -0.08, -0.70);
      camera.localToWorld(_muzzleOrigin);
    } else {
      camera.localToWorld(_muzzleOrigin.set(0.16, -0.10, -0.66));
    }
    if (muzzleFx.flashGroup) {
      _gripLocal.copy(_muzzleOrigin);
      camera.worldToLocal(_gripLocal);
      muzzleFx.flashGroup.position.copy(_gripLocal);
      muzzleFx.flashGroup.rotation.z = Math.random() * Math.PI * 2;
      muzzleFx.flashGroup.visible = true;
    }
    let idx = 0;
    for (; idx < 11 && idx < muzzleFx.sparks.length; idx++) {
      const s = muzzleFx.sparks[idx];
      s.mesh.position.copy(_muzzleOrigin);
      const speed = 5.2 + Math.random() * 4.5;
      s.vel.set(
        _fwd.x * speed + (Math.random() - 0.5) * 2.4,
        _fwd.y * speed + (Math.random() - 0.35) * 2.0,
        _fwd.z * speed + (Math.random() - 0.5) * 2.4
      );
      s.maxLife = 0.16 + Math.random() * 0.14;
      s.life = s.maxLife;
      s.mesh.visible = true;
      s.mesh.material.opacity = 1.0;
    }
    if (hitPoint) {
      for (let k = 0; k < 5 && idx < muzzleFx.sparks.length; k++, idx++) {
        const s = muzzleFx.sparks[idx];
        s.mesh.position.copy(hitPoint);
        s.vel.set(
          -_fwd.x * (1.8 + Math.random() * 2.2) + (Math.random() - 0.5) * 3.0,
          0.6 + Math.random() * 2.4,
          -_fwd.z * (1.8 + Math.random() * 2.2) + (Math.random() - 0.5) * 3.0
        );
        s.maxLife = 0.18 + Math.random() * 0.14;
        s.life = s.maxLife;
        s.mesh.visible = true;
        s.mesh.material.opacity = 1.0;
      }
    }
  }

  function updateMuzzleFx(dt) {
    if (state.muzzleFlashT > 0) {
      state.muzzleFlashT = Math.max(0, state.muzzleFlashT - dt);
      const frac = state.muzzleFlashT / 0.12;
      if (muzzleFx.light) muzzleFx.light.intensity = 7.5 * frac * frac;
      if (muzzleFx.flashGroup) {
        muzzleFx.flashGroup.visible = state.muzzleFlashT > 0;
        const sc = 0.55 + 0.75 * frac;
        muzzleFx.flashGroup.scale.setScalar(sc);
      }
    } else {
      if (muzzleFx.light) muzzleFx.light.intensity = 0;
      if (muzzleFx.flashGroup) muzzleFx.flashGroup.visible = false;
    }
    for (let i = 0; i < muzzleFx.sparks.length; i++) {
      const s = muzzleFx.sparks[i];
      if (s.life <= 0) continue;
      s.life = Math.max(0, s.life - dt);
      if (s.life <= 0) { s.mesh.visible = false; continue; }
      s.vel.y -= 6.8 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      _sparkTarget.copy(s.mesh.position).add(s.vel);
      s.mesh.lookAt(_sparkTarget);
      const k = s.life / s.maxLife;
      s.mesh.material.opacity = k;
      s.mesh.scale.set(1, 1, 0.45 + 0.75 * k);
    }
  }

  function fireShotgun() {
    if (phase !== "play" || state.hidden || heldInvType() !== "gun") return false;
    if (state.shells <= 0) {
      audio.lockedDoor();
      say("Me", "speaker-me", "Click... I'm out of shells.", 2.4);
      return false;
    }
    state.shells -= 1;
    state.gunRecoilT = 0.22;
    player.pitch = clamp(player.pitch + 0.032, -1.2, 1.2);
    triggerHandReach();
    audio.shotgunHit();
    if (state.shells > 0) audio.shotgunReload(0.45);
    const sHit = raycastSantaHit();
    let sparkHitPt = sHit ? sHit.point : null;
    if (!sparkHitPt) {
      const blockers = rayOccluders.slice();
      if (upstairs && upstairs.doorMeshes) {
        for (let i = 0; i < upstairs.doorMeshes.length; i++) blockers.push(upstairs.doorMeshes[i]);
      }
      raycaster.setFromCamera(rayCenter, camera);
      raycaster.near = 0.1; raycaster.far = 18.0;
      const wHits = raycaster.intersectObjects(blockers, false);
      if (wHits.length) sparkHitPt = wHits[0].point;
    }
    spawnShotgunMuzzleFx(sparkHitPt);
    if (sHit && !state.santaDowned) {
      state.santaDowned = true;
      state.santaDownedY = (santa.group ? santa.group.position.y : 2.60) + 0.16;
      state.upSantaPhase = "downed";
      state.r2SantaPhase = "idle";
      if (upstairs && upstairs.pickupObjs.cagekey && santa.group) {
        upstairs.pickupObjs.cagekey.position.set(santa.group.position.x, santa.group.position.y + 0.16, santa.group.position.z);
        upstairs.pickupObjs.cagekey.rotation.set(0, Math.random() * Math.PI * 2, 0);
        upstairs.pickupObjs.cagekey.visible = true;
        upstairs.pickupObjs.cagekey.updateMatrixWorld(true);
      }
      saveProgressFromState();
      refreshObjective();
      say("Me", "speaker-me", "He's down! Now grab the cage key from his belt.", 3.6);
    } else if (state.shells === 0 && !state.santaDowned) {
      state.missedAllShots = true;
      say("Me", "speaker-me", "No... I missed every shot!", 3.2);
    }
    saveProgressFromState();
    refreshInventoryUI(true);
    updateHudUI();
    return true;
  }

  function hasUpstairsSlotItem(type) {
    return state.invSlots.indexOf(type) !== -1;
  }

  function revealVaultCarvedCode() {
    if (state.vaultCodeFound) return;
    state.vaultCodeFound = true;
    saveProgressFromState();
    refreshInventoryUI(true);
    say("Me", "speaker-me", state.codePaperTaken
      ? "Carved inside the vault: 7 9. Full code is 2 5 7 9."
      : "Carved inside: 7 9. Saved to my notes.", 4.2);
  }

  function refreshCamVectors() {
    camera.updateMatrixWorld(true);
    _camPos.copy(camera.position);
    _fwd.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  }

  function findInteract() {
    if (!built || phase !== "play" || state.sleighRiding) return null;
    if (state.eventPhase !== "idle" && state.eventPhase !== "warning") return null;
    if (state.hidden) return { type: "unhide", label: "Leave", labelPos: null, canGrab: false };
    refreshCamVectors();
    if (drawerGroup) drawerGroup.updateMatrixWorld(true);
    if (lighterGroup) lighterGroup.updateMatrixWorld(true);
    if (keyGroup) keyGroup.updateMatrixWorld(true);

    const list = [];
    if (!state.lanternPicked && !state.lanternDiedInHall && hitTargets.lantern) list.push(hitTargets.lantern);
    if (!state.drawerOpened && !state.drawerOpening && hitTargets.drawer) list.push(hitTargets.drawer);
    if ((state.drawerOpened || lighterGroup.parent !== drawerGroup) && !state.lighterTaken && !matchboxDrop.active && hitTargets.lighter) list.push(hitTargets.lighter);
    if (!state.inventory.santa && !state.santaThrown && hitTargets.toy) list.push(hitTargets.toy);
    if (state.keyDropped && state.keyLanded && !state.inventory.key && hitTargets.key) list.push(hitTargets.key);
    if (!state.batteryTaken && !batteryDrop.active && hitTargets.battery) list.push(hitTargets.battery);
    if (!state.woodlogTaken && !state.woodLogPlaced && !woodLogDrop.active && hitTargets.woodlog) list.push(hitTargets.woodlog);
    if (!state.fireLit && hitTargets.fireplace) list.push(hitTargets.fireplace);
    if (hitTargets.potion) list.push(hitTargets.potion);
    if (!state.noteTaken && hitTargets.note) list.push(hitTargets.note);
    if (!state.codePaperTaken && hitTargets.codepaper) list.push(hitTargets.codepaper);
    if (!state.trainRunning && hitTargets.train) list.push(hitTargets.train);
    if (!state.gunhandleTaken && !gunHandleDrop.active && hitTargets.gunhandle) {
      for (let i = 0; i < hitTargets.gunhandle.length; i++) list.push(hitTargets.gunhandle[i]);
    }
    if (hitTargets.bed) list.push(hitTargets.bed);
    if (hitTargets.door) list.push(hitTargets.door);
    if (hitTargets.door3) list.push(hitTargets.door3);
    for (let i = 0; i < upFloorMeshes.length; i++) {
      const fm = upFloorMeshes[i];
      if (fm.parent && fm.parent.visible) list.push(fm);
    }
    if (upstairs && ((player.baseY || 0) >= 1.85 || player.x < -3.6)) {
      for (let i = 0; i < upstairs.doorMeshes.length; i++) {
        const dm = upstairs.doorMeshes[i];
        const dk = dm.userData.doorKey;
        if (dk === "Bedroom_Vault_Door" && !upstairs.frameMoved) continue;
        if (dk === "GiftStore_Vault_Door" && !upstairs.giftBoxMoved) continue;
        list.push(dm);
      }
      for (let i = 0; i < upstairs.propMeshes.length; i++) {
        const pm = upstairs.propMeshes[i];
        const pt = pm.userData.interactType;
        if (pt === "up_bedroomkey" && (state.bedroomKeyTaken || (state.bedroomUnlocked && !upKeyDropped.bedroomkey) || (!upKeyDropped.bedroomkey && !upstairs.isKitchenKeyCabinetOpen()))) continue;
        if (pt === "up_giftstorekey" && (state.giftStoreKeyTaken || (state.giftStoreUnlocked && !upKeyDropped.giftstorekey))) continue;
        if (pt === "up_vaultkey" && (state.vaultKeyTaken || (state.vaultUnlocked && !upKeyDropped.vaultkey) || (!upKeyDropped.vaultkey && !upstairs.pillowMoved))) continue;
        if (pt === "up_cagekey" && (state.cageKeyTaken || (!upKeyDropped.cagekey && !state.santaDowned))) continue;
        if (pt === "up_carrot" && (state.carrotTaken || !upstairs.isDoorAngleOpen("Kitchen_Fridge_Door_Bot", 0.65))) continue;
        if (pt === "up_barrel" && (state.barrelTaken || !upstairs.isDoorAngleOpen("Bedroom_Vault_Door", 0.65))) continue;
        if (pt === "up_ammo" && (state.ammoTaken || !upstairs.isDoorAngleOpen("Bedroom_Vault_Door", 0.65))) continue;
        if (pt === "up_vault_code" && !upstairs.isDoorAngleOpen("Bedroom_Vault_Door", 0.65)) continue;
        if (pt === "up_potion" && (state.potionTaken || !upstairs.isDoorAngleOpen("GiftStore_Vault_Door", 0.65))) continue;
        list.push(pm);
      }
      if (state.inOutside && upstairs.sleighMeshes) {
        for (let i = 0; i < upstairs.sleighMeshes.length; i++) {
          list.push(upstairs.sleighMeshes[i]);
        }
      }
    }
    for (let i = 0; i < r2Cages.length; i++) {
      const c = r2Cages[i];
      if (!state.cagesUnlocked[i]) {
        if (c.doorHit) list.push(c.doorHit);
        for (let di = 0; di < c.doorMeshes.length; di++) list.push(c.doorMeshes[di]);
        for (let pi = 0; pi < c.padlockMeshes.length; pi++) {
          if (c.padlockMeshes[pi].visible) list.push(c.padlockMeshes[pi]);
        }
      } else if (!state.kidsCured[i] && c.kidHit) {
        list.push(c.kidHit);
      }
    }
    for (let i = 0; i < rayOccluders.length; i++) list.push(rayOccluders[i]);

    raycaster.setFromCamera(rayCenter, camera);
    raycaster.near = 0.04;
    raycaster.far = state.inOutside ? 3.4 : 2.6;
    const hits = raycaster.intersectObjects(list, false);
    if (!hits.length) return null;

    const first = hits[0];
    const type = first.object && first.object.userData ? first.object.userData.interactType : null;
    if (!type) return null;

    if (type === "lantern" && first.distance <= 2.45) {
      return { type: "lantern", label: "Lantern", labelPos: LANTERN_LABEL, canGrab: !!(state.lanternLitOnWall || heldInvType() === "lighter") };
    }
    if (type === "drawer" && first.distance <= 2.05) {
      return { type: "drawer", label: "Drawer", labelPos: DRAWER_LABEL, canGrab: true };
    }
    if (type === "lighter" && first.distance <= 2.05) {
      lighterGroup.getWorldPosition(_lighterWorld);
      _lighterWorld.y += 0.14;
      return { type: "lighter", label: "Matchbox", labelPos: _lighterWorld, canGrab: true };
    }
    if (type === "toy" && first.distance <= 2.15) {
      return { type: "toy", label: "Santa Toy", labelPos: TOY_LABEL, canGrab: true };
    }
    if (type === "key" && first.distance <= 2.25) {
      keyLabelPos.set(keyGroup.position.x, keyGroup.position.y + 0.24, keyGroup.position.z);
      return { type: "key", label: "Key", labelPos: keyLabelPos, canGrab: true };
    }
    if (type === "battery" && batteryObj && first.distance <= 2.40) {
      batteryObj.getWorldPosition(_batteryWorld);
      _batteryWorld.y += 0.20;
      return { type: "battery", label: "Battery", labelPos: _batteryWorld, canGrab: true };
    }
    if (type === "woodlog" && !state.woodLogPlaced && woodLogObj && first.distance <= 2.45) {
      woodLogObj.getWorldPosition(_woodLogWorld);
      _woodLogWorld.y += 0.14;
      return { type: "woodlog", label: "Wood Log", labelPos: _woodLogWorld, canGrab: true };
    }
    if (type === "fireplace" && !state.fireLit && first.distance <= 2.50) {
      FIRE_LABEL.set(4.36, 0.92, -8.70);
      return { type: "fireplace", label: "Fireplace", labelPos: FIRE_LABEL, canGrab: true };
    }
    if (type === "potion" && potionObj && first.distance <= 2.45) {
      potionObj.getWorldPosition(_potionWorld);
      _potionWorld.y += 0.34;
      return { type: "potion", label: "Potion Bottle", labelPos: _potionWorld, canGrab: true };
    }
    if (type === "note" && !state.noteTaken && noteObj && first.distance <= 2.50) {
      noteObj.getWorldPosition(_noteWorld);
      _noteWorld.y += 0.14;
      return { type: "note", label: "Letter", labelPos: _noteWorld, canGrab: true };
    }
    if (type === "codepaper" && !state.codePaperTaken && codePaperObj && first.distance <= 2.50) {
      codePaperObj.getWorldPosition(_codePaperWorld);
      _codePaperWorld.y += 0.18;
      return { type: "codepaper", label: "Code", labelPos: _codePaperWorld, canGrab: true };
    }
    if (type === "train" && !state.trainRunning && trainObj && first.distance <= 2.65) {
      return { type: "train", label: "Toy Train", labelPos: _trainLabel, canGrab: true };
    }
    if (type === "gunhandle" && !state.gunhandleTaken && gunHandleGroup && first.distance <= 2.45) {
      gunHandleGroup.getWorldPosition(_gunHandleWorld);
      _gunHandleWorld.y += 0.14;
      return { type: "gunhandle", label: "Gun Handle", labelPos: _gunHandleWorld, canGrab: true };
    }
    if (type === "bed" && first.distance <= 2.35) {
      HIDE_LABEL.set(first.point.x, Math.max(0.95, first.point.y + 0.22), first.point.z);
      return { type: "bed", label: "Bed", labelPos: HIDE_LABEL, canGrab: true };
    }
    if (type === "door" && first.distance <= 2.50) {
      DOOR_LABEL.set(first.point.x, clamp(first.point.y + 0.22, 0.90, 1.80), first.point.z);
      return { type: "door", label: "Door", labelPos: DOOR_LABEL, canGrab: true };
    }
    if (type === "door3" && first.distance <= 2.50) {
      DOOR3_LABEL.set(first.point.x, clamp(first.point.y + 0.22, 3.50, 4.40), first.point.z);
      return { type: "door3", label: "Door", labelPos: DOOR3_LABEL, canGrab: true };
    }
    if (type && type.startsWith("r2_cage_door_") && first.distance <= 2.65) {
      const idx = parseInt(type.slice(13), 10);
      if (!state.cagesUnlocked[idx]) {
        _upstairsLabel.set(first.point.x, Math.max(0.95, first.point.y + 0.16), first.point.z);
        return { type: "r2_cage_door", cageIdx: idx, label: "Cage " + (idx + 1) + " Lock", labelPos: _upstairsLabel, canGrab: true };
      }
    }
    if (type && type.startsWith("r2_cage_kid_") && first.distance <= 2.85) {
      const idx = parseInt(type.slice(12), 10);
      if (state.cagesUnlocked[idx] && !state.kidsCured[idx]) {
        _upstairsLabel.set(first.point.x, Math.max(0.95, first.point.y + 0.16), first.point.z);
        return { type: "r2_cage_kid", cageIdx: idx, label: "Give Antideer Potion", labelPos: _upstairsLabel, canGrab: true };
      }
    }
    if (upstairs && type && type.startsWith("up_") && first.distance <= (state.inOutside ? 3.4 : 2.85)) {
      _upstairsLabel.set(first.point.x, first.point.y + 0.18, first.point.z);
      if (type === "up_sleigh_deer") {
        if (state.sleighRiding) return null;
        if (state.deerFed) {
          return { type: "up_sleigh", label: "Escape", labelPos: _upstairsLabel, canGrab: true };
        }
        return hasUpstairsSlotItem("carrot")
          ? { type: "up_sleigh_deer", label: "Feed Reindeer (Carrot)", labelPos: _upstairsLabel, canGrab: true }
          : { type: "up_sleigh_deer", label: "Hungry Reindeer (Needs Carrot)", labelPos: _upstairsLabel, canGrab: false };
      }
      if (type === "up_sleigh") {
        if (state.sleighRiding) return null;
        return state.deerFed
          ? { type: "up_sleigh", label: "Escape", labelPos: _upstairsLabel, canGrab: true }
          : { type: "up_sleigh", label: "Feed Reindeer First", labelPos: _upstairsLabel, canGrab: false };
      }
      if (type === "up_hide") {
        const hid = first.object.userData.hideId;
        const sp = upstairs.HIDE_SPOTS[hid];
        return { type: "up_hide", hideId: hid, label: sp ? sp.label : "Hide", labelPos: _upstairsLabel, canGrab: true };
      }
      if (type === "up_frame") {
        return { type: "up_frame", label: upstairs.frameMoved ? "Hang Photo Frame" : "Move Photo Frame", labelPos: _upstairsLabel, canGrab: true };
      }
      if (type === "up_pillow") {
        return { type: "up_pillow", label: upstairs.pillowMoved ? "Lower Pillow" : "Lift Pillow", labelPos: _upstairsLabel, canGrab: true };
      }
      if (type === "up_giftbox") {
        return { type: "up_giftbox", label: upstairs.giftBoxMoved ? "Put Back Gift Box" : "Move Gift Box", labelPos: _upstairsLabel, canGrab: true };
      }
      if (type === "up_door") {
        const dKey = first.object.userData.doorKey;
        const d = upstairs.doors[dKey];
        if (!d) return null;
        if (dKey === "Bedroom_Vault_Door" && !upstairs.frameMoved) return null;
        if (dKey === "GiftStore_Vault_Door" && !upstairs.giftBoxMoved) return null;
        return { type: "up_door", doorKey: dKey, label: d.label, labelPos: _upstairsLabel, canGrab: true };
      }
      if (type === "up_bedroomkey") {
        if (state.bedroomKeyTaken || (state.bedroomUnlocked && !upKeyDropped.bedroomkey)) return null;
        if (!upKeyDropped.bedroomkey && !upstairs.isKitchenKeyCabinetOpen()) return null;
        return { type: "up_bedroomkey", label: "Bedroom Key", labelPos: _upstairsLabel, canGrab: true };
      }
      if (type === "up_giftstorekey") {
        if (state.giftStoreKeyTaken || (state.giftStoreUnlocked && !upKeyDropped.giftstorekey)) return null;
        return { type: "up_giftstorekey", label: "Gift Store Key", labelPos: _upstairsLabel, canGrab: true };
      }
      if (type === "up_vaultkey") {
        if (state.vaultKeyTaken || (state.vaultUnlocked && !upKeyDropped.vaultkey)) return null;
        if (!upKeyDropped.vaultkey && !upstairs.pillowMoved) return null;
        return { type: "up_vaultkey", label: "Vault Key", labelPos: _upstairsLabel, canGrab: true };
      }
      if (type === "up_cagekey") {
        if (state.cageKeyTaken) return null;
        if (!upKeyDropped.cagekey && !state.santaDowned) return null;
        return { type: "up_cagekey", label: "Cage Key", labelPos: _upstairsLabel, canGrab: true };
      }
      if (type === "up_carrot") {
        if (state.carrotTaken || !upstairs.isDoorAngleOpen("Kitchen_Fridge_Door_Bot", 0.65)) return null;
        return { type: "up_carrot", label: "Carrot", labelPos: _upstairsLabel, canGrab: true };
      }
      if (type === "up_barrel") {
        if (state.barrelTaken || !upstairs.isDoorAngleOpen("Bedroom_Vault_Door", 0.65)) return null;
        return { type: "up_barrel", label: "Gun Barrel", labelPos: _upstairsLabel, canGrab: true };
      }
      if (type === "up_ammo") {
        if (state.ammoTaken || !upstairs.isDoorAngleOpen("Bedroom_Vault_Door", 0.65)) return null;
        return { type: "up_ammo", label: "3 Shotgun Shells", labelPos: _upstairsLabel, canGrab: true };
      }
      if (type === "up_vault_code") {
        if (!upstairs.isDoorAngleOpen("Bedroom_Vault_Door", 0.65)) return null;
        return { type: "up_vault_code", label: "Carved Numbers: 7 9", labelPos: _upstairsLabel, canGrab: true };
      }
      if (type === "up_potion") {
        if (state.potionTaken || !upstairs.isDoorAngleOpen("GiftStore_Vault_Door", 0.65)) return null;
        return { type: "up_potion", label: "Antideer Potion (3 Doses)", labelPos: _upstairsLabel, canGrab: true };
      }
      if (type.startsWith("up_floor_")) {
        const ft = type.slice(9);
        return { type, floorType: ft, label: slotLabel(ft), labelPos: _upstairsLabel, canGrab: true };
      }
    }
    return null;
  }

  function updateHoverUI(hit) {
    const label = hit ? hit.label : "";
    state.prompt = label;
    if (ui.roomHud) ui.roomHud.setAttribute("data-prompt", label);
    if (hooks.setPrompt) hooks.setPrompt("");

    if (ui.crosshair) {
      ui.crosshair.classList.toggle("grab", !!(hit && hit.canGrab));
    }
    if (!ui.itemLabel) return;
    if (!hit) {
      ui.itemLabel.classList.add("hidden");
      return;
    }

    const w = window.innerWidth || 1, h = window.innerHeight || 1;
    let sx = w * 0.5, sy = h * 0.45;
    if (hit.labelPos) {
      _labelProj.copy(hit.labelPos).project(camera);
      if (_labelProj.z >= 1) {
        ui.itemLabel.classList.add("hidden");
        return;
      }
      sx = clamp((_labelProj.x * 0.5 + 0.5) * w, 72, w - 72);
      sy = clamp((-_labelProj.y * 0.5 + 0.5) * h, 42, h - 42);
    } else {
      sy = h * 0.58;
    }
    ui.itemLabel.textContent = label;
    ui.itemLabel.style.left = sx.toFixed(1) + "px";
    ui.itemLabel.style.top = sy.toFixed(1) + "px";
    ui.itemLabel.classList.remove("hidden");
  }

  // ---------------------------------------------------------------------------
  // Interaction actions
  // ---------------------------------------------------------------------------
  function openDrawerAndTakeLighter() {
    if (state.drawerOpening || state.drawerOpened) return;
    state.drawerOpening = true;
    state.drawerT = 0;
    triggerHandReach();
    audio.drawer();
    setPromptSafe("");
  }

  function pickupLighter() {
    if (!state.drawerOpened || state.lighterTaken || matchboxDrop.active) return;
    state.lighterTaken = true;
    state.inventory.lighter = true;
    addToInvSlot("lighter");
    lighterGroup.visible = false;
    if (lighterFloorGlow) lighterFloorGlow.visible = false;
    triggerHandReach();
    audio.pickup();
    refreshInventoryUI();
    refreshObjective();
  }

  function interactLantern() {
    if (state.lanternPicked) return;
    if (!state.lighterTaken) {
      audio.lanternToggle(false);
      flashHint("It won't light.", 2.4);
      return;
    }
    if (!state.lanternLitOnWall && heldInvType() !== "lighter") {
      audio.lanternToggle(false);
      const slotNum = slotOfItem("lighter") + 1;
      flashHint(slotNum > 0 ? ("Hold Matchbox (" + slotNum + ") to light it.") : "Hold Matchbox to light it.", 2.4);
      return;
    }
    if (!state.lanternLitOnWall) {
      state.lanternLitOnWall = true;
      state.lanternOn = true;
      triggerHandReach();
      audio.matchStrike();
      if (!state.tvAwake) {
        state.tvAwake = true;
        audio.tvOn();
      }
      tv.wakeT = Math.max(tv.wakeT, 1.35);
      tv.viewChanged = true;
      refreshObjective();
      return;
    }
    pickupLantern();
  }

  function pickupLantern() {
    if (state.lanternPicked) return;
    state.lanternLitOnWall = true;
    state.lanternPicked = true;
    state.lanternOn = true;
    lanternWallObj.visible = false;
    heldRoot.visible = true;
    triggerHandReach();
    audio.lanternTake();
    if (!state.tvAwake) {
      state.tvAwake = true;
      audio.tvOn();
    }
    tv.wakeT = Math.max(tv.wakeT, 1.35);
    tv.viewChanged = true;
    flashHint("Press F to toggle the lantern.", 3.2);
    refreshObjective();
  }

  function toggleLantern() {
    if (!state.lanternPicked || phase !== "play") return;
    if (state.eventPhase === "santa" || state.eventPhase === "caught") return;
    state.lanternOn = !state.lanternOn;
    audio.lanternToggle(state.lanternOn);
    tv.viewChanged = true;
  }

  function hideUnderBed() {
    if (state.hidden) return;
    activeHidePose.x = hiddenPose.x; activeHidePose.y = hiddenPose.y;
    activeHidePose.z = hiddenPose.z; activeHidePose.yaw = hiddenPose.yaw;
    activeHidePose.pitch = hiddenPose.pitch;
    state.hideSpotId = "bed";
    state.hidden = true;
    resetKeys();
    audio.hideShuffle();
    setPromptSafe("");
  }
  function hideUpstairsSpot(spotId) {
    if (state.hidden || !upstairs) return;
    const sp = upstairs.HIDE_SPOTS[spotId];
    if (!sp) return;
    activeHidePose.x = sp.x; activeHidePose.y = sp.y;
    activeHidePose.z = sp.z; activeHidePose.yaw = sp.yaw;
    activeHidePose.pitch = sp.pitch;
    state.hideSpotId = spotId;
    state.hidden = true;
    if (spotId === "wardrobe") {
      upstairs.closeWardrobeDoors();
      audio.wardrobe();
    } else {
      audio.hideShuffle();
    }
    resetKeys();
    setPromptSafe("");
  }
  function comeOutFromBed() {
    if (!state.hidden) return;
    if (state.hideSpotId === "wardrobe") audio.wardrobe();
    else audio.hideShuffle();
    state.hidden = false;
    state.hideSpotId = null;
    resetKeys();
    setPromptSafe("");
  }

  function pickupKey() {
    if (state.inventory.key || !state.keyDropped || !state.keyLanded) return;
    state.inventory.key = true;
    addToInvSlot("key");
    keyGroup.visible = false;
    triggerHandReach();
    audio.keyPickup();
    syncHeldState();
    refreshInventoryUI();
  }

  function tryDoor() {
    if (state.eventPhase === "warning") return;
    if (!state.inventory.key) {
      state.teachingKey = true;
      flashHint("It's locked.", 2.2);
      audio.lockedDoor();
      return;
    }
    if (heldInvType() !== "key") {
      const slotNum = slotOfItem("key") + 1;
      flashHint(slotNum > 0 ? ("Hold the Key (" + slotNum + ").") : "Hold the Key.", 2.2);
      audio.lockedDoor();
      return;
    }
    if (!state.lanternOn) {
      flashHint("Too dark to see the keyhole.", 2.4);
      audio.lockedDoor();
      return;
    }
    startDoorUnlock();
  }

  function toggleDoor3() {
    if (phase !== "play" || !door3Obj || state.r2SantaPhase === "door3_ambush") return;
    if (!state.door3Open && !state.trainDistractionUsed) {
      state.door3Open = true;
      state.r2SantaPhase = "door3_ambush";
      state.r2AmbushT = 0;
      resetKeys();
      triggerHandReach();
      audio.santaOpenDoor();
      audio.bell(1.0);
      audio.killScare();
      if (santa.group) {
        santa.group.visible = true;
        santa.group.position.set(-5.66, 2.60, -14.62);
        santa.group.rotation.set(0, Math.PI * 0.5, 0);
        santa.head.rotation.set(0.08, 0, 0);
        santa.armR.rotation.set(-2.05, 0, 0.16);
        santa.armL.rotation.set(-0.35, 0, -0.24);
        if (santa.bat) santa.bat.rotation.set(Math.PI * 0.42, 0, 0);
        if (santa.eyeLight) santa.eyeLight.intensity = 2.6;
        setBootStep(santa.bootLParts, 0);
        setBootStep(santa.bootRParts, 0);
      }
      say("Me", "speaker-me", "F**k... it's over.", 2.2);
      setPromptSafe("");
      return;
    }
    state.door3Open = !state.door3Open;
    triggerHandReach();
    audio.doorCreak();
    setPromptSafe("");
    if (state.door3Open && state.trainDistractionUsed) {
      flashHint("The way to Room 3 is clear.", 3.0);
    }
  }

  function pickupBattery() {
    if (state.batteryTaken || batteryDrop.active || !batteryObj) return;
    if (state.invSlots.indexOf(null) === -1 && state.invSlots.indexOf("battery") === -1) {
      flashHint("Inventory is full.", 2.0);
      return;
    }
    state.batteryTaken = true;
    state.inventory.battery = true;
    addToInvSlot("battery");
    batteryObj.visible = false;
    triggerHandReach();
    audio.pickup();
    syncHeldState();
    refreshInventoryUI();
    refreshObjective();
  }

  function pickupWoodLog() {
    if (state.woodlogTaken || state.woodLogPlaced || woodLogDrop.active || !woodLogObj) return;
    if (state.invSlots.indexOf(null) === -1 && state.invSlots.indexOf("woodlog") === -1) {
      flashHint("Inventory is full.", 2.0);
      return;
    }
    state.woodlogTaken = true;
    state.inventory.woodlog = true;
    addToInvSlot("woodlog");
    woodLogObj.visible = false;
    triggerHandReach();
    audio.pickup();
    syncHeldState();
    refreshInventoryUI();
    refreshObjective();
  }

  function interactFireplace() {
    if (phase !== "play" || state.fireLit) return;
    if (!state.woodLogPlaced) {
      if (slotOfItem("woodlog") === -1) {
        say("Me", "speaker-me", "Needs dry wood first.", 2.4);
        audio.lanternToggle(false);
        return;
      }
      state.woodLogPlaced = true;
      state.woodlogTaken = true;
      state.inventory.woodlog = false;
      removeFromInvSlot("woodlog");
      if (woodLogHeld) woodLogHeld.visible = false;
      if (woodLogObj) {
        scene.add(woodLogObj);
        woodLogObj.position.set(4.56, 0.34, -8.70);
        woodLogObj.rotation.set(0.08, 1.38, -0.10);
        woodLogObj.visible = true;
      }
      triggerHandReach();
      syncHeldState();
      refreshInventoryUI();
      refreshObjective();
      return;
    }
    if (!state.lighterTaken && slotOfItem("lighter") === -1) {
      say("Me", "speaker-me", "I need a match to light this.", 2.4);
      audio.lanternToggle(false);
      return;
    }
    if (heldInvType() !== "lighter") {
      const slotNum = slotOfItem("lighter") + 1;
      flashHint(slotNum > 0 ? ("Hold Matchbox (" + slotNum + ") to light it.") : "Hold Matchbox to light it.", 2.4);
      audio.lanternToggle(false);
      return;
    }
    state.fireLit = true;
    triggerHandReach();
    audio.matchStrike();
    saveProgressFromState();
    refreshObjective();
  }

  function pickupGunHandle() {
    if (state.gunhandleTaken || gunHandleDrop.active || !gunHandleGroup) return;
    if (state.invSlots.indexOf(null) === -1 && state.invSlots.indexOf("gunhandle") === -1) {
      flashHint("Inventory is full.", 2.0);
      return;
    }
    state.gunhandleTaken = true;
    state.inventory.gunhandle = true;
    addToInvSlot("gunhandle");
    gunHandleGroup.visible = false;
    triggerHandReach();
    audio.pickup();
    syncHeldState();
    refreshInventoryUI();
    refreshObjective();
  }

  function inspectPotion() {
    if (phase !== "play") return;
    triggerHandReach();
    audio.lanternToggle(false);
    say("Me", "speaker-me", "Reindeer Tonic. One dose each night until the child forgets.", 4.6);
  }

  function openPaper(which) {
    if (!active || !built || phase !== "play") return;
    if (which === "note" && !state.noteTaken) return;
    if (which === "codepaper" && !state.codePaperTaken && !state.vaultCodeFound) return;
    const modal = ui.paperModal || $("r1-paper-modal");
    const sheet = ui.paperSheet || $("r1-paper-sheet");
    const titleEl = ui.paperTitle || $("r1-paper-title");
    const bodyEl = ui.paperBody || $("r1-paper-body");
    const codeText = (state.codePaperTaken && state.vaultCodeFound)
      ? "Naughty List. Door code: 2 5 7 9"
      : (state.vaultCodeFound ? "Vault carving. Door code: _ _ 7 9" : "Naughty List. Door code: 2 5 _ _");
    if (!modal || !bodyEl) {
      flashHint(which === "note" ? "Noel's Letter collected." : codeText, 4.0);
      return;
    }
    ui.paperModal = modal; ui.paperSheet = sheet; ui.paperTitle = titleEl; ui.paperBody = bodyEl;
    state.readingPaper = which;
    resetKeys();
    dragging = false;
    exitLockSafe();
    clearHoverUI();
    if (sheet) sheet.classList.toggle("code-style", which === "codepaper");
    if (titleEl) titleEl.textContent = which === "note" ? "NOEL'S LETTER" : "CODE";
    bodyEl.textContent = which === "note"
      ? "To whoever finds this,\nMy name is Noel. I opened a present too.\nHe put a needle in my arm. Now I have antlers, and some days I can't remember my mum's face.\nThe others can't talk anymore.\nThe key is on his belt. Please don't leave us.\nNoel"
      : codeText;
    modal.classList.remove("hidden");
    refreshInventoryUI(true);
  }

  function closePaper() {
    if (!state.readingPaper) return;
    const was = state.readingPaper;
    state.readingPaper = null;
    const modal = ui.paperModal || $("r1-paper-modal");
    if (modal) modal.classList.add("hidden");
    refreshInventoryUI(true);
    requestLockSafe();
    if (was === "note" && !state.noteReadOnce) {
      state.noteReadOnce = true;
      progress.noteReadOnce = true;
      saveProgressFromState();
      say("Me", "speaker-me", "He's just a kid... I'm not leaving you here.", 4.6);
    }
  }

  function pickupNote() {
    if (state.noteTaken || !noteObj) return;
    state.noteTaken = true;
    noteObj.visible = false;
    triggerHandReach();
    audio.pickup();
    saveProgressFromState();
    refreshInventoryUI(true);
    openPaper("note");
  }

  function pickupCodePaper() {
    if (state.codePaperTaken || !codePaperObj) return;
    state.codePaperTaken = true;
    codePaperObj.visible = false;
    triggerHandReach();
    audio.pickup();
    saveProgressFromState();
    refreshInventoryUI(true);
    openPaper("codepaper");
  }

  function interactTrain() {
    if (phase !== "play" || !trainObj) return;
    if (!state.trainPowered) {
      if (slotOfItem("battery") === -1) {
        say("Me", "speaker-me", "It needs a battery.", 2.4);
        audio.lanternToggle(false);
        return;
      }
      state.trainPowered = true;
      state.batteryTaken = true;
      state.inventory.battery = false;
      removeFromInvSlot("battery");
      if (batteryHeld) batteryHeld.visible = false;
      syncHeldState();
      triggerHandReach();
      audio.pickup();
      saveProgressFromState();
      refreshInventoryUI(true);
      refreshObjective();
      return;
    }
    if (!state.trainRunning) {
      state.trainRunning = true;
      state.trainDistractionUsed = true;
      state.trainSpeed = 0.25;
      state.trainChugT = 0;
      state.trainAudioTimer = 15.0;
      state.trainWhistlePulseT = 0;
      triggerHandReach();
      audio.trainWhistle(0.72);
      state.trainWhistlePulseT = 3.2;
      startR2TrainDistraction();
      refreshObjective();
    }
  }

  function refreshKeypadUI(statusText) {
    if (ui.kpDisplay) {
      const s = state.keypadCode || "";
      let out = "";
      for (let i = 0; i < 4; i++) out += (i > 0 ? " " : "") + (i < s.length ? s[i] : "_");
      ui.kpDisplay.textContent = out;
    }
    if (ui.kpStatus && statusText !== undefined) ui.kpStatus.textContent = statusText;
  }

  function openKeypad() {
    if (!active || !built || phase !== "play") return;
    state.enteringCode = true;
    state.keypadCode = "";
    resetKeys();
    dragging = false;
    exitLockSafe();
    clearHoverUI();
    refreshKeypadUI("");
    if (ui.keypadModal) ui.keypadModal.classList.remove("hidden");
  }

  function closeKeypad() {
    if (!state.enteringCode) return;
    state.enteringCode = false;
    state.keypadCode = "";
    if (ui.keypadModal) ui.keypadModal.classList.add("hidden");
    requestLockSafe();
  }

  function pressKeypadDigit(d) {
    if (!state.enteringCode || state.keypadCode.length >= 4) return;
    state.keypadCode += String(d);
    refreshKeypadUI("");
    audio.tick(true);
  }

  function submitKeypad() {
    if (!state.enteringCode) return;
    if (state.keypadCode === "2579") {
      state.mainDoorUnlocked = true;
      closeKeypad();
      if (upstairs) upstairs.toggleDoor("Upstairs_Main_Door");
      audio.unlock();
      audio.doorOpen();
      saveProgressFromState();
      refreshObjective();
      say("Me", "speaker-me", "It opened! Everyone outside — now!", 3.6);
    } else {
      audio.lockedDoor();
      state.keypadCode = "";
      refreshKeypadUI("WRONG CODE");
    }
  }

  function unlockAndOpenUpstairsDoor(doorKey, neededKey, unlockedFlag, unlockedThought, lockedThought) {
    if (state[unlockedFlag]) return true;
    if (!hasUpstairsSlotItem(neededKey)) {
      triggerHandReach();
      audio.lockedDoor();
      say("Me", "speaker-me", lockedThought, 2.8);
      return false;
    }
    state[unlockedFlag] = true;
    removeFromInvSlot(neededKey);
    upKeyDropped[neededKey] = false;
    syncHeldState();
    saveProgressFromState();
    refreshInventoryUI(true);
    audio.unlockDoorWithKey();
    say("Me", "speaker-me", unlockedThought, 2.4);
    return true;
  }

  function toggleUpstairsDoor(doorKey) {
    if (!upstairs) return;
    let justUnlockedKey = false;
    if (doorKey === "Bedroom_Door") {
      justUnlockedKey = !state.bedroomUnlocked;
      if (!unlockAndOpenUpstairsDoor("Bedroom_Door", "bedroomkey", "bedroomUnlocked", "Unlocked the bedroom.", "It's locked. I need the bedroom key.")) return;
    } else if (doorKey === "Bedroom_Vault_Door") {
      justUnlockedKey = !state.vaultUnlocked;
      if (!unlockAndOpenUpstairsDoor("Bedroom_Vault_Door", "vaultkey", "vaultUnlocked", "Opened the vault.", "Locked tight. There must be a vault key nearby.")) return;
    } else if (doorKey === "GiftStore_Door") {
      justUnlockedKey = !state.giftStoreUnlocked;
      if (!unlockAndOpenUpstairsDoor("GiftStore_Door", "giftstorekey", "giftStoreUnlocked", "Unlocked the gift store.", "It's locked. I need the gift store key.")) return;
    } else if ((doorKey === "Upstairs_Main_Door" || doorKey === "Upstairs_Main_Door_R") && !state.mainDoorUnlocked) {
      triggerHandReach();
      if (!state.kidsCured.every(Boolean)) {
        audio.lockedDoor();
        say("Me", "speaker-me", state.cageKeyTaken
          ? "I have to free and cure all three kids downstairs first."
          : "Locked by a 4-digit keypad... and I can't leave the kids behind.", 3.4);
        return;
      }
      openKeypad();
      return;
    }
    const opened = upstairs.toggleDoor(doorKey);
    triggerHandReach();
    if (doorKey === "Bedroom_Vault_Door" || doorKey === "GiftStore_Vault_Door") audio.vaultOpen();
    else if (doorKey.startsWith("Kitchen_Fridge_")) audio.fridge();
    else if (doorKey.startsWith("Kitchen_Cab_")) audio.drawer();
    else if (doorKey.startsWith("Hall_Wardrobe_")) audio.wardrobe();
    else if (!justUnlockedKey) audio.doorCreak();
    if (doorKey === "Bedroom_Vault_Door" && opened) {
      revealVaultCarvedCode();
    }
  }

  function unlockRoom2Cage(idx) {
    if (state.cagesUnlocked[idx]) return;
    if (!hasUpstairsSlotItem("cagekey")) {
      triggerHandReach();
      audio.lockedDoor();
      say("Me", "speaker-me", state.santaDowned
        ? "Locked. I need the cage key from Santa's belt."
        : "Locked tight. The key is on Santa's belt upstairs.", 3.0);
      return;
    }
    state.cagesUnlocked[idx] = true;
    r2Cages[idx].open = true;
    if (r2Cages[idx].padlock) r2Cages[idx].padlock.visible = false;
    if (state.cagesUnlocked.every(Boolean)) {
      removeFromInvSlot("cagekey");
      syncHeldState();
    }
    triggerHandReach();
    audio.cageOpen();
    saveProgressFromState();
    refreshInventoryUI(true);
    refreshObjective();
    say("Me", "speaker-me", "Cage " + (idx + 1) + " is open. Give them the antidote.", 2.6);
  }

  function cureRoom2Kid(idx) {
    if (!state.cagesUnlocked[idx] || state.kidsCured[idx]) return;
    if (!hasUpstairsSlotItem("antidote") || state.antidoteDoses <= 0) {
      triggerHandReach();
      audio.lanternToggle(false);
      say("Me", "speaker-me", "I need the Antideer Potion to cure them.", 2.8);
      return;
    }
    state.antidoteDoses -= 1;
    state.kidsCured[idx] = true;
    if (r2Cages[idx].antlers) r2Cages[idx].antlers.visible = false;
    if (state.antidoteDoses <= 0) {
      removeFromInvSlot("antidote");
      syncHeldState();
    }
    triggerHandReach();
    saveProgressFromState();
    refreshInventoryUI(true);
    refreshObjective();
    if (state.kidsCured.every(Boolean)) {
      say("Me", "speaker-me", "All three kids are cured! Let's get out the upstairs main door.", 4.2);
    } else {
      say("Me", "speaker-me", "Hold still... drink this. The antlers are fading.", 3.0);
    }
  }

  function tryPickupTo3Slots(type) {
    if (state.invSlots.indexOf(null) === -1 && state.invSlots.indexOf(type) === -1) {
      flashHint("Inventory full (3/3). Drop an item (Q).", 2.6);
      return false;
    }
    addToInvSlot(type);
    return true;
  }

  function pickupUpstairsKey(type) {
    if (!upstairs || !tryPickupTo3Slots(type)) return;
    if (type === "bedroomkey") state.bedroomKeyTaken = true;
    else if (type === "giftstorekey") state.giftStoreKeyTaken = true;
    else if (type === "vaultkey") state.vaultKeyTaken = true;
    else if (type === "cagekey") state.cageKeyTaken = true;
    upKeyDropped[type] = false;
    if (upstairs.pickupObjs[type]) upstairs.pickupObjs[type].visible = false;
    triggerHandReach();
    audio.keyPickup();
    syncHeldState();
    saveProgressFromState();
    refreshInventoryUI(true);
    refreshObjective();
    flashHint(SLOT_LABELS[type] + " collected.", 2.2);
  }

  function pickupCarrot() {
    if (state.carrotTaken || !upstairs || !tryPickupTo3Slots("carrot")) return;
    state.carrotTaken = true;
    if (upstairs.carrotBodyObj) upstairs.carrotBodyObj.visible = false;
    if (upstairs.carrotLeavesObj) upstairs.carrotLeavesObj.visible = false;
    triggerHandReach();
    audio.pickup();
    syncHeldState();
    saveProgressFromState();
    refreshInventoryUI(true);
    refreshObjective();
  }

  function pickupBarrel() {
    if (state.barrelTaken || !upstairs || !tryPickupTo3Slots("gunbarrel")) return;
    state.barrelTaken = true;
    if (upstairs.gunBarrelObj) upstairs.gunBarrelObj.visible = false;
    revealVaultCarvedCode();
    triggerHandReach();
    audio.pickup();
    syncHeldState();
    saveProgressFromState();
    refreshInventoryUI(true);
    refreshObjective();
  }

  function pickupAmmo() {
    if (state.ammoTaken || !upstairs) return;
    state.ammoTaken = true;
    state.shells = 3;
    if (upstairs.ammoBoxObj) upstairs.ammoBoxObj.visible = false;
    revealVaultCarvedCode();
    triggerHandReach();
    audio.pickup();
    saveProgressFromState();
    refreshInventoryUI(true);
    updateHudUI();
    say("Me", "speaker-me", "Three shells. Better not miss.", 3.0);
  }

  function pickupPotion() {
    if (state.potionTaken || !upstairs || !tryPickupTo3Slots("antidote")) return;
    state.potionTaken = true;
    state.antidoteDoses = 3;
    if (upstairs.antideerPotionObj) upstairs.antideerPotionObj.visible = false;
    if (upstairs.antideerPotionSprite) upstairs.antideerPotionSprite.visible = false;
    triggerHandReach();
    audio.pickup();
    syncHeldState();
    saveProgressFromState();
    refreshInventoryUI(true);
    refreshObjective();
    say("Me", "speaker-me", "Antideer Potion — three doses. Enough for all three kids.", 3.6);
  }

  function pickupFloorUpItem(type) {
    if (!tryPickupTo3Slots(type)) return;
    if (upFloorObjs[type]) upFloorObjs[type].visible = false;
    triggerHandReach();
    audio.pickup();
    syncHeldState();
    saveProgressFromState();
    refreshInventoryUI(true);
  }

  function feedSleighDeer() {
    if (state.sleighRiding) return;
    if (state.deerFed) {
      startSleighEscape();
      return;
    }
    if (!hasUpstairsSlotItem("carrot")) {
      triggerHandReach();
      audio.lanternToggle(false);
      say("Me", "speaker-me", "They're too weak to pull. I need the carrot from the kitchen fridge.", 3.4);
      return;
    }
    state.deerFed = true;
    removeFromInvSlot("carrot");
    syncHeldState();
    saveProgressFromState();
    refreshInventoryUI(true);
    triggerHandReach();
    audio.bell(0.75);
    refreshObjective();
    say("Me", "speaker-me", "Eat up... Alright, climb into the sleigh!", 3.2);
  }

  function startSleighEscape() {
    if (state.sleighRiding) return;
    if (!state.deerFed) {
      triggerHandReach();
      audio.lanternToggle(false);
      say("Me", "speaker-me", "I need to feed the reindeer the carrot before we can escape.", 3.2);
      return;
    }
    state.sleighRiding = true;
    state.sleighZ = 1.65;
    state.sleighRideT = 0;
    state.sleighBellT = 0.25;
    state.sleighStepT = 0;
    state.crouching = false;
    state.crouchBlend = 0;
    resetKeys();
    player.yaw = Math.PI;
    player.pitch = -0.05;
    const initCx = upstairs ? upstairs.outRoadCenterX(1.65) : -9.24;
    const initGy = upstairs ? upstairs.getOutsideFloorY(initCx, 1.65) : 2.60;
    state.sleighSeatX = initCx;
    state.sleighSeatZ = 1.65 - 0.84;
    state.sleighSeatY = initGy + 1.48;
    if (upstairs) upstairs.setSleighKidsVisible(true);
    clearHoverUI();
    audio.bell(0.95);
    refreshObjective();
    flashHint("Hold tight — Sleigh escaping along the mountain road!", 4.0);
    say("Me", "speaker-me", "Hold on back there — we're getting out of here!", 3.8);
  }

  function handleInteract() {
    if (!active || !built || phase !== "play") return;
    if (dayOverlay && dayOverlay.active) return;
    audio.unlock();
    if (state.eventPhase === "santa" || state.eventPhase === "caught") return;
    if (state.hidden) { comeOutFromBed(); return; }
    if (heldInvType() === "gun" && !state.santaDowned && raycastSantaHit()) {
      fireShotgun();
      return;
    }
    const hit = findInteract();
    if (!hit) {
      if (heldInvType() === "gun") fireShotgun();
      return;
    }
    switch (hit.type) {
      case "lantern": interactLantern(); break;
      case "drawer": openDrawerAndTakeLighter(); break;
      case "lighter": pickupLighter(); break;
      case "toy": pickupSantaToy(); break;
      case "key": pickupKey(); break;
      case "battery": pickupBattery(); break;
      case "woodlog": pickupWoodLog(); break;
      case "fireplace": interactFireplace(); break;
      case "potion": inspectPotion(); break;
      case "note": pickupNote(); break;
      case "codepaper": pickupCodePaper(); break;
      case "train": interactTrain(); break;
      case "gunhandle": pickupGunHandle(); break;
      case "bed": hideUnderBed(); break;
      case "door": tryDoor(); break;
      case "door3": toggleDoor3(); break;
      case "up_hide": hideUpstairsSpot(hit.hideId); break;
      case "up_frame":
        if (upstairs) {
          state.upstairsFrameMoved = upstairs.togglePhotoFrame();
          triggerHandReach();
          if (state.upstairsFrameMoved) setTimeout(() => audio.photoFall(), 380);
        }
        break;
      case "up_pillow":
        if (upstairs) {
          upstairs.togglePillow();
          triggerHandReach();
          audio.hideShuffle();
        }
        break;
      case "up_giftbox":
        if (upstairs) {
          state.upstairsGiftBoxMoved = upstairs.toggleGiftBox();
          triggerHandReach();
          audio.pushGift();
        }
        break;
      case "up_door": toggleUpstairsDoor(hit.doorKey); break;
      case "up_bedroomkey": pickupUpstairsKey("bedroomkey"); break;
      case "up_giftstorekey": pickupUpstairsKey("giftstorekey"); break;
      case "up_vaultkey": pickupUpstairsKey("vaultkey"); break;
      case "up_cagekey": pickupUpstairsKey("cagekey"); break;
      case "up_carrot": pickupCarrot(); break;
      case "up_barrel": pickupBarrel(); break;
      case "up_ammo": pickupAmmo(); break;
      case "up_vault_code": revealVaultCarvedCode(); break;
      case "up_potion": pickupPotion(); break;
      case "r2_cage_door": unlockRoom2Cage(hit.cageIdx); break;
      case "r2_cage_kid": cureRoom2Kid(hit.cageIdx); break;
      case "up_sleigh_deer": feedSleighDeer(); break;
      case "up_sleigh": startSleighEscape(); break;
      default:
        if (hit.floorType) pickupFloorUpItem(hit.floorType);
        break;
    }
  }


  // ---------------------------------------------------------------------------
  // Inventory / objective helpers + 3D item thumbnails
  // ---------------------------------------------------------------------------
  const ITEM_ICONS = {};
  const iconLastTry = {};
  let iconTarget = null, lastInvSig = "";
  function hasLoadedImage(mat) {
    if (!mat || !mat.map || !mat.map.image) return true;
    const img = mat.map.image;
    const w = img.naturalWidth || img.width || 0;
    return (img.complete === undefined || img.complete) && w > 16;
  }
  function modelTexturesReady(root) {
    let ready = true;
    root.traverse((o) => {
      if (o.isMesh && o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (let i = 0; i < mats.length; i++) {
          if (!hasLoadedImage(mats[i])) ready = false;
        }
      }
    });
    return ready;
  }
  function getItemIconURL(type) {
    if (ITEM_ICONS[type]) return ITEM_ICONS[type];
    if (!renderer || !built) return "";
    const tNow = performance.now();
    if (iconLastTry[type] && tNow - iconLastTry[type] < 350) return "";
    iconLastTry[type] = tNow;
    const W = 112, H = 112;
    try {
      if (!iconTarget) {
        iconTarget = new T.WebGLRenderTarget(W, H, {
          minFilter: T.LinearFilter, magFilter: T.LinearFilter,
          format: T.RGBAFormat, type: T.UnsignedByteType, depthBuffer: true
        });
      }
      const sc = new T.Scene();
      const cam = new T.PerspectiveCamera(34, 1, 0.05, 10);
      sc.add(new T.AmbientLight(0xffe8cc, 1.4));
      const keyL = new T.DirectionalLight(0xfff1dc, 1.9);
      keyL.position.set(1.6, 2.2, 2.4);
      sc.add(keyL);
      const rimL = new T.DirectionalLight(0xffb478, 0.85);
      rimL.position.set(-1.8, 0.6, -1.2);
      sc.add(rimL);

      let obj = null;
      if (type === "lighter") {
        obj = buildMatchboxModel();
        obj.rotation.set(0.62, -0.62, 0.14);
        cam.position.set(0.01, 0.03, 0.24);
        cam.lookAt(0.01, 0.01, 0);
      } else if (type === "santa") {
        obj = buildToyModel();
        obj.rotation.set(0.14, -0.45, 0);
        cam.position.set(0, 0.30, 0.90);
        cam.lookAt(0, 0.29, 0);
      } else if (type === "key") {
        obj = buildKeyGeometryGroup();
        obj.rotation.set(0.42, -0.32, -0.52);
        cam.position.set(0, 0.01, 0.34);
        cam.lookAt(0, 0, 0);
      } else if (type === "battery") {
        obj = GiftRoomTextures.createBatteryModel(renderer);
        obj.rotation.set(0.24, -0.45, 0);
        cam.position.set(0, 0.09, 0.36);
        cam.lookAt(0, 0.085, 0);
      } else if (type === "woodlog") {
        obj = createWoodLogModel();
        obj.rotation.set(0.32, 0.48, 0.14);
        cam.position.set(0, 0.08, 0.56);
        cam.lookAt(0, 0, 0);
      } else if (type === "gunhandle" && gunHandleGroup) {
        obj = gunHandleGroup.clone();
        obj.visible = true;
        obj.traverse((m) => { m.visible = true; });
        obj.position.set(0, 0, 0);
        obj.rotation.set(0.14, -0.48, 0.24);
        cam.position.set(0.02, 0.0, 0.78);
        cam.lookAt(0.02, -0.01, 0);
      } else if (type === "note" && noteObj) {
        obj = noteObj.clone();
        obj.visible = true;
        obj.traverse((m) => { m.visible = true; });
        obj.position.set(0, 0, 0);
        obj.rotation.set(0.96, 0.22, -0.18);
        cam.position.set(0, 0.02, 0.42);
        cam.lookAt(0, 0, 0);
      } else if (type === "bedroomkey" || type === "giftstorekey" || type === "vaultkey" || type === "cagekey") {
        obj = buildKeyGeometryGroup();
        obj.rotation.set(0.42, -0.32, -0.52);
        cam.position.set(0, 0.01, 0.34);
        cam.lookAt(0, 0, 0);
      } else if (type === "carrot" && upstairs) {
        obj = upstairs.createCarrotModel();
        obj.rotation.set(0.45, -0.45, 0.25);
        cam.position.set(0, 0.02, 0.44);
        cam.lookAt(0, 0, 0);
      } else if (type === "gunbarrel" && upstairs) {
        obj = upstairs.createBarrelModel();
        obj.rotation.set(0.24, -0.52, 0.20);
        cam.position.set(0, 0.02, 0.85);
        cam.lookAt(0, 0, 0);
      } else if (type === "antidote" && upstairs) {
        obj = upstairs.createPotionModel();
        obj.rotation.set(0.20, -0.42, 0.05);
        cam.position.set(0, 0.16, 0.65);
        cam.lookAt(0, 0.14, 0);
      } else if (type === "gun" && gunHandleGroup && upstairs) {
        obj = buildCombinedShotgunModel();
        obj.rotation.set(0.14, -0.48, 0.22);
        cam.position.set(0.10, 0.02, 1.05);
        cam.lookAt(0.10, 0.01, 0);
      } else if (type === "codepaper" && codePaperObj) {
        obj = codePaperObj.clone();
        obj.visible = true;
        obj.traverse((m) => { m.visible = true; });
        obj.position.set(0, 0, 0);
        obj.rotation.set(0.94, -0.24, 0.16);
        cam.position.set(0, 0.015, 0.32);
        cam.lookAt(0, 0, 0);
      }
      if (!obj) return "";
      sc.add(obj);

      const prevTarget = renderer.getRenderTarget();
      const pixels = new Uint8Array(W * H * 4);
      try {
        renderer.setRenderTarget(iconTarget);
        renderer.setClearColor(0x000000, 0);
        renderer.clear(true, true, true);
        renderer.render(sc, cam);
        renderer.readRenderTargetPixels(iconTarget, 0, 0, W, H, pixels);
      } finally {
        renderer.setRenderTarget(prevTarget);
        renderer.setClearColor(0x000000, 1);
      }

      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const ctx = c.getContext("2d");
      const imgData = ctx.createImageData(W, H);
      for (let y = 0; y < H; y++) {
        const srcRow = (H - 1 - y) * W * 4;
        const dstRow = y * W * 4;
        for (let x = 0; x < W; x++) {
          const si = srcRow + x * 4, di = dstRow + x * 4;
          const a = pixels[si + 3];
          if (a === 0) {
            imgData.data[di] = imgData.data[di + 1] = imgData.data[di + 2] = imgData.data[di + 3] = 0;
          } else {
            imgData.data[di] = Math.round(Math.pow(pixels[si] / 255, 1 / 2.2) * 255);
            imgData.data[di + 1] = Math.round(Math.pow(pixels[si + 1] / 255, 1 / 2.2) * 255);
            imgData.data[di + 2] = Math.round(Math.pow(pixels[si + 2] / 255, 1 / 2.2) * 255);
            imgData.data[di + 3] = a;
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
      const url = c.toDataURL("image/png");
      if (modelTexturesReady(obj) || tNow > 5000) ITEM_ICONS[type] = url;
      return url;
    } catch (err) {
      return "";
    }
  }

  function invSig() {
    let s = "";
    for (let i = 0; i < 3; i++) {
      const it = state.invSlots[i];
      s += (it || "") + (it && ITEM_ICONS[it] ? "!" : "") + (i === state.selectedSlot ? "*" : "") + "|";
    }
    s += (state.noteTaken ? (ITEM_ICONS.note ? "N!" : "N") : "") +
         ((state.codePaperTaken || state.vaultCodeFound) ? (ITEM_ICONS.codepaper ? "C!" : "C") : "") +
         (state.vaultCodeFound ? "V" : "") +
         (state.antidoteDoses | 0) + ":" + (state.shells | 0) +
         (state.readingPaper || "");
    return s;
  }

  function refreshInventoryUI(force) {
    if (!ui.slots) return;
    if (!force && invSig() === lastInvSig) return;
    for (let i = 0; i < 3; i++) {
      const btn = ui.slots[i];
      if (!btn) continue;
      const item = state.invSlots[i];
      const imgEl = btn.querySelector(".r1-slot-img");
      const nameEl = btn.querySelector(".r1-slot-name");
      if (imgEl) {
        if (item) {
          const url = ITEM_ICONS[item] || getItemIconURL(item);
          const tag = item + ":" + (ITEM_ICONS[item] ? "1" : "0");
          if (url && imgEl.getAttribute("data-item") !== tag) {
            imgEl.src = url;
            imgEl.setAttribute("data-item", tag);
          }
          imgEl.classList.toggle("hidden", !imgEl.getAttribute("src"));
        } else {
          if (imgEl.hasAttribute("src")) {
            imgEl.removeAttribute("src");
            imgEl.removeAttribute("data-item");
          }
          imgEl.classList.add("hidden");
        }
      }
      if (nameEl) {
        const nextName = item ? slotLabel(item) : "";
        if (nameEl.textContent !== nextName) nameEl.textContent = nextName;
      }
      btn.classList.toggle("owned", !!item);
      btn.classList.toggle("active", !!item && state.selectedSlot === i);
    }
    if (ui.paperSlots) {
      const hasCode = !!(state.codePaperTaken || state.vaultCodeFound);
      const anyPaper = !!(state.noteTaken || hasCode);
      ui.paperSlots.classList.toggle("hidden", !anyPaper);
      const syncPaperBtn = (btn, owned, type, activePaper) => {
        if (!btn) return;
        btn.classList.toggle("hidden", !owned);
        btn.classList.toggle("owned", !!owned);
        btn.classList.toggle("active", !!owned && activePaper);
        const pImg = btn.querySelector(".r1-slot-img");
        if (pImg) {
          if (owned) {
            const url = ITEM_ICONS[type] || getItemIconURL(type);
            const tag = type + ":" + (ITEM_ICONS[type] ? "1" : "0");
            if (url && pImg.getAttribute("data-item") !== tag) {
              pImg.src = url;
              pImg.setAttribute("data-item", tag);
            }
            pImg.classList.toggle("hidden", !pImg.getAttribute("src"));
          } else {
            pImg.removeAttribute("src");
            pImg.removeAttribute("data-item");
            pImg.classList.add("hidden");
          }
        }
      };
      syncPaperBtn(ui.paperNoteBtn, state.noteTaken, "note", state.readingPaper === "note");
      syncPaperBtn(ui.paperCodeBtn, hasCode, "codepaper", state.readingPaper === "codepaper");
    }
    lastInvSig = invSig();
  }

  function objectiveText() {
    if (state.sleighRiding) return "Hold on — Escape down the mountain road!";
    if (state.mainDoorUnlocked && state.deerFed) return "Enter the sleigh (E on Escape).";
    if (state.mainDoorUnlocked) return "Feed the reindeer the carrot, then escape in the sleigh.";
    if (state.kidsCured.every(Boolean)) return "Enter the 4-digit passcode at the Main Door upstairs.";
    if (state.cageKeyTaken) return "Unlock the cages downstairs and cure the three kids.";
    if (state.santaDowned) return "Take the cage key from Santa's belt.";
    if (state.gunCrafted) return "Shoot Santa upstairs.";
    if (state.inUpstairs) return "Search upstairs for the barrel, shells, key, and antidote.";
    if (state.inRoom2) return "Explore Room 2.";
    if (state.doorUnlocked || phase === "complete") return "Walk through the doorway.";
    return "Find a way out.";
  }
  function refreshObjective() {
    if (!ui.objective) return;
    const t = objectiveText();
    if (t === state.objectiveText) return;
    state.objectiveText = t;
    ui.objective.textContent = t;
  }

  // ---------------------------------------------------------------------------
  // Santa toy: pickup, throw, smash, key drop & upstairs reaction
  // ---------------------------------------------------------------------------
  function pickupSantaToy() {
    if (state.inventory.santa || state.santaThrown) return;
    state.inventory.santa = true;
    addToInvSlot("santa");
    toyTable.visible = false;
    triggerHandReach();
    audio.pickup();
    syncHeldState();
    refreshInventoryUI();
    refreshObjective();
  }

  function startToyThrow() {
    if (heldInvType() !== "santa" || state.santaThrown || phase !== "play") return;
    if (state.eventPhase !== "idle") return;
    removeFromInvSlot("santa");
    syncHeldState();
    state.santaThrown = true;
    toyHeld.visible = false;
    state.throwT = 0;
    refreshCamVectors();
    camera.getWorldPosition(_tmp);
    _tmp2.set(0.20, -0.20, -0.48).applyMatrix4(camera.matrixWorld);
    toyThrown.position.copy(_tmp2);
    const speed = 4.9;
    state.throwVel = { x: _fwd.x * speed, y: 1.85, z: _fwd.z * speed };
    toyThrown.rotation.set(0.2, player.yaw + Math.PI * 0.5, 0.15);
    toyThrown.visible = true;
    audio.whoosh();
    refreshInventoryUI();
    refreshObjective();
  }

  function pushOutOfColliders(x, z, margin) {
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (let i = 0; i < COLLIDERS.length; i++) {
        const c = COLLIDERS[i];
        const x0 = c.x0 - margin, x1 = c.x1 + margin, z0 = c.z0 - margin, z1 = c.z1 + margin;
        if (x > x0 && x < x1 && z > z0 && z < z1) {
          const dl = x - x0, dr = x1 - x, dn = z - z0, df = z1 - z;
          const m = Math.min(dl, dr, dn, df);
          if (m === dl) x = x0; else if (m === dr) x = x1;
          else if (m === dn) z = z0; else z = z1;
          moved = true;
        }
      }
      if (!moved) break;
    }
    return [clamp(x, -3.15, 3.15), clamp(z, -2.92, 2.86)];
  }

  function smashToy(x, z) {
    x = clamp(x, -3.25, 3.25);
    z = clamp(z, -2.98, 2.95);
    state.throwT = -1;
    state.smashed = true;
    toyThrown.visible = false;
    debrisGroup.position.set(x, 0, z);
    debrisGroup.rotation.y = (x * 7.3 + z * 3.1) % 6.28;
    debrisGroup.visible = true;
    audio.smash();

    // key bounces to a spot that is on the open floor and easy to reach
    let dx = -x, dz = 0.35 - z;
    const dl = Math.hypot(dx, dz);
    if (dl < 0.15) { dx = 0; dz = 1; }
    else { dx /= dl; dz /= dl; }
    const spot = pushOutOfColliders(x + dx * 0.72, z + dz * 0.72, 0.16);
    keyDrop.from.set(x, FLOOR_Y + 0.46, z);
    keyDrop.to.set(spot[0], FLOOR_Y + 0.014, spot[1]);
    keyDrop.t = 0;
    state.keyDropped = true;
    state.keyLanded = false;
    keyAnchor.set(spot[0], 0.16, spot[1]);
    keyGroup.visible = true;
    keyGroup.position.copy(keyDrop.from);
    keyInner.rotation.set(0, (x * 2.1 + z * 1.7) % 6.28, 0);

    // Santa hears it upstairs — thumps in the ceiling, but he does not come yet
    audio.upstairsReaction();
    setSubtitleSafe("Me", "speaker-me", "He heard that... he's right above me.");
    state.subtitleUntil = nowSec + 3.4;
    refreshInventoryUI();
    refreshObjective();
  }

  function updateToyThrow(dt) {
    if (state.throwT < 0 || !state.santaThrown) return;
    state.throwT += dt;
    const p = toyThrown.position, v = state.throwVel;
    v.y -= 9.8 * dt;
    p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
    toyThrown.rotation.x += 7.5 * dt;
    toyThrown.rotation.z += 4.0 * dt;
    let wallHit = false;
    if (p.x < -3.32) { p.x = -3.32; wallHit = true; }
    if (p.x > 3.32) { p.x = 3.32; wallHit = true; }
    if (p.z < -3.02) { p.z = -3.02; wallHit = true; }
    if (p.z > 3.02) { p.z = 3.02; wallHit = true; }
    if (p.y > 2.72) { p.y = 2.72; v.y = -Math.abs(v.y) * 0.45; }
    if (p.y <= FLOOR_Y + 0.03 || wallHit) {
      smashToy(p.x, p.z);
    }
  }

  function dropOrThrowHeld() {
    if (!active || !built || phase !== "play") return;
    if (dayOverlay && dayOverlay.active) return;
    if (state.hidden || (state.eventPhase !== "idle" && state.eventPhase !== "warning")) return;
    const held = heldInvType();
    if (!held) return;
    if (held === "santa") {
      if (state.eventPhase === "idle") startToyThrow();
      return;
    }
    refreshCamVectors();
    if (held === "lighter") {
      removeFromInvSlot("lighter");
      state.inventory.lighter = false;
      state.lighterTaken = false;
      syncHeldState();
      if (matchboxHeld) matchboxHeld.visible = false;
      scene.add(lighterGroup);
      lighterGroup.scale.setScalar(1.22);
      lighterGroup.visible = true;
      if (lighterFloorGlow) lighterFloorGlow.visible = true;
      _tmp2.set(0.22, -0.22, -0.45).applyMatrix4(camera.matrixWorld);
      const land = computeDropLanding(0.14);
      matchboxDrop.from.copy(_tmp2);
      matchboxDrop.to.set(land.x, land.y + 0.014, land.z);
      matchboxDrop.rotY = player.yaw - 0.35;
      matchboxDrop.t = 0;
      matchboxDrop.active = true;
      lighterGroup.position.copy(matchboxDrop.from);
      triggerHandReach();
      audio.whoosh();
      refreshInventoryUI();
      return;
    }
    if (held === "key" && !state.keyUsed) {
      removeFromInvSlot("key");
      state.inventory.key = false;
      syncHeldState();
      if (keyHeldObj) keyHeldObj.visible = false;
      _tmp2.set(0.22, -0.22, -0.45).applyMatrix4(camera.matrixWorld);
      const land = computeDropLanding(0.16);
      keyDrop.from.copy(_tmp2);
      keyDrop.to.set(land.x, land.y + 0.014, land.z);
      keyDrop.t = 0;
      keyDrop.dur = 0.38;
      state.keyDropped = true;
      state.keyLanded = false;
      keyAnchor.set(land.x, land.y + 0.16, land.z);
      keyGroup.visible = true;
      keyGroup.position.copy(keyDrop.from);
      keyInner.rotation.set(0, player.yaw, 0);
      triggerHandReach();
      audio.whoosh();
      refreshInventoryUI();
      return;
    }
    if (held === "battery" && batteryObj) {
      removeFromInvSlot("battery");
      state.inventory.battery = false;
      state.batteryTaken = false;
      syncHeldState();
      if (batteryHeld) batteryHeld.visible = false;
      scene.add(batteryObj);
      batteryObj.visible = true;
      _tmp2.set(0.22, -0.22, -0.45).applyMatrix4(camera.matrixWorld);
      const land = computeDropLanding(0.14);
      batteryDrop.from.copy(_tmp2);
      batteryDrop.to.set(land.x, land.y + 0.006, land.z);
      batteryDrop.rotY = player.yaw - 0.35;
      batteryDrop.t = 0;
      batteryDrop.active = true;
      batteryObj.position.copy(batteryDrop.from);
      triggerHandReach();
      audio.whoosh();
      refreshInventoryUI();
      return;
    }
    if (held === "woodlog" && woodLogObj) {
      removeFromInvSlot("woodlog");
      state.inventory.woodlog = false;
      state.woodlogTaken = false;
      syncHeldState();
      if (woodLogHeld) woodLogHeld.visible = false;
      scene.add(woodLogObj);
      woodLogObj.visible = true;
      _tmp2.set(0.22, -0.22, -0.45).applyMatrix4(camera.matrixWorld);
      const land = computeDropLanding(0.16);
      woodLogDrop.from.copy(_tmp2);
      woodLogDrop.to.set(land.x, land.y + 0.008, land.z);
      woodLogDrop.rotY = player.yaw - 0.35;
      woodLogDrop.t = 0;
      woodLogDrop.active = true;
      woodLogObj.position.copy(woodLogDrop.from);
      triggerHandReach();
      audio.whoosh();
      refreshInventoryUI();
      return;
    }
    if (held === "gunhandle" && gunHandleGroup) {
      removeFromInvSlot("gunhandle");
      state.inventory.gunhandle = false;
      state.gunhandleTaken = false;
      syncHeldState();
      if (gunHandleHeld) gunHandleHeld.visible = false;
      scene.add(gunHandleGroup);
      gunHandleGroup.visible = true;
      _tmp2.set(0.22, -0.22, -0.45).applyMatrix4(camera.matrixWorld);
      const land = computeDropLanding(0.16);
      gunHandleDrop.from.copy(_tmp2);
      gunHandleDrop.to.set(land.x, land.y + 0.042, land.z);
      gunHandleDrop.rotY = player.yaw - 0.35;
      gunHandleDrop.t = 0;
      gunHandleDrop.active = true;
      gunHandleGroup.position.copy(gunHandleDrop.from);
      gunHandleGroup.rotation.set(Math.PI * 0.5, 0, gunHandleDrop.rotY);
      triggerHandReach();
      audio.whoosh();
      refreshInventoryUI();
      return;
    }
    if ((held === "bedroomkey" || held === "giftstorekey" || held === "vaultkey" || held === "cagekey") && upstairs && upstairs.pickupObjs[held]) {
      removeFromInvSlot(held);
      if (held === "bedroomkey") state.bedroomKeyTaken = false;
      else if (held === "giftstorekey") state.giftStoreKeyTaken = false;
      else if (held === "vaultkey") state.vaultKeyTaken = false;
      else if (held === "cagekey") state.cageKeyTaken = false;
      upKeyDropped[held] = true;
      syncHeldState();
      const ko = upstairs.pickupObjs[held];
      const land = computeDropLanding(0.15);
      ko.position.set(land.x, land.y + 0.016, land.z);
      ko.rotation.set(0, player.yaw - 0.35, 0);
      ko.visible = true;
      triggerHandReach();
      audio.keyDrop();
      refreshInventoryUI(true);
      return;
    }
    if ((held === "carrot" || held === "gunbarrel" || held === "antidote" || held === "gun") && upstairs) {
      removeFromInvSlot(held);
      syncHeldState();
      if (!upFloorObjs[held]) {
        const vis = held === "carrot" ? upstairs.createCarrotModel()
          : (held === "gunbarrel" ? upstairs.createBarrelModel()
            : (held === "gun" ? buildCombinedShotgunModel() : upstairs.createPotionModel()));
        createUpFloorDrop(held, vis);
      }
      const fo = upFloorObjs[held];
      if (fo) {
        const land = computeDropLanding(0.16);
        fo.position.set(land.x, land.y + 0.02, land.z);
        fo.rotation.set(0, player.yaw - 0.35, 0);
        fo.visible = true;
      }
      triggerHandReach();
      audio.itemDrop();
      refreshInventoryUI(true);
    }
  }

  function updateGunHandleDrop(dt) {
    if (!gunHandleDrop.active || !gunHandleGroup) return;
    gunHandleDrop.t += dt;
    const k = clamp(gunHandleDrop.t / gunHandleDrop.dur, 0, 1);
    const e = k * k * (3 - 2 * k);
    gunHandleGroup.position.set(
      lerp(gunHandleDrop.from.x, gunHandleDrop.to.x, k),
      lerp(gunHandleDrop.from.y, gunHandleDrop.to.y, e) + Math.sin(k * Math.PI) * 0.18,
      lerp(gunHandleDrop.from.z, gunHandleDrop.to.z, k)
    );
    gunHandleGroup.rotation.set(Math.PI * 0.5, 0, lerp(gunHandleDrop.rotY, gunHandleDrop.rotY + 1.8, k));
    if (k >= 1) {
      gunHandleDrop.active = false;
      gunHandleGroup.position.copy(gunHandleDrop.to);
      gunHandleGroup.rotation.set(Math.PI * 0.5, 0, gunHandleDrop.rotY + 1.8);
      audio.itemDrop();
    }
  }

  function updateWoodLogDrop(dt) {
    if (!woodLogDrop.active || !woodLogObj) return;
    woodLogDrop.t += dt;
    const k = clamp(woodLogDrop.t / woodLogDrop.dur, 0, 1);
    const e = k * k * (3 - 2 * k);
    woodLogObj.position.set(
      lerp(woodLogDrop.from.x, woodLogDrop.to.x, k),
      lerp(woodLogDrop.from.y, woodLogDrop.to.y, e) + Math.sin(k * Math.PI) * 0.18,
      lerp(woodLogDrop.from.z, woodLogDrop.to.z, k)
    );
    woodLogObj.rotation.set(0, lerp(woodLogDrop.rotY, woodLogDrop.rotY + 2.0, k), 0);
    if (k >= 1) {
      woodLogDrop.active = false;
      woodLogObj.position.copy(woodLogDrop.to);
      woodLogObj.rotation.set(0, woodLogDrop.rotY + 2.0, 0);
      audio.itemDrop();
    }
  }

  function updateBatteryDrop(dt) {
    if (!batteryDrop.active || !batteryObj) return;
    batteryDrop.t += dt;
    const k = clamp(batteryDrop.t / batteryDrop.dur, 0, 1);
    const e = k * k * (3 - 2 * k);
    batteryObj.position.set(
      lerp(batteryDrop.from.x, batteryDrop.to.x, k),
      lerp(batteryDrop.from.y, batteryDrop.to.y, e) + Math.sin(k * Math.PI) * 0.18,
      lerp(batteryDrop.from.z, batteryDrop.to.z, k)
    );
    batteryObj.rotation.set(0, lerp(batteryDrop.rotY, batteryDrop.rotY + 2.2, k), 0);
    if (k >= 1) {
      batteryDrop.active = false;
      batteryObj.position.copy(batteryDrop.to);
      batteryObj.rotation.set(0, batteryDrop.rotY + 2.2, 0);
      audio.itemDrop();
    }
  }

  function updateMatchboxDrop(dt) {
    if (!matchboxDrop.active) return;
    matchboxDrop.t += dt;
    const k = clamp(matchboxDrop.t / matchboxDrop.dur, 0, 1);
    const e = k * k * (3 - 2 * k);
    lighterGroup.position.set(
      lerp(matchboxDrop.from.x, matchboxDrop.to.x, k),
      lerp(matchboxDrop.from.y, matchboxDrop.to.y, e) + Math.sin(k * Math.PI) * 0.20,
      lerp(matchboxDrop.from.z, matchboxDrop.to.z, k)
    );
    lighterGroup.rotation.set(0, lerp(matchboxDrop.rotY, matchboxDrop.rotY + 2.4, k), 0);
    if (k >= 1) {
      matchboxDrop.active = false;
      lighterGroup.position.copy(matchboxDrop.to);
      lighterGroup.rotation.set(0, matchboxDrop.rotY + 2.4, 0);
      audio.itemDrop();
    }
  }

  function updateKeyDrop(dt) {
    if (!state.keyDropped || state.keyLanded) return;
    keyDrop.t += dt;
    const k = clamp(keyDrop.t / keyDrop.dur, 0, 1);
    const e = k * k * (3 - 2 * k);
    keyGroup.position.set(
      lerp(keyDrop.from.x, keyDrop.to.x, k),
      lerp(keyDrop.from.y, keyDrop.to.y, e) + Math.sin(k * Math.PI) * 0.30,
      lerp(keyDrop.from.z, keyDrop.to.z, k)
    );
    keyInner.rotation.y += dt * 9.0 * (1 - k * 0.7);
    if (k >= 1) {
      state.keyLanded = true;
      keyGroup.position.copy(keyDrop.to);
      keyInner.rotation.set(0, keyInner.rotation.y, 0);
      audio.keyDrop();
      refreshObjective();
    }
  }

  // ---------------------------------------------------------------------------
  // CRT television logic: off -> glitch -> "I am watching you" -> eye / timer
  // ---------------------------------------------------------------------------
  const TV_YAW = -0.16;

  function wakeTV() {
    if (state.tvAwake || state.doorUnlocked || state.countdownStopped) return;
    state.tvAwake = true;
    tv.wakeT = 0;
    tv.phase = "glitch";
    tv.viewChanged = true;
    tv.acc = 0;
    audio.tvOn();
    refreshObjective();
  }

  function updateTV(dt, now) {
    if (!state.tvAwake || state.doorUnlocked || state.countdownStopped) {
      if (tv.phase !== "off") { tv.phase = "off"; tv.light.intensity = 0; drawTVOff(); }
      return;
    }
    tv.wakeT += dt;
    const lanternActive = state.lanternLitOnWall || state.lanternPicked;
    const introSkipped = lanternActive && tv.wakeT >= 1.35;
    let desired;
    if (tv.wakeT < 1.35) desired = "glitch";
    else if (tv.wakeT < 4.55 && !introSkipped) desired = "message";
    else desired = (lanternActive && state.lanternOn) ? "timer" : "eye";

    if (desired === "eye") {
      // rotoscope-style eye tracking: find the camera in the TV's local space
      const dx = camera.position.x - (TV_POS.x + 0.04);
      const dy = camera.position.y - 1.015;
      const dz = camera.position.z - (TV_POS.z + 0.26);
      const c = Math.cos(-TV_YAW), s = Math.sin(-TV_YAW);
      const lx = dx * c + dz * s;
      const lz = -dx * s + dz * c;
      const yawOff = Math.atan2(lx, Math.max(0.35, lz));
      const pitchOff = Math.atan2(dy, Math.hypot(lx, lz));
      const targetX = clamp(yawOff / 0.62, -1, 1);
      const targetY = -clamp(pitchOff / 0.42, -1, 1);
      tv.lookX = damp(tv.lookX, targetX, 9, dt);
      tv.lookY = damp(tv.lookY, targetY, 9, dt);
    }

    let interval = 0.125;
    if (tv.phase !== desired) { tv.phase = desired; tv.viewChanged = true; tv.acc = 1; }
    if (desired === "glitch") interval = 0.055;
    else if (desired === "message") interval = 0.1;
    else if (desired === "eye") interval = 0.07;
    tv.acc += dt;
    if (tv.viewChanged || tv.acc >= interval) {
      tv.acc = 0;
      tv.viewChanged = false;
      if (desired === "glitch") drawTVGlitch(now);
      else if (desired === "message") drawTVMessage(now);
      else if (desired === "eye") drawTVEye(now);
      else drawTVTimer(now, 0.5 + 0.5 * Math.sin(now * 9.0));
    }

    // red glow only while the TV is on (+5% brightness)
    let glow = 3.4;
    if (desired === "glitch") glow = 2.6 + Math.random() * 2.4;
    else if (desired === "message") glow = 3.3 + 0.35 * Math.sin(now * 18.0);
    else if (desired === "eye") glow = 4.4 + 0.45 * Math.sin(now * 5.0);
    else glow = 3.1 + 0.25 * Math.sin(now * 8.0);
    tv.light.intensity = glow * 1.05;
  }

  // ---------------------------------------------------------------------------
  // Hands + Lantern viewmodel, flicker & point light
  // ---------------------------------------------------------------------------
  const _heldLightPos = new T.Vector3();
  function handWallPull(sideOffset) {
    // Check forward points from the hand's lateral position so fingers/held props tuck back before touching walls
    const cx = camera.position.x, cz = camera.position.z;
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const rx = Math.cos(player.yaw), rz = -Math.sin(player.yaw);
    let minClear = 0.64;
    for (let d = 0.14; d <= 0.64; d += 0.08) {
      const wx = cx + rx * sideOffset + fx * d;
      const wz = cz + rz * sideOffset + fz * d;
      const inDoor = state.doorUnlocked && state.doorAngle > 0.95 && Math.abs(wx) < 0.48 && wz <= -3.15 && wz >= -3.90;
      const inRoom2 = state.doorUnlocked && wz < -3.90 && wx > -4.88 && wx < 4.88 && wz > -15.32;
      const inDoor3 = state.door3Open && (player.baseY || 0) > 1.85 && wz >= -15.10 && wz <= -14.14 && wx > -5.18 && wx < -4.70;
      const inUp = upstairs && upstairs.isInUpstairsArea(wx, wz, player.baseY || 0);
      if (!inDoor && !inRoom2 && !inDoor3 && !inUp && (wx <= -3.62 || wx >= 3.62 || wz <= -3.20 || wz >= 3.22)) {
        minClear = d - 0.08;
        break;
      }
    }
    return clamp((0.62 - minClear) / 0.34, 0, 1);
  }

  function updateHandsPose(dt, now) {
    const showHands = hands.root && phase === "play" && !state.hidden && state.hideBlend < 0.25;
    if (hands.root) hands.root.visible = !!showHands;
    if (!showHands || !hands.ready) return;

    if (hands.reachT > 0) hands.reachT = Math.max(0, hands.reachT - dt);
    const reach = hands.reachT > 0 ? Math.sin((1 - hands.reachT / 0.36) * Math.PI) : 0;
    const isMoving = player.moveBlend > 0.05;
    const bob = isMoving ? Math.sin(now * 8.5) * 0.013 : Math.sin(now * 1.8) * 0.005;
    const pullL = handWallPull(-0.24);
    const pullR = handWallPull(0.24);

    // Left hand: either holding the lantern or idle
    if (hands.left && hands.left.armPivot) {
      const l = hands.left;
      const holdingLantern = !!state.lanternPicked;
      const tx = holdingLantern ? -0.25 : -0.23;
      const ty = (holdingLantern ? -0.28 : -0.30) + bob - pullL * 0.12;
      const tz = (holdingLantern ? -0.36 : -0.34) + pullL * 0.24;
      l.armPivot.position.x = damp(l.armPivot.position.x, tx, 14, dt);
      l.armPivot.position.y = damp(l.armPivot.position.y, ty, 14, dt);
      l.armPivot.position.z = damp(l.armPivot.position.z, tz, 14, dt);
      l.armPivot.rotation.x = damp(l.armPivot.rotation.x, (holdingLantern ? 0.34 : 0.32) + pullL * 0.36, 14, dt);
      l.armPivot.rotation.y = damp(l.armPivot.rotation.y, holdingLantern ? 0.14 : 0.10, 14, dt);
      l.armPivot.rotation.z = damp(l.armPivot.rotation.z, holdingLantern ? 0.04 : 0, 14, dt);
      l.wrist.rotation.z = damp(l.wrist.rotation.z, holdingLantern ? -1.28 : -0.25, 14, dt);
      setHandCurl(l, (holdingLantern ? 1.08 : 0.32) + pullL * 0.35, holdingLantern ? 0.2 : now * 1.2);
    }

    // Right hand: holding Matchbox, Santa toy, Key, or idle + reach
    if (hands.right && hands.right.armPivot) {
      const r = hands.right;
      const held = heldInvType();
      const holdingMatchbox = held === "lighter";
      const holdingToy = held === "santa";
      const holdingKey = held === "key" && !state.keyUsed;
      const holdingBattery = held === "battery";
      const holdingWoodLog = held === "woodlog";
      const holdingGunHandle = held === "gunhandle";
      const holdingUp = !!upHeldModels[held];
      const holding = holdingMatchbox || holdingToy || holdingKey || holdingBattery || holdingWoodLog || holdingGunHandle || holdingUp;
      const effReach = reach * (1 - pullR);
      const tx = holdingToy ? 0.25 : (holding ? 0.24 : 0.23);
      const ty = (holding ? -0.28 : -0.30) + bob + effReach * 0.05 - pullR * 0.12;
      const tz = (holding ? -0.36 : -0.34) - effReach * 0.12 + pullR * 0.24;
      r.armPivot.position.x = damp(r.armPivot.position.x, tx, 14, dt);
      r.armPivot.position.y = damp(r.armPivot.position.y, ty, 14, dt);
      r.armPivot.position.z = damp(r.armPivot.position.z, tz, 14, dt);
      r.armPivot.rotation.x = damp(r.armPivot.rotation.x, (holdingToy ? 0.36 : 0.32) - effReach * 0.28 + pullR * 0.36, 14, dt);
      r.armPivot.rotation.y = damp(r.armPivot.rotation.y, holdingToy ? -0.18 : (holdingMatchbox ? -0.14 : -0.10), 14, dt);
      r.armPivot.rotation.z = damp(r.armPivot.rotation.z, holdingToy ? -0.04 : 0, 14, dt);
      r.wrist.rotation.z = damp(r.wrist.rotation.z, holdingToy ? 0.85 : (holding ? 0.65 : 0.25), 14, dt);
      setHandCurl(r, (holdingToy ? 0.90 : (holding ? 0.98 : 0.32)) + pullR * 0.35, holding ? 0.2 : now * 1.2);
    }

    camera.updateMatrixWorld(true);
    if (state.lanternPicked && hands.left && hands.left.wrist) {
      hands.left.wrist.updateWorldMatrix(true, false);
      _gripWorld.set(0, -0.01, -0.10).applyMatrix4(hands.left.wrist.matrixWorld);
      _gripLocal.copy(_gripWorld);
      camera.worldToLocal(_gripLocal);
      heldRoot.position.set(_gripLocal.x, _gripLocal.y - 0.39, _gripLocal.z);
    }
    const rightHeld = heldInvType();
    if (matchboxHeld && rightHeld === "lighter" && hands.right && hands.right.wrist) {
      hands.right.wrist.updateWorldMatrix(true, false);
      _gripWorld.set(0, -0.01, -0.09).applyMatrix4(hands.right.wrist.matrixWorld);
      _gripLocal.copy(_gripWorld);
      camera.worldToLocal(_gripLocal);
      matchboxHeld.position.set(_gripLocal.x, _gripLocal.y - 0.015, _gripLocal.z);
    }
    if (rightHeld === "santa" && hands.right && hands.right.wrist) {
      hands.right.wrist.updateWorldMatrix(true, false);
      _gripWorld.set(0, -0.01, -0.09).applyMatrix4(hands.right.wrist.matrixWorld);
      _gripLocal.copy(_gripWorld);
      camera.worldToLocal(_gripLocal);
      toyHeld.position.set(_gripLocal.x, _gripLocal.y - 0.11, _gripLocal.z);
    }
    if (keyHeldObj && rightHeld === "key" && !state.keyUsed && hands.right && hands.right.wrist) {
      hands.right.wrist.updateWorldMatrix(true, false);
      _gripWorld.set(0, -0.01, -0.09).applyMatrix4(hands.right.wrist.matrixWorld);
      _gripLocal.copy(_gripWorld);
      camera.worldToLocal(_gripLocal);
      keyHeldObj.position.copy(_gripLocal);
    }
    if (batteryHeld && rightHeld === "battery" && hands.right && hands.right.wrist) {
      hands.right.wrist.updateWorldMatrix(true, false);
      _gripWorld.set(0, -0.01, -0.09).applyMatrix4(hands.right.wrist.matrixWorld);
      _gripLocal.copy(_gripWorld);
      camera.worldToLocal(_gripLocal);
      batteryHeld.position.set(_gripLocal.x, _gripLocal.y - 0.06, _gripLocal.z);
    }
    if (woodLogHeld && rightHeld === "woodlog" && hands.right && hands.right.wrist) {
      hands.right.wrist.updateWorldMatrix(true, false);
      _gripWorld.set(0, -0.01, -0.09).applyMatrix4(hands.right.wrist.matrixWorld);
      _gripLocal.copy(_gripWorld);
      camera.worldToLocal(_gripLocal);
      woodLogHeld.position.set(_gripLocal.x, _gripLocal.y - 0.03, _gripLocal.z);
    }
    if (gunHandleHeld && rightHeld === "gunhandle" && hands.right && hands.right.wrist) {
      hands.right.wrist.updateWorldMatrix(true, false);
      _gripWorld.set(0, -0.01, -0.09).applyMatrix4(hands.right.wrist.matrixWorld);
      _gripLocal.copy(_gripWorld);
      camera.worldToLocal(_gripLocal);
      gunHandleHeld.position.set(_gripLocal.x, _gripLocal.y + 0.02, _gripLocal.z);
    }
    if (rightHeld && upHeldModels[rightHeld] && hands.right && hands.right.wrist) {
      hands.right.wrist.updateWorldMatrix(true, false);
      _gripWorld.set(0, -0.01, -0.09).applyMatrix4(hands.right.wrist.matrixWorld);
      _gripLocal.copy(_gripWorld);
      camera.worldToLocal(_gripLocal);
      const hm = upHeldModels[rightHeld];
      const kick = rightHeld === "gun" && state.gunRecoilT > 0 ? Math.sin((state.gunRecoilT / 0.22) * Math.PI) : 0;
      const yOff = rightHeld === "antidote" ? -0.10 : (rightHeld === "carrot" ? -0.02 : (rightHeld === "gun" ? 0.02 + kick * 0.03 : 0.0));
      hm.position.set(_gripLocal.x, _gripLocal.y + yOff, _gripLocal.z + kick * 0.10);
      if (rightHeld === "gun") hm.rotation.set(-0.10 + kick * 0.24, Math.PI * 0.5 - 0.12, 0.03);
    }
  }

  function updateLanternVisual(parts, on, now) {
    if (!parts) return;
    const flick = 0.5 + 0.5 * Math.sin(now * 17.3 + Math.sin(now * 6.1) * 1.4);
    parts.flame.visible = on;
    parts.core.visible = on;
    parts.halo.visible = on;
    parts.glassMat.emissiveIntensity = on ? 2.6 : 0.0;
    parts.glassMat.opacity = on ? 0.66 : 0.5;
    if (on) {
      parts.flame.scale.set(0.9 + 0.14 * flick, 0.86 + 0.24 * flick, 0.9 + 0.14 * flick);
      parts.halo.scale.setScalar(0.88 + 0.24 * flick);
    }
  }

  function updateHeldAndLantern(dt, now) {
    syncHeldState();
    updateHandsPose(dt, now);
    const rightHeld = heldInvType();
    const showRight = phase === "play" && !state.hidden;
    heldRoot.visible = state.lanternPicked && !state.hidden;
    if (matchboxHeld) matchboxHeld.visible = showRight && rightHeld === "lighter";
    toyHeld.visible = showRight && rightHeld === "santa";
    if (keyHeldObj) keyHeldObj.visible = showRight && rightHeld === "key" && !state.keyUsed;
    if (batteryHeld) batteryHeld.visible = showRight && rightHeld === "battery";
    if (woodLogHeld) woodLogHeld.visible = showRight && rightHeld === "woodlog";
    if (gunHandleHeld) gunHandleHeld.visible = showRight && rightHeld === "gunhandle";
    for (const k in upHeldModels) {
      if (upHeldModels[k]) upHeldModels[k].visible = showRight && rightHeld === k;
    }

    const wallLit = !state.lanternPicked && state.lanternLitOnWall;
    const heldLit = state.lanternPicked && state.lanternOn;
    updateLanternVisual(lanternWallParts, wallLit, now);
    updateLanternVisual(lanternParts, heldLit, now);

    if (heldLit) {
      camera.localToWorld(_heldLightPos.set(heldRoot.position.x, heldRoot.position.y + 0.21, heldRoot.position.z));
      lights.lantern.position.copy(_heldLightPos);
      // dim the glow while tucked under the bed so the bed frame isn't blown out
      const hiddenDim = 1 - 0.78 * smoothstep(state.hideBlend);
      let dyingMul = 1;
      if (state.lanternDying) {
        const dtFrac = clamp(state.lanternDyingT / 0.85, 0, 1);
        const burst = Math.sin(now * 52.0) * Math.sin(now * 19.0);
        dyingMul = burst > -0.15 ? (1 - dtFrac * 0.75) : 0.08;
      }
      lights.lantern.intensity = (5.2 + 0.55 * Math.sin(now * 13.0) + 0.3 * Math.sin(now * 29.0)) * hiddenDim * dyingMul;
      lights.fill.intensity = 0.16;
    } else if (wallLit) {
      lights.lantern.position.set(LANTERN_WALL.x - 0.12, LANTERN_WALL.y + 0.28, LANTERN_WALL.z);
      lights.lantern.intensity = 4.6 + 0.45 * Math.sin(now * 13.0) + 0.22 * Math.sin(now * 27.0);
      lights.fill.intensity = 0.20;
    } else {
      lights.lantern.intensity = 0;
      lights.fill.intensity = (state.inUpstairs || (player.baseY || 0) >= 1.85) ? 0.04 : (state.inRoom2 ? (state.fireLit ? 0.32 : 0.08) : 0.32);
    }
  }

  function updateDeadLanternAndFire(dt, now) {
    if (state.lanternDying) {
      const prevT = state.lanternDyingT;
      state.lanternDyingT += dt;
      if (prevT < 0.14 && state.lanternDyingT >= 0.14) audio.lanternToggle(false);
      if (prevT < 0.52 && state.lanternDyingT >= 0.52) audio.lanternToggle(false);
      if (state.lanternDyingT >= 0.85) {
        state.lanternDying = false;
        state.lanternDiedInHall = true;
        if (heldRoot && deadLanternObj) {
          camera.updateMatrixWorld(true);
          heldRoot.getWorldPosition(lanternDeadDrop.from);
          const tx = clamp(player.x - Math.sin(player.yaw) * 0.45, -4.4, 4.4);
          const tz = clamp(player.z - Math.cos(player.yaw) * 0.45, -14.8, -4.2);
          lanternDeadDrop.to.set(tx, 0.075, tz);
          lanternDeadDrop.rotY = player.yaw + 0.45;
          lanternDeadDrop.t = 0;
          lanternDeadDrop.active = true;
          deadLanternObj.position.copy(lanternDeadDrop.from);
          deadLanternObj.rotation.set(0.2, lanternDeadDrop.rotY, 0.1);
          deadLanternObj.visible = true;
        }
        state.lanternPicked = false;
        state.lanternOn = false;
        heldRoot.visible = false;
        audio.lanternDrop();
        saveProgressFromState();
        say("Me", "speaker-me", "No wonder. Wtf happened to this old shit?", 4.2);
        refreshObjective();
      }
    }
    if (lanternDeadDrop.active && deadLanternObj) {
      lanternDeadDrop.t += dt;
      const k = clamp(lanternDeadDrop.t / lanternDeadDrop.dur, 0, 1);
      const e = k * k;
      deadLanternObj.position.set(
        lerp(lanternDeadDrop.from.x, lanternDeadDrop.to.x, k),
        lerp(lanternDeadDrop.from.y, lanternDeadDrop.to.y, e) + Math.sin(k * Math.PI) * 0.06,
        lerp(lanternDeadDrop.from.z, lanternDeadDrop.to.z, k)
      );
      deadLanternObj.rotation.set(lerp(0.2, 1.48, k), lanternDeadDrop.rotY, lerp(0.1, 0.35, k));
      if (k >= 1) {
        lanternDeadDrop.active = false;
        deadLanternObj.position.copy(lanternDeadDrop.to);
        deadLanternObj.rotation.set(1.48, lanternDeadDrop.rotY, 0.35);
      }
    }

    // Fireplace warm flickering flames & glow
    const targetGlow = state.fireLit ? 1 : 0;
    state.fireGlow = damp(state.fireGlow, targetGlow, 2.8, dt);
    const fg = state.fireGlow;
    if (fireFxGroup) {
      fireFxGroup.visible = fg > 0.01;
      const sprites = fireFxGroup.userData.sprites || [];
      for (let i = 0; i < sprites.length; i++) {
        const sp = sprites[i];
        const b = sp.userData.base;
        const n1 = Math.sin(now * (9.5 + i * 2.1) + i * 1.7);
        const n2 = Math.cos(now * (14.2 - i * 1.8) + i * 2.3);
        sp.position.set(b.fx + n2 * 0.012, b.fy + Math.abs(n1) * 0.025, b.fz + n1 * 0.012);
        sp.scale.set(b.sx * (0.90 + 0.14 * n2) * fg, b.sy * (0.88 + 0.22 * n1) * fg, 1);
        sp.material.opacity = b.op * fg * (0.86 + 0.14 * n1);
      }
    }
    if (lights.firePoint) {
      const flick = 0.88 + 0.10 * Math.sin(now * 12.7) + 0.06 * Math.sin(now * 27.3);
      lights.firePoint.intensity = 9.2 * fg * flick;
    }
  }

  // ---------------------------------------------------------------------------
  // Door angle -> light strips, open pool, cold doorway light & hemi boost
  // ---------------------------------------------------------------------------
  function updateDoorAndLight(dt, now) {
    if (state.doorUnlocked && state.eventPhase !== "santa" && phase === "play") {
      state.doorAngle = clamp(state.doorAngle + dt * 1.48, 0, state.doorTarget || DOOR_OPEN_ANGLE);
    }
    if (doorGroup) doorGroup.rotation.y = state.doorAngle;
    const openAmt = clamp(state.doorAngle / 1.55, 0, 1);
    state.openPool = damp(state.openPool, openAmt, 9, dt);
    if (doorStripes) { doorStripes.visible = false; doorStripes.material.opacity = 0; }
    if (doorOpenPool) { doorOpenPool.visible = false; doorOpenPool.material.opacity = 0; }
    lights.doorCold.intensity = 0;
    lights.doorLow.intensity = 0;
    if (lights.room2) {
      if (!state.doorUnlocked) {
        lights.room2.intensity = 0;
      } else if (state.fireLit || state.fireGlow > 0.02) {
        lights.room2.color.setRGB(
          lerp(0x55 / 255, 0xff / 255, state.fireGlow),
          lerp(0x64 / 255, 0xd4 / 255, state.fireGlow),
          lerp(0x7c / 255, 0x9c / 255, state.fireGlow)
        );
        lights.room2.intensity = lerp(0.14, 1.95 + 0.14 * Math.sin(now * 11.4), state.fireGlow);
      } else {
        lights.room2.color.setHex(0x4b5870);
        lights.room2.intensity = state.lanternDiedInHall ? 0.12 : 0.26;
      }
    }
    const inUpper = state.inUpstairs || state.inOutside || (player.baseY || 0) >= 1.85;
    const mainD = upstairs && upstairs.doors && upstairs.doors.Upstairs_Main_Door ? Math.abs(upstairs.doors.Upstairs_Main_Door.angle) : 0;
    const outsideVis = state.inOutside ? 1.0 : (inUpper && mainD > 0.05 && player.z > -14.5 ? clamp(mainD / 1.55, 0, 1) * 0.85 : 0.0);
    lights.hemi.intensity = outsideVis > 0.05
      ? lerp(0.11, 0.72, outsideVis)
      : (inUpper ? 0.11 : (0.20 + 0.15 * state.openPool + 0.14 * (state.fireGlow || 0)));
    if (lights.hemi.color) {
      lights.hemi.color.setRGB(
        lerp(0x4a / 255, 0xc8 / 255, outsideVis),
        lerp(0x3a / 255, 0xd2 / 255, outsideVis),
        lerp(0x2c / 255, 0xe0 / 255, outsideVis)
      );
    }
    if (scene) {
      const targetFar = outsideVis > 0.02 ? 260 : 45;
      if (camera && Math.abs(camera.far - targetFar) > 1) {
        camera.far = targetFar;
        camera.updateProjectionMatrix();
      }
      if (renderer && renderer.shadowMap) {
        const wantShadow = outsideVis > 0.05;
        if (!renderer.shadowMap.enabled) {
          renderer.shadowMap.enabled = true;
          renderer.shadowMap.type = T.PCFShadowMap;
        }
        if (renderer.shadowMap.autoUpdate !== wantShadow) {
          renderer.shadowMap.autoUpdate = wantShadow;
          if (wantShadow) renderer.shadowMap.needsUpdate = true;
        }
      }
      const bgR = lerp(0x02 / 255, 0xb8 / 255, outsideVis);
      const bgG = lerp(0x02 / 255, 0xc6 / 255, outsideVis);
      const bgB = lerp(0x03 / 255, 0xd4 / 255, outsideVis);
      if (scene.background && scene.background.setRGB) scene.background.setRGB(bgR, bgG, bgB);
      if (scene.fog) {
        if (scene.fog.color && scene.fog.color.setRGB) scene.fog.color.setRGB(bgR, bgG, bgB);
        scene.fog.density = lerp(0.052, 0.0032, outsideVis);
      }
      const r1Meshes = scene.userData.r1RoomMeshes;
      if (r1Meshes) {
        const hideR1 = !!(state.inOutside || state.inUpstairs || (player.baseY || 0) >= 1.85);
        for (let i = 0; i < r1Meshes.length; i++) r1Meshes[i].visible = !hideR1;
      }
    }
    if (door3Obj && door3Obj.doorGroup) {
      const target3 = (state.door3Open && phase === "play") ? door3Obj.openAngle : 0;
      if (state.door3Angle < target3) state.door3Angle = Math.min(target3, state.door3Angle + dt * 2.2);
      else if (state.door3Angle > target3) state.door3Angle = Math.max(target3, state.door3Angle - dt * 2.2);
      door3Obj.doorGroup.rotation.y = state.door3Angle;
    }
    for (let i = 0; i < r2Cages.length; i++) {
      const c = r2Cages[i];
      const tgt = c.open ? 1.65 : 0;
      if (c.angle < tgt) c.angle = Math.min(tgt, c.angle + dt * 3.0);
      else if (c.angle > tgt) c.angle = Math.max(tgt, c.angle - dt * 3.0);
      if (c.door) c.door.rotation.y = c.angle;
      if (c.padlock) c.padlock.visible = !state.cagesUnlocked[i];
      if (c.antlers) c.antlers.visible = !state.kidsCured[i];
    }
    if (r2Root) r2Root.updateMatrixWorld(true);
  }


  // Room 2 Santa distraction, 40s stair timer, hunting, and upstairs ambush
  // ---------------------------------------------------------------------------
  const _r2LosRay = new T.Raycaster();
  const _r2LosOrig = new T.Vector3();
  const _r2LosDir = new T.Vector3();

  function pickR2SantaSpawn() {
    const candidates = [
      { x: -3.45, z: -13.10 },
      { x: -3.45, z: -9.00 },
      { x: -3.20, z: -4.60 },
      { x: 2.75, z: -14.10 }
    ];
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    let best = candidates[0], bestScore = -1e9;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const dx = c.x - player.x, dz = c.z - player.z;
      const dist = Math.hypot(dx, dz);
      const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
      // Strongly prefer spots behind or out of direct view and well away from player
      const behindBonus = dot <= 0.12 ? 12.0 : (1.0 - dot) * 3.0;
      const distBonus = Math.min(dist, 11.0) + (dist >= 4.2 ? 6.0 : -10.0);
      const score = behindBonus + distBonus;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  }

  function r2SantaHitsTable(x, z, r) {
    const tx = clamp(x, -1.14, 1.14), tz = clamp(z, -11.04, -6.56);
    return (x - tx) * (x - tx) + (z - tz) * (z - tz) < r * r;
  }

  function r2SantaWaypoint(sx, sz, tx, tz) {
    // Route cleanly around the center worktable if direct segment crosses it
    let hitsMid = false;
    for (let i = 1; i <= 5; i++) {
      const k = i / 6;
      if (r2SantaHitsTable(lerp(sx, tx, k), lerp(sz, tz, k), 0.44)) { hitsMid = true; break; }
    }
    if (!hitsMid) return { x: tx, z: tz };
    const corners = [
      { x: 1.95, z: -6.05 },
      { x: 1.95, z: -11.45 },
      { x: -1.95, z: -6.05 },
      { x: -1.95, z: -11.45 }
    ];
    let bestC = corners[0], bestLen = 1e9;
    for (let i = 0; i < corners.length; i++) {
      const c = corners[i];
      const len = Math.hypot(c.x - sx, c.z - sz) + Math.hypot(tx - c.x, tz - c.z);
      if (len < bestLen) { bestLen = len; bestC = c; }
    }
    return bestC;
  }

  function santaSeesPlayerR2() {
    if (!santa.group || !santa.group.visible) return false;
    const pBase = player.baseY || 0;
    if (pBase >= 1.85) return false; // safely upstairs on balcony / Room 3
    // Standing anywhere in Room 2 while Santa is coming, at the train, or roaming lets him sense you; crouch (C) to stay hidden
    return !state.crouching;
  }

  function r2EntrancePointAt(t) {
    // Exact 5.0s choreography: open balcony door -> cross balcony -> climb down stairs -> stand in front of train
    const pts = [
      { t: 0.00, x: -5.55, y: 2.60, z: -14.62 },
      { t: 1.00, x: -4.25, y: 2.60, z: -14.50 },
      { t: 2.05, x:  3.05, y: 2.60, z: -14.20 },
      { t: 2.35, x:  3.05, y: 2.60, z: -13.68 },
      { t: 3.85, x:  3.05, y: 0.00, z: -10.20 },
      { t: 5.00, x:  2.95, y: 0.00, z:  -6.92 }
    ];
    if (t <= 0) return pts[0];
    if (t >= 5.0) return pts[pts.length - 1];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (t >= a.t && t <= b.t) {
        const k = (t - a.t) / (b.t - a.t);
        const z = lerp(a.z, b.z, k);
        const x = lerp(a.x, b.x, k);
        const y = (i === 3) ? clamp((-10.20 - z) / 3.44, 0, 1) * 2.60 : lerp(a.y, b.y, k);
        return { x, y, z };
      }
    }
    return pts[pts.length - 1];
  }

  const R2_ROAM_PTS = [
    { x:  1.95, z:  -6.05 },
    { x:  2.05, z: -11.55 },
    { x: -2.05, z: -11.55 },
    { x: -2.05, z:  -6.05 }
  ];

  function startR2SantaRoam(keepCurrentPos) {
    if (!santa.group || state.santaDowned) return;
    state.upSantaPhase = "idle";
    state.r2SantaPhase = "roam";
    state.r2RoamIdx = state.r2RoamIdx || 0;
    state.r2SantaWalkT = 0;
    state.r2SantaStepDist = 0;
    state.r2SantaBellT = 0;
    santa.group.visible = true;
    santa.head.rotation.set(0, 0, 0);
    santa.armL.rotation.set(0, 0, -0.24);
    santa.armR.rotation.set(0, 0, 0.24);
    if (santa.bat) santa.bat.rotation.set(Math.PI * 0.38, 0, 0);
    if (santa.eyeLight) santa.eyeLight.intensity = 1.35;
    if (!keepCurrentPos) {
      const sp = R2_ROAM_PTS[0];
      santa.group.position.set(sp.x, 0, sp.z);
      santa.group.rotation.set(0, 0, 0);
      state.r2RoamIdx = 1;
    } else {
      santa.group.position.y = 0;
    }
    setBootStep(santa.bootLParts, 0);
    setBootStep(santa.bootRParts, 0);
  }

  function startR2TrainDistraction() {
    if (!santa.group) return;
    state.door3Open = true;
    audio.doorCreak();
    santa.group.visible = true;
    santa.group.position.set(-5.55, 2.60, -14.62);
    santa.group.rotation.set(0, Math.PI * 0.5, 0);
    santa.head.rotation.set(0, 0, 0);
    santa.armL.rotation.set(0, 0, -0.24);
    santa.armR.rotation.set(0, 0, 0.24);
    if (santa.bat) santa.bat.rotation.set(Math.PI * 0.38, 0, 0);
    if (santa.eyeLight) santa.eyeLight.intensity = 1.35;
    setBootStep(santa.bootLParts, 0);
    setBootStep(santa.bootRParts, 0);

    state.r2SantaPhase = "to_train";
    state.r2EntranceT = 0;
    state.r2SantaWalkT = 0;
    state.r2SantaStepDist = 0;
    state.r2SantaBellT = 0;
    state.r2DistractTimer = 40.0;
    state.r2DistractTickSec = 41;
    state.r2StairsCleared = false;
    audio.bell(0.85);
    audio.heavyStep(0.6);
  }

  function moveR2SantaToward(tx, tz, targetBaseY, speed, dt) {
    const sx = santa.group.position.x, sy = santa.group.position.y, sz = santa.group.position.z;
    const canClimb = state.gunCrafted || state.upSantaPhase === "climb";
    const wantUpper = targetBaseY > 0.35 && canClimb;
    const onStairsNow = sx >= 2.15 && sx <= 3.95 && sz >= -13.72 && sz <= -10.16 && (sy > 0.04 || (wantUpper && sz >= -10.60));
    const onBalconyNow = sy >= 2.25 && sz <= -13.64;

    let wp;
    if (onBalconyNow) {
      if (wantUpper && targetBaseY >= 1.85) {
        const bx = clamp(tx, -4.55, 3.68);
        const bz = clamp(tz, bx > 2.55 ? -14.48 : -14.95, -13.92);
        wp = { x: bx, z: bz };
      } else if (wantUpper) {
        wp = { x: clamp(tx, 2.42, 3.68), z: Math.max(tz, -13.60) };
      } else {
        wp = { x: 3.05, z: -13.60 };
      }
    } else if (onStairsNow) {
      if (wantUpper && targetBaseY >= 1.85) {
        wp = { x: 3.05, z: -14.12 };
      } else if (wantUpper) {
        wp = { x: clamp(tx, 2.42, 3.68), z: tz };
      } else {
        wp = { x: 3.05, z: -9.85 };
      }
    } else {
      // Ground floor
      if (wantUpper) {
        const entryZ = (sz < -10.25 && sx < 2.15) ? -9.55 : -10.18;
        wp = r2SantaWaypoint(sx, sz, 3.05, entryZ);
      } else {
        wp = r2SantaWaypoint(sx, sz, tx, tz);
      }
    }

    const dx = wp.x - sx, dz = wp.z - sz;
    const d = Math.hypot(dx, dz);
    if (d > 0.03) {
      const step = Math.min(d, speed * dt);
      let nx = sx + (dx / d) * step;
      let nz = sz + (dz / d) * step;
      nx = clamp(nx, -4.55, 4.45);
      nz = clamp(nz, -14.95, -3.95);
      if (sy <= 0.15 && r2SantaHitsTable(nx, sz, 0.42)) nx = sx;
      if (sy <= 0.15 && r2SantaHitsTable(nx, nz, 0.42)) nz = sz;

      let nextY = 0;
      const enteringStairsUp = nx >= 2.15 && nx <= 3.95 && nz <= -10.16 && nz >= -13.72 && (sy > 0.04 || (wantUpper && sz >= -10.80));
      const reachingBalconyFromStairs = nx >= 2.15 && nx <= 3.95 && nz < -13.64 && nz >= -15.05 && sy >= 1.80;
      if ((onBalconyNow && (nz <= -13.64 || nx < 2.35)) || reachingBalconyFromStairs) {
        nextY = 2.60;
        if (nx > 2.55) nz = Math.max(nz, -14.48);
        if (nx < 2.35 || (wantUpper && targetBaseY >= 1.85)) {
          nz = Math.min(nz, -13.92);
        }
      } else if (enteringStairsUp) {
        nx = clamp(nx, 2.40, 3.68);
        nextY = clamp((-10.20 - nz) / 3.44, 0, 1) * 2.60;
      }

      const moved = Math.hypot(nx - sx, nz - sz);
      santa.group.position.x = nx;
      santa.group.position.z = nz;
      santa.group.position.y = nextY;
      const aimYaw = Math.atan2(dx, dz);
      santa.group.rotation.y = angleLerp(santa.group.rotation.y, aimYaw, clamp(dt * 9.0, 0, 1));
      state.r2SantaWalkT += dt * (speed * 2.8);
      const sw = Math.sin(state.r2SantaWalkT);
      setBootStep(santa.bootLParts, sw);
      setBootStep(santa.bootRParts, -sw);
      santa.armL.rotation.x = -sw * 0.42;
      santa.armR.rotation.x = sw * 0.42;
      state.r2SantaStepDist += moved;
      if (state.r2SantaStepDist >= 0.72) {
        state.r2SantaStepDist = 0;
        audio.heavyStep(clamp(1.1 - Math.hypot(player.x - nx, player.z - nz) / 14, 0.25, 0.9));
      }
    }
    return Math.hypot(tx - santa.group.position.x, tz - santa.group.position.z);
  }

  function updateR2Santa(dt, now) {
    if ((state.inRoom2 || state.inUpstairs || player.z < -3.72) && state.trainDistractionUsed && !state.gunCrafted && !state.santaDowned && state.r2SantaPhase === "idle" && state.upSantaPhase === "idle") {
      startR2SantaRoam(false);
    }
    const p = state.r2SantaPhase;
    if (!p || p === "idle" || !santa.group) return;

    if (p === "door3_ambush") {
      state.r2AmbushT += dt;
      const t = state.r2AmbushT;
      santa.group.visible = true;
      santa.group.position.x = lerp(-5.66, -5.22, clamp(t / 1.15, 0, 1));
      const sw = Math.sin(t * 9.0) * (t < 1.1 ? 0.6 : 0);
      setBootStep(santa.bootLParts, sw);
      setBootStep(santa.bootRParts, -sw);
      if (t >= 1.35) {
        state.r2SantaPhase = "idle";
        startCaught({ x: -5.18, y: 2.60, z: -14.62 });
      }
      return;
    }

    // Touch kill check across active Room 2 patrol/chase states
    const distToPlayer = Math.hypot(player.x - santa.group.position.x, player.z - santa.group.position.z);
    if (distToPlayer < 0.98 && Math.abs((player.baseY || 0) - santa.group.position.y) < 1.35) {
      state.r2SantaPhase = "idle";
      startCaught();
      return;
    }

    if (p === "to_train") {
      state.r2EntranceT += dt;
      state.r2SantaBellT += dt;
      if (state.r2SantaBellT >= 1.65) {
        state.r2SantaBellT = 0;
        audio.bell(0.65);
      }
      const prevX = santa.group.position.x, prevZ = santa.group.position.z;
      const pt = r2EntrancePointAt(state.r2EntranceT);
      santa.group.position.set(pt.x, pt.y, pt.z);
      const stepDx = pt.x - prevX, stepDz = pt.z - prevZ;
      const moved = Math.hypot(stepDx, stepDz);
      if (moved > 0.001) {
        const aimYaw = Math.atan2(stepDx, stepDz);
        santa.group.rotation.y = angleLerp(santa.group.rotation.y, aimYaw, clamp(dt * 10.0, 0, 1));
      }
      state.r2SantaWalkT += dt * 11.5;
      const sw = Math.sin(state.r2SantaWalkT);
      setBootStep(santa.bootLParts, sw);
      setBootStep(santa.bootRParts, -sw);
      santa.armL.rotation.x = -sw * 0.44;
      santa.armR.rotation.x = sw * 0.44;
      state.r2SantaStepDist += moved;
      if (state.r2SantaStepDist >= 0.75) {
        state.r2SantaStepDist = 0;
        audio.heavyStep(clamp(1.1 - Math.hypot(player.x - pt.x, player.z - pt.z) / 14, 0.28, 0.92));
      }

      // If player stays standing once Santa comes out into view (t >= 1.2s), Santa senses them and hunts to kill
      if (state.r2EntranceT >= 1.20 && santaSeesPlayerR2()) {
        state.r2SantaPhase = "hunting";
        audio.bell(0.95);
        audio.killScare();
        if (santa.eyeLight) santa.eyeLight.intensity = 2.0;
        return;
      }
      if (state.r2EntranceT >= 5.0) {
        state.r2SantaPhase = "at_train";
        state.r2DistractTimer = 40.0;
        state.r2DistractTickSec = 41;
        setBootStep(santa.bootLParts, 0);
        setBootStep(santa.bootRParts, 0);
        santa.armL.rotation.x = 0;
        santa.armR.rotation.x = 0;
        santa.group.rotation.y = Math.atan2(3.15 - pt.x, -5.45 - pt.z);
      }
    } else if (p === "at_train") {
      const aimTrain = Math.atan2(3.15 - santa.group.position.x, -5.45 - santa.group.position.z);
      santa.group.rotation.y = angleLerp(santa.group.rotation.y, aimTrain, clamp(dt * 6.0, 0, 1));
      santa.head.rotation.y = Math.sin(now * 1.4) * 0.22;
      santa.head.rotation.x = 0.22;

      if ((player.baseY || 0) >= 2.35 && player.z <= -13.60) {
        state.r2StairsCleared = true;
      }
      if (santaSeesPlayerR2()) {
        state.r2SantaPhase = "hunting";
        audio.bell(0.95);
        audio.killScare();
        if (santa.eyeLight) santa.eyeLight.intensity = 2.0;
        return;
      }
      state.r2DistractTimer = Math.max(0, state.r2DistractTimer - dt);
      const sec = Math.ceil(state.r2DistractTimer - 0.0001);
      if (!state.r2StairsCleared && sec !== state.r2DistractTickSec) {
        state.r2DistractTickSec = sec;
        if (sec > 0 && sec <= 10) audio.tick(sec <= 5);
      }
      if (state.r2DistractTimer <= 0.0001) {
        state.trainRunning = false;
        state.trainSpeed = 0;
        if (!state.gunCrafted && (state.inUpstairs || (player.baseY || 0) >= 1.85)) {
          startR2SantaRoam(true);
        } else {
          state.r2SantaPhase = "hunting";
          audio.bell(0.95);
          audio.heavyStep(0.9);
          audio.killScare();
          if (santa.eyeLight) santa.eyeLight.intensity = 2.0;
        }
      }
    } else if (p === "roam") {
      santa.head.rotation.set(0, 0, 0);
      if ((player.baseY || 0) >= 2.35 && player.z <= -13.60) {
        state.r2StairsCleared = true;
      }
      state.r2SantaBellT += dt;
      if (state.r2SantaBellT >= 2.45) {
        state.r2SantaBellT = 0;
        const dHall = Math.hypot(player.x - santa.group.position.x, player.z - santa.group.position.z);
        audio.bell(clamp(0.95 - dHall / 18.0, 0.18, 0.78));
      }
      if ((player.baseY || 0) < 1.85 && santaSeesPlayerR2()) {
        state.r2SantaPhase = "hunting";
        audio.bell(0.95);
        audio.killScare();
        if (santa.eyeLight) santa.eyeLight.intensity = 2.0;
        return;
      }
      const wp = R2_ROAM_PTS[(state.r2RoamIdx || 0) % R2_ROAM_PTS.length];
      const rem = moveR2SantaToward(wp.x, wp.z, 0, 1.42, dt);
      if (rem < 0.45) {
        state.r2RoamIdx = ((state.r2RoamIdx || 0) + 1) % R2_ROAM_PTS.length;
      }
    } else if (p === "hunting") {
      santa.head.rotation.set(0, 0, 0);
      if ((player.baseY || 0) >= 2.35 && player.z <= -13.60) {
        state.r2StairsCleared = true;
      }
      if (!state.gunCrafted && (state.inUpstairs || (player.baseY || 0) >= 1.85)) {
        startR2SantaRoam(santa.group.position.y < 0.35);
        return;
      }
      moveR2SantaToward(player.x, player.z, player.baseY || 0, 2.38, dt);
    }
  }

  // ---------------------------------------------------------------------------
  // Upstairs Santa patrol, bell cues, stealth detection & knockdown
  // ---------------------------------------------------------------------------
  const UP_PATROL_PTS = [
    { x: -9.80, z: -6.40 },
    { x: -9.80, z: -9.20 },
    { x: -9.80, z: -13.00 },
    { x: -6.40, z: -12.80 },
    { x: -6.20, z: -10.50 }
  ];

  function startUpstairsSantaClimb() {
    if (!santa.group || state.santaDowned) return;
    if (state.upSantaPhase === "patrol" || state.upSantaPhase === "chase" || state.upSantaPhase === "climb") return;
    state.r2SantaPhase = "idle";
    state.upSantaPhase = "climb";
    state.upClimbStage = 0;
    state.upSantaLostT = 0;
    state.upSantaBellT = 0;
    state.upSantaWalkT = 0;
    state.upSantaStepDist = 0;
    state.door3Open = true;
    const curY = santa.group.position.y || 0;
    const inR2OrStairs = santa.group.visible && santa.group.position.z <= -3.90 && santa.group.position.x > -4.95;
    santa.group.visible = true;
    if (!inR2OrStairs) {
      santa.group.position.set(1.95, 0, -6.05);
      santa.group.rotation.set(0, 0, 0);
    } else if (curY >= 2.48 && santa.group.position.z <= -13.68) {
      state.upClimbStage = 1;
    }
    santa.head.rotation.set(0, 0, 0);
    santa.armL.rotation.set(0, 0, -0.24);
    santa.armR.rotation.set(0, 0, 0.24);
    if (santa.bat) santa.bat.rotation.set(Math.PI * 0.38, 0, 0);
    if (santa.eyeLight) santa.eyeLight.intensity = 1.55;
    setBootStep(santa.bootLParts, 0);
    setBootStep(santa.bootRParts, 0);
    audio.bell(0.88);
    audio.heavyStep(0.65);
  }

  function startUpstairsSantaPatrol() {
    if (!santa.group || state.santaDowned) return;
    state.r2SantaPhase = "idle";
    state.upSantaPhase = "patrol";
    state.upSantaLostT = 0;
    state.upSantaBellT = 0;
    const farIdx = player.z > -9.5 ? 2 : 0;
    state.upPatrolIdx = (farIdx + 1) % UP_PATROL_PTS.length;
    const sp = UP_PATROL_PTS[farIdx];
    santa.group.visible = true;
    santa.group.position.set(sp.x, 2.60, sp.z);
    santa.group.rotation.set(0, 0, 0);
    santa.head.rotation.set(0, 0, 0);
    santa.armL.rotation.set(0, 0, -0.24);
    santa.armR.rotation.set(0, 0, 0.24);
    if (santa.bat) santa.bat.rotation.set(Math.PI * 0.38, 0, 0);
    if (santa.eyeLight) santa.eyeLight.intensity = 1.45;
    setBootStep(santa.bootLParts, 0);
    setBootStep(santa.bootRParts, 0);
  }

  function santaSeesPlayerUpstairs() {
    if (state.hidden || state.santaDowned || !santa.group || !santa.group.visible) return false;
    if ((player.baseY || 0) < 1.85 || player.x > -4.95) return false;
    const sx = santa.group.position.x, sz = santa.group.position.z;
    const dx = player.x - sx, dz = player.z - sz;
    const dist = Math.hypot(dx, dz);
    const maxSight = state.crouching ? 3.2 : 9.5;
    if (dist > maxSight) return false;
    if (state.crouching && dist > 1.25) {
      const fx = Math.sin(santa.group.rotation.y), fz = Math.cos(santa.group.rotation.y);
      const dot = (dx * fx + dz * fz) / Math.max(0.01, dist);
      if (dot < 0.32) return false;
    }
    _r2LosOrig.set(sx, 4.05, sz);
    const targetY = (player.baseY || 2.60) + (state.crouching ? 0.90 : 1.50);
    _r2LosDir.set(dx, targetY - 4.05, dz).normalize();
    _r2LosRay.set(_r2LosOrig, _r2LosDir);
    _r2LosRay.near = 0.1;
    _r2LosRay.far = Math.max(0.15, dist - 0.18);
    const blockers = rayOccluders.slice();
    if (upstairs && upstairs.doorMeshes) {
      for (let i = 0; i < upstairs.doorMeshes.length; i++) blockers.push(upstairs.doorMeshes[i]);
    }
    const hits = _r2LosRay.intersectObjects(blockers, false);
    return hits.length === 0;
  }

  function moveUpSantaToward(tx, tz, speed, dt) {
    const sx = santa.group.position.x, sz = santa.group.position.z;
    const dx = tx - sx, dz = tz - sz;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) return dist;
    const step = Math.min(dist, speed * dt);
    const vx = (dx / dist) * step, vz = (dz / dist) * step;
    let nx = sx, nz = sz;
    if (!upstairs || !upstairs.isBlocked(sx + vx, sz, 2.60)) nx = sx + vx;
    if (!upstairs || !upstairs.isBlocked(nx, sz + vz, 2.60)) nz = sz + vz;
    if (nx === sx && nz === sz && upstairs) {
      const altX = (dx >= 0 ? 1 : -1) * step * 0.65;
      const altZ = (dz >= 0 ? 1 : -1) * step * 0.65;
      if (!upstairs.isBlocked(sx + altX, sz, 2.60)) nx = sx + altX;
      if (!upstairs.isBlocked(nx, sz + altZ, 2.60)) nz = sz + altZ;
    }
    const moved = Math.hypot(nx - sx, nz - sz);
    santa.group.position.set(nx, 2.60, nz);
    const aimYaw = Math.atan2(dx, dz);
    santa.group.rotation.y = angleLerp(santa.group.rotation.y, aimYaw, clamp(dt * 9.0, 0, 1));
    state.upSantaWalkT += dt * (speed * 2.9);
    const sw = Math.sin(state.upSantaWalkT);
    setBootStep(santa.bootLParts, sw);
    setBootStep(santa.bootRParts, -sw);
    santa.armL.rotation.x = -sw * 0.42;
    santa.armR.rotation.x = sw * 0.42;
    state.upSantaStepDist += moved;
    if (state.upSantaStepDist >= 0.72) {
      state.upSantaStepDist = 0;
      audio.heavyStep(clamp(1.05 - Math.hypot(player.x - nx, player.z - nz) / 14, 0.22, 0.88));
    }
    return Math.hypot(tx - nx, tz - nz);
  }

  function updateUpstairsSanta(dt) {
    if (!santa.group) return;
    if (state.santaDowned) {
      santa.group.visible = true;
      santa.group.position.y = state.santaDownedY != null ? state.santaDownedY : 2.76;
      santa.group.rotation.x = -Math.PI * 0.46;
      if (santa.eyeLight) santa.eyeLight.intensity = 0;
      setBootStep(santa.bootLParts, 0);
      setBootStep(santa.bootRParts, 0);
      return;
    }
    if (!state.gunCrafted) return;
    if (state.inUpstairs && state.upSantaPhase === "idle") {
      startUpstairsSantaClimb();
    }
    if (state.upSantaPhase === "idle" || !santa.group.visible) return;

    const distToPlayer = Math.hypot(player.x - santa.group.position.x, player.z - santa.group.position.z);
    if (!state.hidden && distToPlayer < 0.92 && Math.abs((player.baseY || 0) - santa.group.position.y) < 1.35) {
      state.upSantaPhase = "idle";
      startCaught();
      return;
    }

    if (state.upSantaPhase === "climb") {
      state.upSantaBellT += dt;
      if (state.upSantaBellT >= 1.85) {
        state.upSantaBellT = 0;
        audio.bell(clamp(1.0 - distToPlayer / 18.0, 0.22, 0.90));
      }
      const climbSpeed = 1.50;
      if (state.upClimbStage === 0) {
        moveR2SantaToward(3.05, -14.35, 2.60, climbSpeed, dt);
        if (santa.group.position.y >= 2.48 && santa.group.position.z <= -13.68) {
          state.upClimbStage = 1;
          state.door3Open = true;
          audio.santaOpenDoor();
        }
      } else {
        const tx = -5.95, tz = -14.62;
        const sx = santa.group.position.x, sz = santa.group.position.z;
        const dx = tx - sx, dz = tz - sz;
        const rem = Math.hypot(dx, dz);
        if (rem <= 0.22) {
          santa.group.position.set(tx, 2.60, tz);
          state.upSantaPhase = "patrol";
          state.upPatrolIdx = 3;
        } else {
          const step = Math.min(rem, climbSpeed * dt);
          const nx = sx + (dx / rem) * step;
          const nz = sz + (dz / rem) * step;
          santa.group.position.set(nx, 2.60, nz);
          const aimYaw = Math.atan2(dx, dz);
          santa.group.rotation.y = angleLerp(santa.group.rotation.y, aimYaw, clamp(dt * 9.0, 0, 1));
          state.upSantaWalkT += dt * (climbSpeed * 2.9);
          const sw = Math.sin(state.upSantaWalkT);
          setBootStep(santa.bootLParts, sw);
          setBootStep(santa.bootRParts, -sw);
          santa.armL.rotation.x = -sw * 0.42;
          santa.armR.rotation.x = sw * 0.42;
          state.upSantaStepDist += step;
          if (state.upSantaStepDist >= 0.72) {
            state.upSantaStepDist = 0;
            audio.heavyStep(clamp(1.05 - Math.hypot(player.x - nx, player.z - nz) / 14, 0.25, 0.88));
          }
        }
      }
      return;
    }

    state.upSantaBellT += dt;
    if (state.upSantaBellT >= (state.upSantaPhase === "chase" ? 1.55 : 2.35)) {
      state.upSantaBellT = 0;
      audio.bell(clamp(1.0 - distToPlayer / 16.0, 0.22, 0.92));
    }

    const patrolSpeed = 1.55;
    const chaseSpeed = 2.10;
    if (santaSeesPlayerUpstairs()) {
      if (state.upSantaPhase !== "chase") audio.killScare();
      state.upSantaPhase = "chase";
      state.upSantaLostT = 0;
      if (santa.eyeLight) santa.eyeLight.intensity = 2.1;
    } else if (state.upSantaPhase === "chase") {
      state.upSantaLostT += dt;
      if (state.upSantaLostT >= 2.2 || state.hidden) {
        state.upSantaPhase = "patrol";
        if (santa.eyeLight) santa.eyeLight.intensity = 1.45;
      }
    }

    if (state.upSantaPhase === "chase") {
      moveUpSantaToward(player.x, player.z, chaseSpeed, dt);
    } else {
      const wp = UP_PATROL_PTS[state.upPatrolIdx % UP_PATROL_PTS.length];
      const rem = moveUpSantaToward(wp.x, wp.z, patrolSpeed, dt);
      if (rem < 0.45) {
        state.upPatrolIdx = (state.upPatrolIdx + 1) % UP_PATROL_PTS.length;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Subtitle, warning timer, Santa sequence and caught sequence
  // ---------------------------------------------------------------------------
  const WARN_TIME = 5.0;
  const DOOR_OPEN_ANGLE = 1.62;

  function say(speaker, cls, line, seconds) {
    setSubtitleSafe(speaker, cls || "", line);
    state.subtitleUntil = nowSec + (seconds == null ? 3.0 : seconds);
  }
  function clearSubtitle() {
    state.subtitleUntil = 0;
    setSubtitleSafe("", "", "");
  }
  function updateSubtitleTimer() {
    if (state.subtitleUntil && nowSec > state.subtitleUntil) {
      state.subtitleUntil = 0;
      setSubtitleSafe("", "", "");
    }
  }

  function updateDrawer(dt) {
    if (!state.drawerOpening) return;
    state.drawerT += dt;
    const k = clamp(state.drawerT / 0.55, 0, 1);
    const e = 1 - Math.pow(1 - k, 3);
    drawerGroup.position.z = DRAWER_CLOSED_Z + DRAWER_TRAVEL * e;
    if (k >= 1) {
      state.drawerOpening = false;
      state.drawerOpened = true;
    }
  }

  function startWarning() {
    state.eventPhase = "warning";
    state.eventT = 0;
    state.warnBeat = 0;
    state.timer = 0;
    state.warnedOnce = true;
    audio.bell(0.95);
    audio.heavyStep(0.5);
    say("Santa", "speaker-evil", "I'm coming down.", 2.3);
    refreshObjective();
    refreshInventoryUI();
  }

  function startSantaSequence() {
    state.eventPhase = "santa";
    state.eventT = 0;
    state.warnBeat = 0;
    state.santaStepBeat = -1;
    state.santaBellBeat = 0;
    state.santaClosed = false;
    state.timer = 0;
    state.hidden = true;
    resetKeys();
    ui.warning.classList.add("hidden");
    clearSubtitle();
    flashHint("Don't move. Don't breathe.", 2.6);
    audio.santaOpenDoor();
    santa.group.visible = false;
    santa.group.position.set(0, 0, -4.35);
    santa.group.rotation.set(0, 0, 0);
    santa.head.rotation.set(0, 0, 0);
    santa.armL.rotation.set(0, 0, -0.24);
    santa.armR.rotation.set(0, 0, 0.24);
    if (santa.bat) santa.bat.rotation.set(Math.PI * 0.38, 0, 0);
    if (santa.eyeLight) santa.eyeLight.intensity = 0.95;
    setBootStep(santa.bootLParts, 0);
    setBootStep(santa.bootRParts, 0);
    setPromptSafe("");
    refreshObjective();
  }

  function santaPosAt(t) {
    if (t < 1.30) {
      const k = clamp((t - 0.50) / 0.80, 0, 1);
      return [lerp(0.0, 0.18, k), lerp(-4.35, -3.0, k)];
    }
    if (t < 2.35) {
      const k = (t - 1.30) / 1.05;
      return [lerp(0.18, 0.46, k), lerp(-3.0, -1.55, k)];
    }
    if (t < 3.40) {
      const k = (t - 2.35) / 1.05;
      return [lerp(0.46, 0.70, k), lerp(-1.55, -0.25, k)];
    }
    if (t < 4.20) {
      const k = (t - 3.40) / 0.80;
      return [lerp(0.70, 0.86, k), lerp(-0.25, 0.45, k)];
    }
    if (t < 5.35) return [0.86, 0.45];
    if (t < 6.35) {
      const k = (t - 5.35) / 1.0;
      return [lerp(0.86, 0.58, k), lerp(0.45, -0.95, k)];
    }
    if (t < 7.40) {
      const k = (t - 6.35) / 1.05;
      return [lerp(0.58, 0.20, k), lerp(-0.95, -2.9, k)];
    }
    if (t < 8.20) {
      const k = (t - 7.40) / 0.80;
      return [lerp(0.20, 0.0, k), lerp(-2.9, -4.35, k)];
    }
    return [0.0, -4.35];
  }

  function easeOutCubic(t) { const c = clamp(t, 0, 1); return 1 - Math.pow(1 - c, 3); }
  function easeInOutCubic(t) { const c = clamp(t, 0, 1); return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2; }

  function updateSantaSequence(dt, now) {
    state.eventT += dt;
    const t = state.eventT;

    // door opens (0.15..1.05), stays open, then closes (7.55..8.33)
    if (t < 1.05) {
      state.doorAngle = DOOR_OPEN_ANGLE * easeOutCubic((t - 0.15) / 0.90);
    } else if (t < 7.55) {
      state.doorAngle = DOOR_OPEN_ANGLE;
    } else {
      state.doorAngle = DOOR_OPEN_ANGLE * (1 - easeInOutCubic((t - 7.55) / 0.78));
    }

    const show = t >= 0.50 && t < 8.22;
    santa.group.visible = show;
    const walking = (t > 0.55 && t < 4.20) || (t > 5.35 && t < 8.15);
    const cycle = t * 12.566; // 0.5 s per step

    if (show) {
      const p = santaPosAt(t);
      let yaw = 0;
      if (t >= 4.20 && t < 5.10) {
        const k = smoothstep(clamp((t - 4.20) / 0.40, 0, 1));
        santa.head.rotation.y = -0.85 * k;
      } else if (t >= 5.10 && t < 5.60) {
        const k = smoothstep(clamp((t - 5.10) / 0.45, 0, 1));
        yaw = Math.PI * k;
        santa.head.rotation.y = -0.85 * (1 - k);
      } else if (t >= 5.60) {
        yaw = Math.PI;
        santa.head.rotation.y = 0;
      } else {
        santa.head.rotation.y = 0;
      }
      const amp = walking ? 1 : 0;
      const s = Math.sin(cycle), s2 = Math.sin(cycle + Math.PI);
      santa.group.position.set(p[0], Math.abs(s) * 0.015 * amp, p[1]);
      santa.group.rotation.set(0, yaw, s * 0.022 * amp);
      setBootStep(santa.bootLParts, Math.max(0, s) * 0.085 * amp);
      setBootStep(santa.bootRParts, Math.max(0, s2) * 0.085 * amp);
      santa.armL.rotation.x = s * 0.25 * amp;
      santa.armR.rotation.x = -s * 0.25 * amp;
    }

    // heavy boots on the stairs & floor
    let beat = -1;
    if (t >= 0.55 && t < 4.20) beat = Math.floor((t - 0.55) / 0.5);
    else if (t >= 5.35 && t < 8.15) beat = 100 + Math.floor((t - 5.35) / 0.5);
    if (beat >= 0 && beat !== state.santaStepBeat) {
      state.santaStepBeat = beat;
      const pz = santa.group.position.z;
      const vol = clamp(0.58 + (pz + 2.2) * 0.055, 0.5, 0.92);
      audio.heavyStep(vol);
    }
    // soft harness bells while he walks
    const bells = [0.65, 2.55, 4.35, 6.25];
    if (state.santaBellBeat < bells.length && t >= bells[state.santaBellBeat]) {
      state.santaBellBeat++;
      audio.bell(0.24);
    }
    if (!state.santaClosed && t >= 8.28) {
      state.santaClosed = true;
      audio.doorSlam();
      audio.bell(0.3);
    }
    if (t >= 8.45) endSantaSequence();
  }

  function endSantaSequence() {
    santa.group.visible = false;
    santa.group.position.set(0, 0, 0);
    santa.group.rotation.set(0, 0, 0);
    santa.head.rotation.set(0, 0, 0);
    santa.armL.rotation.set(0, 0, -0.24);
    santa.armR.rotation.set(0, 0, 0.24);
    setBootStep(santa.bootLParts, 0);
    setBootStep(santa.bootRParts, 0);
    state.doorAngle = state.doorUnlocked ? DOOR_OPEN_ANGLE : 0;
    state.eventPhase = "idle";
    state.eventT = 0;
    state.warnBeat = 0;
    state.timer = 30;
    state.timerTickSec = 31;
    state.hidden = false;
    state.hideBlend = 0;
    state.santaMontage = false;
    clearSubtitle();
    setPromptSafe("");
    flashHint("He's gone. The timer reset to 30 seconds.", 4.2);
    tv.viewChanged = true;
    refreshObjective();
  }

  function startRoom1SantaHunt() {
    state.eventPhase = "santa_hunt";
    state.eventT = 0;
    state.santaStepBeat = 0;
    state.santaBellBeat = 0;
    state.santaClosed = false;
    state.doorAngle = 0;
    if (doorGroup) doorGroup.rotation.y = 0;
    if (ui.warning) ui.warning.classList.add("hidden");
    setPromptSafe("");
    clearSubtitle();
    santa.group.visible = true;
    santa.group.position.set(0.15, 0, -4.35);
    santa.group.rotation.set(0, 0, 0);
    santa.head.rotation.set(0.08, 0, 0);
    santa.armL.rotation.set(0, 0, -0.24);
    santa.armR.rotation.set(0, 0, 0.24);
    if (santa.bat) santa.bat.rotation.set(Math.PI * 0.45, 0, 0);
    if (santa.eyeLight) santa.eyeLight.intensity = 2.05;
    setBootStep(santa.bootLParts, 0);
    setBootStep(santa.bootRParts, 0);
    audio.santaOpenDoor();
    audio.bell(0.95);
    audio.killScare();
  }

  function updateRoom1SantaHunt(dt, now) {
    state.eventT += dt;
    const t = state.eventT;

    // Swing Room 1 door smoothly open so Santa visibly walks in from outside
    state.doorAngle = DOOR_OPEN_ANGLE * easeOutCubic(clamp(t / 0.72, 0, 1));

    if (t < 0.32) return;

    const sx = santa.group.position.x, sz = santa.group.position.z;
    const inDoorway = sz < -2.92;
    const tx = inDoorway ? 0.15 : (state.hidden ? -1.02 : player.x);
    const tz = inDoorway ? -2.72 : (state.hidden ? -0.15 : player.z);
    const dx = tx - sx, dz = tz - sz;
    const dist = Math.hypot(dx, dz);
    const speed = inDoorway ? 2.15 : 2.55;

    if (dist > 0.05) {
      const step = Math.min(dist, speed * dt);
      let nx = sx + (dx / dist) * step;
      let nz = sz + (dz / dist) * step;
      // Slide cleanly around the central bed collider inside Room 1
      if (!inDoorway && nx > -2.62 && nx < -1.16 && nz > -0.90 && nz < 0.65) {
        if (Math.abs(sx - (-1.16)) <= Math.abs(sx - (-2.62))) nx = -1.16;
        else nx = -2.62;
      }
      santa.group.position.set(nx, Math.abs(Math.sin(t * 13.0)) * 0.016, nz);
      const aimYaw = Math.atan2(nx - sx, nz - sz);
      santa.group.rotation.y = angleLerp(santa.group.rotation.y, aimYaw, clamp(dt * 10.0, 0, 1));
    }

    const cycle = t * 13.0;
    const s = Math.sin(cycle), s2 = Math.sin(cycle + Math.PI);
    setBootStep(santa.bootLParts, Math.max(0, s) * 0.09);
    setBootStep(santa.bootRParts, Math.max(0, s2) * 0.09);
    santa.armL.rotation.x = s * 0.32;
    santa.armR.rotation.x = -s * 0.32;

    const stepBeat = Math.floor((t - 0.32) / 0.44);
    if (stepBeat > state.santaStepBeat) {
      state.santaStepBeat = stepBeat;
      const d = Math.hypot(player.x - sx, player.z - sz);
      audio.heavyStep(clamp(1.1 - d / 8.0, 0.42, 0.98));
    }
    const bellBeat = Math.floor((t - 0.32) / 1.30);
    if (bellBeat > state.santaBellBeat) {
      state.santaBellBeat = bellBeat;
      audio.bell(0.88);
    }

    const dPlayer = Math.hypot(player.x - santa.group.position.x, player.z - santa.group.position.z);
    if (!inDoorway && ((!state.hidden && dPlayer <= 1.24) || (state.hidden && dist <= 0.38))) {
      if (state.hidden) {
        state.hidden = false;
        state.hideBlend = 0;
        player.x = -1.12;
        player.z = -0.15;
      }
      startCaught({ x: santa.group.position.x, y: 0, z: santa.group.position.z });
    }
  }

  function updateWarning(dt, now) {
    state.eventT += dt;
    const t = state.eventT;
    if (state.warnBeat === 0 && t >= 0.70) { state.warnBeat = 1; audio.heavyStep(0.62); }
    if (state.warnBeat === 1 && t >= 1.35) { state.warnBeat = 2; audio.heavyStep(0.8); audio.bell(0.45); }
    if (state.warnBeat === 2 && t >= 2.00) { state.warnBeat = 3; audio.heavyStep(0.7); }
    if (state.warnBeat === 3 && t >= 2.65) {
      state.warnBeat = 4; audio.heavyStep(0.9);
      say("Santa", "speaker-evil", "Ready or not...", 1.9);
    }
    if (state.warnBeat === 4 && t >= 3.30) { state.warnBeat = 5; audio.heavyStep(0.86); audio.bell(0.62); }
    if (state.warnBeat === 5 && t >= 3.95) { state.warnBeat = 6; audio.heavyStep(0.98); }
    if (state.warnBeat === 6 && t >= 4.55) { state.warnBeat = 7; audio.heavyStep(1.05); audio.bell(0.4); }

    if (t >= WARN_TIME) {
      if (state.hidden && !state.lanternOn) startSantaSequence();
      else startRoom1SantaHunt();
    }
  }

  // ---------------------------------------------------------------------------
  // Caught sequence: hit, day +1, scratch +1, room restarts via startDay()
  // ---------------------------------------------------------------------------
  function startCaught(overridePos) {
    phase = "caught";
    exitLockSafe();
    state.eventPhase = "caught";
    state.caughtT = 0;
    state.caughtReset = false;
    state.caughtHit = false;
    state.santaClosed = false;
    state.hidden = false;
    state.hideBlend = 0;
    state.r2SantaPhase = "idle";
    resetKeys();
    setPromptSafe("");
    clearSubtitle();
    ui.warning.classList.add("hidden");
    ui.roomHud.classList.add("hidden");
    ui.roomHud.setAttribute("aria-hidden", "true");
    hooks.setHudVisible && hooks.setHudVisible(false);
    ui.roomFade.style.transition = "none";
    ui.hitFlash.style.opacity = "0";

    // place Santa directly in front of the player, facing them (clamped to current room)
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const inUp = state.inUpstairs || ((player.baseY || 0) >= 1.85 && player.x < -4.98);
    const inR2 = !inUp && player.z < -3.65;
    const baseFloorY = overridePos && overridePos.y != null ? overridePos.y : (player.baseY || 0);
    const sx = overridePos ? overridePos.x : clamp(player.x + fx * 1.18, inUp ? -19.5 : (inR2 ? -4.5 : -3.15), inUp ? -5.3 : (inR2 ? 4.5 : 3.15));
    const sz = overridePos ? overridePos.z : clamp(player.z + fz * 1.18, inUp ? -20.8 : (inR2 ? -14.9 : -2.9), inUp ? -5.8 : (inR2 ? -3.95 : 2.85));
    const facePlayerYaw = overridePos ? Math.atan2(player.x - sx, player.z - sz) : player.yaw;
    const camLookSantaYaw = overridePos ? Math.atan2(-(sx - player.x), -(sz - player.z)) : player.yaw;
    state.caughtBase = { x: player.x, y: (player.baseY || 0) + EYE_H, z: player.z, yaw: camLookSantaYaw, pitch: player.pitch };
    santa.group.visible = true;
    santa.group.position.set(sx, baseFloorY, sz);
    santa.group.rotation.set(0, facePlayerYaw, 0);
    santa.head.rotation.set(0.16, 0, 0);
    santa.armR.rotation.set(-2.15, 0, 0.14);
    santa.armL.rotation.set(-0.45, 0, -0.24);
    if (santa.bat) santa.bat.rotation.set(Math.PI * 0.45, 0, 0);
    if (santa.eyeLight) santa.eyeLight.intensity = 2.1;
    setBootStep(santa.bootLParts, 0);
    setBootStep(santa.bootRParts, 0);

    state.doorAngle = 1.55;
    state.openPool = 1;
    doorGroup.rotation.y = state.doorAngle;
    state.caughtFallPlayed = false;
    audio.killScare();
    audio.bell(1.0);
    audio.doorSlam();
  }

  function updateCaught(dt, now) {
    state.caughtT += dt;
    const t = state.caughtT;
    const c = state.caughtBase;

    updateDoorAndLight(dt, now);
    updateTV(dt, now);
    updateHeldAndLantern(dt, now);
    updateHudUI();
    updateAudioLoops();

    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    const shaken = 1 - clamp(t / 0.30, 0, 1);
    const shx = Math.sin(t * 73.0) * 0.032 * shaken;
    const shy = Math.cos(t * 61.0) * 0.028 * shaken;
    let cx = c.x, cy = c.y, cz = c.z, cyaw = c.yaw + 0.14, cpitch = c.pitch, croll = 0;
    if (t > 0.22) {
      const k = clamp((t - 0.22) / 0.52, 0, 1);
      const e = k * k;
      cx = c.x - fx * 0.30 * e;
      cy = c.y - 0.74 * e;
      cz = c.z - fz * 0.30 * e;
      croll = (c.yaw >= -0.8 ? 1 : -1) * 0.58 * e;
      cpitch = c.pitch + 0.20 * e;
      cyaw = c.yaw + 0.14 + 0.10 * e;
    }
    camera.position.set(cx + shx, cy + shy, cz);
    camera.rotation.set(cpitch + shy * 0.8, cyaw + shx * 0.8, croll, "YXZ");
    camera.updateMatrixWorld(true);

    // Santa's arm comes down
    const armK = smoothstep(clamp((t - 0.05) / 0.22, 0, 1));
    santa.armR.rotation.x = lerp(-2.15, 0.72, armK);
    santa.head.rotation.z = Math.sin(t * 44.0) * 0.035 * (1 - clamp(t / 0.9, 0, 1));

    if (!state.caughtHit && t >= 0.24) {
      state.caughtHit = true;
      audio.headKill();
      audio.heavyStep(1.0);
    }
    if (!state.caughtFallPlayed && t >= 0.52) {
      state.caughtFallPlayed = true;
      audio.bodyFall();
    }
    let flash;
    if (t < 0.24) flash = 0.18 + 0.16 * Math.sin(t * 46.0);
    else flash = clamp(1 - (t - 0.24) / 0.42, 0, 1) * 0.96;
    state.hitFlash = flash;
    ui.hitFlash.style.opacity = clamp(flash, 0, 1).toFixed(3);

    const fade = clamp((t - 0.34) / 0.44, 0, 1);
    ui.roomFade.style.opacity = fade.toFixed(3);

    if (t >= 0.94 && !state.caughtReset) finishCaught();
  }

  function finishCaught() {
    state.caughtReset = true;
    state.hitFlash = 0;
    ui.hitFlash.style.opacity = "0";

    if (state.inUpstairs || state.gunCrafted) {
      if (!state.gunCrafted || state.shells > 0) {
        phase = "play";
        state.eventPhase = "idle";
        player.x = 3.04; player.z = -14.20; player.baseY = 2.60;
        player.yaw = Math.PI * 0.5; player.pitch = -0.05;
        startUpstairsSantaPatrol();
        ui.roomFade.style.opacity = "0";
        ui.roomHud.classList.remove("hidden");
        ui.roomHud.setAttribute("aria-hidden", "false");
        if (hooks.setHudVisible) hooks.setHudVisible(true);
        refreshInventoryUI(true);
        refreshObjective();
        updateCameraPose(0);
        say("Me", "speaker-me", "Too close... barely made it back to the stairs.", 3.2);
        return;
      }
      if (state.missRespawns >= 2) {
        phase = "gameover";
        exitLockSafe();
        ui.roomFade.style.opacity = "0.55";
        if (ui.gameOver) ui.gameOver.classList.remove("hidden");
        return;
      }
      state.missRespawns += 1;
      state.shells = state.missRespawns === 1 ? 2 : 1;
      state.missedAllShots = false;
      state.door3Open = true;
      state.trainDistractionUsed = true;
      saveProgressFromState();
      progress.missRespawns = state.missRespawns;
      progress.shells = state.shells;
      progress.door3Open = true;
      state.day = Math.min(MAX_DAYS, state.day + 1);
      state.scratches += 1;
      ui.roomFade.style.opacity = "1";
      startDay(state.day, true);
      return;
    }

    if (state.day >= MAX_DAYS) {
      phase = "gameover";
      exitLockSafe();
      ui.roomFade.style.opacity = "0.55";
      if (ui.gameOver) ui.gameOver.classList.remove("hidden");
      return;
    }
    saveProgressFromState();
    state.day += 1;
    state.scratches += 1;
    ui.roomFade.style.opacity = "1";
    startDay(state.day, true);
  }

  function tryAgainFromDay1() {
    if (ui.gameOver) ui.gameOver.classList.add("hidden");
    resetProgress();
    state.day = 1;
    state.scratches = initialScratches;
    beginDay(1);
  }


  // ---------------------------------------------------------------------------
  // Completion: key + lantern -> door swings open -> walk through doorway
  // ---------------------------------------------------------------------------
  function startDoorUnlock() {
    if (phase !== "play" || state.keyUsed) return;
    state.keyUsed = true;
    removeFromInvSlot("key");
    syncHeldState();
    state.doorUnlocked = true;
    state.countdownStopped = true;
    state.doorTarget = DOOR_OPEN_ANGLE;
    if (state.eventPhase === "warning") state.eventPhase = "idle";
    tv.phase = "off";
    tv.light.intensity = 0;
    drawTVOff();
    progress.room1Unlocked = true;
    saveProgressFromState();
    state.completeCreak = true;
    setPromptSafe("");
    clearSubtitle();
    audio.unlockDoorWithKey();
    flashHint("The door swings open.", 2.8);
    ui.warning.classList.add("hidden");
    refreshInventoryUI();
    refreshObjective();
  }

  function reachDoorwayExit() {
    if (phase !== "play") return;
    phase = "complete";
    state.completedT = 1.50;
    state.completeShown = true;
    resetKeys();
    setPromptSafe("");
    clearSubtitle();
    exitLockSafe();
    audio.completeTone();
    ui.roomHud.classList.add("hidden");
    ui.roomHud.setAttribute("aria-hidden", "true");
    if (hooks.setHudVisible) hooks.setHudVisible(false);
    if (ui.gameOver) ui.gameOver.classList.add("hidden");
    ui.roomComplete.classList.remove("hidden");
  }

  function updateComplete(dt, now) {
    if (state.sleighRiding && upstairs) {
      state.sleighRideT += dt;
      state.sleighZ += 8.5 * dt;
      const cx = upstairs.outRoadCenterX(state.sleighZ);
      const cx2 = upstairs.outRoadCenterX(state.sleighZ + 0.5);
      const gy = upstairs.getOutsideFloorY(cx, state.sleighZ);
      const dxC = cx2 - cx, dzC = 0.5;
      const lenC = Math.hypot(dxC, dzC) || 1;
      const climbY = 14.5 + (state.sleighZ - 92.0) * 0.25;
      upstairs.setSleighPose(cx, gy + climbY, state.sleighZ, dxC, dzC, 0.24, 0);
      upstairs.animateSleigh(dt, 9.0, now);
      camera.position.set(cx - (dxC / lenC) * 0.84, gy + climbY + 1.48, state.sleighZ - (dzC / lenC) * 0.84);
      return;
    }
    updateDoorAndLight(dt, now);
    updateTV(dt, now);
    updateHeldAndLantern(dt, now);
    updateHudUI();
  }

  function replayRoomNow() {
    if (phase !== "complete") return;
    ui.roomComplete.classList.add("hidden");
    resetProgress();
    state.day = 1;
    state.scratches = initialScratches;
    prepareAttempt();
    phase = "play";
    ui.roomHud.classList.remove("hidden");
    ui.roomHud.setAttribute("aria-hidden", "false");
    if (hooks.setHudVisible) hooks.setHudVisible(true);
    audio.init();
    flashHint("Find a way out of the basement.", 3.6);
    refreshInventoryUI(true);
    refreshObjective();
    updateHudUI();
    requestLockSafe();
  }

  // ---------------------------------------------------------------------------
  // Reset one attempt of Room 1 (keeps day number & wall scratches)
  // ---------------------------------------------------------------------------
  function prepareAttempt() {
    resetKeys();
    dragging = false;
    player.x = START.x; player.z = START.z; player.baseY = 0; player.yaw = START.yaw; player.pitch = START.pitch;
    player.bob = 0; player.moveBlend = 0; player.stepDist = 0;

    state.drawerOpening = false; state.drawerOpened = false; state.drawerT = 0; state.lighterTaken = false; state.matchboxHeld = false;
    state.batteryTaken = false; state.batteryHeld = false;
    state.woodlogTaken = false; state.woodlogHeld = false;
    state.gunhandleTaken = false; state.gunhandleHeld = false;
    state.lanternLitOnWall = false; state.lanternPicked = false; state.lanternOn = false;
    state.lanternDying = false; state.lanternDyingT = 0; state.lanternDiedInHall = false;
    state.woodLogPlaced = false; state.fireLit = false; state.fireGlow = 0;
    state.noteTaken = false; state.noteReadOnce = false; state.codePaperTaken = false; state.readingPaper = null;
    state.trainPowered = false; state.trainRunning = false; state.trainAngle = 0; state.trainSpeed = 0; state.trainChugT = 0;
    state.trainAudioTimer = 0; state.trainWhistlePulseT = 0;
    if (trainObj) trainObj.rotation.y = 0;
    if (ui.paperModal) ui.paperModal.classList.add("hidden");
    if (noteObj) noteObj.visible = true;
    if (codePaperObj) codePaperObj.visible = true;
    if (fireFxGroup) fireFxGroup.visible = false;
    if (lights.firePoint) lights.firePoint.intensity = 0;
    lanternDeadDrop.active = false;
    if (deadLanternObj) deadLanternObj.visible = false;
    state.santaHeld = false; state.santaThrown = false; state.throwT = -1; state.throwVel = null;
    state.smashed = false; state.keyDropped = false; state.keyLanded = false; state.keyHeld = false; state.keyUsed = false;
    state.inventory = { lighter: false, santa: false, key: false, battery: false, woodlog: false, gunhandle: false };
    state.invSlots = [null, null, null]; state.selectedSlot = -1;
    state.tvAwake = false; state.countdownStopped = false; state.timer = 30; state.timerTickSec = 31; state.warnedOnce = false;
    state.doorUnlocked = false; state.doorAngle = 0; state.openPool = 0; state.santaDoorT = -1;
    state.door3Open = false; state.door3Angle = 0;
    if (door3Obj && door3Obj.doorGroup) door3Obj.doorGroup.rotation.y = 0;
    state.eventPhase = "idle"; state.eventT = 0; state.warnBeat = 0; state.eventSafe = false;
    state.hidden = false; state.hideBlend = 0; state.crouching = false; state.crouchBlend = 0; state.santaStepBeat = -1; state.santaBellBeat = 0; state.santaClosed = false;
    state.r2SantaPhase = "idle"; state.r2EntranceT = 0; state.r2SantaWalkT = 0; state.r2SantaStepDist = 0; state.r2SantaBellT = 0;
    state.r2DistractTimer = 40; state.r2DistractTickSec = 41; state.r2StairsCleared = false; state.r2AmbushT = 0;
    state.trainDistractionUsed = false; state.enteredRoom2 = false;
    state.caughtT = 0; state.caughtReset = false; state.caughtHit = false; state.hitFlash = 0; state.caughtBase = null;
    state.subtitleUntil = 0; state.teachingKey = false; state.teachingOff = false; state.inRoom2 = false; state.inUpstairs = false; state.inOutside = false;
    state.deerFed = false; state.sleighRiding = false; state.sleighZ = 1.65; state.sleighRideT = 0; state.sleighBellT = 0; state.sleighStepT = 0;
    state.sleighSeatX = -9.24; state.sleighSeatY = 4.04; state.sleighSeatZ = 1.61;
    state.hideSpotId = null;
    state.bedroomUnlocked = false; state.giftStoreUnlocked = false; state.vaultUnlocked = false; state.mainDoorUnlocked = false;
    state.upstairsFrameMoved = false; state.upstairsGiftBoxMoved = false;
    state.bedroomKeyTaken = false; state.giftStoreKeyTaken = false; state.vaultKeyTaken = false; state.cageKeyTaken = false;
    state.carrotTaken = false; state.barrelTaken = false; state.ammoTaken = false; state.potionTaken = false;
    state.vaultCodeFound = false; state.gunCrafted = false; state.shells = 0; state.antidoteDoses = 0;
    state.santaDowned = false; state.missRespawns = 0;
    state.cagesUnlocked = [false, false, false]; state.kidsCured = [false, false, false];
    state.upSantaPhase = "idle"; state.upClimbStage = 0; state.upPatrolIdx = 0; state.upSantaLostT = 0; state.upSantaBellT = 0; state.upSantaStepDist = 0; state.upSantaWalkT = 0;
    state.santaDownedY = 2.76;
    state.gunRecoilT = 0; state.muzzleFlashT = 0; state.enteringCode = false; state.keypadCode = ""; state.missedAllShots = false;
    if (muzzleFx.light) muzzleFx.light.intensity = 0;
    if (muzzleFx.flashGroup) muzzleFx.flashGroup.visible = false;
    for (let i = 0; i < muzzleFx.sparks.length; i++) {
      muzzleFx.sparks[i].life = 0;
      muzzleFx.sparks[i].mesh.visible = false;
    }
    if (ui.keypadModal) ui.keypadModal.classList.add("hidden");
    for (let i = 0; i < r2Cages.length; i++) {
      r2Cages[i].open = false; r2Cages[i].angle = 0;
      if (r2Cages[i].door) r2Cages[i].door.rotation.y = 0;
      if (r2Cages[i].padlock) r2Cages[i].padlock.visible = true;
      if (r2Cages[i].antlers) r2Cages[i].antlers.visible = true;
    }
    for (const k in upKeyDropped) upKeyDropped[k] = false;
    for (const k in upFloorObjs) { if (upFloorObjs[k]) upFloorObjs[k].visible = false; }
    for (const k in upHeldModels) { if (upHeldModels[k]) upHeldModels[k].visible = false; }
    state.wakeT = 1.4; state.hintText = ""; state.hintUntil = 0; state.prompt = "";
    state.completedT = 0; state.completeShown = false; state.completeCreak = false;
    state.objectiveText = undefined;

    lastPrompt = ""; lastSubtitle = ""; lastTimerText = ""; lastWarnText = -1; lastInvSig = "";

    // dynamic props back to their starting state
    drawerGroup.position.set(TABLE.cx, 0.75, DRAWER_CLOSED_Z);
    matchboxDrop.active = false;
    if (lighterGroup.parent !== drawerGroup) drawerGroup.add(lighterGroup);
    lighterGroup.position.set(0.025, -0.034, -0.155);
    lighterGroup.rotation.set(0, -0.32, 0);
    lighterGroup.scale.setScalar(1);
    lighterGroup.visible = true;
    if (lighterFloorGlow) lighterFloorGlow.visible = false;
    lanternWallObj.visible = true;
    heldRoot.visible = false;
    updateLanternVisual(lanternWallParts, false, 0);
    updateLanternVisual(lanternParts, false, 0);
    toyTable.visible = true;
    toyHeld.visible = false;
    toyThrown.visible = false;
    if (debrisGroup) debrisGroup.visible = false;
    if (keyGroup) keyGroup.visible = false;
    if (keyInner) keyInner.rotation.set(0, 0, 0);
    if (santa.group) {
      santa.group.visible = false;
      santa.group.position.set(0, 0, 0);
      santa.group.rotation.set(0, 0, 0);
      santa.head.rotation.set(0, 0, 0);
      santa.armL.rotation.set(0, 0, -0.24);
      santa.armR.rotation.set(0, 0, 0.24);
      if (santa.eyeLight) santa.eyeLight.intensity = 0.95;
      setBootStep(santa.bootLParts, 0);
      setBootStep(santa.bootRParts, 0);
    }
    if (hands.root) hands.root.visible = false;
    hands.reachT = 0;
    if (matchboxHeld) matchboxHeld.visible = false;
    if (keyHeldObj) keyHeldObj.visible = false;
    if (batteryHeld) batteryHeld.visible = false;
    batteryDrop.active = false;
    if (batteryObj && batteryOrigin.parent) {
      if (batteryObj.parent !== batteryOrigin.parent) batteryOrigin.parent.add(batteryObj);
      batteryObj.position.copy(batteryOrigin.pos);
      batteryObj.rotation.copy(batteryOrigin.rot);
      batteryObj.visible = true;
    }
    if (woodLogHeld) woodLogHeld.visible = false;
    woodLogDrop.active = false;
    if (woodLogObj && woodLogOrigin.parent) {
      if (woodLogObj.parent !== woodLogOrigin.parent) woodLogOrigin.parent.add(woodLogObj);
      woodLogObj.position.copy(woodLogOrigin.pos);
      woodLogObj.rotation.copy(woodLogOrigin.rot);
      woodLogObj.visible = true;
    }
    if (gunHandleHeld) gunHandleHeld.visible = false;
    gunHandleDrop.active = false;
    if (gunHandleGroup && gunHandleOrigin.parent) {
      if (gunHandleGroup.parent !== gunHandleOrigin.parent) gunHandleOrigin.parent.add(gunHandleGroup);
      gunHandleGroup.position.copy(gunHandleOrigin.pos);
      gunHandleGroup.rotation.copy(gunHandleOrigin.rot);
      gunHandleGroup.visible = true;
    }
    doorGroup.rotation.y = 0;
    tv.wakeT = 0; tv.phase = "off"; tv.acc = 0; tv.viewChanged = true;
    tv.lookX = 0; tv.lookY = 0; tv.nextBlink = 2.4; tv.blinkStart = -10;
    tv.light.intensity = 0;
    drawTVOff();

    lights.lantern.intensity = 0;
    lights.fill.intensity = 0.32;
    lights.hemi.intensity = 0.20;
    lights.doorCold.intensity = 0;
    lights.doorLow.intensity = 0;
    if (lights.room2) lights.room2.intensity = 0;
    if (doorStripes) { doorStripes.visible = false; doorStripes.material.opacity = 0; }
    if (doorOpenPool) { doorOpenPool.visible = false; doorOpenPool.material.opacity = 0; }

    // Restore saved progress across deaths (Days 1..5)
    if (progress.saved) {
      state.drawerOpened = !!progress.drawerOpened;
      state.lighterTaken = !!progress.lighterTaken;
      state.batteryTaken = !!progress.batteryTaken || !!progress.trainPowered;
      state.trainPowered = !!progress.trainPowered;
      state.woodlogTaken = !!progress.woodlogTaken || !!progress.woodLogPlaced;
      state.woodLogPlaced = !!progress.woodLogPlaced;
      state.fireLit = !!progress.fireLit;
      state.fireGlow = state.fireLit ? 1 : 0;
      state.noteTaken = !!progress.noteTaken;
      state.noteReadOnce = !!progress.noteReadOnce;
      state.codePaperTaken = !!progress.codePaperTaken;
      if (noteObj) noteObj.visible = !state.noteTaken;
      if (codePaperObj) codePaperObj.visible = !state.codePaperTaken;
      state.gunhandleTaken = !!progress.gunhandleTaken;
      state.lanternLitOnWall = !!progress.lanternLitOnWall || !!progress.room1Unlocked;
      state.lanternDiedInHall = !!progress.lanternDiedInHall;
      state.lanternPicked = !state.lanternDiedInHall && !!progress.lanternPicked;
      state.lanternOn = !!state.lanternPicked;
      state.santaThrown = !!progress.santaThrown || !!progress.room1Unlocked;
      state.smashed = !!progress.smashed || !!progress.room1Unlocked;
      state.keyDropped = !!progress.keyDropped || !!progress.room1Unlocked;
      state.keyLanded = !!progress.keyLanded || !!progress.room1Unlocked;
      state.keyUsed = !!progress.keyUsed || !!progress.room1Unlocked;
      state.doorUnlocked = !!progress.room1Unlocked;
      state.countdownStopped = !!progress.room1Unlocked;
      state.doorTarget = state.doorUnlocked ? DOOR_OPEN_ANGLE : 0;
      state.doorAngle = state.doorUnlocked ? DOOR_OPEN_ANGLE : 0;
      state.invSlots = progress.invSlots.slice();
      state.inventory = {
        lighter: state.invSlots.indexOf("lighter") !== -1 || !!state.lighterTaken,
        santa: state.invSlots.indexOf("santa") !== -1,
        key: state.invSlots.indexOf("key") !== -1,
        battery: state.invSlots.indexOf("battery") !== -1 || !!state.batteryTaken,
        woodlog: state.invSlots.indexOf("woodlog") !== -1 || !!state.woodlogTaken,
        gunhandle: state.invSlots.indexOf("gunhandle") !== -1 || !!state.gunhandleTaken
      };
      if (batteryObj) batteryObj.visible = !state.batteryTaken;
      if (woodLogObj) {
        if (state.woodLogPlaced) {
          scene.add(woodLogObj);
          woodLogObj.position.set(4.56, 0.34, -8.70);
          woodLogObj.rotation.set(0.08, 1.38, -0.10);
          woodLogObj.visible = true;
        } else {
          woodLogObj.visible = !state.woodlogTaken;
        }
      }
      if (state.fireLit && fireFxGroup) fireFxGroup.visible = true;
      if (state.lanternDiedInHall && deadLanternObj) {
        deadLanternObj.position.set(-0.24, 0.075, -4.65);
        deadLanternObj.rotation.set(1.48, 0.52, 0.35);
        deadLanternObj.visible = true;
      }
      if (gunHandleGroup) gunHandleGroup.visible = !state.gunhandleTaken;
      if (state.drawerOpened) drawerGroup.position.z = DRAWER_CLOSED_Z + DRAWER_TRAVEL;
      if (state.lighterTaken) lighterGroup.visible = false;
      if (state.lanternPicked || state.lanternDiedInHall) {
        if (lanternWallObj) lanternWallObj.visible = false;
        if (heldRoot) heldRoot.visible = !!state.lanternPicked;
      }
      if (state.santaThrown || state.inventory.santa) toyTable.visible = false;
      if (state.smashed && debrisGroup) {
        debrisGroup.position.set(0.45, 0, -0.25);
        debrisGroup.visible = true;
      }
      if (state.keyDropped && state.keyLanded && !state.inventory.key && !state.keyUsed && keyGroup) {
        keyDrop.to.set(0.35, FLOOR_Y + 0.014, 0.25);
        keyAnchor.set(0.35, 0.16, 0.25);
        keyGroup.position.copy(keyDrop.to);
        keyGroup.visible = true;
      }
      if (state.doorUnlocked) doorGroup.rotation.y = DOOR_OPEN_ANGLE;
      if (progress.enteredRoom2) {
        state.enteredRoom2 = true;
      }
      state.bedroomKeyCabIdx = progress.bedroomKeyCabIdx != null ? progress.bedroomKeyCabIdx : state.bedroomKeyCabIdx;
      state.bedroomUnlocked = !!progress.bedroomUnlocked;
      state.giftStoreUnlocked = !!progress.giftStoreUnlocked;
      state.vaultUnlocked = !!progress.vaultUnlocked;
      state.mainDoorUnlocked = !!progress.mainDoorUnlocked;
      state.upstairsFrameMoved = !!progress.upstairsFrameMoved;
      state.upstairsGiftBoxMoved = !!progress.upstairsGiftBoxMoved;
      state.bedroomKeyTaken = state.invSlots.indexOf("bedroomkey") !== -1 || !!progress.bedroomKeyTaken;
      state.giftStoreKeyTaken = state.invSlots.indexOf("giftstorekey") !== -1 || !!progress.giftStoreKeyTaken;
      state.vaultKeyTaken = state.invSlots.indexOf("vaultkey") !== -1 || !!progress.vaultKeyTaken;
      state.cageKeyTaken = state.invSlots.indexOf("cagekey") !== -1 || !!progress.cageKeyTaken;
      state.carrotTaken = state.invSlots.indexOf("carrot") !== -1 || !!progress.carrotTaken;
      state.barrelTaken = state.invSlots.indexOf("gunbarrel") !== -1 || !!progress.barrelTaken || !!progress.gunCrafted;
      state.ammoTaken = !!progress.ammoTaken;
      state.potionTaken = state.invSlots.indexOf("antidote") !== -1 || !!progress.potionTaken;
      state.vaultCodeFound = !!progress.vaultCodeFound;
      state.gunCrafted = state.invSlots.indexOf("gun") !== -1 || !!progress.gunCrafted;
      state.shells = progress.shells || 0;
      state.antidoteDoses = progress.antidoteDoses || 0;
      state.santaDowned = !!progress.santaDowned;
      state.missRespawns = progress.missRespawns | 0;
      state.cagesUnlocked = Array.isArray(progress.cagesUnlocked) ? progress.cagesUnlocked.slice() : [false, false, false];
      state.kidsCured = Array.isArray(progress.kidsCured) ? progress.kidsCured.slice() : [false, false, false];
      if (progress.door3Open) {
        state.door3Open = true;
        state.door3Angle = door3Obj ? door3Obj.openAngle : 1.62;
        state.trainDistractionUsed = true;
      }
      if (state.missRespawns > 0 && slotOfItem("gun") !== -1) {
        state.selectedSlot = slotOfItem("gun");
      }
      for (let i = 0; i < r2Cages.length; i++) {
        r2Cages[i].open = !!state.cagesUnlocked[i];
        r2Cages[i].angle = state.cagesUnlocked[i] ? 1.65 : 0;
        if (r2Cages[i].door) r2Cages[i].door.rotation.y = r2Cages[i].angle;
        if (r2Cages[i].padlock) r2Cages[i].padlock.visible = !state.cagesUnlocked[i];
        if (r2Cages[i].antlers) r2Cages[i].antlers.visible = !state.kidsCured[i];
      }
      syncHeldState();
    }
    if (upstairs) {
      upstairs.resetAttempt({
        kitchenCabIdx: state.bedroomKeyCabIdx,
        bedroomUnlocked: state.bedroomUnlocked,
        giftStoreUnlocked: state.giftStoreUnlocked,
        vaultUnlocked: state.vaultUnlocked,
        frameMoved: state.upstairsFrameMoved,
        giftBoxMoved: state.upstairsGiftBoxMoved,
        bedroomKeyTaken: state.bedroomKeyTaken,
        giftStoreKeyTaken: state.giftStoreKeyTaken,
        vaultKeyTaken: state.vaultKeyTaken,
        cageKeyTaken: state.cageKeyTaken,
        carrotTaken: state.carrotTaken,
        barrelTaken: state.barrelTaken,
        ammoTaken: state.ammoTaken,
        potionTaken: state.potionTaken,
        santaDowned: state.santaDowned
      });
    }

    // UI
    ui.roomHud.classList.add("hidden");
    ui.roomHud.setAttribute("aria-hidden", "true");
    ui.roomComplete.classList.add("hidden");
    if (ui.gameOver) ui.gameOver.classList.add("hidden");
    ui.warning.classList.add("hidden");
    toggleControlsPanel(false);
    ui.timer.classList.add("hidden");
    ui.timerPaused.classList.add("hidden");
    ui.day.textContent = "DAY " + state.day;
    ui.hitFlash.style.opacity = "0";
    ui.roomFade.style.transition = "none";
    if (debrisGroup) { /* keep */ }

    rebuildScratches();
    refreshInventoryUI(true);
    refreshObjective();

    if (hooks.setPrompt) hooks.setPrompt("");
    if (hooks.setHint) hooks.setHint("");
    if (hooks.setSubtitle) hooks.setSubtitle("", "", "");

    // snap camera to our standing start pose (behind the day card / replay overlay)
    camera.position.set(player.x, EYE_H, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0, "YXZ");
    camera.updateMatrixWorld(true);
  }

  // ---------------------------------------------------------------------------
  // HUD refresh
  // ---------------------------------------------------------------------------
  let lastTimerText = "", lastWarnText = -1;

  function updateHudUI() {
    if (!ui.day) return;
    const dayTxt = "DAY " + state.day + (state.inUpstairs ? " · UPSTAIRS" : (state.inRoom2 ? " · ROOM 2" : ""));
    if (ui.day.textContent !== dayTxt) ui.day.textContent = dayTxt;
    refreshObjective();

    const showR1Timer = !state.doorUnlocked && !state.countdownStopped && state.tvAwake && (state.lanternLitOnWall || state.lanternPicked) && phase !== "day";
    const showR2Timer = state.r2SantaPhase === "at_train" && !state.r2StairsCleared && phase === "play";
    const showTimer = showR1Timer || showR2Timer;
    ui.timer.classList.toggle("hidden", !showTimer);
    if (ui.shellsWrap && ui.shellsVal) {
      const showShells = !!(state.ammoTaken || state.gunCrafted);
      ui.shellsWrap.classList.toggle("hidden", !showShells);
      const sv = String(Math.max(0, state.shells | 0));
      if (ui.shellsVal.textContent !== sv) ui.shellsVal.textContent = sv;
    }
    if (ui.stance) {
      const cr = !!state.crouching && !state.hidden;
      ui.stance.classList.toggle("crouching", cr);
      ui.stance.setAttribute("title", cr ? "Crouching (C to stand)" : "Standing (C to crouch)");
      ui.stance.setAttribute("aria-label", cr ? "Crouching" : "Standing");
      if (ui.stanceStand) ui.stanceStand.classList.toggle("hidden", cr);
      if (ui.stanceCrouch) ui.stanceCrouch.classList.toggle("hidden", !cr);
    }
    if (showTimer) {
      const activeVal = showR2Timer ? state.r2DistractTimer : state.timer;
      const activeMax = showR2Timer ? 40 : 30;
      const total = Math.max(0, Math.ceil(activeVal - 0.0001));
      const mm = Math.floor(total / 60), ss = total % 60;
      const txt = (mm < 10 ? "0" : "") + mm + ":" + (ss < 10 ? "0" : "") + ss;
      if (txt !== lastTimerText) { ui.timerVal.textContent = txt; lastTimerText = txt; }
      ui.timerFill.style.transform = "scaleX(" + clamp(activeVal / activeMax, 0, 1).toFixed(3) + ")";
      ui.timer.classList.toggle("danger", activeVal <= 5.0);
      const paused = showR1Timer && state.lanternPicked && !state.lanternOn && state.eventPhase === "idle";
      ui.timerPaused.classList.toggle("hidden", !paused);
    }

    const warn = state.eventPhase === "warning";
    ui.warning.classList.toggle("hidden", !warn);
    if (warn) {
      const left = Math.max(0, WARN_TIME - state.eventT);
      const wTxt = left.toFixed(1);
      if (wTxt !== lastWarnText) { ui.warnCount.textContent = wTxt; lastWarnText = wTxt; }
      ui.warnFill.style.transform = "scaleX(" + clamp(left / WARN_TIME, 0, 1).toFixed(3) + ")";
    }
    refreshInventoryUI();
  }

  // ---------------------------------------------------------------------------
  // Per-frame update (play / caught / complete / day)
  // ---------------------------------------------------------------------------
  function updateDrawerPromptOrHide() { /* placeholder to keep call order explicit */ }

  function updatePlay(dt, now) {
    if (state.readingPaper) {
      updateHandsPose(dt, now);
      updateHeldAndLantern(dt, now);
      updateDeadLanternAndFire(dt, now);
      updateDoorAndLight(dt, now);
      clearHoverUI();
      updateHudUI();
      return;
    }
    updatePlayer(dt);
    if (phase !== "play") return;

    // CRT wakes only when the player walks close to it
    if (!state.tvAwake && state.eventPhase === "idle") {
      const dx = player.x - TV_POS.x, dz = player.z - TV_POS.z;
      if (Math.hypot(dx, dz) < 2.95) wakeTV();
    }

    updateCameraPose(dt);
    updateDrawer(dt);
    updateMatchboxDrop(dt);
    updateBatteryDrop(dt);
    updateWoodLogDrop(dt);
    updateGunHandleDrop(dt);
    updateToyThrow(dt);
    updateKeyDrop(dt);
    if (state.trainRunning && trainObj) {
      state.trainSpeed = damp(state.trainSpeed, 1.45, 2.4, dt);
      state.trainAngle = (state.trainAngle + state.trainSpeed * dt) % (Math.PI * 2);
      trainObj.rotation.y = state.trainAngle;
      state.trainChugT += dt;
      if (state.trainChugT >= 0.42) {
        state.trainChugT = 0;
        audio.trainChug();
      }
      if (state.trainAudioTimer > 0) {
        state.trainAudioTimer = Math.max(0, state.trainAudioTimer - dt);
        if (state.trainAudioTimer > 0 && phase === "play" && !state.inOutside) {
          state.trainWhistlePulseT -= dt;
          if (state.trainWhistlePulseT <= 0) {
            const trD = Math.hypot((player.x || 0) - 3.15, (player.baseY || 0) - 0.3, (player.z || 0) + 5.45);
            audio.trainWhistle(clamp(1.0 - trD / 16.0, 0.10, 1.0) * 0.68);
            state.trainWhistlePulseT = 3.2;
          }
        }
      }
    }
    if (r2DeerAnimator && (state.inRoom2 || (player.z < -2.2 && !state.inUpstairs && !state.inOutside))) {
      r2DeerAnimator(dt);
    }
    if (state.gunRecoilT > 0) state.gunRecoilT = Math.max(0, state.gunRecoilT - dt);
    updateMuzzleFx(dt);
    if (upstairs) upstairs.update(dt, now, player.x, player.baseY || 0, player.z, !!state.potionTaken, !!state.inOutside);
    updateTV(dt, now);
    updateHeldAndLantern(dt, now);
    updateDeadLanternAndFire(dt, now);
    updateDoorAndLight(dt, now);
    updateR2Santa(dt, now);
    if (phase !== "play") return;

    if (state.doorUnlocked && state.lanternPicked && !state.lanternDiedInHall && !state.lanternDying && player.z < -4.15) {
      state.lanternDying = true;
      state.lanternDyingT = 0;
      state.lanternOn = true;
    }

    if (state.eventPhase === "idle") {
      if (!state.doorUnlocked && !state.countdownStopped && state.tvAwake && tv.phase === "timer" && state.lanternOn) {
        state.timer = Math.max(0, state.timer - dt);
        const sec = Math.ceil(state.timer - 0.0001);
        if (sec !== state.timerTickSec) {
          state.timerTickSec = sec;
          if (sec > 0) audio.tick(sec <= 5);
        }
        if (state.timer <= 0.0001) { state.timer = 0; startWarning(); }
      }
    } else if (state.eventPhase === "warning") {
      updateWarning(dt, now);
    } else if (state.eventPhase === "santa") {
      updateSantaSequence(dt, now);
    } else if (state.eventPhase === "santa_hunt") {
      updateRoom1SantaHunt(dt, now);
    }

    updateSubtitleTimer();
    if (phase !== "play") return;

    const nowInOutside = !!(upstairs && state.mainDoorUnlocked && player.x < -4.5 && player.z > -5.36 && (state.inOutside || (player.baseY || 0) >= 1.85));
    if (nowInOutside && !state.inOutside) {
      state.inOutside = true;
      state.inUpstairs = false;
      state.inRoom2 = false;
      flashHint("Outside — Feed the reindeer the carrot, then press E on the sleigh.", 4.2);
      refreshObjective();
    } else if (!nowInOutside && state.inOutside) {
      state.inOutside = false;
    }
    if (upstairs && state.inOutside && !state.sleighRiding) {
      upstairs.animateSleigh(dt, 0, now);
    }

    const nowInUpstairs = !nowInOutside && !!(upstairs && upstairs.isInUpstairsArea(player.x, player.z, player.baseY || 0));
    const nowInRoom2 = !nowInOutside && !nowInUpstairs && !!(state.doorUnlocked && player.z < -3.72);
    if (nowInUpstairs && !state.inUpstairs) {
      state.inUpstairs = true;
      state.inRoom2 = false;
      flashHint("Upstairs — The Hall.", 2.6);
      refreshObjective();
    } else if (!nowInUpstairs && state.inUpstairs) {
      state.inUpstairs = false;
    }
    if (nowInRoom2 && !state.inRoom2) {
      state.inRoom2 = true;
      state.enteredRoom2 = true;
      saveProgressFromState();
      flashHint("Room 2 — The Hall.", 2.6);
      refreshObjective();
    } else if (!nowInRoom2 && state.inRoom2) {
      state.inRoom2 = false;
      refreshObjective();
    }

    updateUpstairsSanta(dt);
    if (phase !== "play") return;

    if (state.sleighRiding && upstairs) {
      state.sleighRideT += dt;
      const spd = clamp(1.8 + state.sleighRideT * 4.2, 1.8, 11.2);
      state.sleighZ += spd * dt;
      const cx = upstairs.outRoadCenterX(state.sleighZ);
      const z2 = state.sleighZ + 0.5;
      const cx2 = upstairs.outRoadCenterX(z2);
      const dx = cx2 - cx, dz = 0.5;
      const hLen = Math.hypot(dx, dz) || 1;
      const fx = dx / hLen, fz = dz / hLen;
      const gy = upstairs.getOutsideFloorY(cx, state.sleighZ);
      const flyK = smoothstep(clamp((state.sleighZ - 54.0) / 38.0, 0, 1));
      const climbY = flyK * flyK * 14.5;
      const pitchUp = flyK * 0.24;
      const bank = clamp((cx2 - cx) * -0.16, -0.12, 0.12);
      upstairs.setSleighPose(cx, gy + climbY, state.sleighZ, dx, dz, pitchUp, bank);
      upstairs.animateSleigh(dt, spd, now);

      const swayY = Math.sin(now * 0.009) * 0.014 * (1 - flyK);
      state.sleighSeatX = cx - fx * 0.84;
      state.sleighSeatZ = state.sleighZ - fz * 0.84;
      state.sleighSeatY = gy + climbY + 1.48 + swayY;
      player.x = state.sleighSeatX;
      player.z = state.sleighSeatZ;
      player.baseY = (gy + climbY) + swayY;

      state.sleighBellT += dt;
      if (state.sleighBellT >= 1.35) {
        state.sleighBellT = 0;
        audio.bell(0.75);
      }
      if (state.sleighZ >= 92.0) {
        reachDoorwayExit();
        return;
      }
    }

    const hit = findInteract();
    updateHoverUI(hit);
    updateHudUI();
  }

  function updateAudioLoops() {
    if (!active || !built || (phase !== "play" && phase !== "complete")) {
      audio.setWalking(null, false);
      audio.setLoop("horror", 0.0, 0.35);
      audio.setLoop("tv_static", 0.0, 0.20);
      audio.setLoop("fire_crackle", 0.0, 0.25);
      audio.setLoop("train_loop", 0.0, 0.25);
      audio.setLoop("deer_weep", 0.0, 0.25);
      audio.setLoop("clock_tick", 0.0, 0.25);
      audio.setLoop("santa_walk", 0.0, 0.20);
      audio.setLoop("nature", 0.0, 0.35);
      audio.setLoop("sleigh_bells", 0.0, 0.35);
      return;
    }
    const px = player.x || 0, py = player.baseY || 0, pz = player.z || 0;
    const isPlay = phase === "play";
    const isOut = !!state.inOutside;
    const isUp = !!(state.inUpstairs || py >= 1.85) && !isOut;

    // 0) Scary vocal horror ambiance indoors (Room 1, Room 2, Upstairs; intensifies when hunted)
    const hunting = (state.eventPhase === "warning" || state.eventPhase === "santa_hunt"
      || state.r2SantaPhase === "hunting" || state.r2SantaPhase === "door3_ambush"
      || state.upSantaPhase === "chase");
    const horrorVol = (isPlay && !isOut) ? (hunting ? 0.42 : ((isUp || state.inRoom2) ? 0.20 : 0.16)) : 0.0;
    audio.setLoop("horror", horrorVol, 0.55);

    // 1) Walking on wooden floor indoors or snow outside
    const walkOn = isPlay && !!player.isWalking;
    const walkVol = lerp(0.64, 0.38, state.crouchBlend || 0);
    audio.setWalking(walkOn ? (isOut ? "snow" : "wood") : null, walkOn, walkVol);

    // 2) Room 1 TV static while TV is active
    const tvActive = isPlay && !state.doorUnlocked && !state.countdownStopped && state.tvAwake;
    const tvDist = Math.hypot(px - TV_POS.x, py - 1.0, pz - TV_POS.z);
    audio.setLoop("tv_static", tvActive ? clamp(0.36 - tvDist * 0.04, 0.06, 0.36) : 0.0, 0.25);

    // 3) Room 2 Fireplace crackling ambient once lit
    const fireDist = Math.hypot(px - 4.56, py - 0.3, pz + 8.70);
    const fireVol = (isPlay && state.fireLit && !isOut) ? clamp(1.0 - fireDist / 16.0, 0.05, 1.0) * 0.45 : 0.0;
    audio.setLoop("fire_crackle", fireVol, 0.35);

    // 4) Toy train moving loop for 15s after turning on
    const trainActive = isPlay && !isOut && state.trainRunning && (state.trainAudioTimer || 0) > 0;
    const trDist = Math.hypot(px - 3.15, py - 0.3, pz + 5.45);
    audio.setLoop("train_loop", trainActive ? clamp(1.0 - trDist / 16.0, 0.06, 1.0) * 0.48 : 0.0, 0.25);

    // 5) Deer weeping ambient: increases as you get close to Cage 3, turns off after leaving there
    let weepVol = 0.0;
    if (isPlay && state.doorUnlocked && !isUp && !isOut && pz < -3.72 && !state.kidsCured[2]) {
      const cage3Dist = Math.hypot(px - (-5.40), py - 0.8, pz - (-11.95));
      if (cage3Dist < 7.8) {
        const prox = clamp(1.0 - cage3Dist / 7.8, 0, 1);
        weepVol = 0.03 + prox * prox * 0.52;
      }
    }
    audio.setLoop("deer_weep", weepVol, 0.30);

    // 6) Upstairs Grandfather Clock ticking
    let clockVol = 0.0;
    if (isPlay && isUp && !isOut) {
      const cp = (upstairs && upstairs.clockPos) ? upstairs.clockPos : { x: -5.95, y: 3.6, z: -12.8 };
      const ckDist = Math.hypot(px - cp.x, py - (cp.y - 0.4), pz - cp.z);
      clockVol = clamp(1.0 - ckDist / 13.5, 0.04, 1.0) * 0.40;
    }
    audio.setLoop("clock_tick", clockVol, 0.30);

    // 7) Santa walking uses step-synced audio.heavyStep(vol) -> GiftAudio.playSantaStep(vol)

    // 8) Outside nature + jingle bells ambient when Main Door opens and when stepping outside
    const mainD = upstairs && upstairs.doors && upstairs.doors.Upstairs_Main_Door ? Math.abs(upstairs.doors.Upstairs_Main_Door.angle) : 0;
    const outFrac = isOut ? 1.0 : (isUp && mainD > 0.05 ? clamp(mainD / 1.55, 0, 1) * 0.65 : 0.0);
    audio.setLoop("nature", outFrac * 0.38, 0.45);
    audio.setLoop("sleigh_bells", isOut ? (state.sleighRiding ? 0.48 : 0.38) : (outFrac * 0.38), 0.38);
  }

  function update(dt, now) {
    if (!active || !built) return;
    dt = Math.min(Math.max(dt, 0), 0.1);
    nowSec = now / 1000;
    const w = window.innerWidth || 1, h = window.innerHeight || 1;
    const asp = w / h;
    if (Math.abs(asp - camera.aspect) > 0.0005) {
      camera.aspect = asp;
      camera.updateProjectionMatrix();
    }
    if (phase === "day") {
      audio.stopAll();
      const before = dayOverlay;
      updateDayOverlay(dt);
      if (before && phase === "day") updateHudUI();
      return;
    }
    if (phase === "play") { updatePlay(dt, nowSec); updateAudioLoops(); return; }
    if (phase === "caught") { audio.setWalking(null, false); updateCaught(dt, nowSec); return; }
    if (phase === "complete") { updateComplete(dt, nowSec); updateAudioLoops(); return; }
    if (phase === "gameover") { audio.stopAll(); updateDoorAndLight(dt, nowSec); return; }
  }

  function render(r) {
    if (!built) return;
    (r || renderer).render(scene, camera);
  }

  // ---------------------------------------------------------------------------
  // Day card entry & module lifecycle
  // ---------------------------------------------------------------------------
  function startDay(n, instant) {
    phase = "day";
    state.day = n;
    exitLockSafe();
    resetKeys();
    ui.roomHud.classList.add("hidden");
    ui.roomHud.setAttribute("aria-hidden", "true");
    ui.roomComplete.classList.add("hidden");
    ui.warning.classList.add("hidden");
    toggleControlsPanel(false);
    ui.hitFlash.style.opacity = "0";
    ui.roomFade.style.transition = "none";
    ui.roomFade.style.opacity = "1";
    if (hooks.setHudVisible) hooks.setHudVisible(false);
    if (hooks.setPrompt) hooks.setPrompt("");
    if (hooks.setHint) hooks.setHint("");
    if (hooks.setSubtitle) hooks.setSubtitle("", "", "");
    state.hintText = ""; state.hintUntil = 0; state.subtitleUntil = 0;
    lastPrompt = ""; lastSubtitle = ""; lastTimerText = ""; lastWarnText = -1; lastInvSig = "";

    showDay(n, instant !== false, () => {
      // DAY card is now fully opaque — rebuild the room behind it
      prepareAttempt();
      if (hooks.onOpeningCovered) hooks.onOpeningCovered();
      ui.roomFade.style.transition = "none";
      ui.roomFade.style.opacity = "0";
      updateHudUI();
    }, () => {
      beginPlayFromDay();
    }, 2.35);
  }

  function beginPlayFromDay() {
    phase = "play";
    ui.roomHud.classList.remove("hidden");
    ui.roomHud.setAttribute("aria-hidden", "false");
    if (hooks.setHudVisible) hooks.setHudVisible(true);
    audio.init();
    flashHint("Find a way out of the basement.", 4.0);
    refreshInventoryUI();
    refreshObjective();
    updateHudUI();
  }

  function beginDay(day) {
    if (day != null) state.day = Math.max(1, day | 0);
    ensureBuilt();
    ensureBuiltExtras();
    active = true;
    if (renderer && renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
    startDay(state.day, true);
  }

  function beginAtRoom3() {
    ensureBuilt();
    ensureBuiltExtras();
    active = true;
    if (renderer && renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
    resetProgress();
    progress.saved = true;
    progress.drawerOpened = true;
    progress.lighterTaken = true;
    progress.batteryTaken = true;
    progress.woodlogTaken = true;
    progress.gunhandleTaken = true;
    progress.lanternLitOnWall = true;
    progress.lanternDiedInHall = true;
    progress.woodLogPlaced = true;
    progress.fireLit = true;
    progress.noteTaken = true;
    progress.noteReadOnce = true;
    progress.codePaperTaken = true;
    progress.trainPowered = true;
    progress.enteredRoom2 = true;
    progress.santaThrown = true;
    progress.smashed = true;
    progress.keyDropped = true;
    progress.keyLanded = true;
    progress.keyUsed = true;
    progress.room1Unlocked = true;
    progress.door3Open = true;
    progress.invSlots = ["gunhandle", null, null];
    prepareAttempt();
    player.x = -3.20;
    player.z = -14.62;
    player.baseY = 2.60;
    player.yaw = Math.PI * 0.5;
    player.pitch = -0.04;
    state.inRoom2 = true;
    startR2SantaRoam(false);
    phase = "play";
    dayOverlay = null;
    if (ui.dayScreen) ui.dayScreen.classList.add("hidden");
    ui.roomHud.classList.remove("hidden");
    ui.roomHud.setAttribute("aria-hidden", "false");
    if (hooks.setHudVisible) hooks.setHudVisible(true);
    ui.roomFade.style.opacity = "0";
    ui.hitFlash.style.opacity = "0";
    updateCameraPose(0);
    refreshInventoryUI(true);
    refreshObjective();
    updateHudUI();
    flashHint("Room 3 — Search upstairs for the barrel, shells, key & antidote.", 4.2);
  }

  function beginAtMainDoorView() {
    beginAtRoom3();
    state.bedroomUnlocked = true;
    state.giftStoreUnlocked = true;
    state.vaultUnlocked = true;
    state.mainDoorUnlocked = true;
    state.santaDowned = true;
    state.cageKeyTaken = true;
    state.carrotTaken = true;
    state.potionTaken = true;
    state.cagesUnlocked = [true, true, true];
    state.kidsCured = [true, true, true];
    state.invSlots = ["carrot", null, null];
    state.r2SantaPhase = "idle";
    state.upSantaPhase = "idle";
    if (santa.group) santa.group.visible = false;
    if (upstairs && upstairs.doors && upstairs.doors.Upstairs_Main_Door) {
      upstairs.doors.Upstairs_Main_Door.open = true;
      upstairs.doors.Upstairs_Main_Door.angle = upstairs.doors.Upstairs_Main_Door.openAngle;
      if (upstairs.doors.Upstairs_Main_Door_R) {
        upstairs.doors.Upstairs_Main_Door_R.open = true;
        upstairs.doors.Upstairs_Main_Door_R.angle = upstairs.doors.Upstairs_Main_Door_R.openAngle;
      }
    }
    player.x = -9.24;
    player.z = -6.15;
    player.baseY = 2.60;
    player.yaw = Math.PI;
    player.pitch = -0.05;
    state.inUpstairs = true;
    state.inRoom2 = false;
    state.inOutside = false;
    state.deerFed = false;
    state.sleighRiding = false;
    state.sleighZ = 1.65;
    if (upstairs) {
      upstairs.resetSleigh();
      upstairs.update(0.05, 1.0, player.x, player.baseY, player.z, true, false);
    }
    updateDoorAndLight(0.05, 1.0);
    updateCameraPose(0);
    refreshInventoryUI(true);
    refreshObjective();
    updateHudUI();
    flashHint("Main Door View — Walk outside, feed the reindeer the carrot, then press E on the sleigh.", 4.8);
  }

  function exit() {
    active = false;
    phase = "off";
    dayOverlay = null;
    exitLockSafe();
    resetKeys();
    dragging = false;
    if (renderer && renderer.shadowMap) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.autoUpdate = true;
    }
    if (ui.dayScreen) ui.dayScreen.classList.add("hidden");
    if (ui.roomHud) { ui.roomHud.classList.add("hidden"); ui.roomHud.setAttribute("aria-hidden", "true"); }
    if (ui.roomComplete) ui.roomComplete.classList.add("hidden");
    if (ui.gameOver) ui.gameOver.classList.add("hidden");
    if (ui.warning) ui.warning.classList.add("hidden");
    toggleControlsPanel(false);
    if (ui.roomFade) ui.roomFade.style.opacity = "0";
    if (ui.hitFlash) ui.hitFlash.style.opacity = "0";
    clearHoverUI();
    if (hooks.setHudVisible) hooks.setHudVisible(false);
    if (hooks.setPrompt) hooks.setPrompt("");
    if (hooks.setHint) hooks.setHint("");
    if (hooks.setSubtitle) hooks.setSubtitle("", "", "");
    if (dayOverlay) { dayOverlay = null; }
    audio.stopAll();
  }

  // ---------------------------------------------------------------------------
  // Public lifecycle & debug hooks
  // ---------------------------------------------------------------------------
  function create(opts) {
    hooks = opts || {};
    renderer = hooks.renderer || null;
    bindDom();
    if (!inputAttached) {
      attachInput();
      inputAttached = true;
    }
    return api;
  }

  const debugTargets = {
    lantern: LANTERN_AIM, drawer: DRAWER_AIM, toy: TOY_AIM, door: DOOR_AIM, bed: HIDE_AIM,
    tv: new T.Vector3(TV_POS.x + 0.04, TV_POS.y + 0.34, TV_POS.z + 0.26)
  };

  const debug = {
    state, player, tv,
    get phase() { return phase; },
    get scene() { return scene; },
    get camera() { return camera; },
    get keyPos() { return keyGroup ? keyGroup.position : null; },
    get tvCanvas() { return tv && tv.canvas ? tv.canvas : null; },
    targets: debugTargets,
    place(x, z, yaw, pitch) {
      player.x = x; player.z = z;
      player.yaw = yaw == null ? player.yaw : yaw;
      player.pitch = pitch == null ? player.pitch : pitch;
      state.hidden = false; state.hideBlend = 0;
      updateCameraPose(0);
    },
    teleport(x, z) { player.x = x; player.z = z; },
    lookAt(x, y, z) {
      const dx = x - player.x, dy = y - EYE_H, dz = z - player.z;
      player.yaw = Math.atan2(-dx, -dz);
      player.pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.05, 1.05);
      updateCameraPose(0);
    },
    lookAtName(name) {
      if (name === "key" && keyGroup) { this.lookAt(keyGroup.position.x, 0.12, keyGroup.position.z); return; }
      const t = debugTargets[name];
      if (t) this.lookAt(t.x, t.y, t.z);
    },
    wakeTV, pickupLantern, toggleLantern, pickupSantaToy, startToyThrow,
    openDrawerAndTakeLighter, pickupLighter, selectSlot: selectInventorySlot, dropOrThrowHeld, pickupKey, hideUnderBed, comeOutFromBed,
    startDoorUnlock, startWarning, startSantaSequence, endSantaSequence, startCaught, finishCaught,
    smashToyAt(x, z) { smashToy(x, z); },
    setTimer(v) { state.timer = v; state.timerTickSec = Math.ceil(v); },
    setEventT(v) { state.eventT = v; },
    forceSantaHidden() { state.hidden = true; state.hideBlend = 1; },
    skipDay,
    snapshot() {
      return {
        phase, day: state.day, scratches: state.scratches,
        scratchVerts: scratchBucket ? Math.floor(scratchBucket.pos.length / 3) : 0,
        inventory: { lighter: !!state.inventory.lighter, santa: !!state.inventory.santa, key: !!state.inventory.key },
        invSlots: state.invSlots.slice(), selectedSlot: state.selectedSlot,
        invCount: inventoryCount(),
        drawerZ: drawerGroup ? drawerGroup.position.z : null,
        lighterTaken: state.lighterTaken, matchboxHeld: state.matchboxHeld, lanternPicked: state.lanternPicked, lanternOn: state.lanternOn,
        santaHeld: state.santaHeld, santaThrown: state.santaThrown, throwT: state.throwT, smashed: state.smashed, debrisVisible: debrisGroup ? debrisGroup.visible : false,
        keyDropped: state.keyDropped, keyLanded: state.keyLanded, keyHeld: state.keyHeld, keyUsed: state.keyUsed,
        keyPos: keyGroup ? [keyGroup.position.x, keyGroup.position.y, keyGroup.position.z] : null,
        tvAwake: state.tvAwake, tvPhase: tv.phase, tvLight: tv.light ? tv.light.intensity : 0,
        timer: state.timer, tvPhaseLabel: tv.phase,
        eventPhase: state.eventPhase, eventT: state.eventT,
        hidden: state.hidden, hideBlend: state.hideBlend,
        doorAngle: state.doorAngle, openPool: state.openPool,
        santaVisible: santa.group ? santa.group.visible : false,
        santaPos: santa.group ? [santa.group.position.x, santa.group.position.y, santa.group.position.z] : null,
        completeShown: state.completeShown,
        prompt: state.prompt, hint: state.hintText,
        player: { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch },
        camY: camera ? camera.position.y : 0,
        dayOverlay: dayOverlay ? { stage: dayOverlay.stage, t: dayOverlay.t } : null
      };
    }
  };

  function preloadAll(onProgress) {
    const step = (pct, msg) => { if (typeof onProgress === "function") onProgress(pct, msg); };
    ensureBuilt();
    ensureBuiltExtras();
    if (allPreloaded) {
      step(1, "World ready");
      return Promise.resolve();
    }
    step(0.12, "Loading Room 1 & Santa...");
    let doneCount = 0;
    const bump = (msg) => {
      doneCount++;
      step(Math.min(0.85, 0.12 + doneCount * 0.24), msg);
    };
    return Promise.all([
      (r2ReadyP || Promise.resolve()).then(() => bump("Room 2 ready")),
      (upReadyP || Promise.resolve()).then(() => bump("Upstairs ready")),
      (outReadyP || Promise.resolve()).then(() => bump("Mountain view & sleigh ready"))
    ]).then(() => {
      step(0.92, "Compiling shaders & GPU textures...");
      warmupShaders(scene);
      if (upstairs && upstairs.root) warmupShaders(upstairs.root);
      if (upstairs && upstairs.outsideGroup) warmupShaders(upstairs.outsideGroup);

      // Force one silent offscreen GPU warmup pass (while loading screen covers viewport)
      // so first gunshot, first Santa appearance, and first mountain render upload 100% upfront
      if (renderer && typeof renderer.render === "function" && scene && camera) {
        const restore = [];
        const showTemp = (o) => { if (o) { restore.push([o, o.visible]); o.visible = true; } };
        showTemp(santa && santa.group);
        showTemp(fireFxGroup);
        showTemp(muzzleFx.flashGroup);
        if (upstairs) showTemp(upstairs.outsideGroup);
        const prevFar = camera.far;
        const prevPos = camera.position.clone();
        const prevRot = camera.rotation.clone();
        const prevAutoShadow = renderer.shadowMap ? renderer.shadowMap.autoUpdate : false;
        try {
          camera.far = 260;
          camera.updateProjectionMatrix();
          if (renderer.shadowMap) {
            renderer.shadowMap.enabled = true;
            renderer.shadowMap.autoUpdate = true;
            renderer.shadowMap.needsUpdate = true;
          }
          // Aim outdoors + toward Room 1 Santa so all materials/buffers upload cleanly
          camera.position.set(-9.24, 4.2, -5.8);
          camera.rotation.set(0, Math.PI, 0, "YXZ");
          renderer.render(scene, camera);
          camera.position.set(0.12, 1.62, 1.72);
          camera.rotation.set(0, 0, 0, "YXZ");
          renderer.render(scene, camera);
        } catch (_e) { /* safe on headless mock renderer */ }
        camera.far = prevFar;
        camera.updateProjectionMatrix();
        camera.position.copy(prevPos);
        camera.rotation.copy(prevRot);
        if (renderer.shadowMap) renderer.shadowMap.autoUpdate = prevAutoShadow;
        for (let i = 0; i < restore.length; i++) restore[i][0].visible = restore[i][1];
      }
      allPreloaded = true;
      step(1.0, "Ready");
    });
  }

  let inputAttached = false;
  const api = {
    create, preloadAll, beginDay, beginAtRoom3, beginAtMainDoorView, update, render, exit,
    isActive() { return active; },
    getDay() { return state.day; },
    skipDay,
    debug
  };
  window.GiftRoom1 = api;
})();

