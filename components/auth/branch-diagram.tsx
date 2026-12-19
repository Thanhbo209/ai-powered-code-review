export function BranchDiagram() {
  return (
    <div className="branch-art" aria-hidden="true">
      <svg viewBox="0 0 480 480" fill="none">
        <g stroke="currentColor" strokeWidth="32">
          <path d="M120 -800V1280" />
          <path d="M360 -800V120C360 280 120 200 120 360" />
        </g>
        <g fill="white" stroke="currentColor" strokeWidth="24">
          <circle cx="120" cy="120" r="43" />
          <circle cx="360" cy="120" r="43" />
        </g>
        <circle cx="120" cy="360" r="56" fill="currentColor" />
        <path d="m95 360 17 17 34-36" stroke="white" strokeWidth="12" />
        <g stroke="currentColor" strokeWidth="5">
          <path d="M340 360h40m-20-20v40M220 120h40m-20-20v40" />
        </g>
      </svg>
    </div>
  );
}
