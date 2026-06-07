interface ParamSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

export default function ParamSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: ParamSliderProps) {
  return (
    <div className="param-control">
      <label className="param-label">{label}</label>
      <div className="param-slider">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
        />
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value) || min)}
        />
      </div>
    </div>
  );
}
