import * as THREE from 'three';
import { shadowTexture } from './textures.js';

/**
 * A whimsical neighborhood around the stage, in the spirit of The Good Place:
 * candy-colored trees (lollipop, topiary, cypress and puff shapes) that sway,
 * pastel houses with windows that glow at dusk, lamp posts, drifting clouds,
 * butterflies, and, tucked away behind a tree at the back right, a small
 * frozen-yogurt shop with a slowly turning swirl on its roof (an easter egg,
 * deliberately small and off to the side).
 *
 * Everything is original, simple geometry; nothing is copied from the series.
 *
 * Performance: every repeated shape is ONE THREE.InstancedMesh (trunks,
 * canopies, cones, shadows, house bodies, roofs, windows, doors, lamp poles,
 * lamp globes, butterflies), so the whole neighborhood costs about 25 draw
 * calls. Swaying updates ~200 instance matrices per frame (a few microseconds).
 *
 * Layout keeps the stage clear: no tree or lamp stands in front of or on the
 * stage disc, where characters (and Janet) stand.
 */
const CANOPY_COLORS = ['#ff7eb6', '#ff9f6b', '#8be36b', '#3fd0b5', '#b18cff', '#ffd85a', '#ff6f91', '#6fd3ff', '#c7f26b', '#ffa6d9'];
const TRUNK_COLOR = '#8a5a3c';
const HOUSE_COLORS = ['#ffd1dc', '#c8f0e0', '#fff1b8', '#d6ccff', '#ffdcc2', '#c6e6ff', '#e7ffd1'];
const ROOF_COLORS = ['#ff7f8f', '#4fc3b0', '#8f7fff', '#ff9f5a', '#5aa9e6', '#e46fb0'];

/** Where the frozen-yogurt shop stands (back right, behind a tree). */
export const FROYO_POSITION = Object.freeze(new THREE.Vector3(9.6, 0, -13.6));

export function createNeighborhood({ reducedMotion = false } = {}) {
  const group = new THREE.Group();
  group.name = 'neighborhood';
  const random = seeded(20261217);
  const animate = !reducedMotion;

  const trees = buildTrees(placeTrees(random), random);
  const houses = buildHouses(random);
  const lamps = buildLamps();
  const shop = buildFroyoShop();
  const clouds = buildClouds(random);
  const butterflies = buildButterflies(random);
  group.add(trees.group, houses.group, lamps.group, shop.group, clouds.group, butterflies.mesh);
  trees.update(0);

  return {
    group,
    update(dt, t) {
      if (!animate) return;
      trees.update(t);
      shop.update(dt);
      clouds.update(dt);
      butterflies.update(t);
    },
    /** Applies the current (interpolated) theme values. */
    applyTheme(theme) {
      const glow = theme.glow;
      houses.windowMaterial.emissiveIntensity = 0.05 + glow * 1.4;
      lamps.globeMaterial.emissiveIntensity = 0.25 + glow * 2.2;
      shop.glowMaterial.emissiveIntensity = 0.15 + glow * 1.2;
      for (const cloud of clouds.sprites) cloud.material.color.copy(theme.cloud);
      butterflies.mesh.material.opacity = theme.butterflies;
      butterflies.mesh.visible = theme.butterflies > 0.02;
    },
  };
}

// ---- trees ---------------------------------------------------------------------

function placeTrees(random) {
  const list = [];
  const blocked = (x, z) =>
    (Math.abs(x) < 5.4 && z > -6.5) || // the stage and the view onto it
    Math.hypot(x - FROYO_POSITION.x, z - FROYO_POSITION.z) < 3.4 ||
    nearSightLine(x, z) || // keep the shop findable: nothing else between the camera and it
    Math.hypot(x, z) > 21;
  // The one tree that half hides the frozen-yogurt shop (its left side).
  list.push({ x: FROYO_POSITION.x - 2.3, z: FROYO_POSITION.z + 3.0, type: 'lollipop', scale: 1.0 });
  const types = ['lollipop', 'lollipop', 'lollipop', 'topiary', 'topiary', 'cypress', 'cypress', 'puff', 'puff'];
  for (let guard = 0; list.length < 60 && guard < 5000; guard++) {
    const x = (random() * 2 - 1) * 20;
    const z = 5 - random() * 27;
    if (blocked(x, z) || list.some((t) => Math.hypot(t.x - x, t.z - z) < 2.1)) continue;
    list.push({ x, z, type: types[Math.floor(random() * types.length)], scale: 0.8 + random() * 0.6 });
  }
  return list;
}

/** True when (x, z) is within 2.2 m of the line from the default camera to the shop. */
function nearSightLine(x, z) {
  const ax = 0;
  const az = 7.2;
  const bx = FROYO_POSITION.x;
  const bz = FROYO_POSITION.z;
  const t = THREE.MathUtils.clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
  return Math.hypot(x - (ax + t * (bx - ax)), z - (az + t * (bz - az))) < 2.2;
}

function buildTrees(list, random) {
  const trunks = [];
  const balls = [];
  const cones = [];
  list.forEach((tree, index) => {
    const s = tree.scale;
    const color = new THREE.Color(CANOPY_COLORS[Math.floor(random() * CANOPY_COLORS.length)]);
    const alt = new THREE.Color(CANOPY_COLORS[Math.floor(random() * CANOPY_COLORS.length)]);
    tree.phase = random() * Math.PI * 2;
    const trunk = (h, r = 0.09) => trunks.push({ tree: index, h: h * s, r: r * s });
    const ball = (x, y, z, r, c = color) => balls.push({ tree: index, offset: new THREE.Vector3(x * s, y * s, z * s), r: r * s, color: c });
    if (tree.type === 'lollipop') {
      trunk(1.35);
      ball(0, 2.1, 0, 0.9);
    } else if (tree.type === 'topiary') {
      trunk(0.9, 0.08);
      ball(0, 1.45, 0, 0.62);
      ball(0, 2.35, 0, 0.46);
      ball(0, 3.05, 0, 0.32);
    } else if (tree.type === 'cypress') {
      trunk(0.55, 0.08);
      cones.push({ tree: index, offset: new THREE.Vector3(0, 1.95 * s, 0), r: 0.6 * s, h: 2.9 * s, color });
    } else {
      trunk(1.2);
      ball(-0.45, 1.85, 0, 0.66, color);
      ball(0.45, 1.85, 0.05, 0.62, alt);
      ball(0, 2.35, 0.1, 0.72, color);
    }
  });

  const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0 });
  const trunkGeometry = new THREE.CylinderGeometry(1, 1.15, 1, 8).translate(0, 0.5, 0);
  const trunkMesh = new THREE.InstancedMesh(trunkGeometry, material(TRUNK_COLOR), trunks.length);
  const ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), material('#ffffff'), balls.length);
  const coneMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 14), material('#ffffff'), Math.max(1, cones.length));
  balls.forEach((b, i) => ballMesh.setColorAt(i, b.color));
  cones.forEach((c, i) => coneMesh.setColorAt(i, c.color));
  coneMesh.count = cones.length;

  // Blob shadows under the trees.
  const shadowMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.7 }),
    list.length,
  );
  shadowMesh.renderOrder = -1;
  const m = new THREE.Matrix4();
  list.forEach((tree, i) => {
    m.compose(new THREE.Vector3(tree.x, 0.012, tree.z), new THREE.Quaternion(), new THREE.Vector3(2.6 * tree.scale, 1, 2.6 * tree.scale));
    shadowMesh.setMatrixAt(i, m);
  });

  const group = new THREE.Group();
  group.name = 'trees';
  group.add(shadowMesh, trunkMesh, ballMesh, coneMesh);

  const q = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const base = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const sway = list.map(() => new THREE.Quaternion());
  return {
    group,
    update(t) {
      list.forEach((tree, i) => {
        euler.set(Math.sin(t * 0.7 + tree.phase) * 0.025, 0, Math.sin(t * 0.9 + tree.phase * 1.3) * 0.035);
        sway[i].setFromEuler(euler);
      });
      trunks.forEach((tr, i) => {
        const tree = list[tr.tree];
        m.compose(base.set(tree.x, 0, tree.z), sway[tr.tree], scale.set(tr.r, tr.h, tr.r));
        trunkMesh.setMatrixAt(i, m);
      });
      balls.forEach((b, i) => {
        const tree = list[b.tree];
        pos.copy(b.offset).applyQuaternion(sway[b.tree]).add(base.set(tree.x, 0, tree.z));
        m.compose(pos, sway[b.tree], scale.setScalar(b.r));
        ballMesh.setMatrixAt(i, m);
      });
      cones.forEach((c, i) => {
        const tree = list[c.tree];
        pos.copy(c.offset).applyQuaternion(sway[c.tree]).add(base.set(tree.x, 0, tree.z));
        q.copy(sway[c.tree]);
        m.compose(pos, q, scale.set(c.r, c.h, c.r));
        coneMesh.setMatrixAt(i, m);
      });
      trunkMesh.instanceMatrix.needsUpdate = true;
      ballMesh.instanceMatrix.needsUpdate = true;
      coneMesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---- houses and lamps --------------------------------------------------------------

function buildHouses(random) {
  const count = 13;
  const body = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }),
    count,
  );
  const roof = new THREE.InstancedMesh(
    new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 }),
    count,
  );
  const windowMaterial = new THREE.MeshStandardMaterial({ color: '#d4ecff', emissive: '#ffcf70', emissiveIntensity: 0, roughness: 0.3 });
  const windows = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), windowMaterial, count * 2);
  const doors = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: '#7b5a8f', roughness: 0.6 }), count);

  const house = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < count; i++) {
    const angle = -1.25 + (2.5 * i) / (count - 1) + (random() - 0.5) * 0.08;
    const radius = 25 + random() * 7;
    const x = Math.sin(angle) * radius;
    const z = -Math.cos(angle) * radius;
    const w = 2.6 + random() * 1.2;
    const h = 2.2 + random() * 1.1;
    const d = 2.4;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-x, -z)); // front faces the stage
    house.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(1, 1, 1));
    body.setMatrixAt(i, local.multiplyMatrices(house, new THREE.Matrix4().makeScale(w, h, d)));
    body.setColorAt(i, new THREE.Color(HOUSE_COLORS[i % HOUSE_COLORS.length]));
    roof.setMatrixAt(i, local.multiplyMatrices(house, new THREE.Matrix4().compose(new THREE.Vector3(0, h, 0), new THREE.Quaternion(), new THREE.Vector3(w * 1.15, 1.1 + random() * 0.5, d * 1.15))));
    roof.setColorAt(i, new THREE.Color(ROOF_COLORS[Math.floor(random() * ROOF_COLORS.length)]));
    for (const [k, sx] of [[0, -1], [1, 1]]) {
      windows.setMatrixAt(i * 2 + k, local.multiplyMatrices(house, new THREE.Matrix4().compose(new THREE.Vector3(sx * w * 0.27, h * 0.58, d / 2 + 0.02), new THREE.Quaternion(), new THREE.Vector3(0.55, 0.6, 0.05))));
    }
    doors.setMatrixAt(i, local.multiplyMatrices(house, new THREE.Matrix4().compose(new THREE.Vector3(0, 0.55, d / 2 + 0.02), new THREE.Quaternion(), new THREE.Vector3(0.6, 1.1, 0.05))));
  }
  const group = new THREE.Group();
  group.name = 'houses';
  group.add(body, roof, windows, doors);
  return { group, windowMaterial };
}

function buildLamps() {
  const angles = [65, 105, 145, 215, 255, 295].map((deg) => THREE.MathUtils.degToRad(deg)); // sides and back of the stage
  const poles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.045, 0.07, 2.4, 8).translate(0, 1.2, 0),
    new THREE.MeshStandardMaterial({ color: '#2f4858', roughness: 0.5, metalness: 0.3 }),
    angles.length,
  );
  const globeMaterial = new THREE.MeshStandardMaterial({ color: '#fff6dc', emissive: '#ffd27a', emissiveIntensity: 0.25, roughness: 0.2 });
  const globes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 16, 12), globeMaterial, angles.length);
  const m = new THREE.Matrix4();
  angles.forEach((a, i) => {
    const x = Math.sin(a) * 5.6;
    const z = Math.cos(a) * 5.6;
    poles.setMatrixAt(i, m.makeTranslation(x, 0, z));
    globes.setMatrixAt(i, m.makeTranslation(x, 2.55, z));
  });
  const group = new THREE.Group();
  group.name = 'lamps';
  group.add(poles, globes);
  return { group, globeMaterial };
}

// ---- the frozen-yogurt shop (easter egg) ------------------------------------------------

function buildFroyoShop() {
  const group = new THREE.Group();
  group.name = 'froyoShop';
  const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
  const add = (geometry, material, x, y, z, rx = 0, ry = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, 0);
    group.add(mesh);
    return mesh;
  };
  const glowMaterial = std('#c9ecff', { emissive: '#ffe2b0', emissiveIntensity: 0.15, roughness: 0.25 });

  add(new THREE.BoxGeometry(2.8, 2.1, 2.2), std('#c8f5e6'), 0, 1.05, 0);
  add(new THREE.BoxGeometry(3.1, 0.22, 2.5), std('#ff8fb8'), 0, 2.21, 0);
  add(new THREE.PlaneGeometry(1.45, 0.9), glowMaterial, -0.5, 1.05, 1.111);
  add(new THREE.PlaneGeometry(0.62, 1.25), std('#ff8fb8'), 0.82, 0.63, 1.111);
  const awning = add(
    new THREE.PlaneGeometry(2.9, 0.75),
    new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.8, side: THREE.DoubleSide }),
    0,
    1.83,
    1.38,
    -0.55,
  );
  awning.name = 'awning';
  add(new THREE.PlaneGeometry(2.3, 0.52), new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.6, transparent: true }), -0.2, 2.62, 1.12);

  // The giant swirl cone on the roof, slowly turning.
  const cone = new THREE.Group();
  cone.position.set(1.0, 2.32, -0.35);
  const waffle = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.95, 18), std('#e8b37a'));
  waffle.rotation.x = Math.PI; // point down
  waffle.position.y = 0.48;
  cone.add(waffle);
  [
    [0.32, 0.12, 1.0, '#ffb3d1'],
    [0.25, 0.11, 1.17, '#fff3f8'],
    [0.18, 0.1, 1.32, '#ffb3d1'],
    [0.11, 0.09, 1.45, '#fff3f8'],
  ].forEach(([r, tube, y, color]) => {
    const swirl = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 24), std(color, { roughness: 0.45 }));
    swirl.rotation.x = Math.PI / 2;
    swirl.position.y = y;
    cone.add(swirl);
  });
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 12), std('#ffb3d1', { roughness: 0.45 }));
  tip.position.y = 1.6;
  cone.add(tip);
  group.add(cone);

  // A little striped umbrella table out front.
  add(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 8), std('#ffffff'), -1.9, 0.8, 1.7);
  add(new THREE.ConeGeometry(0.75, 0.35, 12, 1, true), new THREE.MeshStandardMaterial({ map: stripeTexture(), side: THREE.DoubleSide, roughness: 0.8 }), -1.9, 1.65, 1.7);
  add(new THREE.CylinderGeometry(0.35, 0.35, 0.05, 16), std('#ffffff'), -1.9, 0.72, 1.7);

  group.position.copy(FROYO_POSITION);
  group.rotation.y = Math.atan2(0 - FROYO_POSITION.x, 7.2 - FROYO_POSITION.z) * 0.85; // mostly toward the camera
  group.scale.setScalar(0.9);
  return {
    group,
    glowMaterial,
    update(dt) {
      cone.rotation.y += dt * 0.6;
    },
  };
}

function stripeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 16;
  const g = canvas.getContext('2d');
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#ffffff' : '#ff7fae';
    g.fillRect(i * 16, 0, 16, 16);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function signTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 116;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff6fb';
  g.beginPath();
  g.roundRect(4, 4, 504, 108, 40);
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = '#ff7fae';
  g.stroke();
  g.fillStyle = '#e2558f';
  g.font = '800 54px system-ui, "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('FROZEN YOGURT', 256, 60);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// ---- clouds and butterflies --------------------------------------------------------

function buildClouds(random) {
  const texture = cloudTexture();
  const group = new THREE.Group();
  group.name = 'clouds';
  const sprites = [];
  for (let i = 0; i < 9; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: false, opacity: 0.92 }));
    sprite.scale.set(16 + random() * 10, 6 + random() * 3, 1);
    sprite.position.set(-70 + i * 16 + random() * 8, 14 + random() * 12, -60 - random() * 20);
    sprite.userData.speed = 0.5 + random() * 0.6;
    sprite.renderOrder = -5;
    group.add(sprite);
    sprites.push(sprite);
  }
  return {
    group,
    sprites,
    update(dt) {
      for (const s of sprites) {
        s.position.x += s.userData.speed * dt;
        if (s.position.x > 80) s.position.x = -80;
      }
    },
  };
}

function cloudTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  const puff = (x, y, r) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  [[70, 78, 46], [120, 62, 56], [175, 76, 44], [100, 86, 40], [150, 88, 38]].forEach(([x, y, r]) => puff(x, y, r));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildButterflies(random) {
  const count = 14;
  // Two wings around a hinge on the Z axis; flapping = squashing X.
  const v = [];
  for (const side of [-1, 1]) {
    const p = (x, y) => [side * x, y, 0];
    v.push(...p(0, 0), ...p(0.16, 0.12), ...p(0.2, -0.01), ...p(0, 0), ...p(0.2, -0.01), ...p(0.1, -0.12));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  const mesh = new THREE.InstancedMesh(
    geometry,
    new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, transparent: true, opacity: 1 }),
    count,
  );
  mesh.frustumCulled = false;
  mesh.name = 'butterflies';
  const flyers = [];
  const colors = ['#ffd85a', '#ff8fc7', '#8fe3ff', '#ffffff', '#c7a6ff', '#ffb066'];
  for (let i = 0; i < count; i++) {
    const side = random() < 0.5 ? -1 : 1;
    flyers.push({
      center: new THREE.Vector3(side * (5.5 + random() * 6), 0.8 + random() * 1.8, -2 - random() * 12),
      radius: 0.8 + random() * 1.6,
      speed: 0.25 + random() * 0.35,
      phase: random() * Math.PI * 2,
    });
    mesh.setColorAt(i, new THREE.Color(colors[i % colors.length]));
  }
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  const update = (t) => {
    flyers.forEach((f, i) => {
      const a = t * f.speed + f.phase;
      pos.set(f.center.x + Math.sin(a) * f.radius, f.center.y + Math.sin(a * 3.1) * 0.25, f.center.z + Math.cos(a * 0.8) * f.radius);
      euler.set(-1.1, a + Math.PI / 2, 0);
      q.setFromEuler(euler);
      scale.set(0.2 + 0.8 * Math.abs(Math.sin(t * 13 + f.phase * 3)), 1, 1);
      mesh.setMatrixAt(i, m.compose(pos, q, scale));
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { mesh, update };
}

/** Small deterministic random generator, so the neighborhood looks the same on every visit. */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
