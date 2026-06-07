use nalgebra::{Point3, Vector3};
use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Vertex {
    pub position: [f64; 3],
    pub normal: [f64; 3],
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Triangle {
    pub vertices: [Vertex; 3],
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Mesh {
    pub triangles: Vec<Triangle>,
}

impl Mesh {
    pub fn new() -> Self {
        Mesh {
            triangles: Vec::new(),
        }
    }

    pub fn merge(&mut self, other: &Mesh) {
        self.triangles.extend(other.triangles.clone());
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", content = "params")]
pub enum GeometryParams {
    Box {
        width: f64,
        height: f64,
        depth: f64,
    },
    Sphere {
        radius: f64,
        segments: u32,
    },
    Cylinder {
        radius_top: f64,
        radius_bottom: f64,
        height: f64,
        radial_segments: u32,
        height_segments: u32,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Transform {
    pub position: [f64; 3],
    pub rotation: [f64; 3],
    pub scale: [f64; 3],
}

impl Default for Transform {
    fn default() -> Self {
        Transform {
            position: [0.0, 0.0, 0.0],
            rotation: [0.0, 0.0, 0.0],
            scale: [1.0, 1.0, 1.0],
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Solid {
    pub id: String,
    pub geometry: GeometryParams,
    pub transform: Transform,
}

pub fn generate_box(params: &GeometryParams, transform: &Transform) -> Mesh {
    if let GeometryParams::Box { width, height, depth } = params {
        let hw = width / 2.0;
        let hh = height / 2.0;
        let hd = depth / 2.0;

        let vertices = [
            ([-hw, -hh, -hd], [0.0, 0.0, -1.0]),
            ([hw, -hh, -hd], [0.0, 0.0, -1.0]),
            ([hw, hh, -hd], [0.0, 0.0, -1.0]),
            ([-hw, hh, -hd], [0.0, 0.0, -1.0]),
            ([hw, -hh, hd], [0.0, 0.0, 1.0]),
            ([-hw, -hh, hd], [0.0, 0.0, 1.0]),
            ([-hw, hh, hd], [0.0, 0.0, 1.0]),
            ([hw, hh, hd], [0.0, 0.0, 1.0]),
            ([-hw, -hh, hd], [-1.0, 0.0, 0.0]),
            ([-hw, -hh, -hd], [-1.0, 0.0, 0.0]),
            ([-hw, hh, -hd], [-1.0, 0.0, 0.0]),
            ([-hw, hh, hd], [-1.0, 0.0, 0.0]),
            ([hw, -hh, -hd], [1.0, 0.0, 0.0]),
            ([hw, -hh, hd], [1.0, 0.0, 0.0]),
            ([hw, hh, hd], [1.0, 0.0, 0.0]),
            ([hw, hh, -hd], [1.0, 0.0, 0.0]),
            ([-hw, hh, -hd], [0.0, 1.0, 0.0]),
            ([hw, hh, -hd], [0.0, 1.0, 0.0]),
            ([hw, hh, hd], [0.0, 1.0, 0.0]),
            ([-hw, hh, hd], [0.0, 1.0, 0.0]),
            ([-hw, -hh, hd], [0.0, -1.0, 0.0]),
            ([hw, -hh, hd], [0.0, -1.0, 0.0]),
            ([hw, -hh, -hd], [0.0, -1.0, 0.0]),
            ([-hw, -hh, -hd], [0.0, -1.0, 0.0]),
        ];

        let indices: [[usize; 3]; 12] = [
            [0, 1, 2], [0, 2, 3],
            [4, 5, 6], [4, 6, 7],
            [8, 9, 10], [8, 10, 11],
            [12, 13, 14], [12, 14, 15],
            [16, 17, 18], [16, 18, 19],
            [20, 21, 22], [20, 22, 23],
        ];

        let mut mesh = Mesh::new();

        for tri in indices.iter() {
            let v0 = transform_vertex(&vertices[tri[0]].0, &vertices[tri[0]].1, transform);
            let v1 = transform_vertex(&vertices[tri[1]].0, &vertices[tri[1]].1, transform);
            let v2 = transform_vertex(&vertices[tri[2]].0, &vertices[tri[2]].1, transform);
            mesh.triangles.push(Triangle { vertices: [v0, v1, v2] });
        }

        mesh
    } else {
        Mesh::new()
    }
}

pub fn generate_sphere(params: &GeometryParams, transform: &Transform) -> Mesh {
    if let GeometryParams::Sphere { radius, segments } = params {
        let phi_start = 0.0;
        let phi_length = 2.0 * PI;
        let theta_start = 0.0;
        let theta_length = PI;
        let width_segments = *segments;
        let height_segments = *segments;

        let mut vertices: Vec<([f64; 3], [f64; 3])> = Vec::new();

        for iy in 0..=height_segments {
            let v = iy as f64 / height_segments as f64;
            for ix in 0..=width_segments {
                let u = ix as f64 / width_segments as f64;

                let x = -radius * (phi_start + u * phi_length).cos() * (theta_start + v * theta_length).sin();
                let y = radius * (theta_start + v * theta_length).cos();
                let z = radius * (phi_start + u * phi_length).sin() * (theta_start + v * theta_length).sin();

                let nx = x / radius;
                let ny = y / radius;
                let nz = z / radius;

                vertices.push(([x, y, z], [nx, ny, nz]));
            }
        }

        let mut mesh = Mesh::new();
        let _stride = (width_segments + 1) as usize;

        for iy in 0..height_segments {
            for ix in 0..width_segments {
                let a = (iy * (width_segments + 1) + ix) as usize;
                let b = (iy * (width_segments + 1) + ix + 1) as usize;
                let c = ((iy + 1) * (width_segments + 1) + ix + 1) as usize;
                let d = ((iy + 1) * (width_segments + 1) + ix) as usize;

                let v0 = transform_vertex(&vertices[a].0, &vertices[a].1, transform);
                let v1 = transform_vertex(&vertices[b].0, &vertices[b].1, transform);
                let v2 = transform_vertex(&vertices[c].0, &vertices[c].1, transform);
                let v3 = transform_vertex(&vertices[d].0, &vertices[d].1, transform);

                mesh.triangles.push(Triangle { vertices: [v0.clone(), v1, v2.clone()] });
                mesh.triangles.push(Triangle { vertices: [v0, v2, v3] });
            }
        }

        mesh
    } else {
        Mesh::new()
    }
}

pub fn generate_cylinder(params: &GeometryParams, transform: &Transform) -> Mesh {
    if let GeometryParams::Cylinder {
        radius_top,
        radius_bottom,
        height,
        radial_segments,
        height_segments,
    } = params
    {
        let hh = height / 2.0;
        let height_length = 2.0 * hh;
        let mut vertices: Vec<([f64; 3], [f64; 3])> = Vec::new();
        let mut index = 0usize;
        let mut index_array: Vec<[usize; 3]> = Vec::new();

        for y in 0..=*height_segments {
            let v = y as f64 / *height_segments as f64;
            let radius = radius_bottom + v * (radius_top - radius_bottom);

            for x in 0..=*radial_segments {
                let u = x as f64 / *radial_segments as f64;
                let theta = u * 2.0 * PI;

                let sin_theta = theta.sin();
                let cos_theta = theta.cos();

                let nx = cos_theta;
                let ny = (radius_bottom - radius_top) / height_length;
                let nz = sin_theta;
                let n_len = (nx * nx + ny * ny + nz * nz).sqrt();

                let x = cos_theta * radius;
                let y = -v * height_length + hh;
                let z = sin_theta * radius;

                vertices.push(([x, y, z], [nx / n_len, ny / n_len, nz / n_len]));
                index += 1;
            }
        }

        let _stride = (radial_segments + 1) as usize;
        for y in 0..*height_segments {
            for x in 0..*radial_segments {
                let a = (y * (radial_segments + 1) + x) as usize;
                let b = (y * (radial_segments + 1) + x + 1) as usize;
                let c = ((y + 1) * (radial_segments + 1) + x + 1) as usize;
                let d = ((y + 1) * (radial_segments + 1) + x) as usize;

                index_array.push([a, b, d]);
                index_array.push([b, c, d]);
            }
        }

        let top_start = index;
        for x in 0..=*radial_segments {
            let u = x as f64 / *radial_segments as f64;
            let theta = u * 2.0 * PI;
            vertices.push((
                [theta.cos() * radius_top, hh, theta.sin() * radius_top],
                [0.0, 1.0, 0.0],
            ));
            index += 1;
        }

        let _top_cap_index = index;
        for x in 0..*radial_segments {
            let center = top_start + *radial_segments as usize;
            let a = top_start + x as usize;
            let b = top_start + x as usize + 1;
            index_array.push([center, a, b]);
        }

        let bottom_start = index;
        for x in 0..=*radial_segments {
            let u = x as f64 / *radial_segments as f64;
            let theta = u * 2.0 * PI;
            vertices.push((
                [theta.cos() * radius_bottom, -hh, theta.sin() * radius_bottom],
                [0.0, -1.0, 0.0],
            ));
            index += 1;
        }

        let _bottom_cap_index = index;
        for x in 0..*radial_segments {
            let center = bottom_start + *radial_segments as usize;
            let a = bottom_start + x as usize + 1;
            let b = bottom_start + x as usize;
            index_array.push([center, a, b]);
        }

        let mut mesh = Mesh::new();
        for tri in index_array.iter() {
            let v0 = transform_vertex(&vertices[tri[0]].0, &vertices[tri[0]].1, transform);
            let v1 = transform_vertex(&vertices[tri[1]].0, &vertices[tri[1]].1, transform);
            let v2 = transform_vertex(&vertices[tri[2]].0, &vertices[tri[2]].1, transform);
            mesh.triangles.push(Triangle { vertices: [v0, v1, v2] });
        }

        mesh
    } else {
        Mesh::new()
    }
}

fn transform_vertex(pos: &[f64; 3], normal: &[f64; 3], transform: &Transform) -> Vertex {
    let p = Point3::new(pos[0], pos[1], pos[2]);
    let n = Vector3::new(normal[0], normal[1], normal[2]);

    let rot_x = transform.rotation[0];
    let rot_y = transform.rotation[1];
    let rot_z = transform.rotation[2];

    let cos_x = rot_x.cos();
    let sin_x = rot_x.sin();
    let cos_y = rot_y.cos();
    let sin_y = rot_y.sin();
    let cos_z = rot_z.cos();
    let sin_z = rot_z.sin();

    let sx = transform.scale[0];
    let sy = transform.scale[1];
    let sz = transform.scale[2];

    let px = p.x * sx;
    let py = p.y * sy;
    let pz = p.z * sz;

    let y1 = py * cos_x - pz * sin_x;
    let z1 = py * sin_x + pz * cos_x;
    let x2 = px * cos_y + z1 * sin_y;
    let z2 = -px * sin_y + z1 * cos_y;
    let x3 = x2 * cos_z - y1 * sin_z;
    let y3 = x2 * sin_z + y1 * cos_z;

    let nx = n.x;
    let ny = n.y;
    let nz = n.z;

    let ny1 = ny * cos_x - nz * sin_x;
    let nz1 = ny * sin_x + nz * cos_x;
    let nx2 = nx * cos_y + nz1 * sin_y;
    let nz2 = -nx * sin_y + nz1 * cos_y;
    let nx3 = nx2 * cos_z - ny1 * sin_z;
    let ny3 = nx2 * sin_z + ny1 * cos_z;

    Vertex {
        position: [
            x3 + transform.position[0],
            y3 + transform.position[1],
            z2 + transform.position[2],
        ],
        normal: [nx3, ny3, nz2],
    }
}

pub fn generate_mesh(solid: &Solid) -> Mesh {
    match &solid.geometry {
        GeometryParams::Box { .. } => generate_box(&solid.geometry, &solid.transform),
        GeometryParams::Sphere { .. } => generate_sphere(&solid.geometry, &solid.transform),
        GeometryParams::Cylinder { .. } => generate_cylinder(&solid.geometry, &solid.transform),
    }
}
