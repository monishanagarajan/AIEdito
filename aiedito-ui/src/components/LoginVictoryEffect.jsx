import { useEffect, useRef, useState } from "react";
import "./LoginVictoryEffect.css";
import { Trophy, Sparkles, X } from "lucide-react";

const COLORS = ["#4CC9F0", "#4361EE", "#7209B7", "#F72585", "#FACC15", "#34D399", "#FFFFFF"];

export default function LoginVictoryEffect({ userName, onDone }) {
  const canvasRef = useRef(null);
  const [visible, setVisible] = useState(true);
  const [xpFill, setXpFill] = useState(0);

  useEffect(() => {
    const xpTimer = setTimeout(() => setXpFill(100), 120);
    const hideTimer = setTimeout(() => {
      setVisible(false);
      if (onDone) onDone();
    }, 4400);

    const canvas = canvasRef.current;
    if (!canvas) {
      return () => {
        clearTimeout(xpTimer);
        clearTimeout(hideTimer);
      };
    }

    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    const particles = [];
    const spawnBurst = (cx, cy, count) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const speed = 3 + Math.random() * 8.5;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2.2,
          size: 3 + Math.random() * 5,
          color: COLORS[Math.floor(Math.random() * COLORS.length)],
          alpha: 1,
          decay: 0.011 + Math.random() * 0.01,
          gravity: 0.16,
          rotation: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.25,
          isStar: i % 3 === 0
        });
      }
    };

    // Multi-wave arcade victory bursts
    spawnBurst(width * 0.25, height * 0.32, 48);
    spawnBurst(width * 0.75, height * 0.32, 48);
    const wave2 = setTimeout(() => spawnBurst(width * 0.5, height * 0.24, 64), 380);
    const wave3 = setTimeout(() => {
      spawnBurst(width * 0.2, height * 0.45, 36);
      spawnBurst(width * 0.8, height * 0.45, 36);
    }, 850);

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, width, height);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= 0.985;
        p.rotation += p.spin;
        p.alpha -= p.decay;

        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.isStar) {
          ctx.beginPath();
          for (let s = 0; s < 5; s++) {
            const outerAngle = (s * 2 * Math.PI) / 5 - Math.PI / 2;
            const innerAngle = outerAngle + Math.PI / 5;
            ctx.lineTo(Math.cos(outerAngle) * p.size, Math.sin(outerAngle) * p.size);
            ctx.lineTo(Math.cos(innerAngle) * (p.size * 0.45), Math.sin(innerAngle) * (p.size * 0.45));
          }
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
        }
        ctx.restore();
      }

      if (particles.length > 0) {
        rafId = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      clearTimeout(xpTimer);
      clearTimeout(hideTimer);
      clearTimeout(wave2);
      clearTimeout(wave3);
      cancelAnimationFrame(rafId);
    };
  }, [onDone]);

  if (!visible) return null;

  return (
    <div className="victory-overlay-root" aria-live="polite">
      <canvas ref={canvasRef} className="victory-confetti-canvas" />

      <div className="victory-toast-card" role="status">
        <div className="victory-trophy-orb">
          <Trophy size={24} />
        </div>

        <div className="victory-toast-body">
          <div className="victory-rank-row">
            <span className="victory-chip">
              <Sparkles size={12} /> VICTORY • WORKSPACE UNLOCKED
            </span>
            <span className="victory-xp-badge">+500 XP</span>
          </div>
          <h3>Welcome back, {userName || "Creator"}!</h3>
          <div className="victory-xp-track">
            <div className="victory-xp-fill" style={{ width: `${xpFill}%` }} />
          </div>
        </div>

        <button
          type="button"
          className="victory-close-btn"
          aria-label="Close celebration"
          onClick={() => {
            setVisible(false);
            if (onDone) onDone();
          }}
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
