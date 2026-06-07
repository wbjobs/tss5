import * as THREE from "three";

export interface FaceSelection {
  solidId: string;
  faceIndex: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  vertexIndices: [number, number, number];
}

export interface MeasurementResult {
  distance: number;
  angle: number;
  pointA: THREE.Vector3;
  pointB: THREE.Vector3;
  normalA: THREE.Vector3;
  normalB: THREE.Vector3;
  solidIdA: string;
  solidIdB: string;
}

export function getFaceFromIntersection(
  intersect: THREE.Intersection,
  mesh: THREE.Mesh
): FaceSelection | null {
  if (intersect.faceIndex === undefined) return null;

  const geometry = mesh.geometry;
  const index = geometry.index;
  const positionAttribute = geometry.getAttribute("position");
  const normalAttribute = geometry.getAttribute("normal");

  if (!positionAttribute) return null;

  let v1: THREE.Vector3, v2: THREE.Vector3, v3: THREE.Vector3;
  let n1: THREE.Vector3, n2: THREE.Vector3, n3: THREE.Vector3;

  if (index) {
    const i = intersect.faceIndex * 3;
    v1 = new THREE.Vector3().fromBufferAttribute(positionAttribute, index.getX(i));
    v2 = new THREE.Vector3().fromBufferAttribute(positionAttribute, index.getX(i + 1));
    v3 = new THREE.Vector3().fromBufferAttribute(positionAttribute, index.getX(i + 2));

    if (normalAttribute) {
      n1 = new THREE.Vector3().fromBufferAttribute(normalAttribute, index.getX(i));
      n2 = new THREE.Vector3().fromBufferAttribute(normalAttribute, index.getX(i + 1));
      n3 = new THREE.Vector3().fromBufferAttribute(normalAttribute, index.getX(i + 2));
    } else {
      const edge1 = new THREE.Vector3().subVectors(v2, v1);
      const edge2 = new THREE.Vector3().subVectors(v3, v1);
      const normal = new THREE.Vector3().crossVectors(edge1, edge2).normalize();
      n1 = n2 = n3 = normal;
    }
  } else {
    const i = intersect.faceIndex * 3;
    v1 = new THREE.Vector3().fromBufferAttribute(positionAttribute, i);
    v2 = new THREE.Vector3().fromBufferAttribute(positionAttribute, i + 1);
    v3 = new THREE.Vector3().fromBufferAttribute(positionAttribute, i + 2);

    if (normalAttribute) {
      n1 = new THREE.Vector3().fromBufferAttribute(normalAttribute, i);
      n2 = new THREE.Vector3().fromBufferAttribute(normalAttribute, i + 1);
      n3 = new THREE.Vector3().fromBufferAttribute(normalAttribute, i + 2);
    } else {
      const edge1 = new THREE.Vector3().subVectors(v2, v1);
      const edge2 = new THREE.Vector3().subVectors(v3, v1);
      const normal = new THREE.Vector3().crossVectors(edge1, edge2).normalize();
      n1 = n2 = n3 = normal;
    }
  }

  v1.applyMatrix4(mesh.matrixWorld);
  v2.applyMatrix4(mesh.matrixWorld);
  v3.applyMatrix4(mesh.matrixWorld);

  const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  n1.applyMatrix3(normalMatrix).normalize();
  n2.applyMatrix3(normalMatrix).normalize();
  n3.applyMatrix3(normalMatrix).normalize();

  const averageNormal = new THREE.Vector3()
    .add(n1)
    .add(n2)
    .add(n3)
    .divideScalar(3)
    .normalize();

  return {
    solidId: mesh.userData.id,
    faceIndex: intersect.faceIndex,
    point: intersect.point.clone(),
    normal: averageNormal,
    vertexIndices: [
      intersect.faceIndex * 3,
      intersect.faceIndex * 3 + 1,
      intersect.faceIndex * 3 + 2,
    ],
  };
}

export function pointToTriangleDistance(
  point: THREE.Vector3,
  v1: THREE.Vector3,
  v2: THREE.Vector3,
  v3: THREE.Vector3
): { distance: number; closestPoint: THREE.Vector3 } {
  const edge1 = new THREE.Vector3().subVectors(v2, v1);
  const edge2 = new THREE.Vector3().subVectors(v3, v1);
  const v0 = new THREE.Vector3().subVectors(v1, point);

  const a = edge1.dot(edge1);
  const b = edge1.dot(edge2);
  const c = edge2.dot(edge2);
  const d = edge1.dot(v0);
  const e = edge2.dot(v0);

  const det = a * c - b * b;
  let s = b * e - c * d;
  let t = b * d - a * e;

  if (s + t <= det) {
    if (s < 0) {
      if (t < 0) {
        if (d < 0) {
          t = 0;
          s = -d / a > 1 ? 1 : -d / a < 0 ? 0 : -d / a;
        } else {
          s = 0;
          t = -e / c > 1 ? 1 : -e / c < 0 ? 0 : -e / c;
        }
      } else {
        s = 0;
        t = -e / c > 1 ? 1 : -e / c < 0 ? 0 : -e / c;
      }
    } else if (t < 0) {
      t = 0;
      s = -d / a > 1 ? 1 : -d / a < 0 ? 0 : -d / a;
    } else {
      const invDet = 1 / det;
      s *= invDet;
      t *= invDet;
    }
  } else {
    if (s < 0) {
      const tmp0 = b + d;
      const tmp1 = c + e;
      if (tmp1 > tmp0) {
        const numer = tmp1 - tmp0;
        const denom = a - 2 * b + c;
        s = numer / denom > 1 ? 1 : numer / denom < 0 ? 0 : numer / denom;
        t = 1 - s;
      } else {
        s = 0;
        t = -e / c > 1 ? 1 : -e / c < 0 ? 0 : -e / c;
      }
    } else if (t < 0) {
      const tmp0 = b + e;
      const tmp1 = a + d;
      if (tmp1 > tmp0) {
        const numer = tmp1 - tmp0;
        const denom = a - 2 * b + c;
        s = numer / denom > 1 ? 1 : numer / denom < 0 ? 0 : numer / denom;
        t = 1 - s;
      } else {
        t = 0;
        s = -d / a > 1 ? 1 : -d / a < 0 ? 0 : -d / a;
      }
    } else {
      const numer = c + e - b - d;
      const denom = a - 2 * b + c;
      s = numer / denom > 1 ? 1 : numer / denom < 0 ? 0 : numer / denom;
      t = 1 - s;
    }
  }

  const closestPoint = new THREE.Vector3()
    .copy(v1)
    .add(edge1.multiplyScalar(s))
    .add(edge2.multiplyScalar(t));

  const distance = point.distanceTo(closestPoint);

  return { distance, closestPoint };
}

export function getTriangleVertices(
  mesh: THREE.Mesh,
  faceIndex: number
): [THREE.Vector3, THREE.Vector3, THREE.Vector3] | null {
  const geometry = mesh.geometry;
  const index = geometry.index;
  const positionAttribute = geometry.getAttribute("position");

  if (!positionAttribute) return null;

  let v1: THREE.Vector3, v2: THREE.Vector3, v3: THREE.Vector3;

  if (index) {
    const i = faceIndex * 3;
    v1 = new THREE.Vector3().fromBufferAttribute(positionAttribute, index.getX(i));
    v2 = new THREE.Vector3().fromBufferAttribute(positionAttribute, index.getX(i + 1));
    v3 = new THREE.Vector3().fromBufferAttribute(positionAttribute, index.getX(i + 2));
  } else {
    const i = faceIndex * 3;
    v1 = new THREE.Vector3().fromBufferAttribute(positionAttribute, i);
    v2 = new THREE.Vector3().fromBufferAttribute(positionAttribute, i + 1);
    v3 = new THREE.Vector3().fromBufferAttribute(positionAttribute, i + 2);
  }

  v1.applyMatrix4(mesh.matrixWorld);
  v2.applyMatrix4(mesh.matrixWorld);
  v3.applyMatrix4(mesh.matrixWorld);

  return [v1, v2, v3];
}

export function calculateFaceToFaceDistance(
  meshA: THREE.Mesh,
  faceIndexA: number,
  meshB: THREE.Mesh,
  faceIndexB: number
): { distance: number; closestPointA: THREE.Vector3; closestPointB: THREE.Vector3 } {
  const triA = getTriangleVertices(meshA, faceIndexA);
  const triB = getTriangleVertices(meshB, faceIndexB);

  if (!triA || !triB) {
    return {
      distance: Infinity,
      closestPointA: new THREE.Vector3(),
      closestPointB: new THREE.Vector3(),
    };
  }

  const [a1, a2, a3] = triA;
  const [b1, b2, b3] = triB;

  const samplesA = [a1, a2, a3];
  const samplesB = [b1, b2, b3];

  const edgeMidA = [
    new THREE.Vector3().addVectors(a1, a2).multiplyScalar(0.5),
    new THREE.Vector3().addVectors(a2, a3).multiplyScalar(0.5),
    new THREE.Vector3().addVectors(a3, a1).multiplyScalar(0.5),
  ];
  const edgeMidB = [
    new THREE.Vector3().addVectors(b1, b2).multiplyScalar(0.5),
    new THREE.Vector3().addVectors(b2, b3).multiplyScalar(0.5),
    new THREE.Vector3().addVectors(b3, b1).multiplyScalar(0.5),
  ];

  const centerA = new THREE.Vector3()
    .add(a1)
    .add(a2)
    .add(a3)
    .divideScalar(3);
  const centerB = new THREE.Vector3()
    .add(b1)
    .add(b2)
    .add(b3)
    .divideScalar(3);

  samplesA.push(...edgeMidA, centerA);
  samplesB.push(...edgeMidB, centerB);

  let minDistance = Infinity;
  let closestPointA = new THREE.Vector3();
  let closestPointB = new THREE.Vector3();

  for (const pointA of samplesA) {
    const result = pointToTriangleDistance(pointA, b1, b2, b3);
    if (result.distance < minDistance) {
      minDistance = result.distance;
      closestPointA = pointA.clone();
      closestPointB = result.closestPoint.clone();
    }
  }

  for (const pointB of samplesB) {
    const result = pointToTriangleDistance(pointB, a1, a2, a3);
    if (result.distance < minDistance) {
      minDistance = result.distance;
      closestPointA = result.closestPoint.clone();
      closestPointB = pointB.clone();
    }
  }

  const edgesA: [THREE.Vector3, THREE.Vector3][] = [
    [a1, a2],
    [a2, a3],
    [a3, a1],
  ];
  const edgesB: [THREE.Vector3, THREE.Vector3][] = [
    [b1, b2],
    [b2, b3],
    [b3, b1],
  ];

  for (const [ea1, ea2] of edgesA) {
    for (const [eb1, eb2] of edgesB) {
      const edgeResult = edgeToEdgeDistance(ea1, ea2, eb1, eb2);
      if (edgeResult.distance < minDistance) {
        minDistance = edgeResult.distance;
        closestPointA = edgeResult.pointA.clone();
        closestPointB = edgeResult.pointB.clone();
      }
    }
  }

  return { distance: minDistance, closestPointA, closestPointB };
}

export function edgeToEdgeDistance(
  a1: THREE.Vector3,
  a2: THREE.Vector3,
  b1: THREE.Vector3,
  b2: THREE.Vector3
): { distance: number; pointA: THREE.Vector3; pointB: THREE.Vector3 } {
  const u = new THREE.Vector3().subVectors(a2, a1);
  const v = new THREE.Vector3().subVectors(b2, b1);
  const w = new THREE.Vector3().subVectors(a1, b1);

  const a = u.dot(u);
  const b = u.dot(v);
  const c = v.dot(v);
  const d = u.dot(w);
  const e = v.dot(w);
  const denom = a * c - b * b;

  let s: number, t: number;

  if (denom < 1e-10) {
    s = 0;
    t = (b * s - e) / c;
    const tClamped = Math.max(0, Math.min(1, t));
    const pointA = a1.clone();
    const pointB = new THREE.Vector3().copy(b1).add(v.multiplyScalar(tClamped));
    return {
      distance: pointA.distanceTo(pointB),
      pointA,
      pointB,
    };
  }

  s = (b * e - c * d) / denom;
  t = (a * e - b * d) / denom;

  s = Math.max(0, Math.min(1, s));
  t = Math.max(0, Math.min(1, t));

  const pointA = new THREE.Vector3().copy(a1).add(u.multiplyScalar(s));
  const pointB = new THREE.Vector3().copy(b1).add(v.multiplyScalar(t));

  return {
    distance: pointA.distanceTo(pointB),
    pointA,
    pointB,
  };
}

export function calculateAngle(
  normalA: THREE.Vector3,
  normalB: THREE.Vector3
): number {
  const dot = normalA.dot(normalB);
  const clamped = Math.max(-1, Math.min(1, dot));
  const radians = Math.acos(clamped);
  return (radians * 180) / Math.PI;
}

export function performMeasurement(
  selectionA: FaceSelection,
  selectionB: FaceSelection,
  meshes: { [id: string]: THREE.Mesh }
): MeasurementResult | null {
  const meshA = meshes[selectionA.solidId];
  const meshB = meshes[selectionB.solidId];

  if (!meshA || !meshB) return null;

  const { distance, closestPointA, closestPointB } = calculateFaceToFaceDistance(
    meshA,
    selectionA.faceIndex,
    meshB,
    selectionB.faceIndex
  );

  const angle = calculateAngle(selectionA.normal, selectionB.normal);

  return {
    distance,
    angle,
    pointA: closestPointA,
    pointB: closestPointB,
    normalA: selectionA.normal.clone(),
    normalB: selectionB.normal.clone(),
    solidIdA: selectionA.solidId,
    solidIdB: selectionB.solidId,
  };
}
