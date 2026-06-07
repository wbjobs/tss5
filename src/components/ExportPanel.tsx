import { useState } from "react";
import { save } from "@tauri-apps/api/dialog";
import { Solid, MeshData } from "../types";
import { exportMeshDataToStl } from "../tauriApi";

interface ExportPanelProps {
  solids: Solid[];
  meshDataMap: { [id: string]: MeshData };
}

export default function ExportPanel({ solids, meshDataMap }: ExportPanelProps) {
  const [selectedSolid, setSelectedSolid] = useState<string>("");
  const [binaryFormat, setBinaryFormat] = useState(true);
  const [exportStatus, setExportStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    if (!selectedSolid) return;

    const meshData = meshDataMap[selectedSolid];
    if (!meshData) return;

    const solid = solids.find((s) => s.id === selectedSolid);
    if (!solid) return;

    setExportStatus(null);
    setIsExporting(true);

    try {
      const filePath = await save({
        defaultPath: `${solid.name}.stl`,
        filters: [
          {
            name: "STL Files",
            extensions: ["stl"],
          },
        ],
      });

      if (filePath) {
        await exportMeshDataToStl(meshData, filePath, binaryFormat);
        setExportStatus({
          type: "success",
          message: `导出成功: ${filePath}`,
        });
      }
    } catch (error) {
      setExportStatus({
        type: "error",
        message: `导出失败: ${error}`,
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <>
      <div className="section-title">导出 STL</div>

      <select
        className="select-control"
        value={selectedSolid}
        onChange={(e) => setSelectedSolid(e.target.value)}
      >
        <option value="">选择要导出的物体</option>
        {solids.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} ({meshDataMap[s.id]?.triangle_count || 0} 三角形)
          </option>
        ))}
      </select>

      <div className="export-options">
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={binaryFormat}
            onChange={(e) => setBinaryFormat(e.target.checked)}
          />
          二进制格式 (推荐)
        </label>
      </div>

      <button
        className="btn btn-success"
        onClick={handleExport}
        disabled={!selectedSolid || isExporting}
        style={{ width: "100%" }}
      >
        {isExporting ? (
          <>
            <span className="loading" />
            导出中...
          </>
        ) : (
          "导出 STL 文件"
        )}
      </button>

      {exportStatus && (
        <div className={`export-status ${exportStatus.type}`}>
          {exportStatus.message}
        </div>
      )}
    </>
  );
}
