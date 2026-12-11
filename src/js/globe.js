/**
 * The globe.
 *
 * A Three.js sphere with the places this work reaches pinned to it. The pins
 * come from the content file, so the map and the rest of the site cannot drift
 * apart.
 *
 * Three is loaded from the local package rather than a CDN, so the globe works
 * offline and the site has no third-party dependency at runtime.
 */

import { globe } from '../content.js';

const TONE = 0x38ffb0;
const DEEP = 0x04110f;

/**
 * Load three lazily.
 *
 * The globe is the heaviest thing on the page and most visitors never scroll
 * to it, so the module is only fetched when the world is actually open. Three
 * is vendored into /assets/vendor/three by the build, so this is a same-origin
 * request. A failed load leaves the pin list working — the globe is a bonus,
 * not a gate.
 */
async function loadThree() {
  try {
    const module = await import('../vendor/three/three.module.js');
    return module;
  } catch {
    return null;
  }
}

/** Convert degrees to radians. */
function rad(degrees) {
  return (degrees * Math.PI) / 180;
}

/**
 * Put a point on the globe.
 *
 * Latitude 0 is the equator and latitude 90 is the pole, so the height uses
 * the cosine of the latitude — the further north, the closer to the axis.
 */
function pointOnSphere(lat, lon, radius) {
  const phi = rad(90 - lat);
  const theta = rad(lon);
  return {
    x: radius * Math.sin(phi) * Math.cos(theta),
    y: radius * Math.cos(phi),
    z: radius * Math.sin(phi) * Math.sin(theta),
  };
}

export function createGlobe({ canvas, pinButtons }) {
  if (!canvas) return null;

  let disposed = false;
  let raf = 0;
  let cleanup = () => {};

  // The rotation of the planet, so a test can tell whether a drag turned it.
  // The drawing buffer is not preserved, so the picture cannot be read back
  // to check.
  let spin = { x: 0, y: 0 };

  // The pin list works even when the globe cannot be drawn, so the buttons are
  // wired before three is even asked for.
  const pins = new Map();
  for (const button of pinButtons || []) {
    pins.set(button.dataset.pin, button);
  }

  function selectPin(id) {
    for (const [pinId, button] of pins) {
      button.setAttribute('aria-pressed', String(pinId === id));
    }
  }

  for (const [pinId, button] of pins) {
    button.addEventListener('click', () => selectPin(pinId));
  }
  if (pins.size) selectPin(pins.keys().next().value);

  loadThree().then((three) => {
    if (!three || disposed) return;

    const renderer = new three.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const scene = new three.Scene();
    const camera = new three.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 0.35, 3.6);

    // The sphere: a dark ocean with a wireframe over it, so it reads as a
    // wire globe rather than a planet photo.
    const globeGroup = new three.Group();
    scene.add(globeGroup);

    const sphere = new three.Mesh(
      new three.SphereGeometry(1, 48, 32),
      new three.MeshBasicMaterial({ color: DEEP }),
    );
    globeGroup.add(sphere);

    const wire = new three.Mesh(
      new three.SphereGeometry(1.002, 24, 16),
      new three.MeshBasicMaterial({
        color: 0x0f5c4a,
        wireframe: true,
        transparent: true,
        opacity: 0.55,
      }),
    );
    globeGroup.add(wire);

    // A soft glow around the planet.
    const halo = new three.Mesh(
      new three.SphereGeometry(1.14, 32, 24),
      new three.MeshBasicMaterial({
        color: TONE,
        transparent: true,
        opacity: 0.07,
        side: three.BackSide,
      }),
    );
    globeGroup.add(halo);

    // The pins, each a small marker sitting on the surface.
    const markers = [];
    for (const pin of globe.pins) {
      const point = pointOnSphere(pin.lat, pin.lon, 1.02);
      const marker = new three.Mesh(
        new three.SphereGeometry(0.045, 14, 12),
        new three.MeshBasicMaterial({ color: TONE }),
      );
      marker.position.set(point.x, point.y, point.z);
      globeGroup.add(marker);

      // A ring around the marker, so it reads as a pin and not a speck. The
      // ring is drawn in front of the globe, so it is visible even when the
      // place itself is on the far side.
      const ring = new three.Mesh(
        new three.RingGeometry(0.07, 0.095, 24),
        new three.MeshBasicMaterial({
          color: TONE,
          transparent: true,
          opacity: 0.85,
          side: three.DoubleSide,
          depthTest: false,
        }),
      );
      ring.position.copy(marker.position);
      ring.renderOrder = 2;
      globeGroup.add(ring);

      // A line from the marker out to the ring, so the pin reads as a
      // location rather than a floating dot.
      const stem = new three.Line(
        new three.BufferGeometry().setFromPoints([
          new three.Vector3(0, 0, 0),
          new three.Vector3(0, 0, 0),
        ]),
        new three.LineBasicMaterial({
          color: TONE,
          transparent: true,
          opacity: 0.55,
          depthTest: false,
        }),
      );
      stem.renderOrder = 1;
      globeGroup.add(stem);

      markers.push({ id: pin.id, marker, ring, stem, point });
    }

    // --- Sizing ---

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    // --- Dragging ---

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let velocityX = 0;
    let velocityY = 0;
    let idleSpin = true;

    function onPointerDown(event) {
      dragging = true;
      idleSpin = false;
      lastX = event.clientX;
      lastY = event.clientY;
      canvas.setPointerCapture?.(event.pointerId);
    }

    function onPointerMove(event) {
      if (!dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      velocityX = dy * 0.005;
      velocityY = dx * 0.005;
      globeGroup.rotation.y += velocityY;
      globeGroup.rotation.x += velocityX;
      globeGroup.rotation.x = Math.max(
        -Math.PI / 2,
        Math.min(Math.PI / 2, globeGroup.rotation.x),
      );
    }

    function onPointerUp(event) {
      dragging = false;
      canvas.releasePointerCapture?.(event.pointerId);
    }

    function onWheel(event) {
      event.preventDefault();
      idleSpin = false;
      camera.position.z = Math.max(
        2.1,
        Math.min(5, camera.position.z + event.deltaY * 0.002),
      );
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    // --- The loop ---

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    function frame() {
      if (disposed) return;
      raf = requestAnimationFrame(frame);

      if (!dragging) {
        // The spin carries the momentum of the last drag, then settles back
        // into a slow idle turn.
        globeGroup.rotation.y += velocityX * 0.6 + (idleSpin && !reduced.matches ? 0.0016 : 0);
        globeGroup.rotation.x += velocityY * 0.6;
        globeGroup.rotation.x = Math.max(
          -Math.PI / 2,
          Math.min(Math.PI / 2, globeGroup.rotation.x),
        );
        velocityX *= 0.94;
        velocityY *= 0.94;
        if (Math.abs(velocityX) < 0.0004) velocityX = 0;
        if (Math.abs(velocityY) < 0.0004) velocityY = 0;
      }

      // The rings turn to face the viewer, and the stem runs from the centre
      // of the planet out to the marker, so a pin on the far side still shows
      // where it is.
      spin = { x: globeGroup.rotation.x, y: globeGroup.rotation.y };

      for (const item of markers) {
        item.ring.quaternion.copy(camera.quaternion);
        item.marker.scale.setScalar(1 + Math.sin(performance.now() / 420) * 0.08);

        const positions = item.stem.geometry.attributes.position;
        positions.setXYZ(0, item.point.x, item.point.y, item.point.z);
        positions.setXYZ(1, item.point.x * 1.18, item.point.y * 1.18, item.point.z * 1.18);
        positions.needsUpdate = true;
      }

      renderer.render(scene, camera);
    }
    raf = requestAnimationFrame(frame);

    cleanup = () => {
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      renderer.dispose();
    };
  });

  return {
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      cleanup();
    },
    get rotation() {
      return { ...spin };
    },
  };
}
