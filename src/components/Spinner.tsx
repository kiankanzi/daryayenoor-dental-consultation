/** The small turning ring shown while something loads. */
export default function Spinner({ className = "", label }: { className?: string; label?: string }) {
  return <span className={`spinner ${className}`} role={label ? "status" : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}
