import Image from "next/image";
import Link from "next/link";

/**
 * The brand, in two pieces.
 *
 * The mark is the site avatar cropped to the alien head (public/logo-mark.png).
 * The wordmark is set in Manrope rather than baked into an SVG: it inherits the
 * theme's text colour, stays crisp at any size, and never needs a second file
 * per theme.
 *
 * Deliberately NOT Monoton: at the 14.5px header size Monoton's neon-tube
 * strokes go hairline and "DGDREAMS" runs ~110px wide — illegible and
 * crowding the 64px bar. Monoton lives only in the hero headline accent.
 */
export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <Image
      src="/logo-mark.png"
      alt="DGDreams"
      width={size}
      height={size}
      priority
      className="shrink-0 rounded-[24%]"
    />
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span
      className={`font-bold leading-none ${className}`}
      style={{
        color: "var(--text-bright)",
        fontSize: 14.5,
        letterSpacing: "0.09em",
      }}
    >
      DGDREAMS
      <span style={{ color: "var(--accent-text)" }}>.</span>
    </span>
  );
}

export function BrandLockup({
  href = "/",
  size = 30,
  className = "",
  wordmarkClassName = "",
}: {
  href?: string;
  size?: number;
  className?: string;
  wordmarkClassName?: string;
}) {
  return (
    <Link prefetch={false}
      href={href}
      aria-label="DGDreams — home"
      className={`group inline-flex items-center gap-2.5 rounded-lg ${className}`}
    >
      <span className="transition-transform duration-300 ease-out group-hover:-rotate-6 group-hover:scale-105">
        <BrandMark size={size} />
      </span>
      <Wordmark className={wordmarkClassName} />
    </Link>
  );
}
