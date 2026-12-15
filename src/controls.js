import * as THREE from 'three';

/**
 * First-person campus controls.
 *
 * Deliberate differences from the original prototype:
 *  - movement is scaled by delta time, so speed no longer depends on framerate
 *  - diagonal movement is normalised
 *  - the camera collides with buildings and the boundary wall
 *  - "go to destination" derives yaw/pitch from the target instead of calling
 *    lookAt(), which the render loop used to overwrite on the next frame
 *  - touch: drag to look, virtual joystick to walk
 */
export class CampusControls {
  constructor(camera, domElement, colliders, { bounds = 95, eyeHeight = 1.75 } = {}) {
    this.camera = camera;
    this.dom = domElement;
    this.colliders = colliders;
    this.bounds = bounds;
    this.eyeHeight = eyeHeight;

    this.yaw = 0;
    this.pitch = -0.05;
    this.position = new THREE.Vector3(0, eyeHeight, 52);
    this.altitude = eyeHeight;

    this.walkSpeed = 7.0;
    this.sprintSpeed = 13.0;
    this.lookSpeed = 0.0032;
    this.radius = 0.65;

    this.keys = new Set();
    this.dragging = false;
    this.pointerId = null;
    this.lastX = 0;
    this.lastY = 0;

    this.joystick = { active: false, x: 0, y: 0, pointerId: null };

    this._bindKeyboard();
    this._bindLook();
    this._apply();
  }

  /* ---------------- input ---------------- */

  _bindKeyboard() {
    const tracked = new Set([
      'w', 'a', 's', 'd', 'q', 'e',
      'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
      'shift', ' ',
    ]);

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (!tracked.has(k)) return;
      // Keep arrow keys from scrolling the page while exploring.
      if (k.startsWith('arrow') || k === ' ') e.preventDefault();
      this.keys.add(k);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    // Dropping focus (alt-tab) would otherwise leave keys stuck down.
    window.addEventListener('blur', () => this.keys.clear());
  }

  _bindLook() {
    const el = this.dom;

    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-ui]')) return;
      this.dragging = true;
      this.pointerId = e.pointerId;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      el.setPointerCapture?.(e.pointerId);
      el.classList.add('is-grabbing');
    });

    const end = (e) => {
      if (e.pointerId !== this.pointerId) return;
      this.dragging = false;
      this.pointerId = null;
      el.classList.remove('is-grabbing');
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);

    el.addEventListener('pointermove', (e) => {
      if (!this.dragging || e.pointerId !== this.pointerId) return;
      this.yaw -= (e.clientX - this.lastX) * this.lookSpeed;
      this.pitch -= (e.clientY - this.lastY) * this.lookSpeed * 0.85;
      this._clampPitch();
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
  }

  /**
   * Wires an on-screen joystick: two elements, a base and a knob inside it.
   * Returns a disposer.
   */
  bindJoystick(baseEl, knobEl) {
    const max = 42;

    const setKnob = (dx, dy) => {
      knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
    };

    const move = (e) => {
      if (!this.joystick.active || e.pointerId !== this.joystick.pointerId) return;
      const rect = baseEl.getBoundingClientRect();
      let dx = e.clientX - (rect.left + rect.width / 2);
      let dy = e.clientY - (rect.top + rect.height / 2);
      const len = Math.hypot(dx, dy) || 1;
      if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
      setKnob(dx, dy);
      this.joystick.x = dx / max;
      this.joystick.y = dy / max;
    };

    const start = (e) => {
      this.joystick.active = true;
      this.joystick.pointerId = e.pointerId;
      baseEl.setPointerCapture?.(e.pointerId);
      move(e);
    };

    const end = (e) => {
      if (e.pointerId !== this.joystick.pointerId) return;
      this.joystick.active = false;
      this.joystick.pointerId = null;
      this.joystick.x = 0;
      this.joystick.y = 0;
      setKnob(0, 0);
    };

    baseEl.addEventListener('pointerdown', start);
    baseEl.addEventListener('pointermove', move);
    baseEl.addEventListener('pointerup', end);
    baseEl.addEventListener('pointercancel', end);

    return () => {
      baseEl.removeEventListener('pointerdown', start);
      baseEl.removeEventListener('pointermove', move);
      baseEl.removeEventListener('pointerup', end);
      baseEl.removeEventListener('pointercancel', end);
    };
  }

  /* ---------------- collision ---------------- */

  _blocked(x, z) {
    // Only collide when walking near ground level — flying over is allowed.
    if (this.altitude > 4.5) return false;

    const r = this.radius;
    for (const c of this.colliders) {
      const minX = c.x - c.w / 2 - r;
      const maxX = c.x + c.w / 2 + r;
      const minZ = c.z - c.d / 2 - r;
      const maxZ = c.z + c.d / 2 + r;
      if (x > minX && x < maxX && z > minZ && z < maxZ) return true;
    }
    return false;
  }

  /* ---------------- update ---------------- */

  update(dt) {
    const k = this.keys;

    let forward = 0;
    let strafe = 0;

    if (k.has('w') || k.has('arrowup')) forward += 1;
    if (k.has('s') || k.has('arrowdown')) forward -= 1;
    if (k.has('d') || k.has('arrowright')) strafe += 1;
    if (k.has('a') || k.has('arrowleft')) strafe -= 1;

    // Virtual joystick contributes to the same movement vector.
    if (this.joystick.x || this.joystick.y) {
      strafe += this.joystick.x;
      forward -= this.joystick.y;
    }

    const mag = Math.hypot(forward, strafe);
    if (mag > 0) {
      // Normalise so diagonals are not faster than straight lines.
      forward /= mag;
      strafe /= mag;

      const speed = (k.has('shift') ? this.sprintSpeed : this.walkSpeed) * dt;

      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);

      // Forward is -Z rotated by yaw.
      const dx = (-sin * forward + cos * strafe) * speed;
      const dz = (-cos * forward - sin * strafe) * speed;

      // Resolve each axis separately so the player slides along walls.
      const nx = this.position.x + dx;
      if (!this._blocked(nx, this.position.z)) this.position.x = nx;
      const nz = this.position.z + dz;
      if (!this._blocked(this.position.x, nz)) this.position.z = nz;

      const lim = this.bounds;
      this.position.x = Math.max(-lim, Math.min(lim, this.position.x));
      this.position.z = Math.max(-lim, Math.min(lim, this.position.z));
    }

    // Altitude: Q down, E up (handy for an overview), Space eases back to eye level.
    if (this.keys.has('e')) this.altitude += 18 * dt;
    if (this.keys.has('q')) this.altitude -= 18 * dt;
    if (this.keys.has(' ')) this.altitude += (this.eyeHeight - this.altitude) * Math.min(1, dt * 6);
    this.altitude = Math.max(1.2, Math.min(70, this.altitude));

    this._apply();
  }

  _clampPitch() {
    this.pitch = Math.max(-1.15, Math.min(0.85, this.pitch));
  }

  _apply() {
    this.camera.position.set(this.position.x, this.altitude, this.position.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  /**
   * Finds the nearest walkable point to (x, z). Guards against a destination or
   * spawn point landing inside a building, which would otherwise trap the player.
   */
  _freeSpot(x, z) {
    if (!this._blocked(x, z)) return { x, z };
    for (let r = 2; r <= 24; r += 2) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const nx = x + Math.cos(ang) * r;
        const nz = z + Math.sin(ang) * r;
        if (!this._blocked(nx, nz)) return { x: nx, z: nz };
      }
    }
    return { x, z };
  }

  /**
   * Teleport to a destination and face a sensible direction.
   * Deriving yaw/pitch here is the fix for the "arrive but look wrong" bug.
   */
  teleport({ x, z, yaw, pitch = -0.02, altitude }) {
    this.altitude = altitude ?? this.eyeHeight;
    const spot = this._freeSpot(x, z);
    this.position.x = spot.x;
    this.position.z = spot.z;
    this.yaw = yaw ?? this.yaw;
    this.pitch = pitch;
    this._apply();
  }

  /** Look at a world point, keeping the camera position fixed. */
  lookAtPoint(point) {
    const dx = point.x - this.position.x;
    const dz = point.z - this.position.z;
    const dy = (point.y ?? 2) - this.altitude;
    this.yaw = Math.atan2(-dx, -dz);
    this.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    this._clampPitch();
    this._apply();
  }
}
