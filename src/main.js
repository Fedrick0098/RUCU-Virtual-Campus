import * as THREE from 'three';
import './style.css';

import { buildCampus } from './campus.js';
import { CampusControls } from './controls.js';
import {
  initPageChrome,
  initGallery,
  initImageFallbacks,
  initVideos,
  initHotspots,
  initDestinations,
  initTabs,
} from './ui.js';

/* ------------------------------------------------------------------ *
 * Page chrome works with or without the 3D view, so wire it first.
 * ------------------------------------------------------------------ */

initPageChrome();
initGallery();
initImageFallbacks();
initVideos();
initTabs();

/* ------------------------------------------------------------------ *
 * Graceful degradation
 * ------------------------------------------------------------------ */

const host = document.querySelector('#campus-view');

function showFallback(message, detail) {
  if (!host) return;
  host.innerHTML = `
    <div class="scene-error">
      <strong>${message}</strong>
      <p>${detail}</p>
      <p><a class="scene-error-link" href="#media">Browse the photographs instead →</a></p>
    </div>
  `;
}

function webglAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ *
 * The 3D campus
 * ------------------------------------------------------------------ */

function initCampus() {
  if (!host) return;

  if (!webglAvailable()) {
    showFallback(
      '3D view not supported on this device',
      'Your browser could not start WebGL. The photographs and video tour below still work.'
    );
    return;
  }

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    failIfMajorPerformanceCaveat: false,
  });

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.domElement.setAttribute('aria-label', 'Interactive 3D view of the RUCU campus');
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.tabIndex = 0;

  host.innerHTML = '';
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);

  scene.add(new THREE.HemisphereLight(0xdfeaf2, 0x8a6a52, 1.5));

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

  const clock = new THREE.Clock();
  let firstFrame = true;
  let paused = false;

  function animate() {
    if (paused) return;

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

  /* --- fault tolerance around the graphics context --- */

  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    paused = true;
    showFallback(
      'The 3D view stopped responding',
      'The graphics context was lost, which usually happens after the device sleeps or runs low on memory. Reload the page to restore it.'
    );
  });

  renderer.domElement.addEventListener('webglcontextrestored', () => {
    paused = false;
    clock.getDelta();
    renderer.setAnimationLoop(animate);
  });

  // Drop the time spent in a background tab so returning does not jump the camera.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) clock.getDelta();
  });
}

/* Any failure while building the scene shows a readable message
   instead of leaving an empty dark panel. */
try {
  initCampus();
} catch (error) {
  console.error('Campus scene failed to start:', error);
  showFallback(
    'The 3D campus could not start',
    'Something went wrong while building the scene. The photographs and video tour below still work.'
  );
}
