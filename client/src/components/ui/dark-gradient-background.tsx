import type React from 'react';

interface GradientBackgroundProps {
  children?: React.ReactNode;
  className?: string;
}

/**
 * Calm rose-cherry ambient backdrop with translucent corner organic waves.
 * Uses CSS variables (--bg, --bg-2, --primary, --primary-to) so both
 * light (soft rose-white) and dark (deep wine) themes render seamlessly.
 */
export function GradientBackground({ children, className = '' }: GradientBackgroundProps) {
  return (
    <div
      className={`relative min-h-screen w-full overflow-x-hidden ${className}`}
      style={{
        background: 'linear-gradient(155deg, var(--bg) 0%, var(--bg-2) 100%)',
      }}
    >
      {/* Large blurred translucent cherry/blush corner curves */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <svg
          className="absolute -top-36 -left-32 w-[540px] h-[540px] opacity-[0.22] dark:opacity-[0.14] blur-3xl"
          viewBox="0 0 400 400"
          fill="none"
        >
          <path
            d="M200 20C305 18 375 95 382 195C389 298 310 382 205 382C102 382 20 308 18 202C16 96 95 22 200 20Z"
            fill="url(#cherryBlobTL)"
          />
          <defs>
            <linearGradient id="cherryBlobTL" x1="0" y1="0" x2="400" y2="400" gradientUnits="userSpaceOnUse">
              <stop stopColor="var(--primary)" />
              <stop offset="1" stopColor="var(--bg-2)" />
            </linearGradient>
          </defs>
        </svg>

        <svg
          className="absolute -bottom-40 -right-28 w-[620px] h-[620px] opacity-[0.24] dark:opacity-[0.15] blur-3xl"
          viewBox="0 0 400 400"
          fill="none"
        >
          <path
            d="M175 34C278 14 374 96 382 204C390 312 312 378 204 384C96 390 22 302 20 198C18 94 72 54 175 34Z"
            fill="url(#cherryBlobBR)"
          />
          <defs>
            <linearGradient id="cherryBlobBR" x1="40" y1="30" x2="360" y2="380" gradientUnits="userSpaceOnUse">
              <stop stopColor="var(--primary)" />
              <stop offset="1" stopColor="var(--bg)" />
            </linearGradient>
          </defs>
        </svg>

        <div
          className="absolute top-1/3 right-[12%] w-[360px] h-[360px] rounded-full blur-3xl opacity-[0.12] dark:opacity-[0.09]"
          style={{ background: 'var(--primary)' }}
        />
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex flex-col min-h-screen">{children}</div>
    </div>
  );
}
