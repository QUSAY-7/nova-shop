// @ts-nocheck
import * as THREE from "three";
import type { TopGarmentStyle } from "./Mannequin3DCanvas";

interface CrossSectionSlice {
  y: number;
  rx: number;
  rz: number;
  x?: number;
  z?: number;
  /** Optional subtle anterior chest/bust fullness (applied when sin(theta) > 0) */
  bust?: number;
}

/**
 * Generates a continuous, smooth, organic lofted BufferGeometry from cross-section slices.
 * Zero primitive cylinders or ball joints — produces seamless anatomical contours.
 */
function createOrganicLoft(slices: CrossSectionSlice[], radialSegs = 48): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < slices.length; i++) {
    const s = slices[i];
    const v = i / (slices.length - 1);
    const ox = s.x || 0;
    const oz = s.z || 0;
    const bust = s.bust || 0;

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Subtle anatomical bust & pectoral shaping on front (+Z)
      let extraZ = 0;
      if (bust > 0 && sinT > 0) {
        const dualCurve = Math.pow(Math.sin(Math.abs(cosT) * Math.PI * 0.85), 1.4);
        extraZ = bust * sinT * (0.45 + 0.55 * dualCurve);
      }

      positions.push(ox + cosT * s.rx, s.y, oz + sinT * s.rz + extraZ);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < slices.length - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const b = (i + 1) * (radialSegs + 1) + j;
      const c = (i + 1) * (radialSegs + 1) + (j + 1);
      const d = i * (radialSegs + 1) + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a curved, organically tapered limb along a 3D CatmullRomCurve3 path.
 */
function createCurvedLimb(
  points: THREE.Vector3[],
  radii: number[],
  tubularSegs = 36,
  radialSegs = 24
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // Interpolate radius smoothly across radii array
    const scaled = t * (radii.length - 1);
    const idx = Math.min(Math.floor(scaled), radii.length - 2);
    const frac = scaled - idx;
    const r = radii[idx] * (1 - frac) + radii[idx + 1] * frac;

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const vx = pt.x + r * (cosT * N.x + sinT * B.x);
      const vy = pt.y + r * (cosT * N.y + sinT * B.y);
      const vz = pt.z + r * (cosT * N.z + sinT * B.z);

      positions.push(vx, vy, vz);
      uvs.push(u, t);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const b = (i + 1) * (radialSegs + 1) + j;
      const c = (i + 1) * (radialSegs + 1) + (j + 1);
      const d = i * (radialSegs + 1) + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a delicate, anatomically proportioned 5-fingered human female hand.
 * Sized visibly larger so they read clearly at mannequin viewing distance.
 */
function createFemaleHand(side: -1 | 1, skinMat: THREE.Material): THREE.Group {
  const hand = new THREE.Group();

  // Wider, more visible palm
  const palm = new THREE.Mesh(
    createOrganicLoft([
      { y: 0.0,    rx: 0.036, rz: 0.022 },
      { y: -0.045, rx: 0.044, rz: 0.019 },
      { y: -0.090, rx: 0.038, rz: 0.015 },
    ], 20),
    skinMat
  );
  palm.castShadow = true;
  hand.add(palm);

  // 4 slender but clearly visible fingers
  const fingerSpecs = [
    { x: -0.025, len: 0.072, r: 0.0088 },   // index
    { x: -0.008, len: 0.082, r: 0.0092 },   // middle (longest)
    { x:  0.009, len: 0.074, r: 0.0088 },   // ring
    { x:  0.025, len: 0.060, r: 0.0078 },   // pinky
  ];

  for (const f of fingerSpecs) {
    const fCurve = createCurvedLimb(
      [
        new THREE.Vector3(f.x * side, -0.082, 0),
        new THREE.Vector3(f.x * side, -0.082 - f.len * 0.52, 0.009),
        new THREE.Vector3(f.x * side * 0.93, -0.082 - f.len, 0.020),
      ],
      [f.r, f.r * 0.85, f.r * 0.60],
      10,
      10
    );
    const fMesh = new THREE.Mesh(fCurve, skinMat);
    fMesh.castShadow = true;
    hand.add(fMesh);
  }

  // Natural prominent thumb
  const thumbGeo = createCurvedLimb(
    [
      new THREE.Vector3(-0.032 * side, -0.025, 0.010),
      new THREE.Vector3(-0.046 * side, -0.055, 0.022),
      new THREE.Vector3(-0.044 * side, -0.078, 0.032),
    ],
    [0.011, 0.0092, 0.007],
    10,
    10
  );
  const thumb = new THREE.Mesh(thumbGeo, skinMat);
  thumb.castShadow = true;
  hand.add(thumb);

  return hand;
}

/**
 * Builds a sleek, graceful, luxury-boutique 3D Female Fashion Mannequin
 * with organic feminine proportions, poised runway stance, faceless warm-beige head,
 * elegant flowing hair, and tailored women's garment templates (jacket, hoodie, shirt, tshirt + sneakers/formal).
 */
export function buildFemaleMannequinGroup(materials: {
  skinMat: THREE.Material;
  topMat: THREE.Material;
  pantsMat: THREE.Material;
  shoeMat: THREE.Material;
  shoeAccentMat: THREE.Material;
  soleMat: THREE.Material;
  metalMat: THREE.Material;
  cordMat: THREE.Material;
  headGeo: THREE.BufferGeometry;
}) {
  const { skinMat, topMat, pantsMat, shoeMat, shoeAccentMat, soleMat, metalMat, cordMat, headGeo } = materials;

  /** Rich dark brunette hair material — matte, non-metallic */
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x2a1a0e,
    roughness: 0.88,
    metalness: 0.0,
  });
  const root = new THREE.Group();

  // ── 1. FEMALE HEAD & GRACEFUL NECK (warm beige skin, zero facial features) ──
  const neckGeo = createOrganicLoft([
    { y: 1.355, rx: 0.056, rz: 0.054, z: -0.004 },
    { y: 1.395, rx: 0.045, rz: 0.046, z: 0.0 },
    { y: 1.445, rx: 0.042, rz: 0.044, z: 0.004 },
    { y: 1.495, rx: 0.044, rz: 0.048, z: 0.006 },
  ]);
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.castShadow = true;
  neck.receiveShadow = true;
  root.add(neck);

  const head = new THREE.Mesh(headGeo, skinMat);
  head.scale.set(0.90, 0.96, 0.90);
  head.position.set(0, 1.525, 0.008);
  head.castShadow = true;
  head.receiveShadow = true;
  root.add(head);

  // ── 1b. ELEGANT FLOWING HAIR ──────────────────────────────────────────────
  // Hair cap: organic loft that wraps snugly over the skull
  const hairCapGeo = createOrganicLoft([
    { y: 1.516, rx: 0.096, rz: 0.092, z: 0.000 },  // base ring (hairline level)
    { y: 1.552, rx: 0.098, rz: 0.095, z: -0.002 },  // mid skull
    { y: 1.598, rx: 0.093, rz: 0.089, z: -0.004 },  // upper skull
    { y: 1.640, rx: 0.075, rz: 0.071, z: -0.006 },  // crown taper
    { y: 1.670, rx: 0.028, rz: 0.026, z: -0.008 },  // crown tip
  ], 36);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.castShadow = true;
  root.add(hairCap);

  // Back curtain: long straight panel flowing from crown to mid-back
  const hairBackGeo = createOrganicLoft([
    { y: 1.516, rx: 0.090, rz: 0.014, z: -0.078 },   // top of back-panel (hairline rear)
    { y: 1.390, rx: 0.085, rz: 0.013, z: -0.082 },   // neck level
    { y: 1.220, rx: 0.075, rz: 0.011, z: -0.068 },   // upper back / shoulder blade
    { y: 1.050, rx: 0.062, rz: 0.010, z: -0.054 },   // mid back
    { y: 0.880, rx: 0.044, rz: 0.008, z: -0.040 },   // lower back (taper to end)
  ], 32);
  const hairBack = new THREE.Mesh(hairBackGeo, hairMat);
  hairBack.castShadow = true;
  root.add(hairBack);

  // Side curtains: two slender panels framing the face & draping over shoulders
  for (const side of [-1, 1] as const) {
    const sideHairGeo = createOrganicLoft([
      { y: 1.510, rx: 0.011, rz: 0.068, x: side * 0.078, z: -0.018 },  // hairline
      { y: 1.390, rx: 0.010, rz: 0.058, x: side * 0.075, z: -0.025 },  // past ear
      { y: 1.230, rx: 0.009, rz: 0.044, x: side * 0.065, z: -0.028 },  // shoulder level
      { y: 1.060, rx: 0.007, rz: 0.030, x: side * 0.055, z: -0.022 },  // chest level (taper)
    ], 20);
    const sideHair = new THREE.Mesh(sideHairGeo, hairMat);
    sideHair.castShadow = true;
    root.add(sideHair);
  }

  // ── 2. TAILORED FEMALE TORSO (seamless bust, narrow waist, curved hips) ──
  const torsoGeo = createOrganicLoft([
    { y: 0.84, rx: 0.158, rz: 0.112, z: -0.004 }, // lower hip hem
    { y: 0.90, rx: 0.162, rz: 0.114, z: -0.002 }, // hip fullness
    { y: 0.98, rx: 0.132, rz: 0.096, z: 0.0 },    // upper hip
    { y: 1.06, rx: 0.110, rz: 0.084, z: 0.004 },  // defined narrow waist
    { y: 1.15, rx: 0.126, rz: 0.094, z: 0.006 },  // ribcage
    { y: 1.24, rx: 0.144, rz: 0.102, z: 0.008, bust: 0.036 }, // feminine bust contour
    { y: 1.31, rx: 0.156, rz: 0.092, z: 0.004, bust: 0.014 }, // upper chest / shoulders
    { y: 1.365, rx: 0.110, rz: 0.068, z: -0.002 }, // collar slope
    { y: 1.385, rx: 0.056, rz: 0.054, z: -0.004 }, // neck collar join
  ]);
  const torso = new THREE.Mesh(torsoGeo, topMat);
  torso.castShadow = true;
  torso.receiveShadow = true;
  root.add(torso);

  // Pelvis / upper trouser bridge so hips flow cleanly into legs
  const pelvisGeo = createOrganicLoft([
    { y: 0.78, rx: 0.148, rz: 0.104, z: -0.004 },
    { y: 0.86, rx: 0.158, rz: 0.110, z: -0.004 },
    { y: 0.92, rx: 0.152, rz: 0.106, z: -0.002 },
  ]);
  const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvis.castShadow = true;
  pelvis.receiveShadow = true;
  root.add(pelvis);

  // ── 3. SLENDER FEMALE LEGS (sculpted thigh -> knee -> calf -> ankle) ──
  for (const side of [-1, 1] as const) {
    const legGeo = createCurvedLimb(
      [
        new THREE.Vector3(side * 0.088, 0.84, -0.004),
        new THREE.Vector3(side * 0.082, 0.62, 0.008),
        new THREE.Vector3(side * 0.072, 0.44, 0.012),
        new THREE.Vector3(side * 0.068, 0.28, -0.006),
        new THREE.Vector3(side * 0.065, 0.095, -0.008),
      ],
      [0.082, 0.062, 0.048, 0.052, 0.036],
      40,
      28
    );
    const leg = new THREE.Mesh(legGeo, pantsMat);
    leg.castShadow = true;
    leg.receiveShadow = true;
    root.add(leg);
  }

  // ── 4. POISED FEMALE ARMS (long-sleeve version + short-sleeve T-shirt version) ──
  const longSleeveGroup = new THREE.Group();
  const shortSleeveGroup = new THREE.Group();

  for (const side of [-1, 1] as const) {
    const armPoints = [
      new THREE.Vector3(side * 0.148, 1.335, -0.002), // shoulder
      new THREE.Vector3(side * 0.192, 1.18, -0.010),  // upper arm
      new THREE.Vector3(side * 0.205, 1.05, -0.016),  // elbow (relaxed back)
      new THREE.Vector3(side * 0.198, 0.91, 0.018),   // forearm (gracefully forward)
      new THREE.Vector3(side * 0.186, 0.79, 0.042),   // wrist near hip
    ];

    // Long sleeve (Jacket, Hoodie, Shirt)
    const fullArm = new THREE.Mesh(
      createCurvedLimb(armPoints, [0.046, 0.039, 0.035, 0.031, 0.025], 36, 24),
      topMat
    );
    fullArm.castShadow = true;
    fullArm.receiveShadow = true;
    longSleeveGroup.add(fullArm);

    // Short sleeve (T-Shirt) + bare slender skin forearm
    const upperSleeve = new THREE.Mesh(
      createCurvedLimb(
        [armPoints[0], armPoints[1]],
        [0.048, 0.042],
        16,
        24
      ),
      topMat
    );
    upperSleeve.castShadow = true;
    shortSleeveGroup.add(upperSleeve);

    const bareLowerArm = new THREE.Mesh(
      createCurvedLimb(
        [
          new THREE.Vector3(side * 0.190, 1.185, -0.010),
          armPoints[2],
          armPoints[3],
          armPoints[4],
        ],
        [0.036, 0.033, 0.029, 0.023],
        28,
        24
      ),
      skinMat
    );
    bareLowerArm.castShadow = true;
    shortSleeveGroup.add(bareLowerArm);

    // Graceful 5-fingered hand at wrist
    const hand = createFemaleHand(side, skinMat);
    hand.position.copy(armPoints[4]);
    hand.rotation.set(-0.18, side * 0.15, side * -0.08);
    root.add(hand);
  }

  root.add(longSleeveGroup);
  root.add(shortSleeveGroup);

  // ── 5. WOMEN'S GARMENT DETAILS (Jacket / Hoodie / Shirt / T-Shirt) ──
  const styleGroups: Record<TopGarmentStyle, THREE.Object3D[]> = {
    jacket: [longSleeveGroup],
    hoodie: [longSleeveGroup],
    shirt: [longSleeveGroup],
    tshirt: [shortSleeveGroup],
  };

  // Jacket details (tailored blazer/bomber collar & front metallic zipper)
  const jacketDetail = new THREE.Group();
  const fZip = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.48, 0.012), metalMat);
  fZip.position.set(0, 1.11, 0.118);
  jacketDetail.add(fZip);
  const fCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.062, 0.066, 0.045, 28, 1, true, -Math.PI * 0.65, Math.PI * 1.3),
    topMat
  );
  fCollar.position.set(0, 1.375, 0.002);
  jacketDetail.add(fCollar);
  root.add(jacketDetail);
  styleGroups.jacket.push(jacketDetail);

  // Hoodie details (draped 3D hood, drawstrings, kangaroo pocket)
  const hoodieDetail = new THREE.Group();
  const fHood = new THREE.Mesh(
    new THREE.SphereGeometry(0.098, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.65),
    topMat
  );
  fHood.scale.set(0.92, 0.72, 1.05);
  fHood.position.set(0, 1.385, -0.052);
  fHood.rotation.x = 0.55;
  fHood.castShadow = true;
  hoodieDetail.add(fHood);
  const fHoodRim = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.015, 10, 28), topMat);
  fHoodRim.rotation.x = Math.PI / 2 - 0.18;
  fHoodRim.position.set(0, 1.38, 0.004);
  hoodieDetail.add(fHoodRim);
  for (const s of [-1, 1]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.13, 8), cordMat);
    cord.position.set(s * 0.022, 1.29, 0.118);
    hoodieDetail.add(cord);
  }
  const fPocket = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.095, 0.022), topMat);
  fPocket.position.set(0, 0.98, 0.098);
  fPocket.castShadow = true;
  hoodieDetail.add(fPocket);
  root.add(hoodieDetail);
  styleGroups.hoodie.push(hoodieDetail);

  // Shirt details (folded blouse collar & button placket)
  const shirtDetail = new THREE.Group();
  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.44, 0.012), topMat);
  placket.position.set(0, 1.13, 0.116);
  shirtDetail.add(placket);
  for (let b = 0; b < 5; b++) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 12), cordMat);
    btn.rotation.x = Math.PI / 2;
    btn.position.set(0, 1.31 - b * 0.075, 0.123);
    shirtDetail.add(btn);
  }
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.030, 0.012), topMat);
    wing.position.set(s * 0.032, 1.368, 0.056);
    wing.rotation.set(0.35, s * -0.45, s * 0.22);
    shirtDetail.add(wing);
  }
  root.add(shirtDetail);
  styleGroups.shirt.push(shirtDetail);

  // T-Shirt crew collar
  const teeCollar = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.009, 10, 28), topMat);
  teeCollar.rotation.x = Math.PI / 2 - 0.12;
  teeCollar.position.set(0, 1.38, 0.004);
  root.add(teeCollar);
  styleGroups.tshirt.push(teeCollar);

  // ── 6. WOMEN'S FOOTWEAR (Slim Sneakers & Sleek Classic Shoes) ──
  const sneakerGroup = new THREE.Group();
  const formalGroup = new THREE.Group();

  for (const side of [-1, 1] as const) {
    const fx = side * 0.065;

    // Slim Sneaker
    const snk = new THREE.Group();
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.026, 0.215), soleMat);
    sole.position.set(fx, 0.029, 0.028);
    sole.castShadow = true;
    snk.add(sole);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.058, 0.185), shoeMat);
    upper.position.set(fx, 0.066, 0.020);
    upper.castShadow = true;
    snk.add(upper);

    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.040, 18, 14), shoeMat);
    toe.scale.set(0.95, 0.62, 1.35);
    toe.position.set(fx, 0.056, 0.102);
    toe.castShadow = true;
    snk.add(toe);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.042, 0.056, 20), shoeAccentMat);
    collar.position.set(fx, 0.102, -0.022);
    collar.castShadow = true;
    snk.add(collar);

    for (const s of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.016, 0.092), shoeAccentMat);
      stripe.position.set(fx + s * 0.039, 0.064, 0.022);
      stripe.rotation.x = 0.16;
      snk.add(stripe);
    }
    sneakerGroup.add(snk);

    // Sleek Women's Classic Loafer / Dress Shoe
    const frm = new THREE.Group();
    const fSole = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.014, 0.21), soleMat);
    fSole.position.set(fx, 0.023, 0.028);
    frm.add(fSole);

    const fBody = new THREE.Mesh(
      createOrganicLoft([
        { y: 0.028, rx: 0.036, rz: 0.098, x: fx, z: 0.028 },
        { y: 0.062, rx: 0.034, rz: 0.078, x: fx, z: 0.012 },
        { y: 0.092, rx: 0.034, rz: 0.038, x: fx, z: -0.022 },
      ], 24),
      shoeMat
    );
    fBody.castShadow = true;
    frm.add(fBody);
    formalGroup.add(frm);
  }

  root.add(sneakerGroup);
  root.add(formalGroup);

  return {
    root,
    styleGroups,
    sneakerGroup,
    formalGroup,
  };
}
