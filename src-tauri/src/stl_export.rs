use crate::geometry::Mesh;
use std::fs::File;
use std::io::Write;
use std::path::Path;

pub fn export_stl_ascii(mesh: &Mesh, path: &str) -> Result<(), String> {
    let path = Path::new(path);
    let mut file = File::create(path).map_err(|e| format!("Failed to create file: {}", e))?;

    writeln!(file, "solid TauriCAD_Model").map_err(|e| format!("Write error: {}", e))?;

    for tri in &mesh.triangles {
        let n0 = tri.vertices[0].normal;
        let n1 = tri.vertices[1].normal;
        let n2 = tri.vertices[2].normal;

        let nx = (n0[0] + n1[0] + n2[0]) / 3.0;
        let ny = (n0[1] + n1[1] + n2[1]) / 3.0;
        let nz = (n0[2] + n1[2] + n2[2]) / 3.0;

        writeln!(file, "  facet normal {:.6} {:.6} {:.6}", nx, ny, nz)
            .map_err(|e| format!("Write error: {}", e))?;
        writeln!(file, "    outer loop").map_err(|e| format!("Write error: {}", e))?;

        for v in &tri.vertices {
            writeln!(
                file,
                "      vertex {:.6} {:.6} {:.6}",
                v.position[0], v.position[1], v.position[2]
            )
            .map_err(|e| format!("Write error: {}", e))?;
        }

        writeln!(file, "    endloop").map_err(|e| format!("Write error: {}", e))?;
        writeln!(file, "  endfacet").map_err(|e| format!("Write error: {}", e))?;
    }

    writeln!(file, "endsolid TauriCAD_Model").map_err(|e| format!("Write error: {}", e))?;

    Ok(())
}

pub fn export_stl_binary(mesh: &Mesh, path: &str) -> Result<(), String> {
    let path = Path::new(path);
    let mut file = File::create(path).map_err(|e| format!("Failed to create file: {}", e))?;

    let header = [0u8; 80];
    file.write_all(&header).map_err(|e| format!("Write error: {}", e))?;

    let num_triangles = mesh.triangles.len() as u32;
    file.write_all(&num_triangles.to_le_bytes())
        .map_err(|e| format!("Write error: {}", e))?;

    for tri in &mesh.triangles {
        let n0 = tri.vertices[0].normal;
        let n1 = tri.vertices[1].normal;
        let n2 = tri.vertices[2].normal;

        let nx = ((n0[0] + n1[0] + n2[0]) / 3.0) as f32;
        let ny = ((n0[1] + n1[1] + n2[1]) / 3.0) as f32;
        let nz = ((n0[2] + n1[2] + n2[2]) / 3.0) as f32;

        file.write_all(&nx.to_le_bytes())
            .map_err(|e| format!("Write error: {}", e))?;
        file.write_all(&ny.to_le_bytes())
            .map_err(|e| format!("Write error: {}", e))?;
        file.write_all(&nz.to_le_bytes())
            .map_err(|e| format!("Write error: {}", e))?;

        for v in &tri.vertices {
            let x = v.position[0] as f32;
            let y = v.position[1] as f32;
            let z = v.position[2] as f32;

            file.write_all(&x.to_le_bytes())
                .map_err(|e| format!("Write error: {}", e))?;
            file.write_all(&y.to_le_bytes())
                .map_err(|e| format!("Write error: {}", e))?;
            file.write_all(&z.to_le_bytes())
                .map_err(|e| format!("Write error: {}", e))?;
        }

        let attr_byte_count: u16 = 0;
        file.write_all(&attr_byte_count.to_le_bytes())
            .map_err(|e| format!("Write error: {}", e))?;
    }

    Ok(())
}

pub fn export_stl(mesh: &Mesh, path: &str, binary: bool) -> Result<(), String> {
    if binary {
        export_stl_binary(mesh, path)
    } else {
        export_stl_ascii(mesh, path)
    }
}
