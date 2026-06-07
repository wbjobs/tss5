export type GeometryType = "Box" | "Sphere" | "Cylinder";

export interface BoxParams {
  width: number;
  height: number;
  depth: number;
}

export interface SphereParams {
  radius: number;
  segments: number;
}

export interface CylinderParams {
  radius_top: number;
  radius_bottom: number;
  height: number;
  radial_segments: number;
  height_segments: number;
}

export type GeometryParams =
  | { type: "Box"; params: BoxParams }
  | { type: "Sphere"; params: SphereParams }
  | { type: "Cylinder"; params: CylinderParams };

export interface Transform {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
}

export interface Solid {
  id: string;
  name: string;
  geometry: GeometryParams;
  transform: Transform;
  visible: boolean;
  color: string;
}

export interface MeshData {
  vertices: number[];
  normals: number[];
  indices: number[];
  triangle_count: number;
}

export type CsgOperationType = "Union" | "Intersection" | "Difference";

export interface CsgOperation {
  type: CsgOperationType;
  solidA: string;
  solidB: string;
}

export const DEFAULT_COLORS = [
  "#4a90d9",
  "#d94a4a",
  "#4ad94a",
  "#d9d94a",
  "#d94ad9",
  "#4ad9d9",
];

export function generateId(): string {
  return Math.random().toString(36).substring(2, 11);
}

export interface SceneState {
  solids: Solid[];
  selectedSolidId: string | null;
  nextColorIndex: number;
}

export interface MeasurementResult {
  distance: number;
  angle: number;
  pointA: [number, number, number];
  pointB: [number, number, number];
  normalA: [number, number, number];
  normalB: [number, number, number];
  solidIdA: string;
  solidIdB: string;
}
