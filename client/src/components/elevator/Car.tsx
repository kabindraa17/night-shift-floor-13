import './elevator.css';

interface CarProps {
  width: number;
  height: number;
  /** Red emergency light, for the last elevator. */
  alarm: boolean;
}

/** The empty inside of the elevator, seen from the doors: walls, handrail, lamp and floor. */
export function Car({ width: w, height: h, alarm }: CarProps) {
  if (w === 0 || h === 0) return null;
  // The back wall. Everything else runs from its corners to the corners of the picture.
  const left = w * 0.1;
  const right = w * 0.9;
  const top = h * 0.13;
  const bottom = h * 0.8;
  const rail = h * 0.56;
  const lamp = alarm ? '#fb7185' : '#fde9b8';
  const panels = [0.2, 0.4, 0.6, 0.8].map(f => left + (right - left) * f);

  return (
    <svg width={w} height={h} className="absolute inset-0" aria-hidden="true">
      <defs>
        <linearGradient id="ns13-car-back" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={alarm ? '#55343c' : '#4d4a42'} />
          <stop offset="0.55" stopColor={alarm ? '#2e1d25' : '#2b2c30'} />
          <stop offset="1" stopColor="#15171d" />
        </linearGradient>
        <linearGradient id="ns13-car-left" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0b0d12" />
          <stop offset="1" stopColor={alarm ? '#33202a' : '#2d2d30'} />
        </linearGradient>
        <linearGradient id="ns13-car-right" x1="1" y1="0" x2="0" y2="0">
          <stop offset="0" stopColor="#0b0d12" />
          <stop offset="1" stopColor={alarm ? '#33202a' : '#2d2d30'} />
        </linearGradient>
        <radialGradient id="ns13-car-glow" cx="0.5" cy="0" r="0.8">
          <stop offset="0" stopColor={lamp} stopOpacity="0.38" />
          <stop offset="1" stopColor={lamp} stopOpacity="0" />
        </radialGradient>
      </defs>

      <polygon points={`0,0 ${w},0 ${right},${top} ${left},${top}`} fill="#14161c" />
      <polygon points={`0,0 ${left},${top} ${left},${bottom} 0,${h}`} fill="url(#ns13-car-left)" />
      <polygon points={`${w},0 ${right},${top} ${right},${bottom} ${w},${h}`} fill="url(#ns13-car-right)" />
      <polygon points={`0,${h} ${left},${bottom} ${right},${bottom} ${w},${h}`} fill="#0e1015" />
      <rect x={left} y={top} width={right - left} height={bottom - top} fill="url(#ns13-car-back)" />

      <g stroke="#000" strokeOpacity="0.45" strokeWidth="2">
        {panels.map(x => (
          <line key={x} x1={x} y1={top} x2={x} y2={bottom} />
        ))}
        <path d={`M${left} ${top}H${right}V${bottom}H${left}Z`} fill="none" />
      </g>
      <g stroke="#fff" strokeOpacity="0.06">
        {panels.map(x => (
          <line key={x} x1={x + 2} y1={top} x2={x + 2} y2={bottom} />
        ))}
      </g>

      {/* The handrail comes towards you along both sides, so it drops as it gets closer. */}
      <path
        d={`M0 ${h * 0.68}L${left} ${rail}H${right}L${w} ${h * 0.68}`}
        fill="none"
        stroke="#0008"
        strokeWidth="10"
        transform="translate(0 4)"
      />
      <path d={`M0 ${h * 0.68}L${left} ${rail}H${right}L${w} ${h * 0.68}`} fill="none" stroke="#8b8f98" strokeWidth="5" />
      <path d={`M0 ${h * 0.68 - 1.5}L${left} ${rail - 1.5}H${right}L${w} ${h * 0.68 - 1.5}`} fill="none" stroke="#e2e8f0" strokeOpacity="0.45" />

      <g className="ns13-tube">
        <polygon
          points={`${w * 0.3},${top * 0.3} ${w * 0.7},${top * 0.3} ${w * 0.66},${top * 0.72} ${w * 0.34},${top * 0.72}`}
          fill={lamp}
        />
        <rect width={w} height={h} fill="url(#ns13-car-glow)" />
      </g>
    </svg>
  );
}
