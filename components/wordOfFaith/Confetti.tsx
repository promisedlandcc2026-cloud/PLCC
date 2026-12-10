import React, { useEffect, useRef } from 'react';

interface CelebrationConfettiProps {
  burstKey: number;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  rotation: number;
  rotationSpeed: number;
  color: string;
  shape: 'rect' | 'spark';
  alpha: number;
}

const CONFETTI_COLORS = [
  '#C6922B', // Burnished Gold
  '#E3B95E', // Warm Light Gold
  '#D4A64A', // Antique Gold
  '#F5E8C7', // Cream Gold Shimmer
  '#1E4D3B', // Restrained Forest Green
  '#FAF7F0', // Warm Ivory
];

export const CelebrationConfetti: React.FC<CelebrationConfettiProps> = ({
  burstKey,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (burstKey <= 0) return;

    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const parent = canvas.parentElement;
    const width = parent ? parent.clientWidth : 460;
    const height = parent ? parent.clientHeight : 540;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const originX = width * 0.5;
    const originY = Math.min(height * 0.32, 190);

    const particles: ConfettiParticle[] = Array.from({ length: 58 }).map(
      (_, i) => {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
        const speed = 2.4 + Math.random() * 5.2;
        return {
          x: originX + (Math.random() - 0.5) * 48,
          y: originY + (Math.random() - 0.5) * 20,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          size: 4 + Math.random() * 5,
          aspect: 0.45 + Math.random() * 0.45,
          rotation: Math.random() * Math.PI * 2,
          rotationSpeed: (Math.random() - 0.5) * 0.22,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          shape: i % 4 === 0 ? 'spark' : 'rect',
          alpha: 0.95,
        };
      }
    );

    let animationFrameId = 0;
    const startTime = performance.now();
    const durationMs = 2500;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, width, height);

      const globalFade =
        elapsed > durationMs * 0.65
          ? Math.max(
              0,
              1 - (elapsed - durationMs * 0.65) / (durationMs * 0.35)
            )
          : 1;

      for (const p of particles) {
        p.vx *= 0.985;
        p.vy = p.vy * 0.985 + 0.13; // gentle gravity
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.rotationSpeed;

        const opacity = p.alpha * globalFade;
        if (opacity <= 0.01) continue;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = opacity;
        ctx.fillStyle = p.color;

        if (p.shape === 'spark') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const flutterScale = Math.cos(elapsed * 0.01 + p.rotation);
          ctx.fillRect(
            -p.size / 2,
            (-p.size * p.aspect * flutterScale) / 2,
            p.size,
            p.size * p.aspect * Math.max(0.25, Math.abs(flutterScale))
          );
        }

        ctx.restore();
      }

      if (elapsed < durationMs) {
        animationFrameId = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    animationFrameId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [burstKey]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 h-full w-full rounded-2xl"
    />
  );
};
