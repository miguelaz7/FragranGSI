import Link from "next/link";
import type { ComponentProps } from "react";

// Botões redondos (999px) do DESIGN.md. Alvo mínimo de 44px.
// - primary: violeta, ação principal ("Adicionar", "Finalizar")
// - lima: CTAs no hero e sobre fundo escuro
// - ink: escuro (ex.: "Limpar filtros")
// - outline: contorno na cor do texto (herda currentColor)
// - soft: névoa (ações secundárias sobre branco)
export type ButtonVariant = "primary" | "lima" | "ink" | "outline" | "soft";
export type ButtonSize = "sm" | "md" | "lg";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-violeta text-white",
  lima: "bg-lima text-ink",
  ink: "bg-ink text-white",
  outline: "border-2 border-current bg-transparent",
  soft: "bg-nevoa text-ink",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-11 px-4 text-sm",
  md: "h-12 px-6 text-[15px]",
  lg: "h-14 px-7 text-base",
};

export function buttonClass({ variant = "primary", size = "md", className = "" }: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  return `btn-lift inline-flex shrink-0 cursor-pointer items-center justify-center gap-2.5 rounded-full font-bold whitespace-nowrap disabled:cursor-default disabled:opacity-60 ${variants[variant]} ${sizes[size]} ${className}`;
}

type Style = { variant?: ButtonVariant; size?: ButtonSize };

export function Button({ variant, size, className, type = "button", ...rest }: ComponentProps<"button"> & Style) {
  return <button type={type} className={buttonClass({ variant, size, className })} {...rest} />;
}

export function ButtonLink({ variant, size, className, ...rest }: ComponentProps<typeof Link> & Style) {
  return <Link className={buttonClass({ variant, size, className })} {...rest} />;
}

/** Botão redondo só com ícone (ex.: "+" do cartão). Precisa de aria-label. */
export function IconButton({
  variant = "primary",
  className = "",
  type = "button",
  ...rest
}: ComponentProps<"button"> & { variant?: ButtonVariant; "aria-label": string }) {
  return (
    <button
      type={type}
      className={`btn-lift flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full disabled:cursor-default disabled:opacity-60 ${variants[variant]} ${className}`}
      {...rest}
    />
  );
}
