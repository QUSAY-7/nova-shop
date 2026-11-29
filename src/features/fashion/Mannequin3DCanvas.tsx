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
 * Interactive 3D Full-Outfit Mannequin rendered with Three.js.
 * Supports 360° drag rotation, zoom, camera presets, and live outfit recoloring.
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
    shirtButtonsGroup?: THREE.Group;
  }>({});

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 560;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0d0f12");
    scene.fog = new THREE.Fog("#0d0f12", 5.5, 11);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 50);
    camera.position.set(0.35, 1.32, 3.35);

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
    controls.minDistance = 1.6;
    controls.maxDistance = 5.2;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.target.set(0, 0.96, 0);
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.4;
    controls.update();

    // Studio Lighting
    const ambient = new THREE.AmbientLight("#ffffff", 0.55);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight("#fff6e8", 2.1);
    keyLight.position.set(2.8, 4.2, 3.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight("#b8d4ff", 0.75);
    fillLight.position.set(-3.0, 2.2, 1.5);
    scene.add(fillLight);

    const rimLight = new THREE.SpotLight("#f59e0b", 2.4, 10, Math.PI / 4, 0.6);
    rimLight.position.set(-1.5, 3.0, -2.8);
    scene.add(rimLight);

    // Architectural Pedestal
    const pedestalGroup = new THREE.Group();
    const baseMat = new THREE.MeshStandardMaterial({
      color: "#181a1f",
      roughness: 0.35,
      metalness: 0.6,
    });
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.08, 64), baseMat);
    baseDisc.position.y = -0.04;
    baseDisc.receiveShadow = true;
    pedestalGroup.add(baseDisc);

    const ringMat = new THREE.MeshStandardMaterial({
      color: "#f59e0b",
      emissive: "#d97706",
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.8,
    });
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.012, 16, 80), ringMat);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.002;
    pedestalGroup.add(glowRing);
    scene.add(pedestalGroup);

    // Materials
    const skinMat = new THREE.MeshStandardMaterial({
      color: "#d6cfc7", // Matte architectural ceramic mannequin
      roughness: 0.55,
      metalness: 0.06,
    });
    const jointMat = new THREE.MeshStandardMaterial({
      color: "#a8a29e",
      roughness: 0.4,
      metalness: 0.35,
    });
    const topMat = new THREE.MeshStandardMaterial({
      color: topColor,
      roughness: 0.72,
      metalness: 0.05,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(topColor).offsetHSL(0, 0, -0.06),
      roughness: 0.65,
      metalness: 0.08,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: pantsColor,
      roughness: 0.78,
      metalness: 0.04,
    });
    const shoeMat = new THREE.MeshStandardMaterial({
      color: shoeColor,
      roughness: 0.45,
      metalness: 0.08,
    });
    const shoeAccentMat = new THREE.MeshStandardMaterial({
      color: shoeAccentColor,
      roughness: 0.4,
      metalness: 0.12,
    });
    const soleMat = new THREE.MeshStandardMaterial({
      color: "#f3f4f6",
      roughness: 0.6,
      metalness: 0.02,
    });

    // Mannequin Root
    const character = new THREE.Group();

    // Head & Neck
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 32, 32), skinMat);
    head.scale.set(0.88, 1.12, 0.96);
    head.position.set(0, 1.72, 0.01);
    head.castShadow = true;
    character.add(head);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.11, 24), skinMat);
    neck.position.set(0, 1.57, 0);
    neck.castShadow = true;
    character.add(neck);

    // Torso (Top Garment)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.165, 0.52, 32), topMat);
    torso.scale.set(1.08, 1, 0.66);
    torso.position.set(0, 1.27, 0);
    torso.castShadow = true;
    torso.receiveShadow = true;
    character.add(torso);

    // Collar
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.024, 14, 32), collarMat);
    collar.rotation.x = Math.PI / 2 - 0.12;
    collar.position.set(0, 1.525, 0.005);
    character.add(collar);

    // Jacket Lapels / Zip vs Shirt Buttons
    const jacketTrimGroup = new THREE.Group();
    const zipperLine = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.48, 0.015),
      new THREE.MeshStandardMaterial({ color: "#cbd5e1", metalness: 0.7, roughness: 0.25 })
    );
    zipperLine.position.set(0, 1.27, 0.132);
    jacketTrimGroup.add(zipperLine);

    const pocketMat = collarMat;
    [-0.085, 0.085].forEach((px) => {
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.075, 0.014), pocketMat);
      pocket.position.set(px, 1.16, 0.125);
      jacketTrimGroup.add(pocket);
    });
    jacketTrimGroup.visible = topStyle === "jacket";
    character.add(jacketTrimGroup);

    const shirtButtonsGroup = new THREE.Group();
    const btnMat = new THREE.MeshStandardMaterial({ color: "#e5e7eb", roughness: 0.3, metalness: 0.2 });
    [1.44, 1.36, 1.28, 1.2, 1.12].forEach((by) => {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 12), btnMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, by, 0.135);
      shirtButtonsGroup.add(btn);
    });
    shirtButtonsGroup.visible = topStyle === "shirt";
    character.add(shirtButtonsGroup);

    // Arms & Sleeves (Left / Right)
    [-1, 1].forEach((side) => {
      const armGroup = new THREE.Group();
      armGroup.position.set(side * 0.245, 1.46, 0);
      armGroup.rotation.z = side * -0.11;

      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 20), topMat);
      shoulder.castShadow = true;
      armGroup.add(shoulder);

      const upperSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.27, 20), topMat);
      upperSleeve.position.set(0, -0.14, 0);
      upperSleeve.castShadow = true;
      armGroup.add(upperSleeve);

      const forearmSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.24, 20), topMat);
      forearmSleeve.position.set(side * -0.012, -0.37, 0.025);
      forearmSleeve.rotation.x = -0.14;
      forearmSleeve.castShadow = true;
      armGroup.add(forearmSleeve);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.04, 0.03, 20), collarMat);
      cuff.position.set(side * -0.015, -0.49, 0.042);
      cuff.rotation.x = -0.14;
      armGroup.add(cuff);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 16), skinMat);
      hand.scale.set(0.82, 1.35, 0.65);
      hand.position.set(side * -0.018, -0.54, 0.05);
      hand.castShadow = true;
      armGroup.add(hand);

      character.add(armGroup);
    });

    // Pelvis / Waistband
    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.168, 0.172, 0.045, 32),
      new THREE.MeshStandardMaterial({ color: "#1c1917", roughness: 0.4, metalness: 0.3 })
    );
    belt.scale.set(1.06, 1, 0.66);
    belt.position.set(0, 0.99, 0);
    character.add(belt);

    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.162, 0.14, 32), pantsMat);
    pelvis.scale.set(1.06, 1, 0.66);
    pelvis.position.set(0, 0.91, 0);
    pelvis.castShadow = true;
    character.add(pelvis);

    // Legs (Trousers) + Sneakers
    [-1, 1].forEach((side) => {
      const xOffset = side * 0.095;

      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.064, 0.39, 24), pantsMat);
      thigh.position.set(xOffset, 0.69, 0);
      thigh.castShadow = true;
      character.add(thigh);

      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.062, 18, 18), pantsMat);
      knee.position.set(xOffset, 0.49, 0.005);
      character.add(knee);

      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.061, 0.048, 0.36, 24), pantsMat);
      shin.position.set(xOffset, 0.30, 0);
      shin.castShadow = true;
      character.add(shin);

      const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.036, 0.05, 16), jointMat);
      ankle.position.set(xOffset, 0.11, 0);
      character.add(ankle);

      // Detailed 3D Sneaker
      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(xOffset, 0.045, 0.045);

      const midsole = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.032, 0.245), soleMat);
      midsole.position.set(0, -0.025, 0.01);
      midsole.castShadow = true;
      shoeGroup.add(midsole);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.068, 0.215), shoeMat);
      upper.position.set(0, 0.02, 0);
      upper.castShadow = true;
      shoeGroup.add(upper);

      const collarHigh = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.048, 0.06, 20), shoeAccentMat);
      collarHigh.position.set(0, 0.065, -0.055);
      collarHigh.castShadow = true;
      shoeGroup.add(collarHigh);

      const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.046, 18, 16), shoeAccentMat);
      toeCap.scale.set(1.0, 0.62, 1.35);
      toeCap.position.set(0, 0.008, 0.088);
      shoeGroup.add(toeCap);

      const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.045, 0.03), soleMat);
      tongue.rotation.x = -0.35;
      tongue.position.set(0, 0.068, 0.005);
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
      shirtButtonsGroup,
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

  // Update outfit colors & style live without recreating WebGL context
  useEffect(() => {
    const refs = sceneRefs.current;
    if (refs.topMat) refs.topMat.color.set(topColor);
    if (refs.collarMat) refs.collarMat.color.set(topColor).offsetHSL(0, 0, -0.06);
    if (refs.pantsMat) refs.pantsMat.color.set(pantsColor);
    if (refs.shoeMat) refs.shoeMat.color.set(shoeColor);
    if (refs.shoeAccentMat) refs.shoeAccentMat.color.set(shoeAccentColor);
    if (refs.jacketTrimGroup) refs.jacketTrimGroup.visible = topStyle === "jacket";
    if (refs.shirtButtonsGroup) refs.shirtButtonsGroup.visible = topStyle === "shirt";
  }, [topColor, topStyle, pantsColor, shoeColor, shoeAccentColor]);

  // Update autoRotate live
  useEffect(() => {
    if (sceneRefs.current.controls) {
      sceneRefs.current.controls.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // Move camera on preset click
  useEffect(() => {
    const { camera, controls } = sceneRefs.current;
    if (!camera || !controls) return;
    if (cameraPreset === "front") {
      camera.position.set(0.25, 1.32, 3.35);
      controls.target.set(0, 0.96, 0);
    } else if (cameraPreset === "side") {
      camera.position.set(3.2, 1.25, 0.25);
      controls.target.set(0, 0.96, 0);
    } else if (cameraPreset === "back") {
      camera.position.set(-0.2, 1.32, -3.35);
      controls.target.set(0, 0.96, 0);
    } else if (cameraPreset === "shoes") {
      camera.position.set(0.65, 0.42, 1.45);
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
