// Brand.jsx: the SakAi eye logo and the word mark.

/** The eye logo. The outline uses the text colour; the iris keeps its own colour. */
export function LogoMark() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M6 32 C17 17 47 17 58 32 C47 47 17 47 6 32 Z" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
      <path d="M24.5 22 A11.5 11.5 0 0 0 24.5 42 M39.5 22 A11.5 11.5 0 0 1 39.5 42" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
      <g stroke="#5AA8FD" strokeWidth="4" strokeLinecap="round">
        <path d="M32 24.5 V39.5" /><path d="M25.5 28.25 L38.5 35.75" /><path d="M25.5 35.75 L38.5 28.25" />
      </g>
    </svg>
  );
}

/** "SakAi" in signboard letters. */
export function WordMark() {
  return <b className="wordmark">Sak<span>Ai</span></b>;
}

/** Logo + word mark, as on the auth screens. */
export function AuthBrand() {
  return (
    <div className="auth-brand">
      <span className="hero-mark" aria-hidden="true"><LogoMark /></span>
      <WordMark />
    </div>
  );
}

/** The painted side stripes of a jeepney: red, yellow and blue with white pinstripes. */
export function Stripe({ className = '' }) {
  return <span className={`stripe ${className}`.trim()} aria-hidden="true" />;
}
