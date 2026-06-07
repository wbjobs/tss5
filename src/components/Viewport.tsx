import { useEffect, useRef, useState } from "react";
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
import { MeshData, Solid, MeasurementResult } from "../types";
import {
  getFaceFromIntersection,
  performMeasurement,
  FaceSelection,
} from "../utils/measurement";

type ToolMode = "select" | "measure";

interface ViewportProps {
  solids: Solid[];
  meshDataMap: { [id: string]: MeshData };
  selectedSolidId: string | null;
  onSolidSelect?: (id: string | null) => void;
  toolMode: ToolMode;
  onMeasurementComplete?: (result: MeasurementResult | null) => void;
  measurementResult?: MeasurementResult | null;
}

export default function Viewport({
  solids,
  meshDataMap,
  selectedSolidId,
  onSolidSelect,
  toolMode,
  onMeasurementComplete,
  measurementResult,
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
  const [selectedFaces, setSelectedFaces] = useState<[FaceSelection | null, FaceSelection | null]>([null, null]);
  const faceHighlightRef = useRef<THREE.Mesh | null>(null);
  const measurementLineRef = useRef<THREE.Line | null>(null);
  const measurementPointsRef = useRef<[THREE.Mesh | null, THREE.Mesh | null]>([null, null]);
  const measurementNormalLinesRef = useRef<[THREE.Line | null, THREE.Line | null]>([null, null]);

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
    if (toolMode !== "measure") {
      clearFaceHighlights();
      clearMeasurementVisuals();
      setSelectedFaces([null, null]);
    }
  }, [toolMode]);

  useEffect(() => {
    if (!measurementResult || !sceneRef.current) return;

    updateMeasurementVisuals(measurementResult);
  }, [measurementResult]);

  const clearFaceHighlights = () => {
    if (faceHighlightRef.current && sceneRef.current) {
      sceneRef.current.remove(faceHighlightRef.current);
      faceHighlightRef.current.geometry.dispose();
      (faceHighlightRef.current.material as THREE.Material).dispose();
      faceHighlightRef.current = null;
    }
  };

  const clearMeasurementVisuals = () => {
    if (!sceneRef.current) return;

    if (measurementLineRef.current) {
      sceneRef.current.remove(measurementLineRef.current);
      measurementLineRef.current.geometry.dispose();
      (measurementLineRef.current.material as THREE.Material).dispose();
      measurementLineRef.current = null;
    }

    measurementPointsRef.current.forEach((point) => {
      if (point && sceneRef.current) {
        sceneRef.current.remove(point);
        point.geometry.dispose();
        (point.material as THREE.Material).dispose();
      }
    });
    measurementPointsRef.current = [null, null];

    measurementNormalLinesRef.current.forEach((line) => {
      if (line && sceneRef.current) {
        sceneRef.current.remove(line);
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      }
    });
    measurementNormalLinesRef.current = [null, null];
  };

  const showFaceHighlight = (selection: FaceSelection) => {
    if (!sceneRef.current) return;

    clearFaceHighlights();

    const mesh = sceneObjectsRef.current[selection.solidId];
    if (!mesh) return;

    const geometry = mesh.geometry;
    const index = geometry.index;
    const positionAttribute = geometry.getAttribute("position");

    if (!positionAttribute) return;

    const faceIndex = selection.faceIndex;
    let v1: THREE.Vector3, v2: THREE.Vector3, v3: THREE.Vector3;

    if (index) {
      const i = faceIndex * 3;
      v1 = new THREE.Vector3().fromBufferAttribute(positionAttribute, index.getX(i));
      v2 = new THREE.Vector3().fromBufferAttribute(positionAttribute, index.getX(i + 1));
      v3 = new THREE.Vector3().fromBufferAttribute(positionAttribute, index.getX(i + 2));
    } else {
      const i = faceIndex * 3;
      v1 = new THREE.Vector3().fromBufferAttribute(positionAttribute, i);
      v2 = new THREE.Vector3().fromBufferAttribute(positionAttribute, i + 1);
      v3 = new THREE.Vector3().fromBufferAttribute(positionAttribute, i + 2);
    }

    v1.applyMatrix4(mesh.matrixWorld);
    v2.applyMatrix4(mesh.matrixWorld);
    v3.applyMatrix4(mesh.matrixWorld);

    const highlightGeometry = new THREE.BufferGeometry();
    const vertices = new Float32Array([
      v1.x, v1.y, v1.z,
      v2.x, v2.y, v2.z,
      v3.x, v3.y, v3.z,
    ]);
    highlightGeometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
    highlightGeometry.computeVertexNormals();

    const highlightMaterial = new THREE.MeshBasicMaterial({
      color: 0xffff00,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
    });

    const highlightMesh = new THREE.Mesh(highlightGeometry, highlightMaterial);
    sceneRef.current.add(highlightMesh);
    faceHighlightRef.current = highlightMesh;
  };

  const updateMeasurementVisuals = (result: MeasurementResult) => {
    if (!sceneRef.current) return;

    clearMeasurementVisuals();

    const pointA = new THREE.Vector3(result.pointA[0], result.pointA[1], result.pointA[2]);
    const pointB = new THREE.Vector3(result.pointB[0], result.pointB[1], result.pointB[2]);
    const normalA = new THREE.Vector3(result.normalA[0], result.normalA[1], result.normalA[2]);
    const normalB = new THREE.Vector3(result.normalB[0], result.normalB[1], result.normalB[2]);

    const lineGeometry = new THREE.BufferGeometry().setFromPoints([pointA, pointB]);
    const lineMaterial = new THREE.LineBasicMaterial({ color: 0x00ff00, linewidth: 2 });
    const line = new THREE.Line(lineGeometry, lineMaterial);
    sceneRef.current.add(line);
    measurementLineRef.current = line;

    const pointGeometry = new THREE.SphereGeometry(0.05, 16, 16);
    const pointMaterialA = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    const pointMaterialB = new THREE.MeshBasicMaterial({ color: 0x0000ff });

    const pointMeshA = new THREE.Mesh(pointGeometry, pointMaterialA);
    pointMeshA.position.copy(pointA);
    sceneRef.current.add(pointMeshA);
    measurementPointsRef.current[0] = pointMeshA;

    const pointMeshB = new THREE.Mesh(pointGeometry.clone(), pointMaterialB);
    pointMeshB.position.copy(pointB);
    sceneRef.current.add(pointMeshB);
    measurementPointsRef.current[1] = pointMeshB;

    const normalScale = 1.0;
    const normalEndA = pointA.clone().add(normalA.clone().multiplyScalar(normalScale));
    const normalEndB = pointB.clone().add(normalB.clone().multiplyScalar(normalScale));

    const normalGeometryA = new THREE.BufferGeometry().setFromPoints([pointA, normalEndA]);
    const normalMaterialA = new THREE.LineBasicMaterial({ color: 0xff0000 });
    const normalLineA = new THREE.Line(normalGeometryA, normalMaterialA);
    sceneRef.current.add(normalLineA);
    measurementNormalLinesRef.current[0] = normalLineA;

    const normalGeometryB = new THREE.BufferGeometry().setFromPoints([pointB, normalEndB]);
    const normalMaterialB = new THREE.LineBasicMaterial({ color: 0x0000ff });
    const normalLineB = new THREE.Line(normalGeometryB, normalMaterialB);
    sceneRef.current.add(normalLineB);
    measurementNormalLinesRef.current[1] = normalLineB;
  };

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
        const intersect = intersects[0];
        const clickedMesh = intersect.object as THREE.Mesh;
        const id = clickedMesh.userData.id;

        if (toolMode === "select") {
          onSolidSelect?.(id);
          clearFaceHighlights();
          clearMeasurementVisuals();
          setSelectedFaces([null, null]);
        } else if (toolMode === "measure") {
          const faceSelection = getFaceFromIntersection(intersect, clickedMesh);
          if (faceSelection) {
            setSelectedFaces((prev) => {
              const newFaces: [FaceSelection | null, FaceSelection | null] = [
                prev[1],
                faceSelection,
              ];

              if (newFaces[0] && newFaces[1]) {
                showFaceHighlight(newFaces[1]);

                const result = performMeasurement(
                  newFaces[0],
                  newFaces[1],
                  sceneObjectsRef.current
                );

                if (result) {
                  const convertedResult: MeasurementResult = {
                    distance: result.distance,
                    angle: result.angle,
                    pointA: [result.pointA.x, result.pointA.y, result.pointA.z],
                    pointB: [result.pointB.x, result.pointB.y, result.pointB.z],
                    normalA: [result.normalA.x, result.normalA.y, result.normalA.z],
                    normalB: [result.normalB.x, result.normalB.y, result.normalB.z],
                    solidIdA: result.solidIdA,
                    solidIdB: result.solidIdB,
                  };
                  onMeasurementComplete?.(convertedResult);
                  updateMeasurementVisuals(convertedResult);
                }
              } else {
                showFaceHighlight(faceSelection);
                onMeasurementComplete?.(null);
                clearMeasurementVisuals();
              }

              return newFaces;
            });
          }
        }
      } else {
        if (toolMode === "select") {
          onSolidSelect?.(null);
        }
        clearFaceHighlights();
        clearMeasurementVisuals();
        setSelectedFaces([null, null]);
        onMeasurementComplete?.(null);
      }
    };

    const container = containerRef.current;
    container.addEventListener("click", handleClick);

    return () => {
      container.removeEventListener("click", handleClick);
    };
  }, [onSolidSelect, toolMode, onMeasurementComplete]);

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
        {toolMode === "measure" && (
          <span className="measure-mode-indicator">
            测量模式: 点击 {selectedFaces[0] ? "第二个" : "第一个"} 面
          </span>
        )}
      </div>
    </div>
  );
}
