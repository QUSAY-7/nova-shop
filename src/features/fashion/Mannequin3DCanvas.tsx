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

function createLathe(points: [number, number][], radialSegments = 40) {
  const geo = new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    radialSegments
  );
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a smooth tapered tube along a 3D CatmullRomCurve3 so limbs have
 * natural anatomical curvature (shoulders, elbows, wrists, thighs, calves)
 * with zero stiff cylinder joints.
 */
function createTaperedLimb(
  curvePoints: THREE.Vector3[],
  radii: number[],
  tubularSegments = 32,
  radialSegments = 24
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

    // Interpolate radius smoothly along radii array
    const scaled = t * (radii.length - 1);
    const idx = Math.min(Math.floor(scaled), radii.length - 2);
    const frac = scaled - idx;
    const r = radii[idx] * (1 - frac) + radii[idx + 1] * frac;

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      const vx = p.x + r * (cos * N.x + sin * B.x);
      const vy = p.y + r * (cos * N.y + sin * B.y);
      const vz = p.z + r * (cos * N.z + sin * B.z);

      positions.push(vx, vy, vz);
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

/**
 * Premium, anatomically proportioned, completely faceless 3D fashion mannequin.
 * - Zero facial features (no eyes, nose, mouth, ears, or hair).
 * - Matte high-fashion mannequin surface with natural studio shading.
 * - Smooth anatomical limbs and tailored non-clipping garments.
 */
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
    scene.background = new THREE.Color("#141416");
    scene.fog = new THREE.Fog("#141416", 6.5, 13);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    camera.position.set(0.24, 1.28, 3.35);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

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
    controls.autoRotateSpeed = 0.9;
    controls.update();

    // Editorial Studio Lighting
    const hemiLight = new THREE.HemisphereLight("#f8fafc", "#1c1917", 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight("#fff8f0", 2.2);
    keyLight.position.set(2.5, 4.4, 3.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight("#dbeafe", 0.8);
    fillLight.position.set(-2.8, 2.4, 1.8);
    scene.add(fillLight);

    const rimLight = new THREE.SpotLight("#f59e0b", 1.8, 10, Math.PI / 4, 0.75);
    backRimPosition(rimLight);
    scene.add(rimLight);

    function backRimPosition(light: THREE.SpotLight) {
      light.position.set(-1.3, 3.2, -3.0);
    }

    // Minimalist Gallery Pedestal & Studio Floor
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(4.5, 64),
      new THREE.MeshStandardMaterial({ color: "#1a1a1e", roughness: 0.85, metalness: 0.05 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const glassBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.58, 0.022, 64),
      new THREE.MeshStandardMaterial({ color: "#27272a", roughness: 0.25, metalness: 0.55 })
    );
    glassBase.position.y = 0.011;
    glassBase.receiveShadow = true;
    scene.add(glassBase);

    // High-Fashion Faceless Matte Mannequin Material (No plastic shine, no facial details)
    const mannequinMat = new THREE.MeshStandardMaterial({
      color: "#2b2b30",
      roughness: 0.58,
      metalness: 0.08,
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
      roughness: 0.48,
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

    // 1. Completely Smooth, Seamless, Faceless Head (NO eyes, nose, mouth, ears, or hair)
    const headGeo = createLathe([
      [0.0, -0.098],   // smooth chin
      [0.038, -0.086], // lower jaw
      [0.066, -0.048], // cheek plane
      [0.078, 0.005],  // temples
      [0.076, 0.055],  // forehead
      [0.056, 0.094],  // upper cranium
      [0.0, 0.11],     // crown
    ], 48);
    const headMesh = new THREE.Mesh(headGeo, mannequinMat);
    headMesh.scale.set(0.92, 1.02, 1.08);
    headMesh.position.set(0, 1.69, 0.012);
    headMesh.castShadow = true;
    character.add(headMesh);

    // 2. Anatomical Neck & Trapezius Transition (seamless into collar)
    const neckGeo = createLathe([
      [0.082, 0.0],
      [0.056, 0.035],
      [0.048, 0.085],
      [0.051, 0.145],
    ], 36);
    const neck = new THREE.Mesh(neckGeo, mannequinMat);
    neck.position.set(0, 1.475, 0.0);
    neck.castShadow = true;
    character.add(neck);

    // 3. Tailored Human Torso Garment (athletic shoulders, chest contour, tapered waist, clean hem)
    const torsoGeo = createLathe([
      [0.0, 0.0],
      [0.184, 0.008], // hem
      [0.166, 0.095], // waist
      [0.184, 0.23],  // ribcage
      [0.208, 0.37],  // chest
      [0.198, 0.455], // shoulders
      [0.076, 0.515], // collar base (wraps neck cleanly, zero gaps)
      [0.0, 0.515],
    ], 48);
    const torso = new THREE.Mesh(torsoGeo, topMat);
    torso.scale.set(1.12, 1.0, 0.64);
    torso.position.set(0, 0.97, 0);
    torso.castShadow = true;
    torso.receiveShadow = true;
    character.add(torso);

    // Structured Collar Ring (wraps neck cleanly with zero clipping)
    const collarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.048, 36), collarMat);
    collarRing.scale.set(1.05, 1.0, 0.92);
    collarRing.position.set(0, 1.495, 0.002);
    character.add(collarRing);

    // Jacket Trim vs Shirt Placket
    const jacketTrimGroup = new THREE.Group();
    const zip = new THREE.Mesh(
      new THREE.BoxGeometry(0.011, 0.46, 0.01),
      new THREE.MeshStandardMaterial({ color: "#d4d4d8", metalness: 0.7, roughness: 0.25 })
    );
    zip.position.set(0, 1.21, 0.128);
    jacketTrimGroup.add(zip);
    [-0.086, 0.086].forEach((px) => {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.07, 0.01), collarMat);
      pocket.position.set(px, 1.14, 0.118);
      jacketTrimGroup.add(pocket);
    });
    jacketTrimGroup.visible = topStyle === "jacket";
    character.add(jacketTrimGroup);

    const shirtDetailGroup = new THREE.Group();
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.45, 0.008), collarMat);
    placket.position.set(0, 1.21, 0.128);
    shirtDetailGroup.add(placket);
    const btnMat = new THREE.MeshStandardMaterial({ color: "#f4f4f5", roughness: 0.3, metalness: 0.1 });
    [1.40, 1.32, 1.24, 1.16, 1.08].forEach((by) => {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.007, 14), btnMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, by, 0.134);
      shirtDetailGroup.add(btn);
    });
    shirtDetailGroup.visible = topStyle === "shirt";
    character.add(shirtDetailGroup);

    // 4. Smooth Curved Anatomical Arms & Sculpted Mannequin Hands
    const forearmSkinMeshes: THREE.Mesh[] = [];
    const forearmSleeveMeshes: THREE.Mesh[] = [];

    [-1, 1].forEach((side) => {
      // Shoulder deltoid cap blending seamlessly into torso
      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.068, 28, 24), topMat);
      deltoid.scale.set(0.95, 1.1, 0.88);
      deltoid.position.set(side * 0.218, 1.405, -0.004);
      deltoid.castShadow = true;
      character.add(deltoid);

      // Upper sleeve (curved along natural relaxed arm)
      const upperArmGeo = createTaperedLimb(
        [
          new THREE.Vector3(side * 0.222, 1.405, -0.004),
          new THREE.Vector3(side * 0.242, 1.275, -0.006),
          new THREE.Vector3(side * 0.252, 1.155, 0.005),
        ],
        [0.062, 0.055, 0.048],
        20,
        24
      );
      const upperArm = new THREE.Mesh(upperArmGeo, topMat);
      upperArm.castShadow = true;
      character.add(upperArm);

      // Forearm (jacket sleeve OR bare mannequin forearm for rolled-sleeve shirt)
      const forearmPoints = [
        new THREE.Vector3(side * 0.252, 1.165, 0.004),
        new THREE.Vector3(side * 0.258, 1.045, 0.028),
        new THREE.Vector3(side * 0.256, 0.935, 0.048),
      ];

      const forearmSkin = new THREE.Mesh(
        createTaperedLimb(forearmPoints, [0.043, 0.036, 0.028], 20, 24),
        mannequinMat
      );
      forearmSkin.castShadow = true;
      forearmSkin.visible = topStyle === "shirt";
      character.add(forearmSkin);
      forearmSkinMeshes.push(forearmSkin);

      const forearmSleeve = new THREE.Mesh(
        createTaperedLimb(forearmPoints, [0.049, 0.044, 0.039], 20, 24),
        topMat
      );
      forearmSleeve.castShadow = true;
      forearmSleeve.visible = topStyle === "jacket";
      character.add(forearmSleeve);
      forearmSleeveMeshes.push(forearmSleeve);

      // Sculpted Mannequin Hand (smooth palm + tapered fingers + thumb)
      const handGroup = new THREE.Group();
      handGroup.position.set(side * 0.256, 0.915, 0.052);
      handGroup.rotation.z = side * 0.06;
      handGroup.rotation.x = 0.08;

      const wrist = new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 16), mannequinMat);
      handGroup.add(wrist);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.072, 0.05), mannequinMat);
      palm.position.set(0, -0.038, 0);
      palm.castShadow = true;
      handGroup.add(palm);

      const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.062, 0.042), mannequinMat);
      fingers.position.set(side * -0.004, -0.095, 0.002);
      fingers.rotation.z = side * -0.08;
      fingers.castShadow = true;
      handGroup.add(fingers);

      const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.0085, 0.044, 12), mannequinMat);
      thumb.position.set(side * -0.008, -0.048, 0.028);
      thumb.rotation.x = 0.42;
      handGroup.add(thumb);

      character.add(handGroup);
    });

    // 5. Tailored Trousers (Seamless Hip + Curved Tapered Legs)
    const waistBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.168, 0.172, 0.038, 40),
      new THREE.MeshStandardMaterial({ color: "#18181b", roughness: 0.45, metalness: 0.25 })
    );
    waistBand.scale.set(1.12, 1, 0.64);
    waistBand.position.set(0, 0.975, 0);
    character.add(waistBand);

    const pelvis = new THREE.Mesh(
      createLathe([
        [0.165, 0.0],
        [0.178, 0.075],
        [0.17, 0.155],
      ], 40),
      pantsMat
    );
    pelvis.scale.set(1.12, 1, 0.64);
    pelvis.position.set(0, 0.82, 0);
    pelvis.castShadow = true;
    character.add(pelvis);

    [-1, 1].forEach((side) => {
      const xBase = side * 0.094;
      const legGeo = createTaperedLimb(
        [
          new THREE.Vector3(xBase, 0.89, 0.0),
          new THREE.Vector3(xBase + side * 0.002, 0.68, 0.006),
          new THREE.Vector3(xBase + side * 0.004, 0.48, 0.008),
          new THREE.Vector3(xBase + side * 0.002, 0.27, -0.004),
          new THREE.Vector3(xBase, 0.095, 0.0),
        ],
        [0.092, 0.08, 0.066, 0.06, 0.055],
        32,
        28
      );
      const leg = new THREE.Mesh(legGeo, pantsMat);
      leg.castShadow = true;
      leg.receiveShadow = true;
      character.add(leg);

      // Sculpted Low-Top / High-Top Sneaker sitting flush on pedestal (y = 0.022)
      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(xBase, 0.048, 0.042);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.026, 0.238), soleMat);
      sole.position.set(0, -0.015, 0.01);
      sole.castShadow = true;
      shoeGroup.add(sole);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.058, 0.205), shoeMat);
      upper.position.set(0, 0.022, 0);
      upper.castShadow = true;
      shoeGroup.add(upper);

      const heelCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.046, 0.054, 24), shoeAccentMat);
      heelCollar.position.set(0, 0.056, -0.05);
      shoeGroup.add(heelCollar);

      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.044, 20, 16), shoeAccentMat);
      toe.scale.set(1.0, 0.6, 1.32);
      toe.position.set(0, 0.01, 0.085);
      shoeGroup.add(toe);

      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.038, 0.024), soleMat);
      tongue.rotation.x = -0.35;
      tongue.position.set(0, 0.06, 0.006);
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
      camera.position.set(0.24, 1.28, 3.35);
      controls.target.set(0, 0.96, 0);
    } else if (cameraPreset === "side") {
      camera.position.set(3.2, 1.24, 0.25);
      controls.target.set(0, 0.96, 0);
    } else if (cameraPreset === "back") {
      camera.position.set(-0.2, 1.28, -3.35);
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
