import * as THREE from 'three';

// Matches the base path used by the Pages workflow.
const MEDIA = `${import.meta.env.BASE_URL}media/`;

/* ------------------------------------------------------------------ *
 * Lightbox for photos
 * ------------------------------------------------------------------ */

let lightbox = null;

function ensureLightbox() {
  if (lightbox) return lightbox;

  lightbox = document.createElement('div');
  lightbox.className = 'lightbox';
  lightbox.innerHTML = `
    <button class="lightbox-close" aria-label="Close">×</button>
    <figure>
      <img alt="" />
      <figcaption></figcaption>
    </figure>
  `;
  document.body.appendChild(lightbox);

  const close = () => {
    lightbox.classList.remove('open');
    document.body.classList.remove('no-scroll');
    lightbox.querySelector('img').src = '';
  };

  lightbox.querySelector('.lightbox-close').addEventListener('click', close);
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) close();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });

  return lightbox;
}

export function openPhoto(src, caption = '') {
  const lb = ensureLightbox();
  lb.querySelector('img').src = src;
  lb.querySelector('img').alt = caption;
  lb.querySelector('figcaption').textContent = caption;
  lb.classList.add('open');
  document.body.classList.add('no-scroll');
}

export function initGallery() {
  document.querySelectorAll('[data-photo]').forEach((el) => {
    el.addEventListener('click', () => {
      openPhoto(el.dataset.photo, el.dataset.caption || '');
    });
  });
}

/** Keeps the page readable if an image fails to load (slow or broken network). */
export function initImageFallbacks() {
  const mark = (img) => {
    img.classList.add('img-failed');
    img.dataset.failed = 'true';
  };

  document.querySelectorAll('img').forEach((img) => {
    img.addEventListener('error', () => mark(img), { once: true });
    // Already failed before this ran.
    if (img.complete && img.naturalWidth === 0) mark(img);
  });
}

/* ------------------------------------------------------------------ *
 * Video modal
 * ------------------------------------------------------------------ */

export function initVideos() {
  let modal = document.querySelector('.video-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'video-modal';
    modal.innerHTML = `
      <div class="video-shell">
        <button class="video-close" aria-label="Close video">×</button>
        <video controls playsinline preload="metadata"></video>
        <p class="video-caption"></p>
      </div>
    `;
    document.body.appendChild(modal);

    const video = modal.querySelector('video');
    const close = () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
      modal.classList.remove('open');
      document.body.classList.remove('no-scroll');
    };

    modal.querySelector('.video-close').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

    // A failed clip should say so rather than sit on a black rectangle.
    video.addEventListener('error', () => {
      if (!video.getAttribute('src')) return;
      modal.querySelector('.video-caption').textContent =
        'This clip could not be loaded. Check your connection and try again.';
    });
  }

  document.querySelectorAll('[data-video]').forEach((el) => {
    el.addEventListener('click', () => {
      const video = modal.querySelector('video');
      video.src = el.dataset.video;
      if (el.dataset.poster) video.poster = el.dataset.poster;
      modal.querySelector('.video-caption').textContent = el.dataset.caption || '';
      modal.classList.add('open');
      document.body.classList.add('no-scroll');
      video.play().catch(() => { /* autoplay may be blocked; controls remain */ });
    });
  });
}

/* ------------------------------------------------------------------ *
 * Clickable hotspots inside the 3D scene
 * ------------------------------------------------------------------ */

export function initHotspots({ camera, domElement, targets, controls }) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  let downX = 0;
  let downY = 0;
  let downTime = 0;

  domElement.addEventListener('pointerdown', (e) => {
    downX = e.clientX;
    downY = e.clientY;
    downTime = performance.now();
  });

  domElement.addEventListener('pointerup', (e) => {
    // Ignore the end of a look-drag: only treat it as a click if it was a tap.
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (moved > 8 || performance.now() - downTime > 600) return;

    const rect = domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(targets, true);
    if (!hits.length) return;

    const spot = hits[0].object.userData.hotspot;
    if (!spot) return;

    openPhoto(`${MEDIA}${spot.photo}`, spot.title);

    // Turn the camera towards whatever was clicked.
    const world = hits[0].point;
    if (controls) controls.lookAtPoint({ x: world.x, y: spot.y ?? 2, z: world.z });
  });

  // Gentle bob so the markers read as interactive.
  return (time) => {
    for (const t of targets) {
      if (t.userData?.id) t.position.y += Math.sin(time * 2 + t.userData.id.length) * 0.0016;
    }
  };
}

/* ------------------------------------------------------------------ *
 * Destination picker
 * ------------------------------------------------------------------ */

export function initDestinations({ select, button, controls, destinations }) {
  if (!select || !button) return;

  const go = () => {
    const target = destinations[select.value];
    if (!target) return;
    controls.teleport(target);
  };

  button.addEventListener('click', go);
  select.addEventListener('change', go);
}

/* ------------------------------------------------------------------ *
 * Page chrome: nav, reveal-on-scroll, year
 * ------------------------------------------------------------------ */

export function initPageChrome() {
  const yearEl = document.querySelector('#year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  const toggle = document.querySelector('[data-nav-toggle]');
  const nav = document.querySelector('.topbar');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('nav-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    nav.querySelectorAll('nav a').forEach((a) =>
      a.addEventListener('click', () => {
        nav.classList.remove('nav-open');
        toggle.setAttribute('aria-expanded', 'false');
      })
    );
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          io.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12 }
  );
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
}

/* ------------------------------------------------------------------ *
 * Tabs for the media section
 * ------------------------------------------------------------------ */

export function initTabs() {
  const tabs = document.querySelectorAll('[data-tab]');
  const panels = document.querySelectorAll('[data-panel]');
  if (!tabs.length) return;

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.classList.toggle('active', t === tab));
      panels.forEach((p) => p.classList.toggle('active', p.dataset.panel === tab.dataset.tab));
    });
  });
}
