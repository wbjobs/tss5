import { useState } from "react";
import { Solid, CsgOperationType, MeshData } from "../types";

interface CsgPanelProps {
  solids: Solid[];
  meshDataMap: { [id: string]: MeshData };
  onPerformCsg: (
    operation: CsgOperationType,
    solidAId: string,
    solidBId: string
  ) => Promise<void>;
}

export default function CsgPanel({
  solids,
  onPerformCsg,
}: CsgPanelProps) {
  const [operation, setOperation] = useState<CsgOperationType>("Union");
  const [solidA, setSolidA] = useState<string>("");
  const [solidB, setSolidB] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);

  const handlePerformCsg = async () => {
    if (!solidA || !solidB || solidA === solidB) return;

    setIsProcessing(true);
    try {
      await onPerformCsg(operation, solidA, solidB);
    } finally {
      setIsProcessing(false);
    }
  };

  const operationLabels: { [key in CsgOperationType]: string } = {
    Union: "并集 (A ∪ B)",
    Intersection: "交集 (A ∩ B)",
    Difference: "差集 (A - B)",
  };

  return (
    <div className="csg-section">
      <div className="section-title">布尔运算</div>

      <select
        className="select-control"
        value={operation}
        onChange={(e) => setOperation(e.target.value as CsgOperationType)}
      >
        <option value="Union">{operationLabels.Union}</option>
        <option value="Intersection">{operationLabels.Intersection}</option>
        <option value="Difference">{operationLabels.Difference}</option>
      </select>

      <select
        className="select-control"
        value={solidA}
        onChange={(e) => setSolidA(e.target.value)}
      >
        <option value="">选择物体 A</option>
        {solids.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>

      <select
        className="select-control"
        value={solidB}
        onChange={(e) => setSolidB(e.target.value)}
      >
        <option value="">选择物体 B</option>
        {solids
          .filter((s) => s.id !== solidA)
          .map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
      </select>

      <button
        className="btn btn-success"
        onClick={handlePerformCsg}
        disabled={!solidA || !solidB || solidA === solidB || isProcessing}
        style={{ width: "100%" }}
      >
        {isProcessing ? (
          <>
            <span className="loading" />
            计算中...
          </>
        ) : (
          "执行运算"
        )}
      </button>

      <p className="info-text">
        提示: 运算结果将替换物体 A。差集会保留 A 减去 B 的部分。
      </p>
    </div>
  );
}
