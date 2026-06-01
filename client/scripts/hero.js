// hero.js

// shrinking hero on scroll
const hero = document.querySelector(".hero-section");

window.addEventListener("scroll", () => {
  const scrollY = window.scrollY;
  const progress = Math.min(scrollY / 150, 1);

  let minScale = getComputedStyle(hero).getPropertyValue("--_min-scale").trim();
  let maxRadius = getComputedStyle(hero)
    .getPropertyValue("--_min-radius")
    .trim();

  const scale = 1 - (1 - minScale) * progress;
  const radius = maxRadius * progress;

  hero.style.transform = `scale(${scale})`;
  hero.style.borderRadius = `0 0 ${radius}dvw ${radius}dvw`;
});

// cta

const token = localStorage.getItem("token");
document
  .querySelector(".hero-inline-start .btn-cta")
  .addEventListener("click", () => {
    window.location = token ? "/html/auctions.html" : "/html/login.html";
  });

// 3d

import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.159.0/build/three.module.js";
import { GLTFLoader } from "https://cdn.jsdelivr.net/npm/three@0.159.0/examples/jsm/loaders/GLTFLoader.js";

const container = document.querySelector(".hero-inline-end");
const canvas = container.querySelector(".three-canvas");
const column = container.querySelector(".column");
const prevBtn = container.querySelector(".column-prev");
const nextBtn = container.querySelector(".column-next");
const indicators = Array.from(container.querySelectorAll(".column-indicator"));

const totalFaces = Math.max(indicators.length, 1);
const step = 90;
let currentIndex = 0;
let angle = 0;

const modelPaths = [
  "../assets/3d/sculpture_roza_loewenfeld.glb",
  "../assets/3d/pocket_watch.glb",
  "../assets/3d/hydria_apothecary_vase.glb",
  "../assets/3d/ubuntu_24.04_laptop.glb",
];

// canvas setup
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  30,
  container.clientWidth / container.clientHeight,
  0.1,
  2000,
);
camera.position.set(0, 0, 6);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(container.clientWidth, container.clientHeight);

scene.add(new THREE.AmbientLight(0xffffff, 0.6));
const dir1 = new THREE.DirectionalLight(0xfff5e8, 1.2);
dir1.position.set(-5, 5, 0);
scene.add(dir1);
const dir2 = new THREE.DirectionalLight(0xfff5e8, 0.6);
dir2.position.set(8, -5, -10);
scene.add(dir2);

const loader = new GLTFLoader();
let model = null;
let currentModelPath = null;

function disposeModel(obj) {
  if (!obj) return;
  obj.traverse((child) => {
    if (child.geometry) {
      child.geometry.dispose();
    }
    if (child.material) {
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      } else {
        if (child.material.map) child.material.map.dispose();
        child.material.dispose();
      }
    }
  });
}

function fitModelToCamera(object, camera, factor = 1.6) {
  const box = new THREE.Box3().setFromObject(object);
  const size = new THREE.Vector3();
  box.getSize(size);
  const center = new THREE.Vector3();
  box.getCenter(center);

  object.position.x -= center.x;
  object.position.y -= center.y;
  object.position.z -= center.z;

  const maxDim = Math.max(size.x, size.y, size.z);
  if (maxDim === 0) return;

  const fov = camera.fov * (Math.PI / 180);
  let cameraZ = Math.abs(maxDim / 2 / Math.tan(fov / 2));
  cameraZ *= factor;

  camera.position.set(0, 0, cameraZ);
  camera.near = Math.max(0.1, cameraZ / 1000);
  camera.far = cameraZ + 2000;
  camera.updateProjectionMatrix();
}

// load model
function loadModel(path) {
  if (!path) return;
  if (currentModelPath === path) return;

  if (model) {
    scene.remove(model);
    disposeModel(model);
    model = null;
    currentModelPath = null;
  }

  const cached = preloadedModels.get(path);

  if (cached) {
    model = cached.clone(true);
    scene.add(model);
    fitModelToCamera(model, camera);
    currentModelPath = path;
    return;
  }

  loader.load(
    path,
    (gltf) => {
      model = gltf.scene;
      scene.add(model);
      fitModelToCamera(model, camera);

      preloadedModels.set(path, gltf.scene.clone(true));

      currentModelPath = path;
    },
    (xhr) => {},
    (err) => {
      console.error("Model load error:", err);
    },
  );
}

// preload
const preloadedModels = new Map();
let preloadComplete = false;

function preloadSingleModel(path) {
  return new Promise((resolve, reject) => {
    loader.load(
      path,
      (gltf) => {
        const original = gltf.scene;
        preloadedModels.set(path, original);
        resolve(original);
      },
      undefined,
      reject,
    );
  });
}

async function preloadAllModels() {
  const uniquePaths = [...new Set(modelPaths)];

  try {
    await Promise.all(uniquePaths.map((p) => preloadSingleModel(p)));
  } catch (err) {
    console.warn(
      "Some models failed to preload. They will load on demand.",
      err,
    );
  }

  preloadComplete = true;
}

preloadAllModels();

// carousel
function rotateTo(index, direct = false) {
  const targetIndex = ((index % totalFaces) + totalFaces) % totalFaces;
  if (!direct) {
    const diff = (targetIndex - currentIndex + totalFaces) % totalFaces;
    if (diff === 1) angle -= step;
    else if (diff === totalFaces - 1) angle += step;
    else angle -= step * diff;
  } else {
    angle = -targetIndex * step;
  }
  currentIndex = targetIndex;
  column.style.transform = `rotateX(${angle}deg)`; // indicators
  indicators.forEach((btn, i) =>
    btn.classList.toggle("active", i === currentIndex),
  ); // switch model
  const path = modelPaths[currentIndex] || modelPaths[0];
  loadModel(path);
}

indicators.forEach((btn, i) => {
  btn.addEventListener("click", () => rotateTo(i));
});
nextBtn.addEventListener("click", () => rotateTo(currentIndex + 1));
prevBtn.addEventListener("click", () => rotateTo(currentIndex - 1));

let autoplayInterval = null;
const autoplayDelay = 10000;

function startAutoplay() {
  stopAutoplay();
  autoplayInterval = setInterval(
    () => rotateTo(currentIndex + 1),
    autoplayDelay,
  );
}
function stopAutoplay() {
  if (autoplayInterval) {
    clearInterval(autoplayInterval);
    autoplayInterval = null;
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") stopAutoplay();
  else startAutoplay();
});

container.addEventListener("mouseenter", stopAutoplay);
container.addEventListener("mouseleave", startAutoplay);

rotateTo(0, true);
startAutoplay();

// Hover interactions for model rotation
const hoverContainer = canvas;
let isHovering = false;
let targetRotationX = 0;
let targetRotationY = 0;
const spinSpeed = 0.005;

function lerpAngle(a, b, t) {
  const diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  return a + diff * t;
}

hoverContainer.addEventListener("mouseenter", () => (isHovering = true));
hoverContainer.addEventListener("mouseleave", () => {
  isHovering = false;
  targetRotationX = 0;
  targetRotationY = 0;
});
hoverContainer.addEventListener("mousemove", (e) => {
  const rect = hoverContainer.getBoundingClientRect();
  const mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const mouseY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  if (isHovering) {
    targetRotationY = mouseX * 1.2;
    targetRotationX = -mouseY * 0.6;
  }
});

function animate() {
  requestAnimationFrame(animate);

  if (model) {
    if (!isHovering) {
      model.rotation.y = (model.rotation.y + spinSpeed) % (Math.PI * 2);
      model.rotation.x = lerpAngle(model.rotation.x, 0, 0.05);
    } else {
      model.rotation.y = lerpAngle(model.rotation.y, targetRotationY, 0.06);
      model.rotation.x = lerpAngle(model.rotation.x, targetRotationX, 0.06);
    }
  }

  renderer.render(scene, camera);
}
animate();

function onResize() {
  const w = container.clientWidth || 600;
  const h = container.clientHeight || 400;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
}
window.addEventListener("resize", onResize);
