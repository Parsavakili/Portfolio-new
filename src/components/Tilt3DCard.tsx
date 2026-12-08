import React, { useRef, useState } from 'react';

interface Tilt3DCardProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  disabled?: boolean;
}

export const Tilt3DCard: React.FC<Tilt3DCardProps> = ({
  children,
  className = '',
  maxTilt = 5.5,
  disabled = false,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState(
    'perspective(1100px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)'
  );
  const [glare, setGlare] = useState<{ x: number; y: number; visible: boolean }>({
    x: 50,
    y: 50,
    visible: false,
  });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.pointerType !== 'mouse') return;
    const el = cardRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;

    const rotateY = (relX - 0.5) * maxTilt * 2;
    const rotateX = (0.5 - relY) * maxTilt * 2;

    setTransform(
      `perspective(1100px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(
        2
      )}deg) translate3d(0, -3px, 0)`
    );
    setGlare({ x: relX * 100, y: relY * 100, visible: true });
  };

  const handlePointerLeave = () => {
    setTransform('perspective(1100px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)');
    setGlare((prev) => ({ ...prev, visible: false }));
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        transform: disabled ? undefined : transform,
        transformStyle: 'preserve-3d',
      }}
      className={`relative will-change-transform transition-transform duration-200 ease-out ${className}`}
    >
      {/* Dynamic subtle cyan specular highlight tracking mouse in 3D */}
      {!disabled && (
        <div
          aria-hidden="true"
          style={{
            opacity: glare.visible ? 1 : 0,
            background: `radial-gradient(360px circle at ${glare.x}% ${glare.y}%, rgb(var(--accent-rgb) / 0.13), transparent 65%)`,
          }}
          className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] transition-opacity duration-200"
        />
      )}
      {children}
    </div>
  );
};
