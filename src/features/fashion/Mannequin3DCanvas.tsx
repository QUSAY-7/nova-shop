// @ts-nocheck
import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { buildFemaleMannequinGroup } from "./femaleMannequin";

export type CameraPreset = "front" | "side" | "back" | "shoes";
export type TopGarmentStyle = "jacket" | "hoodie" | "shirt" | "tshirt";
export type ShoeGarmentStyle = "sneaker" | "formal";
export type MannequinGender = "male" | "female";

interface Mannequin3DCanvasProps {
  gender?: MannequinGender;
  topColor: string;
  topStyle: TopGarmentStyle;
  pantsColor: string;
  shoeColor: string;
  shoeAccentColor: string;
  shoeStyle?: ShoeGarmentStyle;
  autoRotate: boolean;
  cameraPreset: CameraPreset;
  presetTrigger: number;
}

/**
 * Creates a smooth, anatomically proportioned, completely featureless human head geometry.
 * Follows natural skull, temples, cheek plane, jawline, and chin proportions with zero
 * facial features (no eyes, nose, mouth, ears) — like a luxury fashion mannequin.
 */
function createSeamlessFacelessHead() {
  const slices = [
    { y: -0.072, rx: 0.001, rz: 0.001, z: 0.034 },
    { y: -0.058, rx: 0.035, rz: 0.045, z: 0.029 },
    { y: -0.028, rx: 0.058, rz: 0.074, z: 0.022 },
    { y: 0.015, rx: 0.070, rz: 0.089, z: 0.016 },
    { y: 0.068, rx: 0.074, rz: 0.096, z: 0.010 },
    { y: 0.118, rx: 0.069, rz: 0.091, z: 0.004 },
    { y: 0.156, rx: 0.047, rz: 0.061, z: 0.002 },
    { y: 0.174, rx: 0.001, rz: 0.001, z: 0.002 },
  ];
  const radialSegments = 48;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < slices.length; i++) {
    const s = slices[i];
    const v = i / (slices.length - 1);
    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      positions.push(Math.cos(theta) * s.rx, s.y, Math.sin(theta) * s.rz + s.z);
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
 * Builds a sculpted 3D sneaker mesh attached to a foot bone.
 */
function createSneakerMesh(
  shoeMat: THREE.Material,
  accentMat: THREE.Material,
  soleMat: THREE.Material
) {
  const group = new THREE.Group();

  // Rubber midsole (bottom at y = -0.072)
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.032, 0.255), soleMat);
  sole.position.set(0, -0.056, 0.012);
  sole.castShadow = true;
  sole.receiveShadow = true;
  group.add(sole);

  // Main upper body
  const upper = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.072, 0.215), shoeMat);
  upper.position.set(0, -0.012, 0.0);
  upper.castShadow = true;
  upper.receiveShadow = true;
  group.add(upper);

  // Rounded toe box
  const toe = new THREE.Mesh(new THREE.SphereGeometry(0.050, 20, 16), shoeMat);
  toe.scale.set(0.96, 0.65, 1.35);
  toe.position.set(0, -0.024, 0.092);
  toe.castShadow = true;
  group.add(toe);

  // High-top ankle collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.08, 24), accentMat);
  collar.position.set(0, 0.044, -0.058);
  collar.castShadow = true;
  group.add(collar);

  // Side accent stripes
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.11), accentMat);
    stripe.position.set(side * 0.049, -0.010, 0.002);
    stripe.rotation.x = 0.18;
    group.add(stripe);
  }

  // Crisp lace bars
  for (let i = 0; i < 4; i++) {
    const lace = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.006, 0.008), soleMat);
    lace.position.set(0, 0.024 - i * 0.009, 0.012 + i * 0.019);
    group.add(lace);
  }

  return group;
}

/**
 * Builds bone-attached 3D garment detail groups so switching between Jacket, Hoodie,
 * Shirt, and T-Shirt visibly changes the mannequin's 3D silhouette & details.
 */
function buildGarmentAttachments(
  model: THREE.Object3D,
  topMat: THREE.Material,
  skinMat: THREE.Material,
  metalMat: THREE.Material,
  cordMat: THREE.Material
) {
  const spine2 = model.getObjectByName("Spine2");
  const spine1 = model.getObjectByName("Spine1");
  const neck = model.getObjectByName("Neck");
  const leftArm = model.getObjectByName("LeftArm");
  const rightArm = model.getObjectByName("RightArm");
  const leftForeArm = model.getObjectByName("LeftForeArm");
  const rightForeArm = model.getObjectByName("RightForeArm");

  const groups: Record<TopGarmentStyle, THREE.Object3D[]> = {
    jacket: [],
    hoodie: [],
    shirt: [],
    tshirt: [],
  };

  if (spine2) {
    // ── JACKET (Bomber / Chore) ──
    const jacketChest = new THREE.Group();
    const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.38, 0.014), metalMat);
    zipper.position.set(0, 0.02, 0.128);
    jacketChest.add(zipper);

    const standCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.074, 0.078, 0.055, 28, 1, true, -Math.PI * 0.65, Math.PI * 1.3),
      topMat
    );
    standCollar.position.set(0, 0.215, 0.006);
    jacketChest.add(standCollar);

    for (const s of [-1, 1]) {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.075, 0.016), topMat);
      pocket.position.set(s * 0.088, -0.05, 0.118);
      pocket.castShadow = true;
      jacketChest.add(pocket);
    }
    spine2.add(jacketChest);
    groups.jacket.push(jacketChest);

    // ── HOODIE ──
    const hoodieChest = new THREE.Group();
    const hoodShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.65),
      topMat
    );
    hoodShell.scale.set(0.95, 0.72, 1.05);
    hoodShell.position.set(0, 0.21, -0.058);
    hoodShell.rotation.x = 0.52;
    hoodShell.castShadow = true;
    hoodieChest.add(hoodShell);

    const hoodRim = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.018, 12, 32), topMat);
    hoodRim.rotation.x = Math.PI / 2 - 0.18;
    hoodRim.position.set(0, 0.205, 0.006);
    hoodieChest.add(hoodRim);

    for (const s of [-1, 1]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 8), cordMat);
      cord.position.set(s * 0.026, 0.115, 0.125);
      hoodieChest.add(cord);
    }
    spine2.add(hoodieChest);
    groups.hoodie.push(hoodieChest);

    // ── CLASSIC SHIRT ──
    const shirtChest = new THREE.Group();
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.36, 0.012), topMat);
    placket.position.set(0, 0.02, 0.126);
    shirtChest.add(placket);

    for (let b = 0; b < 4; b++) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.005, 12), cordMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, 0.13 - b * 0.068, 0.133);
      shirtChest.add(btn);
    }

    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.036, 0.014), topMat);
      wing.position.set(s * 0.038, 0.195, 0.068);
      wing.rotation.set(0.35, s * -0.45, s * 0.22);
      shirtChest.add(wing);
    }
    spine2.add(shirtChest);
    groups.shirt.push(shirtChest);

    // ── T-SHIRT ──
    const teeChest = new THREE.Group();
    const crewCollar = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.011, 10, 32), topMat);
    crewCollar.rotation.x = Math.PI / 2 - 0.12;
    crewCollar.position.set(0, 0.205, 0.01);
    teeChest.add(crewCollar);
    spine2.add(teeChest);
    groups.tshirt.push(teeChest);
  }

  if (spine1) {
    const kangarooPocket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.024), topMat);
    kangarooPocket.position.set(0, -0.02, 0.118);
    kangarooPocket.castShadow = true;
    spine1.add(kangarooPocket);
    groups.hoodie.push(kangarooPocket);
  }

  // Short-sleeve visual cuffs + bare forearms for T-Shirt
  for (const arm of [leftArm, rightArm]) {
    if (!arm) continue;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.010, 10, 24), topMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0.16, 0);
    arm.add(cuff);
    groups.tshirt.push(cuff);
  }

  for (const foreArm of [leftForeArm, rightForeArm]) {
    if (!foreArm) continue;
    const bareForeArm = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.036, 0.25, 20), skinMat);
    bareForeArm.position.set(0, 0.125, 0);
    bareForeArm.castShadow = true;
    foreArm.add(bareForeArm);
    groups.tshirt.push(bareForeArm);
  }

  if (neck) {
    const neckCollarCover = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.04, 24), skinMat);
    neckCollarCover.position.set(0, 0.015, 0);
    neck.add(neckCollarCover);
    groups.tshirt.push(neckCollarCover);
  }

  return groups;
}

/**
 * Applies male or female anatomical proportions to the GLB skeleton and grounds feet cleanly.
 */
function applyGenderProportions(
  model: THREE.Object3D,
  baseSizeY: number,
  smoothHead: THREE.Object3D | null,
  gender: MannequinGender
) {
  const targetHeight = gender === "female" ? 1.68 : 1.76;
  const scale = targetHeight / (baseSizeY || 1.76);
  model.scale.setScalar(scale);

  const spine2 = model.getObjectByName("Spine2");
  const spine1 = model.getObjectByName("Spine1");
  const spine = model.getObjectByName("Spine");
  const hips = model.getObjectByName("Hips");
  const lShoulder = model.getObjectByName("LeftShoulder");
  const rShoulder = model.getObjectByName("RightShoulder");

  if (gender === "female") {
    if (spine2) spine2.scale.set(0.87, 1.0, 0.91);
    if (spine1) spine1.scale.set(0.83, 1.0, 0.85);
    if (spine) spine.scale.set(0.86, 1.0, 0.90);
    if (hips) hips.scale.set(1.06, 1.0, 1.04);
    if (lShoulder) lShoulder.scale.set(0.90, 1.0, 0.90);
    if (rShoulder) rShoulder.scale.set(0.90, 1.0, 0.90);
    if (smoothHead) smoothHead.scale.set(0.93, 0.97, 0.93);
  } else {
    if (spine2) spine2.scale.set(1, 1, 1);
    if (spine1) spine1.scale.set(1, 1, 1);
    if (spine) spine.scale.set(1, 1, 1);
    if (hips) hips.scale.set(1, 1, 1);
    if (lShoulder) lShoulder.scale.set(1, 1, 1);
    if (rShoulder) rShoulder.scale.set(1, 1, 1);
    if (smoothHead) smoothHead.scale.set(1, 1, 1);
  }

  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const center = new THREE.Vector3();
  box.getCenter(center);
  model.position.set(model.position.x - center.x, model.position.y + (0.016 - box.min.y), model.position.z - center.z);
  model.updateMatrixWorld(true);

  // Align sneakers level with the pedestal (+Y up, +Z forward) regardless of foot bone angle
  const alignFoot = (footName: string, toeName: string, sneakerObj: THREE.Object3D | undefined) => {
    if (!sneakerObj) return;
    const footBone = model.getObjectByName(footName);
    const toeBone = model.getObjectByName(toeName);
    if (!footBone) return;
    const footQuat = new THREE.Quaternion();
    const footWorldPos = new THREE.Vector3();
    const toeWorldPos = new THREE.Vector3();
    footBone.getWorldQuaternion(footQuat);
    footBone.getWorldPosition(footWorldPos);
    if (toeBone) toeBone.getWorldPosition(toeWorldPos);
    else toeWorldPos.copy(footWorldPos).add(new THREE.Vector3(0, 0, 0.12));

    sneakerObj.quaternion.copy(footQuat).invert();
    const desiredWorld = new THREE.Vector3(
      footWorldPos.x,
      0.016 + 0.072 * scale,
      (footWorldPos.z + toeWorldPos.z) * 0.5
    );
    footBone.worldToLocal(desiredWorld);
    sneakerObj.position.copy(desiredWorld);
  };

  alignFoot("LeftFoot", "LeftToeBase", model.getObjectByName("VardeLeftSneaker"));
  alignFoot("RightFoot", "RightToeBase", model.getObjectByName("VardeRightSneaker"));
}

/**
 * Realistic Faceless 3D Human Fashion Model:
 * - Supports Male & Female anatomical proportions via GLB skeleton scaling.
 * - Supports 4 Top Garment Templates (jacket, hoodie, shirt, tshirt) + Sneakers/Formal shoes.
 * - Smooth, seamless, completely featureless head in warm beige human skin.
 */
export const Mannequin3DCanvas: React.FC<Mannequin3DCanvasProps> = ({
  gender = "male",
  topColor,
  topStyle,
  pantsColor,
  shoeColor,
  shoeAccentColor,
  shoeStyle = "sneaker",
  autoRotate,
  cameraPreset,
  presetTrigger,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [loadingModel, setLoadingModel] = useState(true);
  const sceneRefs = useRef<{
    camera?: THREE.PerspectiveCamera;
    controls?: OrbitControls;
    topMat?: THREE.MeshStandardMaterial;
    pantsMat?: THREE.MeshStandardMaterial;
    shoeMat?: THREE.MeshStandardMaterial;
    shoeAccentMat?: THREE.MeshStandardMaterial;
    model?: THREE.Object3D;
    baseSizeY?: number;
    smoothHead?: THREE.Object3D | null;
    garmentGroups?: Record<TopGarmentStyle, THREE.Object3D[]>;
    sneakerMeshes?: THREE.Object3D[];
    formalFootwearMesh?: THREE.Object3D | null;
    femaleRig?: {
      root: THREE.Group;
      styleGroups: Record<TopGarmentStyle, THREE.Object3D[]>;
      sneakerGroup: THREE.Group;
      formalGroup: THREE.Group;
    };
  }>({});

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 560;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#18181b");
    scene.fog = new THREE.Fog("#18181b", 6.5, 13);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    camera.position.set(0.18, 1.24, 3.25);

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
    controls.minDistance = 1.45;
    controls.maxDistance = 5.0;
    controls.minPolarAngle = 0.32;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.target.set(0, 0.96, 0);
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.85;
    controls.update();

    // Soft Editorial Fashion Studio Lighting
    scene.add(new THREE.HemisphereLight("#fffaf2", "#27272a", 0.95));

    const keyLight = new THREE.DirectionalLight("#fff8ee", 2.1);
    keyLight.position.set(2.4, 4.2, 3.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight("#e2e8f0", 1.05);
    fillLight.position.set(-2.8, 2.3, 2.0);
    scene.add(fillLight);

    const backFillLight = new THREE.DirectionalLight("#fff8ee", 1.1);
    backFillLight.position.set(0.5, 2.4, -3.2);
    scene.add(backFillLight);

    const rimLight = new THREE.SpotLight("#f59e0b", 1.5, 10, Math.PI / 4, 0.8);
    rimLight.position.set(-1.3, 3.2, -3.0);
    scene.add(rimLight);

    // Studio Floor & Minimalist Glass Pedestal
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(4.5, 64),
      new THREE.MeshStandardMaterial({ color: "#1f1f23", roughness: 0.88, metalness: 0.04 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const glassBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.47, 0.016, 64),
      new THREE.MeshPhysicalMaterial({
        color: "#cbd5e1",
        roughness: 0.16,
        metalness: 0.1,
        transparent: true,
        opacity: 0.35,
      })
    );
    glassBase.position.y = 0.008;
    glassBase.receiveShadow = true;
    scene.add(glassBase);

    const skinMat = new THREE.MeshStandardMaterial({ color: "#d9b398", roughness: 0.64, metalness: 0.02 });
    const topMat = new THREE.MeshStandardMaterial({
      color: topColor,
      roughness: topStyle === "shirt" || topStyle === "tshirt" ? 0.86 : 0.76,
      metalness: 0.02,
    });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.86, metalness: 0.02 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: shoeColor, roughness: 0.52, metalness: 0.05 });
    const shoeAccentMat = new THREE.MeshStandardMaterial({ color: shoeAccentColor, roughness: 0.55, metalness: 0.04 });
    const soleMat = new THREE.MeshStandardMaterial({ color: "#f3f4f6", roughness: 0.82, metalness: 0.0 });
    const metalMat = new THREE.MeshStandardMaterial({ color: "#94a3b8", roughness: 0.35, metalness: 0.75 });
    const cordMat = new THREE.MeshStandardMaterial({ color: "#e7e5e4", roughness: 0.9, metalness: 0.0 });

    const sharedHeadGeo = createSeamlessFacelessHead();
    const femaleRig = buildFemaleMannequinGroup({
      skinMat,
      topMat,
      pantsMat,
      shoeMat,
      shoeAccentMat,
      soleMat,
      metalMat,
      cordMat,
      headGeo: sharedHeadGeo,
    });
    femaleRig.root.visible = gender === "female";
    (Object.keys(femaleRig.styleGroups) as TopGarmentStyle[]).forEach((styleKey) => {
      femaleRig.styleGroups[styleKey].forEach((g) => {
        g.visible = styleKey === topStyle;
      });
    });
    femaleRig.sneakerGroup.visible = shoeStyle === "sneaker";
    femaleRig.formalGroup.visible = shoeStyle !== "sneaker";
    scene.add(femaleRig.root);

    sceneRefs.current = { camera, controls, topMat, pantsMat, shoeMat, shoeAccentMat, femaleRig };

    // Female mannequin is built synchronously — if starting as female, hide loader immediately
    if (gender === "female") setLoadingModel(false);

    let disposed = false;
    const loader = new GLTFLoader();
    loader.load(
      "/models/mannequin.glb",
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;

        const initialBox = new THREE.Box3().setFromObject(model);
        const initialSize = new THREE.Vector3();
        initialBox.getSize(initialSize);
        const baseSizeY = initialSize.y || 1.76;

        let formalFootwearMesh: THREE.Object3D | null = null;

        model.traverse((obj: any) => {
          if (!obj.isMesh) return;
          const name = obj.name || "";

          if (
            name === "EyeLeft" ||
            name === "EyeRight" ||
            name === "Wolf3D_Head" ||
            name === "Wolf3D_Teeth" ||
            name === "Wolf3D_Beard" ||
            name === "Wolf3D_Headwear"
          ) {
            obj.visible = false;
            return;
          }

          obj.castShadow = true;
          obj.receiveShadow = true;

          const origNormal = obj.material?.normalMap || null;

          if (name === "Wolf3D_Body") {
            obj.material = skinMat;
          } else if (name === "Wolf3D_Outfit_Top") {
            if (origNormal) topMat.normalMap = origNormal;
            topMat.needsUpdate = true;
            obj.material = topMat;

            // Tuck long back coat-tails into a clean modern waist hem
            const posAttr = obj.geometry?.attributes?.position;
            if (posAttr) {
              for (let i = 0; i < posAttr.count; i++) {
                const vy = posAttr.getY(i);
                const vz = posAttr.getZ(i);
                if (vy < 0.88 && vz < -0.02) {
                  posAttr.setY(i, 0.88);
                  posAttr.setZ(i, Math.max(vz, -0.09));
                }
              }
              posAttr.needsUpdate = true;
              obj.geometry.computeVertexNormals();
            }
          } else if (name === "Wolf3D_Outfit_Bottom") {
            if (origNormal) pantsMat.normalMap = origNormal;
            pantsMat.needsUpdate = true;
            obj.material = pantsMat;
          } else if (name === "Wolf3D_Outfit_Footwear") {
            if (origNormal) shoeMat.normalMap = origNormal;
            shoeMat.needsUpdate = true;
            obj.material = shoeMat;
            formalFootwearMesh = obj;
          }
        });

        const neckBone = model.getObjectByName("Neck");
        if (neckBone) {
          const neckBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.14, 32), skinMat);
          neckBridge.position.set(0, 0.055, -0.002);
          neckBridge.castShadow = true;
          neckBridge.receiveShadow = true;
          neckBone.add(neckBridge);
        }

        let smoothHead: THREE.Object3D | null = null;
        const headBone = model.getObjectByName("Head");
        if (headBone) {
          smoothHead = new THREE.Mesh(createSeamlessFacelessHead(), skinMat);
          smoothHead.castShadow = true;
          smoothHead.receiveShadow = true;
          smoothHead.position.set(0, 0.024, 0.004);
          headBone.add(smoothHead);
        }

        const garmentGroups = buildGarmentAttachments(model, topMat, skinMat, metalMat, cordMat);

        const sneakerMeshes: THREE.Object3D[] = [];
        for (const [footName, tag] of [
          ["LeftFoot", "VardeLeftSneaker"],
          ["RightFoot", "VardeRightSneaker"],
        ] as const) {
          const footBone = model.getObjectByName(footName);
          if (footBone) {
            const sneaker = createSneakerMesh(shoeMat, shoeAccentMat, soleMat);
            sneaker.name = tag;
            footBone.add(sneaker);
            sneakerMeshes.push(sneaker);
          }
        }

        sceneRefs.current.model = model;
        sceneRefs.current.baseSizeY = baseSizeY;
        sceneRefs.current.smoothHead = smoothHead;
        sceneRefs.current.garmentGroups = garmentGroups;
        sceneRefs.current.sneakerMeshes = sneakerMeshes;
        sceneRefs.current.formalFootwearMesh = formalFootwearMesh;

        applyGenderProportions(model, baseSizeY, smoothHead, "male");
        model.visible = gender === "male";

        // Apply initial visibility
        (Object.keys(garmentGroups) as TopGarmentStyle[]).forEach((styleKey) => {
          garmentGroups[styleKey].forEach((g) => {
            g.visible = styleKey === topStyle;
          });
        });
        const showSneaker = shoeStyle === "sneaker";
        sneakerMeshes.forEach((s) => (s.visible = showSneaker));
        if (formalFootwearMesh) formalFootwearMesh.visible = !showSneaker;

        scene.add(model);
        setLoadingModel(false);
      },
      undefined,
      (err) => {
        console.error("Failed to load mannequin GLB model:", err);
        if (!disposed) setLoadingModel(false);
      }
    );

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
      disposed = true;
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

  // Update colors, garment style visibility, and shoe style
  useEffect(() => {
    const refs = sceneRefs.current;
    if (refs.topMat) {
      refs.topMat.color.set(topColor);
      refs.topMat.roughness = topStyle === "shirt" || topStyle === "tshirt" ? 0.88 : 0.74;
    }
    if (refs.pantsMat) refs.pantsMat.color.set(pantsColor);
    if (refs.shoeMat) refs.shoeMat.color.set(shoeColor);
    if (refs.shoeAccentMat) refs.shoeAccentMat.color.set(shoeAccentColor);

    if (refs.garmentGroups) {
      (Object.keys(refs.garmentGroups) as TopGarmentStyle[]).forEach((styleKey) => {
        refs.garmentGroups![styleKey].forEach((g) => {
          g.visible = styleKey === topStyle;
        });
      });
    }

    if (refs.femaleRig) {
      (Object.keys(refs.femaleRig.styleGroups) as TopGarmentStyle[]).forEach((styleKey) => {
        refs.femaleRig!.styleGroups[styleKey].forEach((g) => {
          g.visible = styleKey === topStyle;
        });
      });
    }

    const showSneaker = shoeStyle === "sneaker";
    if (refs.sneakerMeshes) {
      refs.sneakerMeshes.forEach((s) => (s.visible = showSneaker));
    }
    if (refs.formalFootwearMesh) {
      refs.formalFootwearMesh.visible = !showSneaker;
    }
    if (refs.femaleRig) {
      refs.femaleRig.sneakerGroup.visible = showSneaker;
      refs.femaleRig.formalGroup.visible = !showSneaker;
    }
  }, [topColor, topStyle, pantsColor, shoeColor, shoeAccentColor, shoeStyle]);

  // Switch between Male GLB Mannequin and Dedicated Female Fashion Mannequin
  useEffect(() => {
    const { model, femaleRig } = sceneRefs.current;
    if (model) model.visible = gender === "male";
    if (femaleRig) femaleRig.root.visible = gender === "female";
    // Female mannequin is always ready (built synchronously), show it immediately
    if (gender === "female") setLoadingModel(false);
  }, [gender]);

  useEffect(() => {
    if (sceneRefs.current.controls) {
      sceneRefs.current.controls.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    const { camera, controls } = sceneRefs.current;
    if (!camera || !controls) return;
    if (cameraPreset === "front") {
      camera.position.set(0.18, 1.24, 3.25);
      controls.target.set(0, 0.96, 0);
    } else if (cameraPreset === "side") {
      camera.position.set(3.15, 1.22, 0.2);
      controls.target.set(0, 0.96, 0);
    } else if (cameraPreset === "back") {
      camera.position.set(-0.18, 1.24, -3.25);
      controls.target.set(0, 0.96, 0);
    } else if (cameraPreset === "shoes") {
      camera.position.set(0.58, 0.38, 1.32);
      controls.target.set(0, 0.14, 0.04);
    }
    controls.update();
  }, [cameraPreset, presetTrigger]);

  return (
    <div className="relative w-full h-full min-h-[380px] md:min-h-[520px] rounded-2xl overflow-hidden">
      <div
        ref={containerRef}
        className="w-full h-full min-h-[380px] md:min-h-[520px] cursor-grab active:cursor-grabbing"
      />
      {loadingModel && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 text-amber-300 text-xs font-semibold pointer-events-none">
          جاري تحميل مجسم العرض ثلاثي الأبعاد...
        </div>
      )}
    </div>
  );
};
