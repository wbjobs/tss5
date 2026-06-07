use crate::geometry::{Mesh, Triangle, Vertex};
use nalgebra::{Point3, Vector3};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum CsgOperation {
    Union,
    Intersection,
    Difference,
}

#[derive(Debug, Clone)]
struct Plane {
    normal: Vector3<f64>,
    w: f64,
}

impl Plane {
    fn from_points(a: &Point3<f64>, b: &Point3<f64>, c: &Point3<f64>) -> Self {
        let normal = (b - a).cross(&(c - a)).normalize();
        Plane {
            normal,
            w: -normal.dot(&a.coords),
        }
    }

    fn flip(&mut self) {
        self.normal = -self.normal;
        self.w = -self.w;
    }

    fn flipped(&self) -> Plane {
        Plane {
            normal: -self.normal,
            w: -self.w,
        }
    }
}

#[derive(Debug, Clone)]
struct Polygon {
    vertices: Vec<(Point3<f64>, Vector3<f64>)>,
    plane: Plane,
}

impl Polygon {
    fn new(vertices: Vec<(Point3<f64>, Vector3<f64>)>) -> Self {
        let plane = Plane::from_points(&vertices[0].0, &vertices[1].0, &vertices[2].0);
        Polygon { vertices, plane }
    }

    fn flip(&mut self) {
        self.vertices.reverse();
        for v in &mut self.vertices {
            v.1 = -v.1;
        }
        self.plane.flip();
    }

    fn flipped(&self) -> Polygon {
        let mut vertices: Vec<(Point3<f64>, Vector3<f64>)> = self.vertices.clone();
        vertices.reverse();
        for v in &mut vertices {
            v.1 = -v.1;
        }
        Polygon {
            vertices,
            plane: self.plane.flipped(),
        }
    }
}

const MIN_EPSILON: f64 = 1e-8;
const DEFAULT_EPSILON: f64 = 1e-5;
const RELATIVE_TOLERANCE: f64 = 1e-6;

fn compute_epsilon_from_meshes(meshes: &[&Mesh]) -> f64 {
    let mut max_extent: f64 = 0.0;
    for mesh in meshes {
        for tri in &mesh.triangles {
            for v in &tri.vertices {
                let pos = Point3::new(v.position[0], v.position[1], v.position[2]);
                max_extent = max_extent.max(pos.coords.abs().max());
            }
        }
    }
    if max_extent == 0.0 {
        DEFAULT_EPSILON
    } else {
        (RELATIVE_TOLERANCE * max_extent).max(MIN_EPSILON)
    }
}

#[derive(Clone, Copy)]
enum PlaneSplitResult {
    Coplanar,
    Front,
    Back,
    Spanning,
}

fn split_polygon(
    polygon: &Polygon,
    plane: &Plane,
    coplanar_front: &mut Vec<Polygon>,
    coplanar_back: &mut Vec<Polygon>,
    front: &mut Vec<Polygon>,
    back: &mut Vec<Polygon>,
    epsilon: f64,
) {
    let mut polygon_type = PlaneSplitResult::Coplanar;
    let mut types: Vec<PlaneSplitResult> = Vec::new();

    for v in &polygon.vertices {
        let t = plane.normal.dot(&v.0.coords) + plane.w;
        let pt = if t < -epsilon {
            PlaneSplitResult::Back
        } else if t > epsilon {
            PlaneSplitResult::Front
        } else {
            PlaneSplitResult::Coplanar
        };
        types.push(pt);
        polygon_type = match (polygon_type, pt) {
            (PlaneSplitResult::Coplanar, PlaneSplitResult::Coplanar) => PlaneSplitResult::Coplanar,
            (PlaneSplitResult::Coplanar, PlaneSplitResult::Front) => PlaneSplitResult::Front,
            (PlaneSplitResult::Coplanar, PlaneSplitResult::Back) => PlaneSplitResult::Back,
            (PlaneSplitResult::Front, PlaneSplitResult::Back) => PlaneSplitResult::Spanning,
            (PlaneSplitResult::Back, PlaneSplitResult::Front) => PlaneSplitResult::Spanning,
            (other, _) => other,
        };
    }

    match polygon_type {
        PlaneSplitResult::Coplanar => {
            if plane.normal.dot(&polygon.plane.normal) > 0.0 {
                coplanar_front.push(polygon.clone());
            } else {
                coplanar_back.push(polygon.clone());
            }
        }
        PlaneSplitResult::Front => {
            front.push(polygon.clone());
        }
        PlaneSplitResult::Back => {
            back.push(polygon.clone());
        }
        PlaneSplitResult::Spanning => {
            let mut f: Vec<(Point3<f64>, Vector3<f64>)> = Vec::new();
            let mut b: Vec<(Point3<f64>, Vector3<f64>)> = Vec::new();

            for i in 0..polygon.vertices.len() {
                let j = (i + 1) % polygon.vertices.len();
                let ti = &types[i];
                let tj = &types[j];
                let vi = &polygon.vertices[i];
                let vj = &polygon.vertices[j];

                match ti {
                    PlaneSplitResult::Front | PlaneSplitResult::Coplanar => {
                        f.push(vi.clone());
                    }
                    PlaneSplitResult::Back => {
                        b.push(vi.clone());
                    }
                    _ => {}
                }

                if let (PlaneSplitResult::Spanning, _) | (_, PlaneSplitResult::Spanning) = (ti, tj) {
                    if !matches!(ti, PlaneSplitResult::Coplanar) && !matches!(tj, PlaneSplitResult::Coplanar) {
                        let denominator = plane.normal.dot(&(vj.0 - vi.0));
                        if denominator.abs() > epsilon {
                            let t = -(plane.normal.dot(&vi.0.coords) + plane.w) / denominator;
                            if t >= 0.0 && t <= 1.0 {
                                let interpolated_pos = vi.0 + (vj.0 - vi.0) * t;
                                let interpolated_normal = (vi.1 + (vj.1 - vi.1) * t).normalize();
                                f.push((interpolated_pos, interpolated_normal));
                                b.push((interpolated_pos, interpolated_normal));
                            }
                        }
                    }
                }
            }

            if f.len() >= 3 {
                front.push(Polygon::new(f));
            }
            if b.len() >= 3 {
                back.push(Polygon::new(b));
            }
        }
    }
}

#[derive(Debug, Clone)]
struct BspNode {
    plane: Option<Plane>,
    front: Option<Box<BspNode>>,
    back: Option<Box<BspNode>>,
    polygons: Vec<Polygon>,
}

impl BspNode {
    fn new(polygons: Option<(Vec<Polygon>, f64)>) -> Self {
        let mut node = BspNode {
            plane: None,
            front: None,
            back: None,
            polygons: Vec::new(),
        };
        if let Some((polys, epsilon)) = polygons {
            node.build(polys, epsilon);
        }
        node
    }

    fn build(&mut self, polygons: Vec<Polygon>, epsilon: f64) {
        if polygons.is_empty() {
            return;
        }

        if self.plane.is_none() {
            let idx = polygons.len() / 2;
            self.plane = Some(polygons[idx].plane.clone());
        }

        let plane = self.plane.as_ref().unwrap();
        let mut front: Vec<Polygon> = Vec::new();
        let mut back: Vec<Polygon> = Vec::new();
        let mut coplanar: Vec<Polygon> = Vec::new();

        for poly in polygons {
            let mut coplanar_front: Vec<Polygon> = Vec::new();
            let mut coplanar_back: Vec<Polygon> = Vec::new();
            let mut poly_front: Vec<Polygon> = Vec::new();
            let mut poly_back: Vec<Polygon> = Vec::new();

            split_polygon(
                &poly,
                plane,
                &mut coplanar_front,
                &mut coplanar_back,
                &mut poly_front,
                &mut poly_back,
                epsilon,
            );

            coplanar.extend(coplanar_front);
            coplanar.extend(coplanar_back);
            front.extend(poly_front);
            back.extend(poly_back);
        }

        self.polygons.extend(coplanar);

        if !front.is_empty() {
            if self.front.is_none() {
                self.front = Some(Box::new(BspNode::new(None)));
            }
            self.front.as_mut().unwrap().build(front, epsilon);
        }

        if !back.is_empty() {
            if self.back.is_none() {
                self.back = Some(Box::new(BspNode::new(None)));
            }
            self.back.as_mut().unwrap().build(back, epsilon);
        }
    }

    fn clip_polygons(&self, polygons: &[Polygon], epsilon: f64) -> Vec<Polygon> {
        if self.plane.is_none() {
            return polygons.to_vec();
        }

        let plane = self.plane.as_ref().unwrap();
        let mut front: Vec<Polygon> = Vec::new();
        let mut back: Vec<Polygon> = Vec::new();

        for poly in polygons {
            let mut poly_coplanar_front: Vec<Polygon> = Vec::new();
            let mut poly_coplanar_back: Vec<Polygon> = Vec::new();
            let mut poly_front: Vec<Polygon> = Vec::new();
            let mut poly_back: Vec<Polygon> = Vec::new();

            split_polygon(
                poly,
                plane,
                &mut poly_coplanar_front,
                &mut poly_coplanar_back,
                &mut poly_front,
                &mut poly_back,
                epsilon,
            );

            front.extend(poly_coplanar_front);
            front.extend(poly_front);
            back.extend(poly_coplanar_back);
            back.extend(poly_back);
        }

        let mut result = Vec::new();
        if let Some(ref front_node) = self.front {
            result.extend(front_node.clip_polygons(&front, epsilon));
        } else {
            result.extend(front);
        }

        if let Some(ref back_node) = self.back {
            result.extend(back_node.clip_polygons(&back, epsilon));
        }

        result
    }

    fn clip_to(&self, other: &BspNode, epsilon: f64) -> Vec<Polygon> {
        let mut result = other.clip_polygons(&self.polygons, epsilon);
        if let Some(ref front) = self.front {
            result.extend(front.clip_to(other, epsilon));
        }
        if let Some(ref back) = self.back {
            result.extend(back.clip_to(other, epsilon));
        }
        result
    }

    fn all_polygons(&self) -> Vec<Polygon> {
        let mut result = self.polygons.clone();
        if let Some(ref front) = self.front {
            result.extend(front.all_polygons());
        }
        if let Some(ref back) = self.back {
            result.extend(back.all_polygons());
        }
        result
    }

    fn invert(&mut self) {
        for poly in &mut self.polygons {
            poly.flip();
        }
        if let Some(plane) = &mut self.plane {
            plane.flip();
        }
        std::mem::swap(&mut self.front, &mut self.back);
        if let Some(ref mut front) = self.front {
            front.invert();
        }
        if let Some(ref mut back) = self.back {
            back.invert();
        }
    }
}

fn mesh_to_polygons(mesh: &Mesh) -> Vec<Polygon> {
    let mut polygons = Vec::new();
    for tri in &mesh.triangles {
        let mut vertices = Vec::new();
        for v in &tri.vertices {
            let pos = Point3::new(v.position[0], v.position[1], v.position[2]);
            let normal = Vector3::new(v.normal[0], v.normal[1], v.normal[2]);
            vertices.push((pos, normal));
        }
        polygons.push(Polygon::new(vertices));
    }
    polygons
}

fn polygons_to_mesh(polygons: &[Polygon]) -> Mesh {
    let mut mesh = Mesh::new();
    for poly in polygons {
        let verts = &poly.vertices;
        if verts.len() < 3 {
            continue;
        }

        for i in 1..(verts.len() - 1) {
            let v0 = Vertex {
                position: [verts[0].0.x, verts[0].0.y, verts[0].0.z],
                normal: [verts[0].1.x, verts[0].1.y, verts[0].1.z],
            };
            let v1 = Vertex {
                position: [verts[i].0.x, verts[i].0.y, verts[i].0.z],
                normal: [verts[i].1.x, verts[i].1.y, verts[i].1.z],
            };
            let v2 = Vertex {
                position: [verts[i + 1].0.x, verts[i + 1].0.y, verts[i + 1].0.z],
                normal: [verts[i + 1].1.x, verts[i + 1].1.y, verts[i + 1].1.z],
            };
            mesh.triangles.push(Triangle { vertices: [v0, v1, v2] });
        }
    }
    mesh
}

fn csg_union(a: &Mesh, b: &Mesh) -> Mesh {
    let epsilon = compute_epsilon_from_meshes(&[a, b]);
    let polys_a = mesh_to_polygons(a);
    let polys_b = mesh_to_polygons(b);

    let mut a_node = BspNode::new(Some((polys_a, epsilon)));
    let mut b_node = BspNode::new(Some((polys_b, epsilon)));

    a_node = BspNode::new(Some((a_node.clip_to(&b_node, epsilon), epsilon)));
    b_node = BspNode::new(Some((b_node.clip_to(&a_node, epsilon), epsilon)));
    b_node.invert();
    b_node = BspNode::new(Some((b_node.clip_to(&a_node, epsilon), epsilon)));
    b_node.invert();

    let mut result = a_node.all_polygons();
    result.extend(b_node.all_polygons());

    let mesh = polygons_to_mesh(&result);
    cleanup_mesh(&mesh, epsilon)
}

fn csg_intersection(a: &Mesh, b: &Mesh) -> Mesh {
    let epsilon = compute_epsilon_from_meshes(&[a, b]);
    let polys_a = mesh_to_polygons(a);
    let polys_b = mesh_to_polygons(b);

    let mut a_node = BspNode::new(Some((polys_a, epsilon)));
    let mut b_node = BspNode::new(Some((polys_b, epsilon)));

    a_node.invert();
    b_node = BspNode::new(Some((b_node.clip_to(&a_node, epsilon), epsilon)));
    b_node.invert();
    a_node = BspNode::new(Some((a_node.clip_to(&b_node, epsilon), epsilon)));

    let mut result = a_node.all_polygons();
    result.extend(b_node.all_polygons());

    let mesh = polygons_to_mesh(&result);
    cleanup_mesh(&mesh, epsilon)
}

fn csg_difference(a: &Mesh, b: &Mesh) -> Mesh {
    let epsilon = compute_epsilon_from_meshes(&[a, b]);
    let polys_a = mesh_to_polygons(a);
    let polys_b = mesh_to_polygons(b);

    let mut a_node = BspNode::new(Some((polys_a, epsilon)));
    let mut b_node = BspNode::new(Some((polys_b, epsilon)));

    a_node.invert();
    a_node = BspNode::new(Some((a_node.clip_to(&b_node, epsilon), epsilon)));
    b_node = BspNode::new(Some((b_node.clip_to(&a_node, epsilon), epsilon)));
    b_node.invert();
    b_node = BspNode::new(Some((b_node.clip_to(&a_node, epsilon), epsilon)));
    b_node.invert();
    a_node.invert();

    let mut result = a_node.all_polygons();
    result.extend(b_node.all_polygons());

    let mesh = polygons_to_mesh(&result);
    cleanup_mesh(&mesh, epsilon)
}

pub fn perform_csg_operation(
    operation: &CsgOperation,
    mesh_a: &Mesh,
    mesh_b: &Mesh,
) -> Mesh {
    match operation {
        CsgOperation::Union => csg_union(mesh_a, mesh_b),
        CsgOperation::Intersection => csg_intersection(mesh_a, mesh_b),
        CsgOperation::Difference => csg_difference(mesh_a, mesh_b),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CsgRequest {
    pub operation: CsgOperation,
    pub solid_a_id: String,
    pub solid_b_id: String,
    pub result_id: String,
}

fn triangle_area(v0: &Point3<f64>, v1: &Point3<f64>, v2: &Point3<f64>) -> f64 {
    let cross = (v1 - v0).cross(&(v2 - v0));
    cross.norm() * 0.5
}

fn remove_duplicate_vertices(mesh: &Mesh, epsilon: f64) -> Mesh {
    let mut result = Mesh::new();
    let mut vertex_map: HashMap<(i64, i64, i64), usize> = HashMap::new();
    let mut unique_vertices: Vec<Vertex> = Vec::new();

    let quantize = |val: f64| -> i64 {
        (val / epsilon).round() as i64
    };

    for tri in &mesh.triangles {
        let mut indices = [0usize; 3];
        for (i, v) in tri.vertices.iter().enumerate() {
            let key = (
                quantize(v.position[0]),
                quantize(v.position[1]),
                quantize(v.position[2]),
            );
            if let Some(&idx) = vertex_map.get(&key) {
                indices[i] = idx;
            } else {
                let idx = unique_vertices.len();
                vertex_map.insert(key, idx);
                unique_vertices.push(v.clone());
                indices[i] = idx;
            }
        }

        if indices[0] != indices[1] && indices[1] != indices[2] && indices[0] != indices[2] {
            result.triangles.push(Triangle {
                vertices: [
                    unique_vertices[indices[0]].clone(),
                    unique_vertices[indices[1]].clone(),
                    unique_vertices[indices[2]].clone(),
                ],
            });
        }
    }

    result
}

fn remove_degenerate_triangles(mesh: &Mesh, epsilon: f64) -> Mesh {
    let mut result = Mesh::new();
    let min_area = epsilon * epsilon;

    for tri in &mesh.triangles {
        let v0 = Point3::new(
            tri.vertices[0].position[0],
            tri.vertices[0].position[1],
            tri.vertices[0].position[2],
        );
        let v1 = Point3::new(
            tri.vertices[1].position[0],
            tri.vertices[1].position[1],
            tri.vertices[1].position[2],
        );
        let v2 = Point3::new(
            tri.vertices[2].position[0],
            tri.vertices[2].position[1],
            tri.vertices[2].position[2],
        );

        let area = triangle_area(&v0, &v1, &v2);
        if area > min_area {
            let edge1 = (v1 - v0).norm();
            let edge2 = (v2 - v1).norm();
            let edge3 = (v0 - v2).norm();
            let max_edge = edge1.max(edge2).max(edge3);
            if area / (max_edge * max_edge) > 1e-8 {
                result.triangles.push(tri.clone());
            }
        }
    }

    result
}

fn recalculate_normals(mesh: &Mesh) -> Mesh {
    let mut result = mesh.clone();
    let mut vertex_normals: HashMap<(i64, i64, i64), Vector3<f64>> = HashMap::new();
    let mut vertex_counts: HashMap<(i64, i64, i64), usize> = HashMap::new();

    let quantize = |val: f64| -> i64 {
        (val / 1e-6).round() as i64
    };

    for tri in &result.triangles {
        let v0 = Point3::new(
            tri.vertices[0].position[0],
            tri.vertices[0].position[1],
            tri.vertices[0].position[2],
        );
        let v1 = Point3::new(
            tri.vertices[1].position[0],
            tri.vertices[1].position[1],
            tri.vertices[1].position[2],
        );
        let v2 = Point3::new(
            tri.vertices[2].position[0],
            tri.vertices[2].position[1],
            tri.vertices[2].position[2],
        );

        let edge1 = v1 - v0;
        let edge2 = v2 - v0;
        let face_normal = edge1.cross(&edge2);

        if face_normal.norm() > 1e-12 {
            let face_normal = face_normal.normalize();
            let face_area = triangle_area(&v0, &v1, &v2);

            for v in &tri.vertices {
                let key = (
                    quantize(v.position[0]),
                    quantize(v.position[1]),
                    quantize(v.position[2]),
                );
                *vertex_normals.entry(key).or_insert_with(Vector3::zeros) += face_normal * face_area;
                *vertex_counts.entry(key).or_insert(0) += 1;
            }
        }
    }

    for tri in &mut result.triangles {
        for v in &mut tri.vertices {
            let key = (
                quantize(v.position[0]),
                quantize(v.position[1]),
                quantize(v.position[2]),
            );
            if let Some(normal) = vertex_normals.get(&key) {
                if normal.norm() > 1e-12 {
                    let normalized = normal.normalize();
                    v.normal = [normalized.x, normalized.y, normalized.z];
                }
            }
        }

        let v0 = Point3::new(
            tri.vertices[0].position[0],
            tri.vertices[0].position[1],
            tri.vertices[0].position[2],
        );
        let v1 = Point3::new(
            tri.vertices[1].position[0],
            tri.vertices[1].position[1],
            tri.vertices[1].position[2],
        );
        let v2 = Point3::new(
            tri.vertices[2].position[0],
            tri.vertices[2].position[1],
            tri.vertices[2].position[2],
        );

        let edge1 = v1 - v0;
        let edge2 = v2 - v0;
        let face_normal = edge1.cross(&edge2);

        if face_normal.norm() > 1e-12 {
            let face_normal = face_normal.normalize();
            let n0 = Vector3::new(
                tri.vertices[0].normal[0],
                tri.vertices[0].normal[1],
                tri.vertices[0].normal[2],
            );
            if face_normal.dot(&n0) < 0.0 {
                tri.vertices.swap(1, 2);
                for v in &mut tri.vertices {
                    v.normal = [-v.normal[0], -v.normal[1], -v.normal[2]];
                }
            }
        }
    }

    result
}

fn cleanup_mesh(mesh: &Mesh, epsilon: f64) -> Mesh {
    let mut result = remove_degenerate_triangles(mesh, epsilon);
    result = remove_duplicate_vertices(&result, epsilon);
    result = recalculate_normals(&result);
    result
}
