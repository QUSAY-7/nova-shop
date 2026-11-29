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
 * Helper to create an organic tapered limb along a 3D curve using LatheGeometry or Tube.
 */
function createLatheLimb(points: [number, number][], radialSegments = 28) {
  const vec2 = points.map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(vec2, radialSegments);
}

/**
 * Realistic faceless human-proportioned fashion mannequin (VARDE Studio style).
 * Natural human silhouette, sculpted hair, faceless head, tailored shirt/jacket & trousers,
 * and warm architectural studio lighting with 360° OrbitControls.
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
    scene.background = new THREE.Color("#2a2119");
    scene.fog = new THREE.Fog("#2a2119", 6.5, 13);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0.22, 1.34, 3.25);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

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
    controls.target.set(0, 0.98, 0);
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.1;
    controls.update();

    // Warm Architectural Boutique Studio Lighting
    const hemiLight = new THREE.HemisphereLight("#fff1e0", "#3a2c20", 0.85);
    scene.add(hemiLight);

    const sunKey = new THREE.DirectionalLight("#ffe8cc", 2.2);
    sunKey.position.set(2.6, 4.2, 3.4);
    sunKey.castShadow = true;
    sunKey.shadow.mapSize.set(1024, 1024);
    sunKey.shadow.bias = -0.0005;
    scene.add(sunKey);

    const warmFill = new THREE.DirectionalLight("#f5d0a9", 0.75);
    warmFill.position.set(-2.8, 2.2, 1.8);
    scene.add(warmFill);

    const backRim = new THREE.SpotLight("#fbbf24", 1.8, 10, Math.PI / 4, 0.7);
    backRim.position.set(-1.2, 3.1, -2.9);
    scene.add(backRim);

    // Warm Architectural Studio Floor & Backdrop Arch
    const floorMat = new THREE.MeshStandardMaterial({
      color: "#3d3025",
      roughness: 0.78,
      metalness: 0.05,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(4.5, 64), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const podiumMat = new THREE.MeshStandardMaterial({
      color: "#524133",
      roughness: 0.65,
      metalness: 0.08,
    });
    const podium = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.94, 0.05, 64), podiumMat);
    podium.position.y = -0.025;
    podium.receiveShadow = true;
    scene.add(podium);

    const archWallMat = new THREE.MeshStandardMaterial({
      color: "#7c5f44",
      roughness: 0.9,
      metalness: 0.02,
    });
    const archBack = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 4.2, 48, 1, true, Math.PI * 0.72, Math.PI * 0.56), archWallMat);
    archBack.material.side = THREE.BackSide;
    archBack.position.set(0, 2.0, -0.35);
    scene.add(archBack);

    // Materials (Natural Human Skin + Hair + Tailored Fabrics)
    const skinMat = new THREE.MeshStandardMaterial({
      color: "#d4a383", // Natural warm human skin tone, faceless mannequin
      roughness: 0.62,
      metalness: 0.02,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: "#1e1916", // Dark textured sculpted hair
      roughness: 0.88,
      metalness: 0.04,
    });
    const topMat = new THREE.MeshStandardMaterial({
      color: topColor,
      roughness: 0.82,
      metalness: 0.02,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(topColor).offsetHSL(0, 0, -0.05),
      roughness: 0.78,
      metalness: 0.03,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: pantsColor,
      roughness: 0.84,
      metalness: 0.02,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: shoeColor,
      roughness: 0.48,
      metalness: 0.05,
    });
    const shoeAccentMat = new THREE.MeshStandardMaterial({
      color: shoeAccentColor,
      roughness: 0.42,
      metalness: 0.08,
    });
    const soleMat = new THREE.MeshStandardMaterial({
      color: "#f5f5f4",
      roughness: 0.65,
      metalness: 0.02,
    });

    const character = new THREE.Group();

    // 1. Faceless Human Head & Jawline + Sculpted Hair
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.71, 0.01);

    const headGeo = createLatheLimb([
      [0.0, -0.105],   // chin tip
      [0.042, -0.092], // jawline
      [0.072, -0.055], // cheeks
      [0.084, 0.0],    // mid head
      [0.082, 0.052],  // forehead
      [0.062, 0.095],  // upper skull
      [0.0, 0.112],    // crown
    ], 32);
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.scale.set(0.94, 1.0, 1.08);
    headMesh.castShadow = true;
    headGroup.add(headMesh);

    // Subtle Ears (human cue without facial features)
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 12), skinMat);
      ear.scale.set(0.45, 1.25, 0.75);
      ear.position.set(side * 0.079, -0.005, -0.005);
      headGroup.add(ear);
    });

    // Sculpted Modern Hair Cap (gives immediate human presence, still faceless)
    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.087, 28, 24, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
    hairTop.scale.set(0.96, 0.96, 1.12);
    hairTop.position.set(0, 0.024, -0.008);
    hairTop.rotation.x = -0.18;
    hairTop.castShadow = true;
    headGroup.add(hairTop);

    const hairBack = new THREE.Mesh(new THREE.CylinderGeometry(0.079, 0.058, 0.09, 24, 1, false, Math.PI * 0.55, Math.PI * 0.9), hairMat);
    hairBack.position.set(0, -0.018, -0.02);
    headGroup.add(hairBack);

    character.add(headGroup);

    // 2. Natural Neck & Collarbone / Upper Chest Skin (visible in open shirt collar)
    const neckGeo = createLatheLimb([
      [0.072, 0.0],
      [0.052, 0.035],
      [0.048, 0.08],
      [0.052, 0.125],
    ], 24);
    const neck = new THREE.Mesh(neckGeo, skinMat);
    neck.position.set(0, 1.50, 0.0);
    neck.castShadow = true;
    character.add(neck);

    const chestSkin = new THREE.Mesh(new THREE.SphereGeometry(0.082, 20, 16), skinMat);
    chestSkin.scale.set(1.15, 0.75, 0.65);
    chestSkin.position.set(0, 1.485, 0.055);
    character.add(chestSkin);

    // 3. Tailored Human Torso Garment (broad shoulders -> tapered waist -> natural hem)
    const torsoGeo = createLatheLimb([
      [0.0, 0.0],
      [0.182, 0.005], // shirt hem over hips
      [0.168, 0.09],  // waist
      [0.182, 0.22],  // ribcage
      [0.205, 0.36],  // chest
      [0.198, 0.45],  // upper chest / shoulders
      [0.092, 0.51],  // trapezius / neck opening
      [0.0, 0.51],
    ], 36);
    const torso = new THREE.Mesh(torsoGeo, topMat);
    torso.scale.set(1.14, 1.0, 0.66);
    torso.position.set(0, 0.99, 0);
    torso.castShadow = true;
    torso.receiveShadow = true;
    character.add(torso);

    // Open Tailored Collar Flaps
    [-1, 1].forEach((side) => {
      const collarFlap = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.048, 0.018), collarMat);
      collarFlap.position.set(side * 0.054, 1.49, 0.078);
      collarFlap.rotation.y = side * -0.45;
      collarFlap.rotation.z = side * -0.32;
      collarFlap.rotation.x = 0.25;
      character.add(collarFlap);
    });

    // Jacket Trim vs Shirt Placket & Buttons
    const jacketTrimGroup = new THREE.Group();
    const zip = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.43, 0.012),
      new THREE.MeshStandardMaterial({ color: "#d4d4d8", metalness: 0.65, roughness: 0.3 })
    );
    zip.position.set(0, 1.21, 0.132);
    jacketTrimGroup.add(zip);
    [-0.088, 0.088].forEach((px) => {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.072, 0.012), collarMat);
      pocket.position.set(px, 1.15, 0.122);
      jacketTrimGroup.add(pocket);
    });
    jacketTrimGroup.visible = topStyle === "jacket";
    character.add(jacketTrimGroup);

    const shirtDetailGroup = new THREE.Group();
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.43, 0.008), collarMat);
    placket.position.set(0, 1.21, 0.13);
    shirtDetailGroup.add(placket);
    const btnMat = new THREE.MeshStandardMaterial({ color: "#f5f5f4", roughness: 0.25, metalness: 0.1 });
    [1.40, 1.32, 1.24, 1.16, 1.08].forEach((by) => {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.008, 12), btnMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, by, 0.136);
      shirtDetailGroup.add(btn);
    });
    shirtDetailGroup.visible = topStyle === "shirt";
    character.add(shirtDetailGroup);

    // 4. Natural Human Arms (Relaxed posture + Rolled-up sleeves for shirts!)
    const forearmSkinMeshes: THREE.Mesh[] = [];
    const forearmSleeveMeshes: THREE.Mesh[] = [];

    [-1, 1].forEach((side) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(side * 0.232, 1.435, -0.005);
      armGroup.rotation.z = side * -0.075;
      armGroup.rotation.x = 0.04;

      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.064, 24, 20), topMat);
      shoulderCap.scale.set(1.0, 1.05, 0.85);
      shoulderCap.castShadow = true;
      armGroup.add(shoulderCap);

      const upperArmGeo = createLatheLimb([
        [0.046, -0.27],
        [0.052, -0.14],
        [0.058, 0.0],
      ], 22);
      const upperArm = new THREE.Mesh(upperArmGeo, topMat);
      upperArm.castShadow = true;
      armGroup.add(upperArm);

      // Rolled cuff ring
      const rollCuff = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.011, 12, 24), collarMat);
      rollCuff.rotation.x = Math.PI / 2;
      rollCuff.position.set(0, -0.265, 0);
      armGroup.add(rollCuff);

      // Forearm (either jacket sleeve OR bare human forearm when wearing shirt)
      const forearmGeo = createLatheLimb([
        [0.032, -0.24],
        [0.038, -0.11],
        [0.044, 0.0],
      ], 22);

      const forearmSkin = new THREE.Mesh(forearmGeo, skinMat);
      forearmSkin.position.set(side * -0.008, -0.265, 0.012);
      forearmSkin.rotation.x = -0.12;
      forearmSkin.castShadow = true;
      forearmSkin.visible = topStyle === "shirt";
      armGroup.add(forearmSkin);
      forearmSkinMeshes.push(forearmSkin);

      const forearmSleeve = new THREE.Mesh(forearmGeo, topMat);
      forearmSleeve.scale.set(1.08, 1.0, 1.08);
      forearmSleeve.position.set(side * -0.008, -0.265, 0.012);
      forearmSleeve.rotation.x = -0.12;
      forearmSleeve.castShadow = true;
      forearmSleeve.visible = topStyle === "jacket";
      armGroup.add(forearmSleeve);
      forearmSleeveMeshes.push(forearmSleeve);

      // Natural Hand & Fingers Silhouette
      const handGroup = new THREE.Group();
      handGroup.position.set(side * -0.012, -0.52, 0.042);
      handGroup.rotation.z = side * 0.08;
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.072, 0.052), skinMat);
      palm.castShadow = true;
      handGroup.add(palm);
      const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.055, 0.046), skinMat);
      fingers.position.set(side * 0.004, -0.055, 0.002);
      fingers.rotation.z = side * 0.12;
      handGroup.add(fingers);
      const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.042, 10), skinMat);
      thumb.position.set(side * -0.01, -0.018, 0.03);
      thumb.rotation.x = 0.4;
      handGroup.add(thumb);
      armGroup.add(handGroup);

      character.add(armGroup);
    });

    // 5. Tailored Trousers (Waist + Hip + Organic Tapered Legs)
    const waistBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.175, 0.042, 32),
      new THREE.MeshStandardMaterial({ color: "#1c1917", roughness: 0.45, metalness: 0.25 })
    );
    waistBand.scale.set(1.12, 1, 0.66);
    waistBand.position.set(0, 0.985, 0);
    character.add(waistBand);

    const hipMesh = new THREE.Mesh(
      createLatheLimb([
        [0.165, 0.0],
        [0.178, 0.08],
        [0.172, 0.16],
      ], 32),
      pantsMat
    );
    hipMesh.scale.set(1.12, 1, 0.66);
    hipMesh.position.set(0, 0.82, 0);
    hipMesh.castShadow = true;
    character.add(hipMesh);

    const legGeo = createLatheLimb([
      [0.052, 0.0],    // trouser ankle hem
      [0.058, 0.22],   // calf
      [0.064, 0.40],   // knee
      [0.082, 0.62],   // mid thigh
      [0.092, 0.78],   // upper thigh
    ], 26);

    [-1, 1].forEach((side) => {
      const xOffset = side * 0.094;
      const leg = new THREE.Mesh(legGeo, pantsMat);
      leg.position.set(xOffset, 0.095, 0);
      leg.castShadow = true;
      leg.receiveShadow = true;
      character.add(leg);

      // Subtle ankle skin
      const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.034, 0.045, 18), skinMat);
      ankle.position.set(xOffset, 0.085, 0);
      character.add(ankle);

      // Sculpted Sneaker
      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(xOffset, 0.035, 0.042);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.028, 0.24), soleMat);
      sole.position.set(0, -0.02, 0.01);
      sole.castShadow = true;
      shoeGroup.add(sole);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.06, 0.205), shoeMat);
      upper.position.set(0, 0.02, 0);
      upper.castShadow = true;
      shoeGroup.add(upper);

      const heelCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.046, 0.052, 20), shoeAccentMat);
      heelCollar.position.set(0, 0.055, -0.052);
      shoeGroup.add(heelCollar);

      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.044, 18, 16), shoeAccentMat);
      toe.scale.set(1.0, 0.6, 1.32);
      toe.position.set(0, 0.008, 0.085);
      shoeGroup.add(toe);

      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.04, 0.025), soleMat);
      tongue.rotation.x = -0.35;
      tongue.position.set(0, 0.06, 0.005);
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

  // Update outfit colors & style live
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
      camera.position.set(0.22, 1.34, 3.25);
      controls.target.set(0, 0.98, 0);
    } else if (cameraPreset === "side") {
      camera.position.set(3.15, 1.28, 0.25);
      controls.target.set(0, 0.98, 0);
    } else if (cameraPreset === "back") {
      camera.position.set(-0.2, 1.34, -3.25);
      controls.target.set(0, 0.98, 0);
    } else if (cameraPreset === "shoes") {
      camera.position.set(0.6, 0.42, 1.4);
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
