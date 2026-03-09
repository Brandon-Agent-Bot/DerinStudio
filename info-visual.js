(() => {
  const canvas = document.querySelector('[data-info-visual]');
  if (!canvas) return;

  const panel = canvas.closest('.contact-visual__panel') || canvas.parentElement;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const pointer = {
    x: 0,
    y: 0,
    active: false,
  };

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    rafId: 0,
  };

  const components = [
    { type: 'ring', x: -350, length: 66, rOuter: 92, rInner: 74 },
    { type: 'ring', x: -260, length: 56, rOuter: 86, rInner: 68 },
    { type: 'ring', x: -175, length: 70, rOuter: 94, rInner: 72 },
    { type: 'ring', x: -82, length: 48, rOuter: 82, rInner: 63 },
    { type: 'ring', x: -8, length: 44, rOuter: 76, rInner: 58 },
    { type: 'ring', x: 58, length: 40, rOuter: 70, rInner: 52 },
    { type: 'box', x: 150, length: 84, h: 170, d: 128 },
    { type: 'box', x: 262, length: 212, h: 194, d: 138 },
    { type: 'box', x: 430, length: 148, h: 206, d: 146 },
    { type: 'disc', x: 408, r: 44, thickness: 12 },
    { type: 'disc', x: 355, r: 28, thickness: 9 },
  ];

  const vec3 = (x, y, z) => ({ x, y, z });

  const rotateY = (p, angle) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  };

  const rotateX = (p, angle) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  };

  const project = (p, cameraDist, focal, cx, cy) => {
    const z = p.z + cameraDist;
    if (z <= 1) return null;
    const scale = focal / z;
    return {
      x: cx + p.x * scale,
      y: cy + p.y * scale,
      scale,
    };
  };

  const drawPolyline = (points, style, lineWidth) => {
    if (!points.length) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.strokeStyle = style;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  };

  const buildCirclePoints = (x, r, segments, rotX, rotY) => {
    const out = [];
    for (let i = 0; i <= segments; i += 1) {
      const a = (i / segments) * Math.PI * 2;
      const p = vec3(x, Math.cos(a) * r, Math.sin(a) * r);
      out.push(rotateX(rotateY(p, rotY), rotX));
    }
    return out;
  };

  const drawRing = (component, explode, rotX, rotY, cameraDist, focal, cx, cy, lineColor) => {
    const x = component.x * explode;
    const half = component.length * 0.5;

    const frontOuter3d = buildCirclePoints(x - half, component.rOuter, 38, rotX, rotY);
    const rearOuter3d = buildCirclePoints(x + half, component.rOuter, 38, rotX, rotY);
    const frontInner3d = buildCirclePoints(x - half, component.rInner, 34, rotX, rotY);
    const rearInner3d = buildCirclePoints(x + half, component.rInner, 34, rotX, rotY);

    const to2d = (arr) => arr.map((p) => project(p, cameraDist, focal, cx, cy)).filter(Boolean);

    const frontOuter = to2d(frontOuter3d);
    const rearOuter = to2d(rearOuter3d);
    const frontInner = to2d(frontInner3d);
    const rearInner = to2d(rearInner3d);

    drawPolyline(frontOuter, lineColor, 1.2);
    drawPolyline(rearOuter, lineColor, 1.0);
    drawPolyline(frontInner, lineColor, 1.0);
    drawPolyline(rearInner, lineColor, 0.9);

    const connectAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
    connectAngles.forEach((a) => {
      const p1 = rotateX(rotateY(vec3(x - half, Math.cos(a) * component.rOuter, Math.sin(a) * component.rOuter), rotY), rotX);
      const p2 = rotateX(rotateY(vec3(x + half, Math.cos(a) * component.rOuter, Math.sin(a) * component.rOuter), rotY), rotX);
      const s1 = project(p1, cameraDist, focal, cx, cy);
      const s2 = project(p2, cameraDist, focal, cx, cy);
      if (!s1 || !s2) return;
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(s2.x, s2.y);
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 0.9;
      ctx.stroke();
    });
  };

  const drawDisc = (component, explode, rotX, rotY, cameraDist, focal, cx, cy, lineColor) => {
    drawRing(
      {
        type: 'ring',
        x: component.x,
        length: component.thickness,
        rOuter: component.r,
        rInner: component.r * 0.82,
      },
      explode,
      rotX,
      rotY,
      cameraDist,
      focal,
      cx,
      cy,
      lineColor
    );
  };

  const drawBox = (component, explode, rotX, rotY, cameraDist, focal, cx, cy, lineColor) => {
    const x = component.x * explode;
    const hx = component.length * 0.5;
    const hy = component.h * 0.5;
    const hz = component.d * 0.5;

    const points3d = [
      vec3(x - hx, -hy, -hz),
      vec3(x + hx, -hy, -hz),
      vec3(x + hx, hy, -hz),
      vec3(x - hx, hy, -hz),
      vec3(x - hx, -hy, hz),
      vec3(x + hx, -hy, hz),
      vec3(x + hx, hy, hz),
      vec3(x - hx, hy, hz),
    ].map((p) => rotateX(rotateY(p, rotY), rotX));

    const points2d = points3d.map((p) => project(p, cameraDist, focal, cx, cy));
    if (points2d.some((p) => !p)) return;

    const edges = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 4],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ];

    edges.forEach(([a, b]) => {
      const p1 = points2d[a];
      const p2 = points2d[b];
      if (!p1 || !p2) return;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 1.05;
      ctx.stroke();
    });
  };

  const drawCore = (timeMs) => {
    const w = state.width;
    const h = state.height;

    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.56;
    const focal = Math.min(w, h) * 1.12;
    const cameraDist = 1080;

    const drift = Math.sin(timeMs * 0.00028) * 0.07;
    const pointerX = pointer.active ? pointer.x : 0;
    const pointerY = pointer.active ? pointer.y : 0;

    const rotY = 0.58 + drift + pointerX * 0.2;
    const rotX = -0.24 + Math.cos(timeMs * 0.00023) * 0.04 + pointerY * 0.08;
    const explode = 1.02 + Math.sin(timeMs * 0.00034) * 0.06;

    const lineColor = 'rgba(242, 245, 255, 0.92)';

    components.forEach((component) => {
      if (component.type === 'ring') {
        drawRing(component, explode, rotX, rotY, cameraDist, focal, cx, cy, lineColor);
        return;
      }

      if (component.type === 'disc') {
        drawDisc(component, explode, rotX, rotY, cameraDist, focal, cx, cy, lineColor);
        return;
      }

      drawBox(component, explode, rotX, rotY, cameraDist, focal, cx, cy, lineColor);
    });
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(1, Math.round(rect.width));
    state.height = Math.max(1, Math.round(rect.height));

    canvas.width = Math.round(state.width * state.dpr);
    canvas.height = Math.round(state.height * state.dpr);

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  };

  const tick = (timeMs) => {
    drawCore(timeMs);
    state.rafId = window.requestAnimationFrame(tick);
  };

  const onPointerMove = (event) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    pointer.active = true;
    pointer.x = (event.clientX - rect.left) / rect.width - 0.5;
    pointer.y = (event.clientY - rect.top) / rect.height - 0.5;
  };

  const onPointerLeave = () => {
    pointer.active = false;
    pointer.x = 0;
    pointer.y = 0;
  };

  const init = () => {
    resize();
    drawCore(0);

    if (!prefersReducedMotion) {
      state.rafId = window.requestAnimationFrame(tick);
    }

    window.addEventListener('resize', resize);
    canvas.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('pointercancel', onPointerLeave);
  };

  const destroy = () => {
    if (state.rafId) {
      window.cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    window.removeEventListener('resize', resize);
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      destroy();
      return;
    }

    if (!state.rafId && !prefersReducedMotion) {
      resize();
      state.rafId = window.requestAnimationFrame(tick);
    }
  });

  if (panel) {
    panel.addEventListener('pointerleave', onPointerLeave);
  }

  init();
})();
