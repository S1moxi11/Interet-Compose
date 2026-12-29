import type { ButtonHTMLAttributes } from 'react';

const VARIANTS = {
  primary: 'bg-sun text-ink hover:bg-sun-deep active:bg-sun-deep',
  dark: 'bg-ink text-white hover:bg-ink/90',
  outline: 'border border-line bg-white text-ink hover:border-ink-soft',
  danger: 'bg-loss text-white hover:bg-loss/90',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
}

export function Button({ variant = 'outline', className = '', ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`min-h-11 rounded-xl px-4 py-2 font-semibold transition-colors disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-soft ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
