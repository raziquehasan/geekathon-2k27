"use client";

import { useEffect, useRef } from "react";

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  glow: boolean;
  emerald: boolean;
};

function generator(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makeParticles(width: number, height: number, compact: boolean) {
  const mobile = width < 680;
  const columns = mobile ? 5 : compact ? 10 : 12;
  const rows = mobile ? compact ? 5 : 8 : compact ? 3 : 7;
  const random = generator(compact ? 2027 : 2701);

  return Array.from({ length: columns * rows }, (_, index): Particle => ({
    x: ((index % columns + .12 + random() * .76) / columns) * width,
    y: ((Math.floor(index / columns) + .1 + random() * .8) / rows) * height,
    vx: (random() - .5) * 24,
    vy: (random() - .5) * 21,
    radius: .7 + random() * 1.3,
    glow: random() > .73,
    emerald: random() > .53,
  }));
}

export function ParticleNetwork({ className, compact = false }: { className: string; compact?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cyan = "44 219 253";
    const green = "0 245 160";
    let particles: Particle[] = [];
    let width = 0;
    let height = 0;
    let frame: number | null = null;
    let previousTime = 0;
    let visible = false;

    function draw(delta: number) {
      if (!context) return;
      context.clearRect(0, 0, width, height);
      const reach = width < 680 ? Math.min(width * .32, 111) : Math.min(width * .145, 182);
      const reachSquared = reach * reach;
      const margin = 10;

      for (const particle of particles) {
        particle.x += particle.vx * delta;
        particle.y += particle.vy * delta;
        if (particle.x > width + margin) particle.x = -margin;
        if (particle.x < -margin) particle.x = width + margin;
        if (particle.y > height + margin) particle.y = -margin;
        if (particle.y < -margin) particle.y = height + margin;
      }

      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distanceSquared = dx * dx + dy * dy;
          if (distanceSquared >= reachSquared) continue;

          const strength = 1 - Math.sqrt(distanceSquared) / reach;
          const edge = Math.min(1, Math.abs((a.x + b.x) / width - 1) * 1.35 + .48);
          context.strokeStyle = "rgb(" + (a.emerald ? green : cyan) + " / " + (strength * edge * .49) + ")";
          context.lineWidth = .8;
          context.beginPath();
          context.moveTo(a.x, a.y);
          context.lineTo(b.x, b.y);
          context.stroke();
        }

        const tone = a.emerald ? green : cyan;
        if (a.glow) {
          const bloom = context.createRadialGradient(a.x, a.y, 0, a.x, a.y, 11);
          bloom.addColorStop(0, "rgb(" + tone + " / .47)");
          bloom.addColorStop(1, "rgb(" + tone + " / 0)");
          context.fillStyle = bloom;
          context.fillRect(a.x - 11, a.y - 11, 22, 22);
        }
        context.fillStyle = "rgb(" + tone + (a.glow ? " / .9)" : " / .56)");
        context.beginPath();
        context.arc(a.x, a.y, a.radius, 0, Math.PI * 2);
        context.fill();
      }
    }

    function tick(now: number) {
      const delta = previousTime ? Math.min((now - previousTime) / 1000, .055) : 0;
      previousTime = now;
      draw(delta);
      frame = window.requestAnimationFrame(tick);
    }

    function syncAnimation() {
      const shouldAnimate = visible && !document.hidden && !reducedMotion.matches;
      if (shouldAnimate && frame === null) {
        previousTime = 0;
        frame = window.requestAnimationFrame(tick);
      } else if (!shouldAnimate && frame !== null) {
        window.cancelAnimationFrame(frame);
        frame = null;
      }
    }

    const resize = new ResizeObserver(([entry]) => {
      if (!canvas || !context) return;
      width = entry.contentRect.width;
      height = entry.contentRect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      particles = makeParticles(width, height, compact);
      draw(0);
    });

    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncAnimation();
    });

    resize.observe(canvas);
    intersection.observe(canvas);
    reducedMotion.addEventListener("change", syncAnimation);
    document.addEventListener("visibilitychange", syncAnimation);

    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      resize.disconnect();
      intersection.disconnect();
      reducedMotion.removeEventListener("change", syncAnimation);
      document.removeEventListener("visibilitychange", syncAnimation);
    };
  }, [compact]);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
