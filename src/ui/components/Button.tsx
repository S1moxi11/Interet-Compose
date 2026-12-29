import type { ButtonHTMLAttributes } from 'react';

const VARIANTS = {
  primary: 'bg-ink text-canvas hover:bg-white',
  outline: 'bg-raised text-ink hover:bg-line',
  selected: 'bg-raised text-ink ring-1 ring-inset ring-ink-soft',
  danger: 'bg-loss text-canvas hover:bg-loss/90',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
  /** Plus étroit, pour une rangée d'options courtes. */
  isCompact?: boolean;
}

export function Button({
  variant = 'outline',
  isCompact = false,
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`min-h-11 rounded-full ${isCompact ? 'px-4 text-sm' : 'px-5'} py-2 font-medium transition duration-200 ease-soft not-disabled:active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-raised disabled:text-ink-soft/60 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
