import { invoke } from "@tauri-apps/api/tauri";
import { GeometryParams, Transform, MeshData, CsgOperationType } from "./types";

export interface CreateSolidRequest {
  id: string;
  geometry: GeometryParams;
  transform: Transform;
}

export interface UpdateSolidRequest {
  id: string;
  geometry?: GeometryParams;
  transform?: Transform;
}

export async function createSolid(
  request: CreateSolidRequest
): Promise<MeshData> {
  return invoke<MeshData>("create_solid", { request });
}

export async function updateSolid(
  request: UpdateSolidRequest
): Promise<MeshData> {
  return invoke<MeshData>("update_solid", { request });
}

export async function deleteSolid(id: string): Promise<void> {
  return invoke<void>("delete_solid", { id });
}

export async function getMesh(id: string): Promise<MeshData> {
  return invoke<MeshData>("get_mesh", { id });
}

export async function performCsgWithMeshes(
  operation: CsgOperationType,
  meshA: MeshData,
  meshB: MeshData,
  resultId: string
): Promise<MeshData> {
  return invoke<MeshData>("perform_csg_with_meshes", {
    operation,
    meshAData: meshA,
    meshBData: meshB,
    resultId,
  });
}

export async function exportMeshDataToStl(
  meshData: MeshData,
  filePath: string,
  binary: boolean
): Promise<void> {
  return invoke<void>("export_meshdata_to_stl", {
    meshData,
    filePath,
    binary,
  });
}
