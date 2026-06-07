import { useState, useCallback } from "react";
import Viewport from "./components/Viewport";
import SolidList from "./components/SolidList";
import GeometryEditor from "./components/GeometryEditor";
import TransformEditor from "./components/TransformEditor";
import CsgPanel from "./components/CsgPanel";
import ExportPanel from "./components/ExportPanel";
import {
  Solid,
  GeometryParams,
  Transform,
  MeshData,
  CsgOperationType,
  GeometryType,
  generateId,
  DEFAULT_COLORS,
} from "./types";
import {
  createSolid,
  updateSolid,
  deleteSolid,
  performCsgWithMeshes,
} from "./tauriApi";

function App() {
  const [solids, setSolids] = useState<Solid[]>([]);
  const [meshDataMap, setMeshDataMap] = useState<{ [id: string]: MeshData }>({});
  const [selectedSolidId, setSelectedSolidId] = useState<string | null>(null);
  const [nextColorIndex, setNextColorIndex] = useState(0);

  const selectedSolid = solids.find((s) => s.id === selectedSolidId) || null;

  const createNewSolid = useCallback(
    async (type: GeometryType) => {
      const id = generateId();
      const color = DEFAULT_COLORS[nextColorIndex % DEFAULT_COLORS.length];
      setNextColorIndex((prev) => prev + 1);

      let geometry: GeometryParams;
      let name: string;

      const offset = (solids.length % 3) * 3;

      switch (type) {
        case "Box":
          name = `长方体 ${solids.length + 1}`;
          geometry = {
            type: "Box",
            params: { width: 2, height: 2, depth: 2 },
          };
          break;
        case "Sphere":
          name = `球体 ${solids.length + 1}`;
          geometry = {
            type: "Sphere",
            params: { radius: 1.2, segments: 32 },
          };
          break;
        case "Cylinder":
          name = `圆柱体 ${solids.length + 1}`;
          geometry = {
            type: "Cylinder",
            params: {
              radius_top: 1,
              radius_bottom: 1,
              height: 2.5,
              radial_segments: 32,
              height_segments: 1,
            },
          };
          break;
      }

      const transform: Transform = {
        position: [offset - 3, 1, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      };

      const newSolid: Solid = {
        id,
        name,
        geometry,
        transform,
        visible: true,
        color,
      };

      try {
        const meshData = await createSolid({ id, geometry, transform });
        setSolids((prev) => [...prev, newSolid]);
        setMeshDataMap((prev) => ({ ...prev, [id]: meshData }));
        setSelectedSolidId(id);
      } catch (error) {
        console.error("Failed to create solid:", error);
      }
    },
    [solids.length, nextColorIndex]
  );

  const updateSelectedSolidGeometry = useCallback(
    async (geometry: GeometryParams) => {
    if (!selectedSolid) return;

    const updatedSolid = { ...selectedSolid, geometry };

    try {
      const meshData = await updateSolid({
        id: selectedSolid.id, geometry });
      setSolids((prev) =>
        prev.map((s) => (s.id === selectedSolid.id ? updatedSolid : s))
      );
      setMeshDataMap((prev) => ({ ...prev, [selectedSolid.id]: meshData }));
    } catch (error) {
      console.error("Failed to update solid:", error);
    }
  },
    [selectedSolid]
  );

  const updateSelectedSolidTransform = useCallback(
    async (transform: Transform) => {
    if (!selectedSolid) return;

    const updatedSolid = { ...selectedSolid, transform };

    try {
      const meshData = await updateSolid({
        id: selectedSolid.id,
        transform,
      });
      setSolids((prev) =>
        prev.map((s) => (s.id === selectedSolid.id ? updatedSolid : s))
      );
      setMeshDataMap((prev) => ({ ...prev, [selectedSolid.id]: meshData }));
    } catch (error) {
      console.error("Failed to update solid:", error);
    }
  },
    [selectedSolid]
  );

  const handleDeleteSolid = useCallback(
    async (id: string) => {
      try {
        await deleteSolid(id);
        setSolids((prev) => prev.filter((s) => s.id !== id));
        setMeshDataMap((prev) => {
          const newMap = { ...prev };
          delete newMap[id];
          return newMap;
        });
        if (selectedSolidId === id) {
          setSelectedSolidId(null);
        }
      } catch (error) {
        console.error("Failed to delete solid:", error);
      }
    },
    [selectedSolidId]
  );

  const handleToggleVisibility = useCallback(
    (id: string) => {
      setSolids((prev) =>
        prev.map((s) =>
          s.id === id ? { ...s, visible: !s.visible } : s
        )
      );
    },
    []
  );

  const handlePerformCsg = useCallback(
    async (
      operation: CsgOperationType,
      solidAId: string,
      solidBId: string
    ) => {
      const meshA = meshDataMap[solidAId];
      const meshB = meshDataMap[solidBId];
      if (!meshA || !meshB) return;

      const solidA = solids.find((s) => s.id === solidAId);
      if (!solidA) return;

      try {
        const resultMesh = await performCsgWithMeshes(
          operation,
          meshA,
          meshB,
          solidAId
        );

        const operationNames = {
          Union: "并集",
          Intersection: "交集",
          Difference: "差集",
        }[operation];

        const updatedSolid: Solid = {
          ...solidA,
          name: `${solidA.name} (${operationNames})`,
        };

        setSolids((prev) =>
          prev.map((s) => (s.id === solidAId ? updatedSolid : s))
        );
        setMeshDataMap((prev) => ({ ...prev, [solidAId]: resultMesh }));

        await deleteSolid(solidBId);
        setSolids((prev) => prev.filter((s) => s.id !== solidBId));
        setMeshDataMap((prev) => {
          const newMap = { ...prev };
          delete newMap[solidBId];
          return newMap;
        });
      } catch (error) {
        console.error("CSG operation failed:", error);
        throw error;
      }
    },
    [meshDataMap, solids]
  );

  return (
    <div className="app-container">
      <Viewport
        solids={solids}
        meshDataMap={meshDataMap}
        selectedSolidId={selectedSolidId}
        onSolidSelect={setSelectedSolidId}
      />

      <div className="sidebar">
        <div className="sidebar-header">Tauri CAD</div>

        <div className="sidebar-section">
          <div className="section-title">创建物体</div>
          <div className="btn-group">
            <button
              className="btn btn-primary"
              onClick={() => createNewSolid("Box")}
            >
              长方体
            </button>
            <button
              className="btn btn-primary"
              onClick={() => createNewSolid("Sphere")}
            >
              球体
            </button>
            <button
              className="btn btn-primary"
              onClick={() => createNewSolid("Cylinder")}
            >
              圆柱体
            </button>
          </div>
        </div>

        <div className="sidebar-section">
          <div className="section-title">物体列表</div>
          <SolidList
            solids={solids}
            selectedId={selectedSolidId}
            onSelect={setSelectedSolidId}
            onToggleVisibility={handleToggleVisibility}
            onDelete={handleDeleteSolid}
          />
        </div>

        {selectedSolid && (
          <div className="sidebar-section">
            <div className="section-title">
              参数编辑: {selectedSolid.name}</div>
            <GeometryEditor
              geometry={selectedSolid.geometry}
              onChange={updateSelectedSolidGeometry}
            />
          </div>
        )}

        {selectedSolid && (
          <div className="sidebar-section">
            <div className="section-title">变换</div>
            <TransformEditor
              transform={selectedSolid.transform}
              onChange={updateSelectedSolidTransform}
            />
          </div>
        )}

        <div className="sidebar-section">
          <CsgPanel
            solids={solids}
            meshDataMap={meshDataMap}
            onPerformCsg={handlePerformCsg}
          />
        </div>

        <div className="sidebar-section">
          <ExportPanel solids={solids} meshDataMap={meshDataMap} />
        </div>
      </div>
    </div>
  );
}

export default App;
