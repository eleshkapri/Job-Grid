import { useEffect, useState } from 'react';

/**
 * Quiet, refined background for the marketing canvas:
 * - Soft corner atmospheric aura
 * - Single subtle 32px precision dot pattern (no heavy crosshairs or noise clutter)
 * - Gentle cursor-following ambient spotlight
 */
export default function SpotlightBackground() {
  const [pos, setPos] = useState({ x: 50, y: 20 });

  useEffect(() => {
    const handleMove = (e) => {
      const x = (e.clientX / Math.max(window.innerWidth, 1)) * 100;
      const y = (e.clientY / Math.max(window.innerHeight, 1)) * 100;
      setPos({ x, y });
    };
    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => window.removeEventListener('pointermove', handleMove);
  }, []);

  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden="true">
      {/* Subtle atmospheric aura */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 60% 42% at 20% 0%, var(--aura-top), transparent 72%), radial-gradient(ellipse 50% 36% at 85% 15%, var(--aura-side), transparent 72%)',
        }}
      />

      {/* Single calm 32px dot matrix */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: 'radial-gradient(circle, var(--grid-dot) 1px, transparent 1.1px)',
          backgroundSize: '32px 32px',
        }}
      />

      {/* Soft ambient cursor wash */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(520px circle at ${pos.x}% ${pos.y}%, var(--spotlight), transparent 68%)`,
        }}
      />
    </div>
  );
}
