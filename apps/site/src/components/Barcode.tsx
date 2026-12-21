import type { ReactNode } from 'react';

export function Barcode({ className = '', light = false }: { className?: string; light?: boolean }) {
  const bars = [3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 3, 1, 1, 4, 2, 3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 1, 3];
  return (
    <svg
      viewBox="0 0 112 28"
      className={className}
      aria-hidden="true"
      fill={light ? '#FFFFFF' : '#58595B'}
    >
      {bars.reduce<{ x: number; nodes: ReactNode[] }>(
        (acc, width, index) => {
          if (index % 2 === 0) {
            acc.nodes.push(
              <rect key={index} x={acc.x} y={0} width={width} height={28} />,
            );
          }
          acc.x += width + 0.7;
          return acc;
        },
        { x: 0, nodes: [] },
      ).nodes}
    </svg>
  );
}
