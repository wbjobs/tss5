#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod csg;
mod geometry;
mod stl_export;

use csg::{CsgOperation, CsgRequest, perform_csg_operation};
use geometry::{GeometryParams, Mesh, Solid, Transform, generate_mesh};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use tauri::State;

struct AppState {
    solids: Mutex<HashMap<String, Solid>>,
    meshes: Mutex<HashMap<String, Mesh>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct CreateSolidRequest {
    id: String,
    geometry: GeometryParams,
    transform: Transform,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct UpdateSolidRequest {
    id: String,
    geometry: Option<GeometryParams>,
    transform: Option<Transform>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct MeshData {
    vertices: Vec<f64>,
    normals: Vec<f64>,
    indices: Vec<u32>,
    triangle_count: usize,
}

fn mesh_to_meshdata(mesh: &Mesh) -> MeshData {
    let mut vertices = Vec::new();
    let mut normals = Vec::new();
    let mut indices = Vec::new();
    let mut idx = 0u32;

    for tri in &mesh.triangles {
        for v in &tri.vertices {
            vertices.push(v.position[0]);
            vertices.push(v.position[1]);
            vertices.push(v.position[2]);
            normals.push(v.normal[0]);
            normals.push(v.normal[1]);
            normals.push(v.normal[2]);
            indices.push(idx);
            idx += 1;
        }
    }

    MeshData {
        vertices,
        normals,
        indices,
        triangle_count: mesh.triangles.len(),
    }
}

#[tauri::command]
fn create_solid(
    request: CreateSolidRequest,
    state: State<AppState>,
) -> Result<MeshData, String> {
    let id = request.id.clone();
    let solid = Solid {
        id: request.id,
        geometry: request.geometry,
        transform: request.transform,
    };

    let mesh = generate_mesh(&solid);
    let mesh_data = mesh_to_meshdata(&mesh);

    let mut solids = state.solids.lock().map_err(|e| e.to_string())?;
    let mut meshes = state.meshes.lock().map_err(|e| e.to_string())?;

    solids.insert(id.clone(), solid);
    meshes.insert(id, mesh);

    Ok(mesh_data)
}

#[tauri::command]
fn update_solid(
    request: UpdateSolidRequest,
    state: State<AppState>,
) -> Result<MeshData, String> {
    let mut solids = state.solids.lock().map_err(|e| e.to_string())?;
    let mut meshes = state.meshes.lock().map_err(|e| e.to_string())?;

    let solid = solids
        .get_mut(&request.id)
        .ok_or_else(|| format!("Solid with id {} not found", request.id))?;

    if let Some(geometry) = request.geometry {
        solid.geometry = geometry;
    }
    if let Some(transform) = request.transform {
        solid.transform = transform;
    }

    let mesh = generate_mesh(solid);
    let mesh_data = mesh_to_meshdata(&mesh);

    meshes.insert(request.id, mesh);

    Ok(mesh_data)
}

#[tauri::command]
fn delete_solid(id: String, state: State<AppState>) -> Result<(), String> {
    let mut solids = state.solids.lock().map_err(|e| e.to_string())?;
    let mut meshes = state.meshes.lock().map_err(|e| e.to_string())?;

    solids.remove(&id);
    meshes.remove(&id);

    Ok(())
}

#[tauri::command]
fn get_mesh(id: String, state: State<AppState>) -> Result<MeshData, String> {
    let meshes = state.meshes.lock().map_err(|e| e.to_string())?;
    let mesh = meshes
        .get(&id)
        .ok_or_else(|| format!("Mesh with id {} not found", id))?;

    Ok(mesh_to_meshdata(mesh))
}

#[tauri::command]
fn list_solids(state: State<AppState>) -> Result<Vec<Solid>, String> {
    let solids = state.solids.lock().map_err(|e| e.to_string())?;
    Ok(solids.values().cloned().collect())
}

#[tauri::command]
fn perform_csg(
    request: CsgRequest,
    state: State<AppState>,
) -> Result<MeshData, String> {
    let meshes = state.meshes.lock().map_err(|e| e.to_string())?;

    let mesh_a = meshes
        .get(&request.solid_a_id)
        .ok_or_else(|| format!("Solid A with id {} not found", request.solid_a_id))?;

    let mesh_b = meshes
        .get(&request.solid_b_id)
        .ok_or_else(|| format!("Solid B with id {} not found", request.solid_b_id))?;

    let result_mesh = perform_csg_operation(&request.operation, mesh_a, mesh_b);
    let mesh_data = mesh_to_meshdata(&result_mesh);

    drop(meshes);

    let mut meshes = state.meshes.lock().map_err(|e| e.to_string())?;
    meshes.insert(request.result_id.clone(), result_mesh);

    let result_solid = Solid {
        id: request.result_id,
        geometry: GeometryParams::Box {
            width: 1.0,
            height: 1.0,
            depth: 1.0,
        },
        transform: Transform::default(),
    };

    let mut solids = state.solids.lock().map_err(|e| e.to_string())?;
    solids.insert(request.solid_a_id.clone(), result_solid);

    Ok(mesh_data)
}

#[tauri::command]
fn perform_csg_with_meshes(
    operation: CsgOperation,
    mesh_a_data: MeshData,
    mesh_b_data: MeshData,
    result_id: String,
    state: State<AppState>,
) -> Result<MeshData, String> {
    let mesh_a = meshdata_to_mesh(&mesh_a_data);
    let mesh_b = meshdata_to_mesh(&mesh_b_data);

    let result_mesh = perform_csg_operation(&operation, &mesh_a, &mesh_b);
    let mesh_data = mesh_to_meshdata(&result_mesh);

    let mut meshes = state.meshes.lock().map_err(|e| e.to_string())?;
    meshes.insert(result_id, result_mesh);

    Ok(mesh_data)
}

fn meshdata_to_mesh(data: &MeshData) -> Mesh {
    let mut mesh = Mesh::new();

    for i in (0..data.indices.len()).step_by(3) {
        let i0 = data.indices[i] as usize * 3;
        let i1 = data.indices[i + 1] as usize * 3;
        let i2 = data.indices[i + 2] as usize * 3;

        let v0 = geometry::Vertex {
            position: [data.vertices[i0], data.vertices[i0 + 1], data.vertices[i0 + 2]],
            normal: [data.normals[i0], data.normals[i0 + 1], data.normals[i0 + 2]],
        };
        let v1 = geometry::Vertex {
            position: [data.vertices[i1], data.vertices[i1 + 1], data.vertices[i1 + 2]],
            normal: [data.normals[i1], data.normals[i1 + 1], data.normals[i1 + 2]],
        };
        let v2 = geometry::Vertex {
            position: [data.vertices[i2], data.vertices[i2 + 1], data.vertices[i2 + 2]],
            normal: [data.normals[i2], data.normals[i2 + 1], data.normals[i2 + 2]],
        };

        mesh.triangles.push(geometry::Triangle { vertices: [v0, v1, v2] });
    }

    mesh
}

#[tauri::command]
fn export_stl_file(
    mesh_id: String,
    file_path: String,
    binary: bool,
    state: State<AppState>,
) -> Result<(), String> {
    let meshes = state.meshes.lock().map_err(|e| e.to_string())?;
    let mesh = meshes
        .get(&mesh_id)
        .ok_or_else(|| format!("Mesh with id {} not found", mesh_id))?;

    stl_export::export_stl(mesh, &file_path, binary)
}

#[tauri::command]
fn export_meshdata_to_stl(
    mesh_data: MeshData,
    file_path: String,
    binary: bool,
) -> Result<(), String> {
    let mesh = meshdata_to_mesh(&mesh_data);
    stl_export::export_stl(&mesh, &file_path, binary)
}

fn main() {
    let state = AppState {
        solids: Mutex::new(HashMap::new()),
        meshes: Mutex::new(HashMap::new()),
    };

    tauri::Builder::default()
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            create_solid,
            update_solid,
            delete_solid,
            get_mesh,
            list_solids,
            perform_csg,
            perform_csg_with_meshes,
            export_stl_file,
            export_meshdata_to_stl,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
