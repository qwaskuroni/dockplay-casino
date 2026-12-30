interface BrandLogoProps {
  size?: 'sm' | 'lg';
  siteName?: string;
}

export function BrandLogo({ size = 'sm', siteName = 'dockplay' }: BrandLogoProps) {
  const isCustom = siteName.toLowerCase() !== 'dockplay';
  const textClass =
    size === 'lg'
      ? 'text-[34px] sm:text-[42px] leading-none tracking-tight'
      : 'text-[22px] sm:text-[24px] leading-none tracking-tight';

  if (isCustom) {
    return (
      <span className={`font-display font-extrabold select-none whitespace-nowrap shrink-0 ${textClass}`}>
        <span className="text-[#facc15] drop-shadow-[0_2px_6px_rgba(250,204,21,0.28)]">
          {siteName}
        </span>
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center font-display font-extrabold select-none whitespace-nowrap shrink-0 ${textClass}`}>
      <span
        className="text-[#facc15]"
        style={{ textShadow: '0 2px 0 rgba(120, 53, 15, 0.55)' }}
      >
        dock
      </span>
      <span className="mx-1.5 h-[0.72em] w-[2px] rounded-full bg-emerald-400/50" aria-hidden="true" />
      <span className="text-white" style={{ textShadow: '0 2px 0 rgba(0, 0, 0, 0.35)' }}>
        pl
      </span>
      <span className="text-[#22c55e]" style={{ textShadow: '0 2px 0 rgba(5, 46, 22, 0.55)' }}>
        ay
      </span>
    </span>
  );
}
