// ✅ Always full URLs for browser-safe imports
import * as THREE from "three";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.159.0/examples/jsm/loaders/GLTFLoader.js";

const container = document.getElementById("three-section");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111111);

const camera = new THREE.PerspectiveCamera(
  45,
  container.clientWidth / container.clientHeight,
  0.1,
  100
);
camera.position.set(0, 1, 3);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(window.devicePixelRatio);
container.appendChild(renderer.domElement);

// LIGHTS
const ambient = new THREE.AmbientLight(0xffffff, 0.6);
scene.add(ambient);

const directional = new THREE.DirectionalLight(0xffffff, 0.8);
directional.position.set(3, 3, 5);
scene.add(directional);

// LOAD MODEL
let model;
const loader = new GLTFLoader();
loader.load(
  "../../assets/3d/sculpture_bust_of_roza_loewenfeld.glb",
  (gltf) => {
    model = gltf.scene;
    model.scale.set(1, 1, 1);
    scene.add(model);
  },
  undefined,
  (err) => console.error("GLTF load error:", err)
);

// INTERACTION
let targetRotationX = 0;
let targetRotationY = 0;
let spinSpeed = 0.005;
let isHovering = false;

container.addEventListener("mouseenter", () => {
  isHovering = true;
});
container.addEventListener("mouseleave", () => {
  isHovering = false;
  targetRotationX = 0;
  targetRotationY = 0;
});
container.addEventListener("mousemove", (e) => {
  const rect = container.getBoundingClientRect();
  const mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const mouseY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  if (isHovering) {
    targetRotationY = mouseX * 0.5;
    targetRotationX = mouseY * 0.3;
  }
});

// ANIMATE
function animate() {
  requestAnimationFrame(animate);
  if (model) {
    if (!isHovering) {
      model.rotation.y += spinSpeed;
      model.rotation.x += (0 - model.rotation.x) * 0.05;
    } else {
      model.rotation.y += (targetRotationY - model.rotation.y) * 0.05;
      model.rotation.x += (targetRotationX - model.rotation.x) * 0.05;
    }
  }
  renderer.render(scene, camera);
}
animate();

// RESPONSIVE
window.addEventListener("resize", () => {
  camera.aspect = container.clientWidth / container.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
});
