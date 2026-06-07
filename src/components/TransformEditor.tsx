import { Transform } from "../types";
import ParamSlider from "./ParamSlider";

interface TransformEditorProps {
  transform: Transform;
  onChange: (transform: Transform) => void;
}

export default function TransformEditor({
  transform,
  onChange,
}: TransformEditorProps) {
  const updatePosition = (axis: number, value: number) => {
    const newPosition = [...transform.position] as [number, number, number];
    newPosition[axis] = value;
    onChange({ ...transform, position: newPosition });
  };

  const updateRotation = (axis: number, value: number) => {
    const newRotation = [...transform.rotation] as [number, number, number];
    newRotation[axis] = value;
    onChange({ ...transform, rotation: newRotation });
  };

  const updateScale = (axis: number, value: number) => {
    const newScale = [...transform.scale] as [number, number, number];
    newScale[axis] = value;
    onChange({ ...transform, scale: newScale });
  };

  return (
    <>
      <div className="transform-label">位置</div>
      <div className="transform-row">
        <ParamSlider
          label="X"
          value={transform.position[0]}
          min={-10}
          max={10}
          step={0.1}
          onChange={(v) => updatePosition(0, v)}
        />
        <ParamSlider
          label="Y"
          value={transform.position[1]}
          min={-10}
          max={10}
          step={0.1}
          onChange={(v) => updatePosition(1, v)}
        />
        <ParamSlider
          label="Z"
          value={transform.position[2]}
          min={-10}
          max={10}
          step={0.1}
          onChange={(v) => updatePosition(2, v)}
        />
      </div>

      <div className="transform-label">旋转 (弧度)</div>
      <div className="transform-row">
        <ParamSlider
          label="X"
          value={transform.rotation[0]}
          min={-3.14}
          max={3.14}
          step={0.1}
          onChange={(v) => updateRotation(0, v)}
        />
        <ParamSlider
          label="Y"
          value={transform.rotation[1]}
          min={-3.14}
          max={3.14}
          step={0.1}
          onChange={(v) => updateRotation(1, v)}
        />
        <ParamSlider
          label="Z"
          value={transform.rotation[2]}
          min={-3.14}
          max={3.14}
          step={0.1}
          onChange={(v) => updateRotation(2, v)}
        />
      </div>

      <div className="transform-label">缩放</div>
      <div className="transform-row">
        <ParamSlider
          label="X"
          value={transform.scale[0]}
          min={0.1}
          max={3}
          step={0.1}
          onChange={(v) => updateScale(0, v)}
        />
        <ParamSlider
          label="Y"
          value={transform.scale[1]}
          min={0.1}
          max={3}
          step={0.1}
          onChange={(v) => updateScale(1, v)}
        />
        <ParamSlider
          label="Z"
          value={transform.scale[2]}
          min={0.1}
          max={3}
          step={0.1}
          onChange={(v) => updateScale(2, v)}
        />
      </div>
    </>
  );
}
