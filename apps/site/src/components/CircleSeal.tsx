export function CircleSeal({
  id = 'seal',
  className = '',
}: {
  id?: string;
  className?: string;
}) {
  const pathId = `${id}-circle`;
  return (
    <svg
      viewBox="0 0 160 160"
      className={className}
      aria-hidden="true"
      fill="none"
    >
      <defs>
        <path
          id={pathId}
          d="M80,80 m-58,0 a58,58 0 1,1 116,0 a58,58 0 1,1 -116,0"
        />
      </defs>
      <circle cx="80" cy="80" r="78" fill="#911A1C" />
      <circle cx="80" cy="80" r="70" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
      <g className="animate-spin-slow" style={{ transformOrigin: '80px 80px' }}>
        <text
          fill="#FFFFFF"
          fontFamily="var(--font-body), sans-serif"
          fontSize="11.2"
          fontWeight="700"
          letterSpacing="2.1"
        >
          <textPath href={`#${pathId}`}>
            UNIOR · ATENCIÓN INTEGRAL · SALUD CON PROPÓSITO ·
          </textPath>
        </text>
      </g>
      <path
        d="M42 84h20l7-16 11 32 9-24 6 8h23"
        stroke="#FFFFFF"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M80 39v10M80 111v10M39 80h10M111 80h10"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
