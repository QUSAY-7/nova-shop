// @ts-nocheck
import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type CameraPreset = "front" | "side" | "back" | "shoes";

interface Mannequin3DCanvasProps {
  topColor: string;
  topStyle: "jacket" | "shirt";
  pantsColor: string;
  shoeColor: string;
  shoeAccentColor: string;
  autoRotate: boolean;
  cameraPreset: CameraPreset;
  presetTrigger: number;
}

/**
 * Builds a closed, smooth anatomical mesh from horizontal cross-section slices.
 * Each slice defines y, rx (half-width), rz (half-depth), zOffset, and an optional
 * contour function (angle -> radial multiplier) for pectorals, sternum, spine, calves, etc.
 */
function createAnatomicalLoft(
  slices: Array<{
    y: number;
    rx: number;
    rz: number;
    zOffset?: number;
    contour?: (theta: number) => number;
  }>,
  radialSegments = 48
) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < slices.length; i++) {
    const s = slices[i];
    const v = i / (slices.length - 1);
    const zOff = s.zOffset || 0;

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2; // 0 = +X, PI/2 = +Z (front), PI = -X, 3PI/2 = -Z (back)
      const mult = s.contour ? s.contour(theta) : 1;
      const x = Math.cos(theta) * s.rx * mult;
      const z = Math.sin(theta) * s.rz * mult + zOff;
      positions.push(x, s.y, z);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < slices.length - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j;
      const b = (i + 1) * (radialSegments + 1) + j;
      const c = (i + 1) * (radialSegments + 1) + (j + 1);
      const d = i * (radialSegments + 1) + (j + 1);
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
 * Smooth tapered limb along a 3D curve with elliptical (non-circular) anatomical cross-sections.
 */
function createAnatomicalLimb(
  curvePoints: THREE.Vector3[],
  radii: Array<[number, number]>, // [rx, rz]
  tubularSegments = 36,
  radialSegments = 28
) {
  const curve = new THREE.CatmullRomCurve3(curvePoints);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    const scaled = t * (radii.length - 1);
    const idx = Math.min(Math.floor(scaled), radii.length - 2);
    const frac = scaled - idx;
    const rx = radii[idx][0] * (1 - frac) + radii[idx + 1][0] * frac;
    const rz = radii[idx][1] * (1 - frac) + radii[idx + 1][1] * frac;

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const cos = -Math.cos(v);
      const sin = Math.sin(v);
      positions.push(
        p.x + rx * cos * N.x + rz * sin * B.x,
        p.y + rx * cos * N.y + rz * sin * B.y,
        p.z + rx * cos * N.z + rz * sin * B.z
      );
      uvs.push(j / radialSegments, t);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j;
      const b = (i + 1) * (radialSegments + 1) + j;
      const c = (i + 1) * (radialSegments + 1) + (j + 1);
      const d = i * (radialSegments + 1) + (j + 1);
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

export const Mannequin3DCanvas: React.FC<Mannequin3DCanvasProps> = ({
  topColor,
  topStyle,
  pantsColor,
  shoeColor,
  shoeAccentColor,
  autoRotate,
  cameraPreset,
  presetTrigger,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRefs = useRef<{
    camera?: THREE.PerspectiveCamera;
    controls?: OrbitControls;
    topMat?: THREE.MeshStandardMaterial;
    collarMat?: THREE.MeshStandardMaterial;
    pantsMat?: THREE.MeshStandardMaterial;
    shoeMat?: THREE.MeshStandardMaterial;
    shoeAccentMat?: THREE.MeshStandardMaterial;
    jacketTrimGroup?: THREE.Group;
    shirtDetailGroup?: THREE.Group;
    forearmSkinMeshes?: THREE.Mesh[];
    forearmSleeveMeshes?: THREE.Mesh[];
  }>({});

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 560;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#161618");
    scene.fog = new THREE.Fog("#161618", 6.5, 13);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    camera.position.set(0.18, 1.26, 3.35);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 1.55;
    controls.maxDistance = 5.0;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.target.set(0, 0.96, 0);
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.85;
    controls.update();

    // Studio Lighting (designed to sculpt pectoral/collarbone/limb shading cleanly)
    const hemiLight = new THREE.HemisphereLight("#f8fafc", "#18181b", 0.78);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight("#fffbf5", 2.35);
    keyLight.position.set(2.4, 4.3, 3.3);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight("#e2e8f0", 0.72);
    fillLight.position.set(-2.9, 2.2, 1.9);
    scene.add(fillLight);

    const rimLight = new THREE.SpotLight("#f59e0b", 1.75, 10, Math.PI / 4, 0.75);
    rimLight.position.set(-1.3, 3.2, -3.1);
    scene.add(rimLight);

    // Gallery Floor + Sleek Glass Pedestal (matching reference mannequin base)
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(4.5, 64),
      new THREE.MeshStandardMaterial({ color: "#1c1c20", roughness: 0.85, metalness: 0.05 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const glassBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.47, 0.016, 64),
      new THREE.MeshPhysicalMaterial({
        color: "#cbd5e1",
        roughness: 0.15,
        metalness: 0.1,
        transparent: true,
        opacity: 0.38,
      })
    );
    glassBase.position.y = 0.008;
    glassBase.receiveShadow = true;
    scene.add(glassBase);

    // Matte Obsidian High-Fashion Mannequin Material (smooth, non-plastic, faceless)
    const mannequinMat = new THREE.MeshStandardMaterial({
      color: "#27272c",
      roughness: 0.56,
      metalness: 0.07,
    });
    const topMat = new THREE.MeshStandardMaterial({
      color: topColor,
      roughness: 0.82,
      metalness: 0.02,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(topColor).offsetHSL(0, 0, -0.05),
      roughness: 0.78,
      metalness: 0.04,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: pantsColor,
      roughness: 0.84,
      metalness: 0.02,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: shoeColor,
      roughness: 0.46,
      metalness: 0.06,
    });
    const shoeAccentMat = new THREE.MeshStandardMaterial({
      color: shoeAccentColor,
      roughness: 0.42,
      metalness: 0.08,
    });
    const soleMat = new THREE.MeshStandardMaterial({
      color: "#f4f4f5",
      roughness: 0.65,
      metalness: 0.02,
    });

    const character = new THREE.Group();

    // 1. Sculpted Faceless Head (Anatomical Oval Cranium + Jawline, ZERO facial features)
    const headGeo = createAnatomicalLoft([
      { y: 1.595, rx: 0.001, rz: 0.001, zOffset: 0.018 },
      { y: 1.608, rx: 0.036, rz: 0.046, zOffset: 0.016 }, // chin
      { y: 1.635, rx: 0.058, rz: 0.072, zOffset: 0.012 }, // jaw
      { y: 1.675, rx: 0.070, rz: 0.086, zOffset: 0.008 }, // cheeks
      { y: 1.720, rx: 0.074, rz: 0.092, zOffset: 0.002 }, // temples
      { y: 1.765, rx: 0.068, rz: 0.086, zOffset: -0.003 },
      { y: 1.800, rx: 0.046, rz: 0.058, zOffset: -0.005 },
      { y: 1.815, rx: 0.001, rz: 0.001, zOffset: -0.005 },
    ], 48);
    const headMesh = new THREE.Mesh(headGeo, mannequinMat);
    headMesh.castShadow = true;
    character.add(headMesh);

    // 2. Anatomical Neck & Trapezius Slope (seamless transition into shoulders/collar)
    const neckGeo = createAnatomicalLoft([
      { y: 1.460, rx: 0.112, rz: 0.078, zOffset: -0.004 }, // trapezius base
      { y: 1.500, rx: 0.066, rz: 0.060, zOffset: 0.0 },
      { y: 1.545, rx: 0.052, rz: 0.052, zOffset: 0.004 },
      { y: 1.595, rx: 0.050, rz: 0.054, zOffset: 0.008 },
      { y: 1.635, rx: 0.045, rz: 0.048, zOffset: 0.008 },
    ], 40);
    const neckMesh = new THREE.Mesh(neckGeo, mannequinMat);
    neckMesh.castShadow = true;
    character.add(neckMesh);

    // 3. Tailored Anatomical Torso Garment (broad shoulders, pectoral contour, V-taper waist)
    const pecContour = (theta: number) => {
      // Subtle pectoral & spine anatomical definition
      const front = Math.max(0, Math.sin(theta));
      const sternumDip = Math.exp(-Math.pow((theta - Math.PI / 2) / 0.25, 2)) * 0.045;
      const pecLift = Math.exp(-Math.pow((Math.abs(theta - Math.PI / 2) - 0.45) / 0.32, 2)) * 0.055;
      const spineDip = Math.exp(-Math.pow((theta - (3 * Math.PI) / 2) / 0.22, 2)) * 0.04;
      return 1 + (front > 0 ? pecLift - sternumDip : -spineDip);
    };

    const torsoGeo = createAnatomicalLoft([
      { y: 0.960, rx: 0.001, rz: 0.001 },
      { y: 0.965, rx: 0.184, rz: 0.118, zOffset: 0.002 }, // hem
      { y: 1.055, rx: 0.168, rz: 0.108, zOffset: 0.004 }, // athletic waist
      { y: 1.165, rx: 0.180, rz: 0.116, zOffset: 0.006, contour: pecContour }, // ribcage
      { y: 1.295, rx: 0.214, rz: 0.132, zOffset: 0.008, contour: pecContour }, // chest / pectorals
      { y: 1.405, rx: 0.220, rz: 0.122, zOffset: 0.002 }, // upper chest / shoulders
      { y: 1.475, rx: 0.145, rz: 0.088, zOffset: -0.002 }, // trapezius
      { y: 1.505, rx: 0.072, rz: 0.062, zOffset: 0.002 }, // collar opening
      { y: 1.505, rx: 0.001, rz: 0.001, zOffset: 0.002 },
    ], 52);
    const torsoMesh = new THREE.Mesh(torsoGeo, topMat);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    character.add(torsoMesh);

    // Tailored Collar (wraps neck cleanly)
    const collarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.042, 40), collarMat);
    collarRing.scale.set(1.06, 1.0, 0.92);
    collarRing.position.set(0, 1.498, 0.002);
    character.add(collarRing);

    // Jacket Trim vs Shirt Placket
    const jacketTrimGroup = new THREE.Group();
    const zip = new THREE.Mesh(
      new THREE.BoxGeometry(0.011, 0.48, 0.012),
      new THREE.MeshStandardMaterial({ color: "#d4d4d8", metalness: 0.72, roughness: 0.24 })
    );
    zip.position.set(0, 1.22, 0.132);
    jacketTrimGroup.add(zip);
    [-0.09, 0.09].forEach((px) => {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.072, 0.01), collarMat);
      pocket.position.set(px, 1.13, 0.12);
      jacketTrimGroup.add(pocket);
    });
    jacketTrimGroup.visible = topStyle === "jacket";
    character.add(jacketTrimGroup);

    const shirtDetailGroup = new THREE.Group();
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.47, 0.008), collarMat);
    placket.position.set(0, 1.22, 0.132);
    shirtDetailGroup.add(placket);
    const btnMat = new THREE.MeshStandardMaterial({ color: "#f4f4f5", roughness: 0.3, metalness: 0.1 });
    [1.41, 1.33, 1.25, 1.17, 1.09].forEach((by) => {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.007, 14), btnMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, by, 0.138);
      shirtDetailGroup.add(btn);
    });
    shirtDetailGroup.visible = topStyle === "shirt";
    character.add(shirtDetailGroup);

    // 4. Anatomical Curved Arms & Natural Relaxed Hands (matching reference pose)
    const forearmSkinMeshes: THREE.Mesh[] = [];
    const forearmSleeveMeshes: THREE.Mesh[] = [];

    [-1, 1].forEach((side) => {
      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.068, 28, 24), topMat);
      deltoid.scale.set(0.95, 1.12, 0.9);
      deltoid.position.set(side * 0.215, 1.41, -0.004);
      deltoid.castShadow = true;
      character.add(deltoid);

      const upperArmGeo = createAnatomicalLimb(
        [
          new THREE.Vector3(side * 0.22, 1.41, -0.004),
          new THREE.Vector3(side * 0.246, 1.28, -0.008),
          new THREE.Vector3(side * 0.258, 1.155, 0.004),
        ],
        [
          [0.062, 0.058],
          [0.054, 0.050],
          [0.046, 0.043],
        ],
        24,
        24
      );
      const upperArm = new THREE.Mesh(upperArmGeo, topMat);
      upperArm.castShadow = true;
      character.add(upperArm);

      const forearmPoints = [
        new THREE.Vector3(side * 0.258, 1.165, 0.003),
        new THREE.Vector3(side * 0.264, 1.045, 0.025),
        new THREE.Vector3(side * 0.258, 0.935, 0.044),
      ];

      const forearmSkin = new THREE.Mesh(
        createAnatomicalLimb(
          forearmPoints,
          [
            [0.042, 0.040],
            [0.036, 0.034],
            [0.027, 0.024],
          ],
          24,
          24
        ),
        mannequinMat
      );
      forearmSkin.castShadow = true;
      forearmSkin.visible = topStyle === "shirt";
      character.add(forearmSkin);
      forearmSkinMeshes.push(forearmSkin);

      const forearmSleeve = new THREE.Mesh(
        createAnatomicalLimb(
          forearmPoints,
          [
            [0.048, 0.046],
            [0.044, 0.042],
            [0.039, 0.037],
          ],
          24,
          24
        ),
        topMat
      );
      forearmSleeve.castShadow = true;
      forearmSleeve.visible = topStyle === "jacket";
      character.add(forearmSleeve);
      forearmSleeveMeshes.push(forearmSleeve);

      // Sculpted Mannequin Hand with Natural Relaxed Finger Curvature
      const handGroup = new THREE.Group();
      handGroup.position.set(side * 0.256, 0.915, 0.048);
      handGroup.rotation.z = side * 0.05;
      handGroup.rotation.x = 0.06;

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.068, 0.048), mannequinMat);
      palm.position.set(0, -0.034, 0);
      palm.castShadow = true;
      handGroup.add(palm);

      [-0.015, -0.005, 0.005, 0.015].forEach((fz, idx) => {
        const len = idx === 1 || idx === 2 ? 0.058 : 0.050;
        const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0052, len, 6, 10), mannequinMat);
        finger.position.set(side * -0.005, -0.072 - len * 0.35, fz);
        finger.rotation.z = side * -0.18; // natural relaxed inward curve
        handGroup.add(finger);
      });

      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0065, 0.036, 6, 10), mannequinMat);
      thumb.position.set(side * -0.008, -0.044, 0.028);
      thumb.rotation.x = 0.45;
      handGroup.add(thumb);

      character.add(handGroup);
    });

    // 5. Tailored Trousers + Anatomical Legs + Sneakers
    const pelvisGeo = createAnatomicalLoft([
      { y: 0.820, rx: 0.168, rz: 0.106, zOffset: 0.0 },
      { y: 0.895, rx: 0.178, rz: 0.114, zOffset: 0.0 },
      { y: 0.970, rx: 0.172, rz: 0.110, zOffset: 0.002 },
    ], 44);
    const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
    pelvis.castShadow = true;
    character.add(pelvis);

    [-1, 1].forEach((side) => {
      const xBase = side * 0.092;
      const legGeo = createAnatomicalLimb(
        [
          new THREE.Vector3(xBase, 0.895, 0.0),
          new THREE.Vector3(xBase + side * 0.003, 0.68, 0.008),
          new THREE.Vector3(xBase + side * 0.005, 0.48, 0.010),
          new THREE.Vector3(xBase + side * 0.002, 0.28, -0.008),
          new THREE.Vector3(xBase, 0.088, 0.0),
        ],
        [
          [0.092, 0.094], // upper thigh
          [0.078, 0.082], // mid thigh
          [0.064, 0.066], // knee
          [0.060, 0.064], // calf
          [0.052, 0.054], // ankle hem
        ],
        36,
        28
      );
      const leg = new THREE.Mesh(legGeo, pantsMat);
      leg.castShadow = true;
      leg.receiveShadow = true;
      character.add(leg);

      // Sculpted Sneaker resting on the glass pedestal (y = 0.016)
      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(xBase, 0.042, 0.042);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.025, 0.236), soleMat);
      sole.position.set(0, -0.014, 0.01);
      sole.castShadow = true;
      shoeGroup.add(sole);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.056, 0.204), shoeMat);
      upper.position.set(0, 0.02, 0);
      upper.castShadow = true;
      shoeGroup.add(upper);

      const heelCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.045, 0.052, 24), shoeAccentMat);
      heelCollar.position.set(0, 0.054, -0.05);
      shoeGroup.add(heelCollar);

      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.043, 20, 16), shoeAccentMat);
      toe.scale.set(1.0, 0.58, 1.32);
      toe.position.set(0, 0.009, 0.084);
      shoeGroup.add(toe);

      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.036, 0.024), soleMat);
      tongue.rotation.x = -0.35;
      tongue.position.set(0, 0.058, 0.006);
      shoeGroup.add(tongue);

      character.add(shoeGroup);
    });

    scene.add(character);

    sceneRefs.current = {
      camera,
      controls,
      topMat,
      collarMat,
      pantsMat,
      shoeMat,
      shoeAccentMat,
      jacketTrimGroup,
      shirtDetailGroup,
      forearmSkinMeshes,
      forearmSleeveMeshes,
    };

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(animId);
      controls.dispose();
      renderer.dispose();
      scene.traverse((obj: any) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m: any) => m.dispose());
          else obj.material.dispose();
        }
      });
    };
  }, []);

  useEffect(() => {
    const refs = sceneRefs.current;
    if (refs.topMat) refs.topMat.color.set(topColor);
    if (refs.collarMat) refs.collarMat.color.set(topColor).offsetHSL(0, 0, -0.05);
    if (refs.pantsMat) refs.pantsMat.color.set(pantsColor);
    if (refs.shoeMat) refs.shoeMat.color.set(shoeColor);
    if (refs.shoeAccentMat) refs.shoeAccentMat.color.set(shoeAccentColor);
    if (refs.jacketTrimGroup) refs.jacketTrimGroup.visible = topStyle === "jacket";
    if (refs.shirtDetailGroup) refs.shirtDetailGroup.visible = topStyle === "shirt";
    if (refs.forearmSkinMeshes) refs.forearmSkinMeshes.forEach((m) => (m.visible = topStyle === "shirt"));
    if (refs.forearmSleeveMeshes) refs.forearmSleeveMeshes.forEach((m) => (m.visible = topStyle === "jacket"));
  }, [topColor, topStyle, pantsColor, shoeColor, shoeAccentColor]);

  useEffect(() => {
    if (sceneRefs.current.controls) {
      sceneRefs.current.controls.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    const { camera, controls } = sceneRefs.current;
    if (!camera || !controls) return;
    if (cameraPreset === "front") {
      camera.position.set(0.18, 1.26, 3.35);
      controls.target.set(0, 0.96, 0);
    } else if (cameraPreset === "side") {
      camera.position.set(3.2, 1.24, 0.25);
      controls.target.set(0, 0.96, 0);
    } else if (cameraPreset === "back") {
      camera.position.set(-0.2, 1.26, -3.35);
      controls.target.set(0, 0.96, 0);
    } else if (cameraPreset === "shoes") {
      camera.position.set(0.6, 0.4, 1.38);
      controls.target.set(0, 0.14, 0.04);
    }
    controls.update();
  }, [cameraPreset, presetTrigger]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full min-h-[380px] md:min-h-[520px] rounded-2xl overflow-hidden cursor-grab active:cursor-grabbing"
    />
  );
};
