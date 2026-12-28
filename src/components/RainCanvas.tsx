"use client";

import { useEffect, useRef } from "react";

export function RainCanvas({ windowPane = false }: { windowPane?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current!, ctx = element.getContext("2d");
    if (!ctx) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0, height = 0, frame = 0, time = performance.now(), flash = time + 8500;
    const random = Math.random;
    const streaks = Array.from({ length: 3 }, (_, i) =>
      Array.from({ length: 420 - i * 135 }, () => ({ x: random(), y: random(), speed: random() * 0.45 + 0.8 })));
    const beads = Array.from({ length: 70 }, () => ({ x: random(), y: random(), size: random() * 1.3 + 0.35 }));
    function resize() {
      const ratio = Math.min(1.5, devicePixelRatio);
      width = element.clientWidth;
      height = element.clientHeight;
      element.width = width * ratio;
      element.height = height * ratio;
      ctx!.setTransform(ratio, 0, 0, ratio, 0, 0);
      start();
    }
    function paint(now: number) {
      const dt = Math.min(0.04, (now - time) / 1000);
      time = now;
      if (!ctx || !width || !height) return;
      ctx.clearRect(0, 0, width, height);
      const density = Math.min(1, width * height / 1150000);
      streaks.forEach((layer, i) => {
        ctx.beginPath();
        ctx.lineWidth = 0.5 + i * 0.31;
        ctx.strokeStyle = `rgba(194,220,236,${(windowPane ? 0.095 : 0.14) - i * 0.024})`;
        for (let j = 0; j < layer.length * density; j++) {
          const drop = layer[j];
          const dy = dt * (480 + i * 345) * drop.speed;
          drop.y = (drop.y + dy / (height + 60)) % 1;
          drop.x = (drop.x + 0.245 * dy / width) % 1;
          const x = drop.x * width, y = drop.y * (height + 60) - 60, length = (9 + i * 13) * drop.speed;
          ctx.moveTo(x, y);
          ctx.lineTo(x + length * 0.245, y + length);
        }
        ctx.stroke();
      });
      if (windowPane) {
        ctx.beginPath();
        ctx.strokeStyle = "#d6ebff40";
        ctx.lineWidth = 0.8;
        for (const drop of beads) {
          if (drop.size > 1.3) drop.y = (drop.y + dt * 0.012 * drop.size) % 1;
          const x = drop.x * width, y = drop.y * height;
          ctx.moveTo(x + drop.size, y);
          ctx.ellipse(x, y, drop.size, drop.size * 1.55, 0, 0, Math.PI * 0.8);
        }
        ctx.stroke();
      }
      if (!reduced.matches && now > flash) {
        const t = now - flash;
        ctx.fillStyle = `rgba(185,218,255,${0.13 * Math.exp(-t / 160) + 0.045 * Math.exp(-Math.abs(t - 210) / 55)})`;
        ctx.fillRect(0, 0, width, height);
        if (t > 1000) flash = now + 12000 + random() * 19000;
      }
      if (!reduced.matches && !document.hidden) frame = requestAnimationFrame(paint);
    }
    function start() {
      cancelAnimationFrame(frame);
      paint(performance.now());
    }
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    reduced.addEventListener("change", start);
    document.addEventListener("visibilitychange", start);
    return () => {
      cancelAnimationFrame(frame);
      reduced.removeEventListener("change", start);
      document.removeEventListener("visibilitychange", start);
      observer.disconnect();
    };
  }, [windowPane]);
  return <canvas aria-hidden="true" ref={canvas} className="rain-canvas" />;
}
