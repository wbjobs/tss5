import { Solid } from "../types";

interface SolidListProps {
  solids: Solid[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onDelete: (id: string) => void;
}

export default function SolidList({
  solids,
  selectedId,
  onSelect,
  onToggleVisibility,
  onDelete,
}: SolidListProps) {
  if (solids.length === 0) {
    return <div className="empty-state">暂无物体，点击上方按钮创建</div>;
  }

  return (
    <ul className="solid-list">
      {solids.map((solid) => (
        <li
          key={solid.id}
          className={`solid-item ${selectedId === solid.id ? "selected" : ""}`}
          onClick={() => onSelect(solid.id)}
        >
          <div
            className="solid-color"
            style={{ backgroundColor: solid.color }}
          />
          <span className="solid-name">{solid.name}</span>
          <div className="solid-actions" onClick={(e) => e.stopPropagation()}>
            <button
              className={`visibility-btn ${solid.visible ? "visible" : ""}`}
              onClick={() => onToggleVisibility(solid.id)}
              title={solid.visible ? "隐藏" : "显示"}
            >
              {solid.visible ? "👁" : "🙈"}
            </button>
            <button
              className="visibility-btn"
              onClick={() => onDelete(solid.id)}
              title="删除"
              style={{ color: "#d94a4a" }}
            >
              🗑
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
