// @ts-nocheck
import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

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
 * Creates a smooth, anatomically proportioned, completely featureless human head geometry.
 * Follows natural skull, temples, cheek plane, jawline, and chin proportions with zero
 * facial features (no eyes, nose, mouth, ears) — exactly like a high-end luxury fashion mannequin.
 */
function createSeamlessFacelessHead() {
  const slices = [
    { y: -0.072, rx: 0.001, rz: 0.001, z: 0.034 }, // neck junction
    { y: -0.058, rx: 0.035, rz: 0.045, z: 0.029 }, // chin contour
    { y: -0.028, rx: 0.058, rz: 0.074, z: 0.022 }, // jawline curve
    { y: 0.015, rx: 0.070, rz: 0.089, z: 0.016 },  // cheekbone plane
    { y: 0.068, rx: 0.074, rz: 0.096, z: 0.010 },  // temples / forehead
    { y: 0.118, rx: 0.069, rz: 0.091, z: 0.004 },  // upper cranium
    { y: 0.156, rx: 0.047, rz: 0.061, z: 0.002 },  // crown slope
    { y: 0.174, rx: 0.001, rz: 0.001, z: 0.002 },  // skull apex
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
 * Realistic Faceless 3D Human Fashion Model:
 * - Real human anatomy: natural shoulder slope, human arms, 5-finger hands, natural legs and posture.
 * - Smooth, seamless, completely featureless head in warm beige human skin (no eyes/nose/mouth/ears).
 * - Real tailored garments with dynamic color customization and realistic fabric rendering.
 * - OrbitControls 360° interactive rotation, preset camera angles, and luxury studio lighting.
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
  const [loadingModel, setLoadingModel] = useState(true);
  const sceneRefs = useRef<{
    camera?: THREE.PerspectiveCamera;
    controls?: OrbitControls;
    topMat?: THREE.MeshStandardMaterial;
    pantsMat?: THREE.MeshStandardMaterial;
    shoeMat?: THREE.MeshStandardMaterial;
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
    const hemiLight = new THREE.HemisphereLight("#fffaf2", "#27272a", 0.95);
    scene.add(hemiLight);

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

    // Warm Natural Beige Human Skin Material (consistent across head, neck, and hands)
    const skinMat = new THREE.MeshStandardMaterial({
      color: "#d9b398",
      roughness: 0.64,
      metalness: 0.02,
    });

    const topMat = new THREE.MeshStandardMaterial({
      color: topColor,
      roughness: topStyle === "shirt" ? 0.86 : 0.76,
      metalness: 0.02,
    });

    const pantsMat = new THREE.MeshStandardMaterial({
      color: pantsColor,
      roughness: 0.86,
      metalness: 0.02,
    });

    const shoeMat = new THREE.MeshStandardMaterial({
      color: shoeColor,
      roughness: 0.52,
      metalness: 0.05,
    });

    sceneRefs.current = { camera, controls, topMat, pantsMat, shoeMat };

    let disposed = false;
    const loader = new GLTFLoader();
    loader.load(
      "/models/mannequin.glb",
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;

        // Normalize model height to 1.76m standing cleanly on the glass pedestal (y = 0.016)
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = 1.76 / (size.y || 1.76);
        model.scale.setScalar(scale);

        box.setFromObject(model);
        const center = new THREE.Vector3();
        box.getCenter(center);
        model.position.set(-center.x, 0.016 - box.min.y, -center.z);

        model.traverse((obj: any) => {
          if (!obj.isMesh) return;
          const name = obj.name || "";

          // Hide all facial features, eyes, teeth, beard, and headwear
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
          } else if (name === "Wolf3D_Outfit_Bottom") {
            if (origNormal) pantsMat.normalMap = origNormal;
            pantsMat.needsUpdate = true;
            obj.material = pantsMat;
          } else if (name === "Wolf3D_Outfit_Footwear") {
            if (origNormal) shoeMat.normalMap = origNormal;
            shoeMat.needsUpdate = true;
            obj.material = shoeMat;
          }
        });

        // Attach seamless, featureless human head directly to the Head bone and bridge neck cleanly
        const neckBone = model.getObjectByName("Neck");
        if (neckBone) {
          const neckBridge = new THREE.Mesh(
            new THREE.CylinderGeometry(0.048, 0.058, 0.14, 32),
            skinMat
          );
          neckBridge.position.set(0, 0.055, -0.002);
          neckBridge.castShadow = true;
          neckBridge.receiveShadow = true;
          neckBone.add(neckBridge);
        }

        const headBone = model.getObjectByName("Head");
        if (headBone) {
          const smoothHead = new THREE.Mesh(createSeamlessFacelessHead(), skinMat);
          smoothHead.castShadow = true;
          smoothHead.receiveShadow = true;
          smoothHead.position.set(0, 0.024, 0.004);
          headBone.add(smoothHead);
        }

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

  useEffect(() => {
    const refs = sceneRefs.current;
    if (refs.topMat) {
      refs.topMat.color.set(topColor);
      refs.topMat.roughness = topStyle === "shirt" ? 0.88 : 0.74;
    }
    if (refs.pantsMat) refs.pantsMat.color.set(pantsColor);
    if (refs.shoeMat) refs.shoeMat.color.set(shoeColor);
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
