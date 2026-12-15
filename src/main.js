import * as THREE from 'three';
import './style.css';

import { buildCampus } from './campus.js';
import { CampusControls } from './controls.js';
import {
  initPageChrome,
  initGallery,
  initVideos,
  initHotspots,
  initDestinations,
  initTabs,
} from './ui.js';

initPageChrome();
initGallery();
initVideos();
initTabs();

/* ------------------------------------------------------------------ *
 * Renderer
 * ------------------------------------------------------------------ */

const host = document.querySelector('#campus-view');

function fail(message) {
  if (!host) return;
  host.innerHTML = `<div class="scene-error"><strong>3D view unavailable</strong><p>${message}</p></div>`;
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  fail('This browser or device could not start WebGL. Try Chrome, Edge or Firefox with hardware acceleration enabled.');
  throw err;
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.domElement.setAttribute('aria-label', 'Interactive 3D view of the RUCU campus');
renderer.domElement.tabIndex = 0;

host.innerHTML = '';
host.appendChild(renderer.domElement);

/* ------------------------------------------------------------------ *
 * Scene
 * ------------------------------------------------------------------ */

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);

const hemi = new THREE.HemisphereLight(0xdfeaf2, 0x8a6a52, 1.5);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff4e2, 2.0);
sun.position.set(-70, 95, 55);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 320;
sun.shadow.camera.left = -120;
sun.shadow.camera.right = 120;
sun.shadow.camera.top = 120;
sun.shadow.camera.bottom = -120;
sun.shadow.bias = -0.0008;
scene.add(sun);

const fill = new THREE.DirectionalLight(0xbfd6e8, 0.45);
fill.position.set(60, 40, -70);
scene.add(fill);

const { colliders, hotspots, destinations } = buildCampus(scene);

/* ------------------------------------------------------------------ *
 * Controls
 * ------------------------------------------------------------------ */

const controls = new CampusControls(camera, renderer.domElement, colliders, { bounds: 92 });
// Spawn just inside the main gate, on the clear approach road.
controls.teleport({ x: 0, z: 58, yaw: 0, pitch: -0.03 });

// ?view=plan gives an overhead layout view (also handy for checking the model).
const params = new URLSearchParams(window.location.search);
if (params.get('view') === 'plan') {
  controls.teleport({ x: 0, z: -6, yaw: 0, pitch: -1.1, altitude: 165 });
}

initDestinations({
  select: document.querySelector('#destination'),
  button: document.querySelector('#go-destination'),
  controls,
  destinations,
});

const bob = initHotspots({
  camera,
  domElement: renderer.domElement,
  targets: hotspots,
  controls,
});

const joystickBase = document.querySelector('#joystick');
const joystickKnob = document.querySelector('#joystick-knob');
if (joystickBase && joystickKnob) controls.bindJoystick(joystickBase, joystickKnob);

/* ------------------------------------------------------------------ *
 * Resize
 * ------------------------------------------------------------------ */

function resize() {
  const w = host.clientWidth || 1;
  const h = host.clientHeight || 1;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

if ('ResizeObserver' in window) {
  new ResizeObserver(resize).observe(host);
} else {
  window.addEventListener('resize', resize);
}
resize();

/* ------------------------------------------------------------------ *
 * Loop
 * ------------------------------------------------------------------ */

const clock = new THREE.Clock();
let firstFrame = true;

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05); // clamp so alt-tabbing cannot teleport you
  const t = clock.elapsedTime;

  controls.update(dt);
  bob(t);
  renderer.render(scene, camera);

  if (firstFrame) {
    firstFrame = false;
    host.classList.add('ready');
    document.querySelector('.viewer')?.classList.add('loaded');
  }
}

renderer.setAnimationLoop(animate);

/* ------------------------------------------------------------------ *
 * Robustness
 * ------------------------------------------------------------------ */

renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  fail('The graphics context was lost. Reload the page to restore the campus view.');
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) clock.getDelta(); // discard the time spent in another tab
});
