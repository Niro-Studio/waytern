/** Loading placeholders. Pure CSS shimmer, paused for reduced motion. */
export function Sk({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return <span className={`sk ${className}`} style={style} aria-hidden="true" />;
}
