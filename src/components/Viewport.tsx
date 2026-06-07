import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  initScene,
  animate,
  handleResize,
  cleanupScene,
  createMeshFromData,
  updateMeshGeometry,
  updateMeshColor,
  SceneObjects,
} from "../threeUtils";
import { MeshData, Solid } from "../types";

interface ViewportProps {
  solids: Solid[];
  meshDataMap: { [id: string]: MeshData };
  selectedSolidId: string | null;
  onSolidSelect?: (id: string | null) => void;
}

export default function Viewport({
  solids,
  meshDataMap,
  selectedSolidId,
  onSolidSelect,
}: ViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const sceneObjectsRef = useRef<SceneObjects>({});
  const cleanupRef = useRef<(() => void) | null>(null);
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster());
  const mouseRef = useRef<THREE.Vector2>(new THREE.Vector2());

  useEffect(() => {
    if (!containerRef.current) return;

    const { scene, camera, renderer, controls } = initScene(containerRef.current);
    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    controlsRef.current = controls;

    const stopAnimation = animate(renderer, scene, camera, controls);
    cleanupRef.current = stopAnimation;

    const handleWindowResize = () => {
      if (camera && renderer && containerRef.current) {
        handleResize(camera, renderer, containerRef.current);
      }
    };
    window.addEventListener("resize", handleWindowResize);

    return () => {
      window.removeEventListener("resize", handleWindowResize);
      stopAnimation();
      cleanupScene(renderer, containerRef.current!, sceneObjectsRef.current);
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      controlsRef.current = null;
      sceneObjectsRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (!sceneRef.current) return;

    const currentIds = new Set(solids.map((s) => s.id));

    Object.keys(sceneObjectsRef.current).forEach((id) => {
      if (!currentIds.has(id)) {
        const mesh = sceneObjectsRef.current[id];
        sceneRef.current!.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        delete sceneObjectsRef.current[id];
      }
    });

    solids.forEach((solid) => {
      const meshData = meshDataMap[solid.id];
      if (!meshData) return;

      let mesh = sceneObjectsRef.current[solid.id];

      if (!mesh) {
        mesh = createMeshFromData(meshData, solid.color);
        mesh.userData.id = solid.id;
        sceneObjectsRef.current[solid.id] = mesh;
        sceneRef.current!.add(mesh);
      } else {
        updateMeshGeometry(mesh, meshData);
        updateMeshColor(mesh, solid.color);
      }

      mesh.visible = solid.visible;

      const isSelected = selectedSolidId === solid.id;
      if (mesh.material instanceof THREE.MeshStandardMaterial) {
        mesh.material.emissive = isSelected
          ? new THREE.Color(0xe94560).multiplyScalar(0.3)
          : new THREE.Color(0x000000);
        mesh.material.emissiveIntensity = isSelected ? 1 : 0;
      }
    });
  }, [solids, meshDataMap, selectedSolidId]);

  useEffect(() => {
    if (!containerRef.current || !sceneRef.current || !cameraRef.current) return;

    const handleClick = (event: MouseEvent) => {
      const rect = containerRef.current!.getBoundingClientRect();
      mouseRef.current.x =
        ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouseRef.current.y =
        -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycasterRef.current.setFromCamera(
        mouseRef.current,
        cameraRef.current!
      );

      const meshes = Object.values(sceneObjectsRef.current).filter(
        (m) => m.visible
      );
      const intersects = raycasterRef.current.intersectObjects(meshes);

      if (intersects.length > 0) {
        const clickedMesh = intersects[0].object as THREE.Mesh;
        const id = clickedMesh.userData.id;
        onSolidSelect?.(id);
      } else {
        onSolidSelect?.(null);
      }
    };

    const container = containerRef.current;
    container.addEventListener("click", handleClick);

    return () => {
      container.removeEventListener("click", handleClick);
    };
  }, [onSolidSelect]);

  const totalTriangles = solids.reduce((sum, solid) => {
    const meshData = meshDataMap[solid.id];
    return sum + (meshData?.triangle_count || 0);
  }, 0);

  const totalVertices = solids.reduce((sum, solid) => {
    const meshData = meshDataMap[solid.id];
    return sum + (meshData?.vertices.length || 0) / 3;
  }, 0);

  return (
    <div className="viewport-container">
      <div ref={containerRef} className="canvas-container" />
      <div className="viewport-info">
        <span>三角形: {totalTriangles.toLocaleString()}</span>
        <span>顶点: {Math.round(totalVertices).toLocaleString()}</span>
        <span>物体: {solids.length}</span>
      </div>
    </div>
  );
}
