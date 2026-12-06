import type { ReactNode } from "react";

/**
 * BentoCard — the unit of the grid under the hero.
 *
 * One hairline border, one flat surface. Step 4: the icon sits in a
 * lime-soft chip, and the border brightens on hover. No glow, no tilt,
 * no gradient on the surface itself.
 *
 * `bare` renders the same header + body with no card chrome at all
 * (no background, border, radius, or padding) — for when the card sits
 * inside a larger frame that already provides the surface, e.g. the
 * Networks section of the /app frame. Default is false, so every other
 * use is unchanged.
 */
export function BentoCard({
  title,
  icon,
  action,
  children,
  className = "",
  bodyClassName = "",
  bare = false,
}: {
  title: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  bare?: boolean;
}) {
  return (
    <section
      className={
        bare
          ? "flex flex-col"
          : `flex flex-col rounded-[20px] overflow-hidden border border-[var(--border-default)] hover:border-[var(--border-strong)] transition-colors ${className}`
      }
      style={bare ? undefined : { background: "var(--bg-card)" }}
    >
      <header
        className={`flex items-center gap-2.5 ${bare ? "pb-3" : "px-5 pt-5 pb-3"}`}
      >
        {icon ? (
          <span
            className="flex items-center justify-center w-7 h-7 rounded-[8px] shrink-0"
            style={{
              background: "var(--accent-soft)",
              color: "var(--accent-text)",
            }}
          >
            {icon}
          </span>
        ) : null}
        <h2 className="text-[14px] font-semibold" style={{ color: "var(--text-bright)" }}>
          {title}
        </h2>
        {action ? <div className="ml-auto">{action}</div> : null}
      </header>
      <div className={`flex-1 ${bare ? "" : "px-5 pb-5"} ${bodyClassName}`}>{children}</div>
    </section>
  );
}

/** The grid itself: three columns on wide screens, one on a phone. */
export function BentoGrid({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4 ${className}`}
    >
      {children}
    </div>
  );
}

export default BentoCard;
