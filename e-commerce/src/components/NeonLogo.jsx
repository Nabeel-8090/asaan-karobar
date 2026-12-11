export default function NeonLogo({ size = 28, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`neon-logo-mark${className ? ` ${className}` : ''}`}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="16" fill="#0064E0" />
      <path
        d="M20 46V18h5.5l13 18.2V18H44v28h-5.5l-13-18.2V46H20Z"
        fill="#FFFFFF"
      />
      <circle cx="48.5" cy="15.5" r="3.5" fill="#47A5FA" />
    </svg>
  );
}
