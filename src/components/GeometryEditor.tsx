import { GeometryParams } from "../types";
import ParamSlider from "./ParamSlider";

interface GeometryEditorProps {
  geometry: GeometryParams;
  onChange: (geometry: GeometryParams) => void;
}

export default function GeometryEditor({
  geometry,
  onChange,
}: GeometryEditorProps) {
  if (geometry.type === "Box") {
    return (
      <>
        <ParamSlider
          label="宽度"
          value={geometry.params.width}
          min={0.1}
          max={10}
          step={0.1}
          onChange={(v) =>
            onChange({
              ...geometry,
              params: { ...geometry.params, width: v },
            })
          }
        />
        <ParamSlider
          label="高度"
          value={geometry.params.height}
          min={0.1}
          max={10}
          step={0.1}
          onChange={(v) =>
            onChange({
              ...geometry,
              params: { ...geometry.params, height: v },
            })
          }
        />
        <ParamSlider
          label="深度"
          value={geometry.params.depth}
          min={0.1}
          max={10}
          step={0.1}
          onChange={(v) =>
            onChange({
              ...geometry,
              params: { ...geometry.params, depth: v },
            })
          }
        />
      </>
    );
  }

  if (geometry.type === "Sphere") {
    return (
      <>
        <ParamSlider
          label="半径"
          value={geometry.params.radius}
          min={0.1}
          max={5}
          step={0.1}
          onChange={(v) =>
            onChange({
              ...geometry,
              params: { ...geometry.params, radius: v },
            })
          }
        />
        <ParamSlider
          label="分段"
          value={geometry.params.segments}
          min={8}
          max={64}
          step={4}
          onChange={(v) =>
            onChange({
              ...geometry,
              params: { ...geometry.params, segments: Math.round(v) },
            })
          }
        />
      </>
    );
  }

  if (geometry.type === "Cylinder") {
    return (
      <>
        <ParamSlider
          label="顶部半径"
          value={geometry.params.radius_top}
          min={0.1}
          max={5}
          step={0.1}
          onChange={(v) =>
            onChange({
              ...geometry,
              params: { ...geometry.params, radius_top: v },
            })
          }
        />
        <ParamSlider
          label="底部半径"
          value={geometry.params.radius_bottom}
          min={0.1}
          max={5}
          step={0.1}
          onChange={(v) =>
            onChange({
              ...geometry,
              params: { ...geometry.params, radius_bottom: v },
            })
          }
        />
        <ParamSlider
          label="高度"
          value={geometry.params.height}
          min={0.1}
          max={10}
          step={0.1}
          onChange={(v) =>
            onChange({
              ...geometry,
              params: { ...geometry.params, height: v },
            })
          }
        />
        <ParamSlider
          label="径向分段"
          value={geometry.params.radial_segments}
          min={8}
          max={64}
          step={4}
          onChange={(v) =>
            onChange({
              ...geometry,
              params: {
                ...geometry.params,
                radial_segments: Math.round(v),
              },
            })
          }
        />
        <ParamSlider
          label="高度分段"
          value={geometry.params.height_segments}
          min={1}
          max={20}
          step={1}
          onChange={(v) =>
            onChange({
              ...geometry,
              params: {
                ...geometry.params,
                height_segments: Math.round(v),
              },
            })
          }
        />
      </>
    );
  }

  return null;
}
