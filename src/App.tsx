import { useState, useCallback, useEffect, useRef } from "react";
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
  SceneState,
  MeasurementResult as MeasurementResultType,
  generateId,
  DEFAULT_COLORS,
} from "./types";
import {
  createSolid,
  updateSolid,
  deleteSolid,
  performCsgWithMeshes,
} from "./tauriApi";
import { useHistory } from "./hooks/useHistory";

type ToolMode = "select" | "measure";

function App() {
  const [solids, setSolids] = useState<Solid[]>([]);
  const [meshDataMap, setMeshDataMap] = useState<{ [id: string]: MeshData }>({});
  const [selectedSolidId, setSelectedSolidId] = useState<string | null>(null);
  const [nextColorIndex, setNextColorIndex] = useState(0);
  const [toolMode, setToolMode] = useState<ToolMode>("select");
  const [measurementResult, setMeasurementResult] = useState<MeasurementResultType | null>(null);
  const [isUndoingRedoing, setIsUndoingRedoing] = useState(false);
  const pushStateTimeoutRef = useRef<number | null>(null);

  const getSceneState = useCallback((): SceneState => {
    return {
      solids: [...solids],
      selectedSolidId,
      nextColorIndex,
    };
  }, [solids, selectedSolidId, nextColorIndex]);

  const {
    canUndo,
    canRedo,
    historyCount,
    pushState,
    undo,
    redo,
    isSerializing,
  } = useHistory<SceneState>(getSceneState());

  const schedulePushState = useCallback(
    (state?: SceneState, debounceMs: number = 500) => {
      if (isUndoingRedoing) return;

      if (pushStateTimeoutRef.current) {
        clearTimeout(pushStateTimeoutRef.current);
      }

      pushStateTimeoutRef.current = window.setTimeout(() => {
        const stateToPush = state || getSceneState();
        pushState(stateToPush, 0);
      }, debounceMs);
    },
    [isUndoingRedoing, getSceneState, pushState]
  );

  const applySceneState = useCallback(
    async (state: SceneState) => {
      setIsUndoingRedoing(true);
      try {
        setSolids(state.solids);
        setSelectedSolidId(state.selectedSolidId);
        setNextColorIndex(state.nextColorIndex);

        const newMeshDataMap: { [id: string]: MeshData } = {};
        for (const solid of state.solids) {
          if (meshDataMap[solid.id]) {
            newMeshDataMap[solid.id] = meshDataMap[solid.id];
          } else {
            try {
              const meshData = await createSolid({
                id: solid.id,
                geometry: solid.geometry,
                transform: solid.transform,
              });
              newMeshDataMap[solid.id] = meshData;
            } catch (error) {
              console.error("Failed to recreate mesh:", error);
            }
          }
        }
        setMeshDataMap(newMeshDataMap);
      } finally {
        setIsUndoingRedoing(false);
      }
    },
    [meshDataMap]
  );

  const handleUndo = useCallback(async () => {
    if (!canUndo || isUndoingRedoing) return;
    const prevState = await undo();
    if (prevState) {
      await applySceneState(prevState);
    }
  }, [canUndo, isUndoingRedoing, undo, applySceneState]);

  const handleRedo = useCallback(async () => {
    if (!canRedo || isUndoingRedoing) return;
    const nextState = await redo();
    if (nextState) {
      await applySceneState(nextState);
    }
  }, [canRedo, isUndoingRedoing, redo, applySceneState]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === "z" && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
        } else if (
          (e.key === "y") ||
          (e.key === "z" && e.shiftKey)
        ) {
          e.preventDefault();
          handleRedo();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleUndo, handleRedo]);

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
        schedulePushState({
          solids: [...solids, newSolid],
          selectedSolidId: id,
          nextColorIndex: nextColorIndex + 1,
        });
      } catch (error) {
        console.error("Failed to create solid:", error);
      }
    },
    [solids.length, nextColorIndex, schedulePushState]
  );

  const updateSelectedSolidGeometry = useCallback(
    async (geometry: GeometryParams) => {
      if (!selectedSolid) return;

      const updatedSolid = { ...selectedSolid, geometry };

      try {
        const meshData = await updateSolid({
          id: selectedSolid.id,
          geometry,
        });
        const newSolids = solids.map((s) =>
          s.id === selectedSolid.id ? updatedSolid : s
        );
        setSolids(newSolids);
        setMeshDataMap((prev) => ({ ...prev, [selectedSolid.id]: meshData }));
        schedulePushState({
          solids: newSolids,
          selectedSolidId,
          nextColorIndex,
        });
      } catch (error) {
        console.error("Failed to update solid:", error);
      }
    },
    [selectedSolid, selectedSolidId, solids, nextColorIndex, schedulePushState]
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
        const newSolids = solids.map((s) =>
          s.id === selectedSolid.id ? updatedSolid : s
        );
        setSolids(newSolids);
        setMeshDataMap((prev) => ({ ...prev, [selectedSolid.id]: meshData }));
        schedulePushState({
          solids: newSolids,
          selectedSolidId,
          nextColorIndex,
        });
      } catch (error) {
        console.error("Failed to update solid:", error);
      }
    },
    [selectedSolid, selectedSolidId, solids, nextColorIndex, schedulePushState]
  );

  const handleDeleteSolid = useCallback(
    async (id: string) => {
      try {
        await deleteSolid(id);
        const newSolids = solids.filter((s) => s.id !== id);
        const newMeshDataMap = { ...meshDataMap };
        delete newMeshDataMap[id];
        const newSelectedId = selectedSolidId === id ? null : selectedSolidId;

        setSolids(newSolids);
        setMeshDataMap(newMeshDataMap);
        if (selectedSolidId === id) {
          setSelectedSolidId(null);
        }
        schedulePushState({
          solids: newSolids,
          selectedSolidId: newSelectedId,
          nextColorIndex,
        });
      } catch (error) {
        console.error("Failed to delete solid:", error);
      }
    },
    [solids, meshDataMap, selectedSolidId, nextColorIndex, schedulePushState]
  );

  const handleToggleVisibility = useCallback(
    (id: string) => {
      const newSolids = solids.map((s) =>
        s.id === id ? { ...s, visible: !s.visible } : s
      );
      setSolids(newSolids);
      schedulePushState({
        solids: newSolids,
        selectedSolidId,
        nextColorIndex,
      });
    },
    [solids, selectedSolidId, nextColorIndex, schedulePushState]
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

        const newSolids = solids
          .map((s) => (s.id === solidAId ? updatedSolid : s))
          .filter((s) => s.id !== solidBId);

        const newMeshDataMap = {
          ...meshDataMap,
          [solidAId]: resultMesh,
        };
        delete newMeshDataMap[solidBId];

        await deleteSolid(solidBId);

        setSolids(newSolids);
        setMeshDataMap(newMeshDataMap);
        schedulePushState({
          solids: newSolids,
          selectedSolidId: solidAId,
          nextColorIndex,
        });
      } catch (error) {
        console.error("CSG operation failed:", error);
        throw error;
      }
    },
    [meshDataMap, solids, nextColorIndex, schedulePushState]
  );

  const handleMeasurementComplete = useCallback(
    (result: MeasurementResultType | null) => {
      setMeasurementResult(result);
    },
    []
  );

  const clearMeasurement = useCallback(() => {
    setMeasurementResult(null);
  }, []);

  return (
    <div className="app-container">
      <Viewport
        solids={solids}
        meshDataMap={meshDataMap}
        selectedSolidId={selectedSolidId}
        onSolidSelect={setSelectedSolidId}
        toolMode={toolMode}
        onMeasurementComplete={handleMeasurementComplete}
        measurementResult={measurementResult}
      />

      <div className="sidebar">
        <div className="sidebar-header">Tauri CAD</div>

        <div className="sidebar-section">
          <div className="section-title">工具</div>
          <div className="btn-group">
            <button
              className={`btn ${toolMode === "select" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => {
                setToolMode("select");
                clearMeasurement();
              }}
            >
              选择
            </button>
            <button
              className={`btn ${toolMode === "measure" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => {
                setToolMode("measure");
                clearMeasurement();
              }}
            >
              测量
            </button>
          </div>
        </div>

        <div className="sidebar-section">
          <div className="section-title">历史</div>
          <div className="btn-group">
            <button
              className="btn btn-secondary"
              onClick={handleUndo}
              disabled={!canUndo || isUndoingRedoing}
            >
              ↶ 撤销
            </button>
            <button
              className="btn btn-secondary"
              onClick={handleRedo}
              disabled={!canRedo || isUndoingRedoing}
            >
              ↷ 重做
            </button>
          </div>
          <div className="info-text">
            历史记录: {historyCount} / 20
            {isSerializing && " (保存中...)"}
          </div>
        </div>

        {measurementResult && (
          <div className="sidebar-section">
            <div className="section-title">测量结果</div>
            <div className="measurement-result">
              <div className="measurement-item">
                <span className="measurement-label">最短距离:</span>
                <span className="measurement-value">
                  {measurementResult.distance.toFixed(4)}
                </span>
              </div>
              <div className="measurement-item">
                <span className="measurement-label">夹角:</span>
                <span className="measurement-value">
                  {measurementResult.angle.toFixed(2)}°
                </span>
              </div>
              <div className="measurement-item">
                <span className="measurement-label">物体 A:</span>
                <span className="measurement-value">
                  {solids.find((s) => s.id === measurementResult.solidIdA)?.name ||
                    measurementResult.solidIdA}
                </span>
              </div>
              <div className="measurement-item">
                <span className="measurement-label">物体 B:</span>
                <span className="measurement-value">
                  {solids.find((s) => s.id === measurementResult.solidIdB)?.name ||
                    measurementResult.solidIdB}
                </span>
              </div>
            </div>
            <button className="btn btn-secondary btn-small" onClick={clearMeasurement}>
              清除测量
            </button>
          </div>
        )}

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

        {selectedSolid && toolMode === "select" && (
          <div className="sidebar-section">
            <div className="section-title">参数编辑: {selectedSolid.name}</div>
            <GeometryEditor
              geometry={selectedSolid.geometry}
              onChange={updateSelectedSolidGeometry}
            />
          </div>
        )}

        {selectedSolid && toolMode === "select" && (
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
