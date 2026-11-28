// Logótipo em texto: "fragran" + "GSI" na cor de destaque (violeta sobre branco, lima sobre escuro).
export function Logo({ className = "text-[30px]", accent = "text-violeta" }: { className?: string; accent?: string }) {
  return (
    <span className={`font-display font-extrabold tracking-[-0.04em] ${className}`}>
      fragran<span className={accent}>GSI</span>
    </span>
  );
}
