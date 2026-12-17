// Night atmosphere: tiny glowworms floating in the forest background, like
// the sparks around the lanterns in the game. Small bright cores with a short
// soft halo, slow smooth drift, gentle twinkle. The canvas covers only the
// background image and scrolls with it. Off when the user prefers reduced
// motion; paused while the tab is hidden or the image is scrolled away.

const DENSITY = 1 / 30000; // glowworms per square pixel of the image
const MAX = 80;
const FRAME_MS = 1000 / 30;
const TAU = Math.PI * 2;

export function startAmbience(canvas) {
  if (!canvas?.getContext || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");
  let width = 0;
  let height = 0;
  let flies = [];
  let last = 0;
  let frame = 0;
  let onScreen = true;

  const rand = (a, b) => a + Math.random() * (b - a);
  const spawn = () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    core: rand(0.5, 1), // core radius in CSS pixels: a spark, not a blob
    peak: rand(0.75, 1), // core brightness at the top of a twinkle
    // Smooth floating: the velocity is a sum of two slow waves per axis.
    ax: rand(2, 6),
    ay: rand(1.5, 4),
    fx1: rand(0.03, 0.08),
    fx2: rand(0.09, 0.17),
    fy1: rand(0.03, 0.07),
    fy2: rand(0.08, 0.15),
    px1: rand(0, TAU),
    px2: rand(0, TAU),
    py1: rand(0, TAU),
    py2: rand(0, TAU),
    rise: rand(0.6, 1.8), // slight upward drift, px per second
    twinkle: rand(0.12, 0.35), // twinkles per second
    phase: rand(0, TAU),
  });

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.min(MAX, Math.round(width * height * DENSITY));
    flies = flies.slice(0, count);
    while (flies.length < count) flies.push(spawn());
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (now - last < FRAME_MS) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, width, height);
    const t = now / 1000;
    for (const f of flies) {
      const vx = f.ax * (0.6 * Math.sin(TAU * f.fx1 * t + f.px1) + 0.4 * Math.sin(TAU * f.fx2 * t + f.px2));
      const vy = f.ay * (0.6 * Math.sin(TAU * f.fy1 * t + f.py1) + 0.4 * Math.sin(TAU * f.fy2 * t + f.py2)) - f.rise;
      f.x += vx * dt;
      f.y += vy * dt;
      if (f.x < -8) f.x = width + 8;
      else if (f.x > width + 8) f.x = -8;
      if (f.y < -8) f.y = height + 8;
      else if (f.y > height + 8) f.y = -8;

      // Twinkle: mostly lit, dimming softly now and then.
      const s = 0.5 + 0.5 * Math.sin(TAU * f.twinkle * t + f.phase);
      const glow = f.peak * (0.4 + 0.6 * s * s);

      const halo = f.core * 4.5;
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, halo);
      g.addColorStop(0, `rgba(255, 255, 255, ${glow})`);
      g.addColorStop(0.22, `rgba(248, 252, 255, ${glow * 0.75})`);
      g.addColorStop(0.45, `rgba(225, 236, 255, ${glow * 0.18})`);
      g.addColorStop(1, "rgba(210, 225, 255, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, halo, 0, TAU);
      ctx.fill();
    }
  }

  const run = () => {
    cancelAnimationFrame(frame);
    if (!document.hidden && onScreen) {
      last = performance.now();
      frame = requestAnimationFrame(draw);
    }
  };
  resize();
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    run();
  }).observe(canvas);
  document.addEventListener("visibilitychange", run);
  run();
}
