import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MeshData } from "./types";

export interface SceneObjects {
  [id: string]: THREE.Mesh;
}

export function initScene(container: HTMLElement): {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
} {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x16213e);

  const width = container.clientWidth;
  const height = container.clientHeight;

  const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
  camera.position.set(8, 8, 8);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.minDistance = 2;
  controls.maxDistance = 50;

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
  scene.add(ambientLight);

  const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
  directionalLight.position.set(10, 20, 10);
  directionalLight.castShadow = true;
  directionalLight.shadow.mapSize.width = 2048;
  directionalLight.shadow.mapSize.height = 2048;
  directionalLight.shadow.camera.near = 0.5;
  directionalLight.shadow.camera.far = 50;
  directionalLight.shadow.camera.left = -20;
  directionalLight.shadow.camera.right = 20;
  directionalLight.shadow.camera.top = 20;
  directionalLight.shadow.camera.bottom = -20;
  scene.add(directionalLight);

  const pointLight1 = new THREE.PointLight(0x4a90d9, 0.3, 30);
  pointLight1.position.set(-10, 5, -10);
  scene.add(pointLight1);

  const pointLight2 = new THREE.PointLight(0xd94a4a, 0.3, 30);
  pointLight2.position.set(10, 5, 10);
  scene.add(pointLight2);

  const gridHelper = new THREE.GridHelper(20, 20, 0x533483, 0x1a1a2e);
  gridHelper.position.y = -0.01;
  scene.add(gridHelper);

  const axesHelper = new THREE.AxesHelper(5);
  scene.add(axesHelper);

  const groundGeometry = new THREE.PlaneGeometry(50, 50);
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x0f3460,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
  });
  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  scene.add(ground);

  return { scene, camera, renderer, controls };
}

export function createMeshFromData(
  meshData: MeshData,
  color: string
): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();

  const vertices = new Float32Array(meshData.vertices);
  const normals = new Float32Array(meshData.normals);
  const indices = new Uint32Array(meshData.indices);

  geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    metalness: 0.1,
    roughness: 0.5,
    side: THREE.DoubleSide,
    flatShading: false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return mesh;
}

export function updateMeshGeometry(
  mesh: THREE.Mesh,
  meshData: MeshData
): void {
  const geometry = mesh.geometry;
  geometry.dispose();

  const vertices = new Float32Array(meshData.vertices);
  const normals = new Float32Array(meshData.normals);
  const indices = new Uint32Array(meshData.indices);

  geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.normal.needsUpdate = true;
  geometry.index!.needsUpdate = true;
}

export function updateMeshColor(mesh: THREE.Mesh, color: string): void {
  (mesh.material as THREE.MeshStandardMaterial).color.set(color);
}

export function handleResize(
  camera: THREE.PerspectiveCamera,
  renderer: THREE.WebGLRenderer,
  container: HTMLElement
): void {
  const width = container.clientWidth;
  const height = container.clientHeight;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
}

export function animate(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls
): () => void {
  let animationId: number;

  function tick() {
    animationId = requestAnimationFrame(tick);
    controls.update();
    renderer.render(scene, camera);
  }

  tick();

  return () => {
    cancelAnimationFrame(animationId);
  };
}

export function cleanupScene(
  renderer: THREE.WebGLRenderer,
  container: HTMLElement,
  sceneObjects: SceneObjects
): void {
  Object.values(sceneObjects).forEach((mesh) => {
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  });

  if (renderer.domElement.parentNode === container) {
    container.removeChild(renderer.domElement);
  }

  renderer.dispose();
}
