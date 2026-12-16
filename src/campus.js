import * as THREE from 'three';

/**
 * Builds the RUCU campus from what the footage actually shows:
 *  - red-earth compound with a paved brick plaza and concrete walkways
 *  - brick boundary wall with decorative lattice blocks and a main gate
 *  - tall cream academic block with balcony bands
 *  - single-storey red-brick classroom block with a green metal roof
 *  - cream office block with a red corrugated roof and car park
 *  - covered sports pavilion (blue roof, yellow posts) and painted court
 *  - water tower, hedges, mature trees, green hills on the horizon
 *
 * Coordinates are metres. +X is east, +Z is south (towards the gate).
 */

// BASE_URL is "/" in dev and "/RUCU-Virtual-Campus/" on GitHub Pages.
const MEDIA = `${import.meta.env.BASE_URL}media/`;

/**
 * Loads a surface texture. If the file is missing (for example before the media
 * pipeline has run) the material keeps its plain colour instead of rendering black.
 */
function assignTexture(material, loader, file, { repeat = [1, 1] } = {}) {
  const tex = loader.load(
    MEDIA + file,
    undefined,
    undefined,
    () => {
      material.map = null;
      material.needsUpdate = true;
    }
  );
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  material.map = tex;
  material.needsUpdate = true;
  return tex;
}

function surface(opts) {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
    ...opts,
  });
}

function mesh(geo, mat, x, y, z, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

/* ------------------------------------------------------------------ *
 * Sky + terrain
 * ------------------------------------------------------------------ */

function buildSky(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#5f8fbf');   // high sky
  g.addColorStop(0.45, '#9dc2dc');
  g.addColorStop(0.72, '#cfe1e8');  // haze at the horizon
  g.addColorStop(1.0, '#e6ece4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  scene.background = tex;
  // Distant haze only: the hills sit 250-330 m out and should stay green
  // rather than washing out to white pyramids.
  scene.fog = new THREE.Fog(0xd7e3e6, 190, 780);
}

function buildTerrain(scene, loader) {
  const group = new THREE.Group();

  // Red earth compound. Extends well past the hills so the horizon never
  // shows a seam where the ground plane ends.
  const groundMat = surface({ color: 0xb98a68, roughness: 1 });
  assignTexture(groundMat, loader, 'tex-earth.jpg', { repeat: [100, 100] });
  const ground = mesh(
    new THREE.PlaneGeometry(1600, 1600, 1, 1),
    groundMat,
    0, 0, 0, { cast: false }
  );
  ground.rotation.x = -Math.PI / 2;
  group.add(ground);

  // Paved brick plaza at the heart of the campus.
  const plazaMat = surface({ color: 0xd8cec2, roughness: 1 });
  assignTexture(plazaMat, loader, 'tex-pavement.jpg', { repeat: [10, 10] });
  const plaza = mesh(
    new THREE.PlaneGeometry(64, 54),
    plazaMat,
    0, 0.02, -4, { cast: false }
  );
  plaza.rotation.x = -Math.PI / 2;
  group.add(plaza);

  // Concrete walkways radiating out from the plaza.
  const pathMat = surface({ color: 0xd5d0c4, roughness: 1 });
  assignTexture(pathMat, loader, 'tex-concrete.jpg', { repeat: [1, 6] });

  const paths = [
    [0, 34, 7, 46],    // gate -> plaza
    [0, -42, 7, 22],   // plaza -> office block
    [34, -4, 22, 6],   // plaza -> academic block
    [-34, -4, 22, 6],  // plaza -> classroom block
    [22, 26, 6, 26],   // plaza -> library
    [-26, 24, 6, 22],  // plaza -> cafeteria
  ];
  for (const [x, z, w, d] of paths) {
    const p = mesh(new THREE.PlaneGeometry(w, d), pathMat, x, 0.03, z, { cast: false });
    p.rotation.x = -Math.PI / 2;
    group.add(p);
  }

  scene.add(group);
}

/* ------------------------------------------------------------------ *
 * Distant hills
 * ------------------------------------------------------------------ */

function buildHills(scene) {
  const mat = surface({ color: 0x6f8f6a, roughness: 1 });
  const far = surface({ color: 0x8fa892, roughness: 1 });

  // Kept well outside the compound: distance always exceeds radius, so a hill
  // can never poke into the campus or across the walkways.
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + 0.2;
    const dist = 380 + (i % 3) * 45;
    const radius = 90 + (i % 4) * 25;
    const height = 30 + (i % 5) * 12;
    const hill = mesh(
      new THREE.ConeGeometry(radius, height, 9, 1),
      i % 2 ? far : mat,
      Math.sin(angle) * dist,
      height / 2 - 8,
      Math.cos(angle) * dist,
      { cast: false, receive: false }
    );
    scene.add(hill);
  }
}

/* ------------------------------------------------------------------ *
 * Boundary wall + main gate
 * ------------------------------------------------------------------ */

function buildBoundary(scene, colliders, loader) {
  const wallMat = surface({ color: 0xb98a6f, roughness: 1 });
  assignTexture(wallMat, loader, 'tex-brick.jpg', { repeat: [6, 2] });

  const Z = 62;          // south boundary line
  const HALF = 90;       // campus half-width
  const GATE = 7;        // half-width of the gate opening
  const H = 2.6;

  // Two runs of wall either side of the gate.
  const runs = [
    [-HALF / 2 - GATE / 2, HALF - GATE],
    [HALF / 2 + GATE / 2, HALF - GATE],
  ];

  for (const [cx, len] of runs) {
    const wall = mesh(new THREE.BoxGeometry(len, H, 0.5), wallMat, cx, H / 2, Z);
    scene.add(wall);
    colliders.push({ x: cx, z: Z, w: len, d: 0.5 });

    // Decorative lattice blocks along the top.
    const blockMat = surface({ color: 0xc9a58a, roughness: 1 });
    for (let i = 0; i < Math.floor(len / 1.6); i++) {
      const bx = cx - len / 2 + 0.8 + i * 1.6;
      const blk = mesh(new THREE.BoxGeometry(1.0, 0.55, 0.42), blockMat, bx, H + 0.28, Z);
      scene.add(blk);
    }

    // Pillars at intervals.
    const pillarMat = surface({ color: 0xb08a6e, roughness: 1 });
    for (let i = 0; i <= Math.floor(len / 8); i++) {
      const px = cx - len / 2 + i * 8;
      scene.add(mesh(new THREE.BoxGeometry(0.7, H + 0.9, 0.7), pillarMat, px, (H + 0.9) / 2, Z));
    }
  }

  // Gate pillars + beam.
  const gateMat = surface({ color: 0xd6cbb8, roughness: 0.95 });
  for (const sx of [-1, 1]) {
    scene.add(mesh(new THREE.BoxGeometry(1.4, 4.4, 1.4), gateMat, sx * (GATE + 0.7), 2.2, Z));
  }
  scene.add(mesh(new THREE.BoxGeometry(GATE * 2 + 2.8, 0.9, 1.6), gateMat, 0, 4.6, Z));

  // Sign over the gate.
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#102a43';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 92px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('RUCU', 512, 96);
  ctx.font = 'bold 44px Arial';
  ctx.fillStyle = '#8fc7e8';
  ctx.fillText('MAIN GATE', 512, 182);

  const signTex = new THREE.CanvasTexture(canvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(GATE * 1.6, GATE * 0.4),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  sign.position.set(0, 4.6, Z - 0.85);
  sign.rotation.y = Math.PI;
  scene.add(sign);
}

/* ------------------------------------------------------------------ *
 * Generic building shell
 * ------------------------------------------------------------------ */

function windowGrid(scene, { x, y, z, width, floors, cols, mat, faceZ, frame }) {
  const gapX = width / cols;
  const floorH = 3.1;
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      const wx = x - width / 2 + gapX * (c + 0.5);
      const wy = y + f * floorH + floorH * 0.55;
      const pane = mesh(new THREE.PlaneGeometry(gapX * 0.52, floorH * 0.44), mat, wx, wy, z + faceZ, {
        cast: false,
        receive: false,
      });
      if (faceZ < 0) pane.rotation.y = Math.PI;
      scene.add(pane);

      if (frame) {
        const fr = mesh(
          new THREE.PlaneGeometry(gapX * 0.58, floorH * 0.5),
          frame, wx, wy, z + faceZ - Math.sign(faceZ) * 0.01,
          { cast: false, receive: false }
        );
        if (faceZ < 0) fr.rotation.y = Math.PI;
        scene.add(fr);
      }
    }
  }
}

/* ------------------------------------------------------------------ *
 * The tall academic block (cream, balcony bands, blue glazing)
 * ------------------------------------------------------------------ */

function buildAcademicBlock(scene, colliders, loader) {
  const x = 40, z = -18, W = 34, D = 16, floors = 4;
  const floorH = 3.1;
  const H = floors * floorH + 1.2;

  const wallMat = surface({ color: 0xe9e4d6, roughness: 0.95 });
  scene.add(mesh(new THREE.BoxGeometry(W, H, D), wallMat, x, H / 2, z));
  colliders.push({ x, z, w: W, d: D });

  // Balcony bands between floors.
  const bandMat = surface({ color: 0xf7f4ec, roughness: 0.9 });
  for (let f = 1; f < floors; f++) {
    const band = mesh(new THREE.BoxGeometry(W + 1.6, 0.34, D + 1.6), bandMat, x, f * floorH, z);
    scene.add(band);
  }

  // Blue glazing.
  const glass = surface({
    color: 0x2f6f8f,
    roughness: 0.25,
    metalness: 0.35,
    emissive: 0x14313f,
    emissiveIntensity: 0.4,
  });
  windowGrid(scene, {
    x, y: 0.4, z, width: W, floors, cols: 10,
    mat: glass, faceZ: -D / 2 - 0.06,
  });

  // Roof cap + water tanks on top.
  scene.add(mesh(new THREE.BoxGeometry(W + 1, 0.6, D + 1), surface({ color: 0xd8d2c2 }), x, H + 0.3, z));
  const tankMat = surface({ color: 0xbfc7c9, roughness: 0.7 });
  for (const dx of [-9, 0, 9]) {
    scene.add(mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.6, 12), tankMat, x + dx, H + 1.4, z));
  }

  // Entrance canopy.
  scene.add(mesh(new THREE.BoxGeometry(8, 0.35, 4), surface({ color: 0x2f6f8f }), x, 3.4, z - D / 2 - 2));
}

/* ------------------------------------------------------------------ *
 * Red-brick classroom block with a green metal roof
 * ------------------------------------------------------------------ */

function buildClassroomBlock(scene, colliders, loader) {
  const x = -42, z = 6, W = 40, D = 13, H = 4.4;

  const wallMat = surface({ color: 0xc08a6d, roughness: 1 });
  assignTexture(wallMat, loader, 'tex-brick.jpg', { repeat: [10, 3] });
  scene.add(mesh(new THREE.BoxGeometry(W, H, D), wallMat, x, H / 2, z));
  colliders.push({ x, z, w: W, d: D });

  // Green corrugated roof, slightly overhanging.
  const roofMat = surface({ color: 0x4a7f63, roughness: 0.75, metalness: 0.15 });
  const roof = mesh(new THREE.BoxGeometry(W + 1.8, 0.35, D + 1.8), roofMat, x, H + 0.2, z);
  scene.add(roof);
  // Ridge.
  scene.add(mesh(new THREE.BoxGeometry(W + 1.8, 0.5, 0.9), surface({ color: 0x3f6e55 }), x, H + 0.5, z));

  // White-framed windows along the long face.
  const frameMat = surface({ color: 0xf2f0e8, roughness: 0.8 });
  const glassMat = surface({ color: 0x9fb8bd, roughness: 0.3, metalness: 0.2 });
  const cols = 11;
  const gap = W / cols;
  for (let c = 0; c < cols; c++) {
    const wx = x - W / 2 + gap * (c + 0.5);
    scene.add(mesh(new THREE.PlaneGeometry(gap * 0.62, 1.7), frameMat, wx, 2.4, z - D / 2 - 0.03, { cast: false }));
    scene.add(mesh(new THREE.PlaneGeometry(gap * 0.5, 1.4), glassMat, wx, 2.4, z - D / 2 - 0.05, { cast: false, receive: false }));
  }

  // Wide open doorways.
  for (const dx of [-12, 0, 12]) {
    scene.add(mesh(new THREE.PlaneGeometry(2.2, 2.9), surface({ color: 0x2b2118 }), x + dx, 1.45, z - D / 2 - 0.04, { cast: false }));
    scene.add(mesh(new THREE.BoxGeometry(2.6, 0.14, 0.14), frameMat, x + dx, 2.98, z - D / 2 - 0.02));
  }
}

/* ------------------------------------------------------------------ *
 * Cream office block with a red corrugated roof
 * ------------------------------------------------------------------ */

function buildOfficeBlock(scene, colliders) {
  const x = 0, z = -58, W = 30, D = 11, H = 4.0;

  const wallMat = surface({ color: 0xe2d9c6, roughness: 1 });
  scene.add(mesh(new THREE.BoxGeometry(W, H, D), wallMat, x, H / 2, z));
  colliders.push({ x, z, w: W, d: D });

  const roofMat = surface({ color: 0x9e4636, roughness: 0.7, metalness: 0.2 });
  scene.add(mesh(new THREE.BoxGeometry(W + 1.4, 0.3, D + 1.4), roofMat, x, H + 0.15, z));

  // Louvre-style windows.
  const glassMat = surface({ color: 0x8fa6a2, roughness: 0.4, metalness: 0.15 });
  const cols = 9, gap = W / cols;
  for (let c = 0; c < cols; c++) {
    const wx = x - W / 2 + gap * (c + 0.5);
    scene.add(mesh(new THREE.PlaneGeometry(gap * 0.55, 1.15), glassMat, wx, 2.3, z + D / 2 + 0.04, { cast: false }));
  }

  // Dark double door.
  scene.add(mesh(new THREE.PlaneGeometry(2.4, 2.6), surface({ color: 0x4a1f1c }), x + 3, 1.3, z + D / 2 + 0.05, { cast: false }));

  // Block-paved car park in front.
  const parkMat = surface({ color: 0x9c7f6d, roughness: 1 });
  const park = mesh(new THREE.PlaneGeometry(26, 14), parkMat, x, 0.04, z + 14, { cast: false });
  park.rotation.x = -Math.PI / 2;
  scene.add(park);
}

/* ------------------------------------------------------------------ *
 * Library / labs / lecture halls / cafeteria
 * ------------------------------------------------------------------ */

function buildSimpleBlock(scene, colliders, { x, z, w, d, h, color, roofColor, cols = 6 }) {
  scene.add(mesh(new THREE.BoxGeometry(w, h, d), surface({ color }), x, h / 2, z));
  colliders.push({ x, z, w, d });

  scene.add(mesh(new THREE.BoxGeometry(w + 1, 0.3, d + 1), surface({ color: roofColor }), x, h + 0.15, z));

  const glassMat = surface({ color: 0x93aeb4, roughness: 0.3, metalness: 0.25 });
  const gap = w / cols;
  for (let c = 0; c < cols; c++) {
    const wx = x - w / 2 + gap * (c + 0.5);
    scene.add(mesh(new THREE.PlaneGeometry(gap * 0.5, 1.3), glassMat, wx, h * 0.62, z - d / 2 - 0.04, { cast: false }));
  }
}

/* ------------------------------------------------------------------ *
 * Sports pavilion + painted court
 * ------------------------------------------------------------------ */

function buildSportsArea(scene, colliders) {
  const x = -48, z = -52;

  // Court slab.
  const court = mesh(
    new THREE.PlaneGeometry(30, 18),
    surface({ color: 0xd8d2c4, roughness: 1 }),
    x, 0.05, z, { cast: false }
  );
  court.rotation.x = -Math.PI / 2;
  scene.add(court);

  // Court markings.
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf3f2ec });
  const line = (w, d, lx, lz) => {
    const l = mesh(new THREE.PlaneGeometry(w, d), lineMat, x + lx, 0.07, z + lz, { cast: false, receive: false });
    l.rotation.x = -Math.PI / 2;
    scene.add(l);
  };
  line(28, 0.14, 0, -8.4);
  line(28, 0.14, 0, 8.4);
  line(0.14, 17, -13.9, 0);
  line(0.14, 17, 13.9, 0);
  line(0.14, 17, 0, 0);

  // Blue kerb around the slab.
  const kerbMat = surface({ color: 0x2f7fa8, roughness: 0.9 });
  scene.add(mesh(new THREE.BoxGeometry(31, 0.4, 0.5), kerbMat, x, 0.2, z - 9.2));
  scene.add(mesh(new THREE.BoxGeometry(31, 0.4, 0.5), kerbMat, x, 0.2, z + 9.2));
  scene.add(mesh(new THREE.BoxGeometry(0.5, 0.4, 18.5), kerbMat, x - 15.2, 0.2, z));
  scene.add(mesh(new THREE.BoxGeometry(0.5, 0.4, 18.5), kerbMat, x + 15.2, 0.2, z));

  // Covered pavilion: blue roof on yellow posts.
  const postMat = surface({ color: 0xe0b53c, roughness: 0.8, metalness: 0.2 });
  const roofMat = surface({ color: 0x2f6fa8, roughness: 0.65, metalness: 0.25 });
  const px = [x - 6, x + 6];
  const pz = [z - 3.5, z + 3.5];
  for (const ax of px) {
    for (const az of pz) {
      scene.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.2, 8), postMat, ax, 2.1, az));
    }
  }
  scene.add(mesh(new THREE.BoxGeometry(14, 0.28, 9), roofMat, x, 4.3, z));

  // Small store room under the pavilion.
  scene.add(mesh(new THREE.BoxGeometry(4, 2.8, 3.4), surface({ color: 0xefe9dc }), x + 4.4, 1.4, z + 3.6));
  colliders.push({ x: x + 4.4, z: z + 3.6, w: 4, d: 3.4 });
}

/* ------------------------------------------------------------------ *
 * Water tower
 * ------------------------------------------------------------------ */

function buildWaterTower(scene, colliders) {
  const x = 34, z = 34;
  const steel = surface({ color: 0x9aa4a6, roughness: 0.6, metalness: 0.4 });
  for (const dx of [-2.2, 2.2]) {
    for (const dz of [-2.2, 2.2]) {
      scene.add(mesh(new THREE.CylinderGeometry(0.14, 0.18, 11, 8), steel, x + dx, 5.5, z + dz));
    }
  }
  scene.add(mesh(new THREE.CylinderGeometry(3, 3, 3.4, 16), surface({ color: 0xb8c0c2, roughness: 0.55, metalness: 0.3 }), x, 12.6, z));
  scene.add(mesh(new THREE.ConeGeometry(3.1, 1.2, 16), surface({ color: 0x8d9799 }), x, 14.9, z));
  colliders.push({ x, z, w: 5, d: 5 });
}

/* ------------------------------------------------------------------ *
 * Vegetation
 * ------------------------------------------------------------------ */

function buildVegetation(scene) {
  const trunkMat = surface({ color: 0x6b4a33, roughness: 1 });
  const leafMats = [
    surface({ color: 0x3f6f45, roughness: 1 }),
    surface({ color: 0x4e8352, roughness: 1 }),
    surface({ color: 0x35603c, roughness: 1 }),
  ];

  // Deterministic pseudo-random so the campus looks the same every load.
  let seed = 20261215;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const blocked = (x, z) => Math.abs(x) < 34 && Math.abs(z + 4) < 30;

  for (let i = 0; i < 90; i++) {
    const x = (rnd() - 0.5) * 190;
    const z = (rnd() - 0.5) * 150 - 6;
    if (blocked(x, z)) continue;
    if (Math.hypot(x, z - 62) < 10) continue; // keep the gate clear

    const scale = 0.75 + rnd() * 0.7;
    const trunkH = 2.6 * scale;
    scene.add(mesh(new THREE.CylinderGeometry(0.16 * scale, 0.26 * scale, trunkH, 7), trunkMat, x, trunkH / 2, z));

    const crownR = 1.5 * scale;
    const crown = mesh(new THREE.SphereGeometry(crownR, 9, 7), leafMats[i % 3], x, trunkH + crownR * 0.72, z);
    crown.scale.y = 1.15;
    scene.add(crown);
  }

  // Trimmed hedges framing the plaza, kept clear of the walkways.
  const hedgeMat = surface({ color: 0x4b7d46, roughness: 1 });
  const hedgeRun = (x, z, w, d) => scene.add(mesh(new THREE.BoxGeometry(w, 1.05, d), hedgeMat, x, 0.52, z));
  hedgeRun(-19, 24, 22, 1.2);
  hedgeRun(19, 24, 22, 1.2);
  hedgeRun(-19, -32, 22, 1.2);
  hedgeRun(19, -32, 22, 1.2);
  hedgeRun(-20, -4, 1.2, 20);
  hedgeRun(20, -4, 1.2, 20);
}

/* ------------------------------------------------------------------ *
 * Photo hotspots — the real footage, anchored in the 3D world
 * ------------------------------------------------------------------ */

function buildHotspots(scene) {
  const spots = [
    { id: 'gate',        x: 0,    z: 58,  y: 3.2, photo: 'gate-road.jpg',       title: 'Main gate approach' },
    { id: 'academic',    x: 40,   z: -6,  y: 6.0, photo: 'academic-block.jpg',  title: 'Academic block' },
    { id: 'classrooms',  x: -42,  z: 14,  y: 4.2, photo: 'brick-classroom.jpg', title: 'Red-brick classrooms' },
    { id: 'office',      x: 0,    z: -50, y: 3.6, photo: 'office-block.jpg',    title: 'Office block' },
    { id: 'sports',      x: -48,  z: -42, y: 4.0, photo: 'sports-pavilion.jpg', title: 'Sports pavilion' },
    { id: 'plaza',       x: 0,    z: 2,   y: 2.6, photo: 'plaza-walkway.jpg',   title: 'Central plaza' },
    { id: 'tower',       x: 34,   z: 40,  y: 4.0, photo: 'campus-grounds.jpg',  title: 'Campus grounds' },
  ];

  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
  const dotMat = new THREE.MeshBasicMaterial({ color: 0x1f8ad6 });
  const meshes = [];

  for (const s of spots) {
    const group = new THREE.Group();
    group.position.set(s.x, s.y, s.z);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.09, 8, 24), ringMat);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), dotMat);
    group.add(ring, dot);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, s.y, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28 })
    );
    stem.position.set(s.x, s.y / 2, s.z);

    group.userData = s;
    group.traverse((o) => { o.userData.hotspot = s; });
    stem.userData.hotspot = s;

    scene.add(group, stem);
    meshes.push(group, stem);
  }

  return meshes;
}

/* ------------------------------------------------------------------ *
 * Entry point
 * ------------------------------------------------------------------ */

export function buildCampus(scene) {
  const loader = new THREE.TextureLoader();
  const colliders = [];

  buildSky(scene);
  buildTerrain(scene, loader);
  buildHills(scene);
  buildBoundary(scene, colliders, loader);

  buildAcademicBlock(scene, colliders, loader);
  buildClassroomBlock(scene, colliders, loader);
  buildOfficeBlock(scene, colliders);
  buildSportsArea(scene, colliders);
  buildWaterTower(scene, colliders);

  buildSimpleBlock(scene, colliders, { x: 40, z: 30, w: 22, d: 14, h: 7.5, color: 0xe8e2d2, roofColor: 0x8f4436, cols: 7 });   // library
  buildSimpleBlock(scene, colliders, { x: -34, z: -34, w: 20, d: 12, h: 6.0, color: 0xd9e2e4, roofColor: 0x5b7f74, cols: 6 });  // computer labs
  buildSimpleBlock(scene, colliders, { x: 22, z: 46, w: 26, d: 16, h: 6.5, color: 0xe4d9c5, roofColor: 0x8f4436, cols: 8 });     // lecture halls
  buildSimpleBlock(scene, colliders, { x: -20, z: 42, w: 16, d: 12, h: 4.6, color: 0xe5d6b9, roofColor: 0x9e4636, cols: 5 });    // cafeteria

  buildVegetation(scene);
  const hotspots = buildHotspots(scene);

  const destinations = {
    gate:       { x: 0,    z: 56,  yaw: 0 },
    plaza:      { x: 0,    z: 12,  yaw: 0 },
    academic:   { x: 20,   z: -12, yaw: -Math.PI / 2 },
    classrooms: { x: -20,  z: 4,   yaw: Math.PI / 2 },
    office:     { x: 0,    z: -40, yaw: 0 },
    library:    { x: 24,   z: 24,  yaw: -Math.PI / 2 },
    sports:     { x: -30,  z: -40, yaw: Math.PI / 2 },
    cafeteria:  { x: -14,  z: 30,  yaw: 0 },
  };

  return { colliders, hotspots, destinations };
}
