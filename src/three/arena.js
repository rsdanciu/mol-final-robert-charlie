import * as THREE from 'three';

/**
 * THE SWORD-FIGHT ARENA (prompt 15): the set shown behind Module 3's fight
 * instead of the neighborhood. Built from simple original shapes, like the rest
 * of the world:
 *   - a raked sand floor (canvas texture, no image files),
 *   - a stone podium wall around the sand, topped by a walkway,
 *   - four stepped rows of stands rising outward,
 *   - an outer ring of pillars with a beam on top (open arches to the sky),
 *   - banners on the podium wall and flickering torches on top of it.
 * The camera stands inside the podium wall (radius 9), so the stands surround
 * the fighters. Every repeated shape is one InstancedMesh; there are no extra
 * lights (the torch flames are emissive), so the fight stays cheap to draw.
 *
 * createArena({ reducedMotion }) → { group, update(dt, t), dispose() }
 * The sword-fight scene adds `group` to stage.content and hides the
 * neighborhood with stage.environment.setScenery(false) while it is open.
 */
const FLOOR_RADIUS = 9;
const PODIUM_HEIGHT = 1.4;
const ROW_DEPTH = 1.15;
const ROW_RISE = 0.75;
const ROWS = 4;
const SEGMENTS = 96;

const STONE = '#c9b497';
const STONE_DARK = '#a8937a';
const STONE_LIGHT = '#ddcdb3';

export function createArena({ reducedMotion = false } = {}) {
  const group = new THREE.Group();
  group.name = 'arena';
  const disposables = [];
  const keep = (x) => {
    disposables.push(x);
    return x;
  };
  const material = (color, extra = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: 0.95, ...extra }));

  // ---- sand floor -----------------------------------------------------------------
  const sandMap = keep(sandTexture());
  const floor = new THREE.Mesh(
    keep(new THREE.CircleGeometry(FLOOR_RADIUS + 0.05, 96)),
    material('#ffffff', { map: sandMap, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.006;
  floor.renderOrder = -2;
  group.add(floor);

  // ---- podium wall and walkway --------------------------------------------------
  const wallFace = (radius, y0, y1, color) => {
    const mesh = new THREE.Mesh(keep(new THREE.CylinderGeometry(radius, radius, y1 - y0, SEGMENTS, 1, true)), material(color, { side: THREE.BackSide }));
    mesh.position.y = (y0 + y1) / 2;
    group.add(mesh);
  };
  const ledge = (r0, r1, y, color) => {
    const mesh = new THREE.Mesh(keep(new THREE.RingGeometry(r0, r1, SEGMENTS)), material(color, { side: THREE.DoubleSide }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    group.add(mesh);
  };
  wallFace(FLOOR_RADIUS, 0, PODIUM_HEIGHT, STONE_DARK);
  ledge(FLOOR_RADIUS, FLOOR_RADIUS + 0.5, PODIUM_HEIGHT, STONE_LIGHT);

  // ---- stands: stepped rows -----------------------------------------------------
  let radius = FLOOR_RADIUS + 0.5;
  let height = PODIUM_HEIGHT;
  for (let row = 0; row < ROWS; row++) {
    wallFace(radius, height, height + ROW_RISE, row % 2 ? STONE : STONE_DARK);
    height += ROW_RISE;
    ledge(radius, radius + ROW_DEPTH, height, row % 2 ? STONE_LIGHT : STONE);
    radius += ROW_DEPTH;
  }
  const outer = radius; // the pillars stand on the top row's back edge

  // ---- outer pillars and beam (open arches) -----------------------------------------
  const PILLARS = 44;
  const pillarHeight = 2.6;
  const pillars = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.55, pillarHeight, 0.55)), material(STONE), PILLARS);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < PILLARS; i++) {
    const a = (i / PILLARS) * Math.PI * 2;
    q.setFromAxisAngle(up, -a);
    m.compose(new THREE.Vector3(Math.cos(a) * outer, height + pillarHeight / 2, Math.sin(a) * outer), q, new THREE.Vector3(1, 1, 1));
    pillars.setMatrixAt(i, m);
  }
  group.add(pillars);
  const beam = new THREE.Mesh(keep(new THREE.CylinderGeometry(outer + 0.3, outer + 0.3, 0.5, SEGMENTS, 1, true)), material(STONE_LIGHT, { side: THREE.DoubleSide }));
  beam.position.y = height + pillarHeight + 0.25;
  group.add(beam);
  const beamTop = new THREE.Mesh(keep(new THREE.RingGeometry(outer - 0.3, outer + 0.3, SEGMENTS)), material(STONE, { side: THREE.DoubleSide }));
  beamTop.rotation.x = -Math.PI / 2;
  beamTop.position.y = height + pillarHeight + 0.5;
  group.add(beamTop);

  // ---- banners on the podium wall -------------------------------------------------
  const BANNERS = 16;
  const bannerGeometry = keep(new THREE.PlaneGeometry(0.7, 1.05));
  bannerGeometry.translate(0, -0.525, 0); // hang from the top edge
  const banners = new THREE.InstancedMesh(bannerGeometry, material('#ffffff', { side: THREE.DoubleSide, roughness: 0.8 }), BANNERS);
  const bannerColors = [new THREE.Color('#b8323a'), new THREE.Color('#e0b04a')];
  for (let i = 0; i < BANNERS; i++) {
    const a = ((i + 0.5) / BANNERS) * Math.PI * 2;
    const r = FLOOR_RADIUS - 0.03;
    q.setFromAxisAngle(up, -a - Math.PI / 2); // face the centre
    m.compose(new THREE.Vector3(Math.cos(a) * r, PODIUM_HEIGHT - 0.08, Math.sin(a) * r), q, new THREE.Vector3(1, 1, 1));
    banners.setMatrixAt(i, m);
    banners.setColorAt(i, bannerColors[i % 2]);
  }
  group.add(banners);

  // ---- torches on the walkway ---------------------------------------------------------
  const TORCHES = 12;
  const poles = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.05, 0.07, 1.0, 8)), material('#5a4632'), TORCHES);
  const bowls = new THREE.InstancedMesh(keep(new THREE.CylinderGeometry(0.2, 0.12, 0.16, 12)), material('#3e3a36', { metalness: 0.4, roughness: 0.6 }), TORCHES);
  const flameGeometry = keep(new THREE.ConeGeometry(0.15, 0.42, 10));
  flameGeometry.translate(0, 0.21, 0);
  const flames = new THREE.InstancedMesh(flameGeometry, keep(new THREE.MeshBasicMaterial({ color: '#ffb347', fog: true })), TORCHES);
  const torchSpots = [];
  for (let i = 0; i < TORCHES; i++) {
    const a = (i / TORCHES) * Math.PI * 2;
    const x = Math.cos(a) * (FLOOR_RADIUS + 0.25);
    const z = Math.sin(a) * (FLOOR_RADIUS + 0.25);
    m.makeTranslation(x, PODIUM_HEIGHT + 0.5, z);
    poles.setMatrixAt(i, m);
    m.makeTranslation(x, PODIUM_HEIGHT + 1.04, z);
    bowls.setMatrixAt(i, m);
    torchSpots.push(new THREE.Vector3(x, PODIUM_HEIGHT + 1.1, z));
  }
  group.add(poles, bowls, flames);

  const flicker = (t) => {
    for (let i = 0; i < TORCHES; i++) {
      const s = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(t * 9 + i * 1.7) + 0.08 * Math.sin(t * 23 + i);
      m.compose(torchSpots[i], q.identity(), new THREE.Vector3(1, s, 1));
      flames.setMatrixAt(i, m);
    }
    flames.instanceMatrix.needsUpdate = true;
  };
  flicker(0);

  return {
    group,
    update(dt, t) {
      if (!reducedMotion) flicker(t);
    },
    dispose() {
      group.removeFromParent();
      for (const d of disposables) d.dispose?.();
      for (const mesh of [pillars, banners, poles, bowls, flames]) mesh.dispose();
    },
  };
}

/** Raked sand: warm base, soft grain and faint concentric rake lines (drawn once). */
function sandTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const c = size / 2;
  const base = ctx.createRadialGradient(c, c, 0, c, c, c);
  base.addColorStop(0, '#e6c999');
  base.addColorStop(0.75, '#dcbd8b');
  base.addColorStop(1, '#c9a676');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // grain
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(120, 90, 50, 0.08)' : 'rgba(255, 245, 220, 0.1)';
    ctx.fillRect(x, y, 2, 2);
  }
  // rake rings
  ctx.lineWidth = 2;
  for (let r = 40; r < c; r += 26) {
    ctx.strokeStyle = 'rgba(150, 115, 70, 0.12)';
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
