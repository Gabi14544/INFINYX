interface HexaMugenLogoProps {
  className?: string;
}

/**
 * Isotipo editorial Ivory para INFINYX:
 * Sello circular en verde bosque con trazo infinito en marfil.
 */
export default function HexaMugenLogo({ className = "h-9 w-9" }: HexaMugenLogoProps) {
  return (
    <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="19" fill="var(--primary)" />
      <circle cx="20" cy="20" r="17.5" stroke="var(--bg)" strokeOpacity="0.28" strokeWidth="1" />
      <path
        d="M12.5 20c0-2.6 1.9-4.5 4.2-4.5 2.4 0 3.3 2.4 3.3 4.5s.9 4.5 3.3 4.5c2.3 0 4.2-1.9 4.2-4.5s-1.9-4.5-4.2-4.5c-2.4 0-3.3 2.4-3.3 4.5s-.9 4.5-3.3 4.5c-2.3 0-4.2-1.9-4.2-4.5Z"
        stroke="var(--bg)"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
