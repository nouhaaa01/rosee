import { useState } from 'react';
import { useTheme } from '../../context/ThemeContext.jsx';

/**
 * Carte éditoriale avec bordure fine 1px et inclinaison 3D douce au survol (optionnelle).
 */
export function Card({ children, tilt = false, className = '', onClick, ...props }) {
  const { reducedMotion } = useTheme();
  const [transform, setTransform] = useState('perspective(900px) rotateX(0deg) rotateY(0deg)');

  const handleMouseMove = (e) => {
    if (!tilt || reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    const rotateY = px * 7;
    const rotateX = -py * 7;
    setTransform(`perspective(900px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`);
  };

  const handleMouseLeave = () => {
    if (!tilt) return;
    setTransform('perspective(900px) rotateX(0deg) rotateY(0deg)');
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      style={{
        transform: tilt && !reducedMotion ? transform : undefined,
        transition: 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1), background-color 800ms, border-color 800ms',
        backgroundColor: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
      }}
      className={`border ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
