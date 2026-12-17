// Night atmosphere: a few soft glowworms drifting behind the panels.
// Deliberately faint, few and slow; off when the user prefers reduced motion,
// paused while the tab is hidden.

const DENSITY = 1 / 42000; // glowworms per square pixel of viewport
const MAX = 56;
const FRAME_MS = 1000 / 30;

export function startAmbience(canvas) {
  if (!canvas?.getContext || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");
  let width = 0;
  let height = 0;
  let flies = [];
  let last = 0;
  let frame = 0;

  const spawn = (anywhere) => ({
    x: Math.random() * width,
    y: anywhere ? Math.random() * height : height + 10,
    r: 0.7 + Math.random() * 1.1, // core radius in CSS pixels
    base: 0.12 + Math.random() * 0.22, // peak opacity, kept low
    speed: 3 + Math.random() * 7, // px per second
    heading: Math.random() * Math.PI * 2,
    turn: (Math.random() - 0.5) * 0.6,
    pulse: 0.25 + Math.random() * 0.55, // glow cycles per second
    phase: Math.random() * Math.PI * 2,
  });

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    width = innerWidth;
    height = innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.min(MAX, Math.round(width * height * DENSITY));
    flies = flies.slice(0, count);
    while (flies.length < count) flies.push(spawn(true));
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (now - last < FRAME_MS) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, width, height);
    const t = now / 1000;
    for (const f of flies) {
      // Gentle wandering flight.
      f.heading += f.turn * dt + Math.sin(t * 0.7 + f.phase) * 0.4 * dt;
      f.x += Math.cos(f.heading) * f.speed * dt;
      f.y += Math.sin(f.heading) * f.speed * dt - 1.5 * dt;
      if (f.x < -20) f.x = width + 20;
      if (f.x > width + 20) f.x = -20;
      if (f.y < -20) f.y = height + 20;
      if (f.y > height + 20) f.y = -20;

      const glow = f.base * (0.35 + 0.65 * Math.max(0, Math.sin(t * f.pulse * Math.PI * 2 + f.phase)));
      if (glow < 0.01) continue;
      const halo = f.r * 6;
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, halo);
      g.addColorStop(0, `rgba(246, 255, 222, ${glow})`);
      g.addColorStop(0.18, `rgba(236, 250, 200, ${glow * 0.55})`);
      g.addColorStop(1, "rgba(220, 245, 190, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, halo, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  resize();
  addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => {
    cancelAnimationFrame(frame);
    if (!document.hidden) {
      last = performance.now();
      frame = requestAnimationFrame(draw);
    }
  });
  last = performance.now();
  frame = requestAnimationFrame(draw);
}
