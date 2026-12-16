import React from 'react';
import { cn, ampel, AMPEL_STYLES, formatMenge } from '../../utils';

// Ampel-Badge für verfügbaren Bestand
export function AmpelBadge({ verfuegbar, mindestbestand, einheit, className }: {
  verfuegbar: number | null | undefined; mindestbestand?: number | null; einheit?: string; className?: string;
}) {
  const a = AMPEL_STYLES[ampel(verfuegbar, mindestbestand)];
  return (
    <span className={cn('status-badge whitespace-nowrap', a.badge, className)} title={a.label}>
      <span className={cn('w-1.5 h-1.5 rounded-full', a.dot)} />
      {verfuegbar === null || verfuegbar === undefined ? 'unbekannt' : `${formatMenge(verfuegbar)}${einheit ? ' ' + einheit : ''}`}
    </span>
  );
}

// Button
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export function Button({
  variant = 'primary', size = 'md', loading, children, className, disabled, ...props
}: ButtonProps) {
  const variants = {
    primary: 'bg-orange-500 hover:bg-orange-600 text-white shadow-sm shadow-orange-500/20',
    secondary: 'bg-slate-800 hover:bg-slate-700 text-white',
    ghost: 'hover:bg-slate-100 text-slate-600',
    danger: 'bg-red-500 hover:bg-red-600 text-white',
    outline: 'border border-slate-200 hover:bg-slate-50 text-slate-700'
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs rounded-lg',
    md: 'px-4 py-2 text-sm rounded-xl',
    lg: 'px-5 py-2.5 text-sm rounded-xl'
  };
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center gap-2 font-medium transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed',
        variants[variant], sizes[size], className
      )}
    >
      {loading && <span className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />}
      {children}
    </button>
  );
}

// Card
export function Card({ children, className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('bg-white rounded-xl border border-slate-200/80 shadow-sm', className)} {...props}>
      {children}
    </div>
  );
}

// Page Header
export function PageHeader({
  title, subtitle, actions
}: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 bg-white sticky top-0 z-10">
      <div className="min-w-0">
        <h1 className="text-base sm:text-lg font-bold text-slate-900 break-words leading-snug">{title}</h1>
        {subtitle && <p className="text-xs sm:text-sm text-slate-500 break-words">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>}
    </div>
  );
}

// Empty State
export function EmptyState({ message, icon: Icon }: { message: string; icon?: any }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center text-slate-400">
      {Icon && <Icon className="w-10 h-10 mb-3 opacity-40" />}
      <p className="text-sm">{message}</p>
    </div>
  );
}

// Loading Spinner
export function Spinner({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center justify-center py-12', className)}>
      <div className="w-8 h-8 border-3 border-orange-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

// Select
export function Select({
  value, onChange, options, placeholder, className
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  className?: string;
}) {
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      className={cn(
        'px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent',
        className
      )}
    >
      {placeholder && <option value="">{placeholder}</option>}
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

// Input
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...props }, ref) {
  return (
    <input
      ref={ref}
      {...props}
      className={cn(
        'w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent transition-all',
        className
      )}
    />
  );
});

// Modal
export function Modal({
  isOpen, onClose, title, children, size = 'md'
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  if (!isOpen) return null;
  const sizes = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-2xl', xl: 'max-w-4xl' };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
      <div
        className={cn('relative bg-white rounded-2xl shadow-2xl w-full animate-slide-in flex flex-col max-h-[calc(100dvh-1.5rem)]', sizes[size])}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 className="font-bold text-slate-900">{title}</h2>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-lg transition-colors text-slate-400">
            <span className="text-lg leading-none">✕</span>
          </button>
        </div>
        <div className="overflow-y-auto min-h-0">
          {children}
        </div>
      </div>
    </div>
  );
}

// Aktionspreis: Streichpreis rot hinterlegt und durchgestrichen, gültiger Preis grün hervorgehoben
export function AktionsPreis({ streichpreis, preis, groesse = 'md', className }: {
  streichpreis: number; preis: number; groesse?: 'sm' | 'md' | 'lg'; className?: string;
}) {
  const euro = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  return (
    <span className={cn('inline-flex flex-wrap items-center justify-end gap-1.5 tabular-nums', className)}>
      <s className={cn('rounded-md bg-red-50 text-red-600 decoration-red-400/80 decoration-1 border border-red-100',
        groesse === 'lg' ? 'px-2 py-0.5 text-sm' : 'px-1.5 py-0.5 text-xs')}>{euro(streichpreis)}</s>
      <span className={cn('rounded-md bg-green-50 text-green-700 font-bold border border-green-200',
        groesse === 'lg' ? 'px-2.5 py-1 text-lg' : groesse === 'md' ? 'px-2 py-0.5 text-sm' : 'px-1.5 py-0.5 text-xs')}>{euro(preis)}</span>
    </span>
  );
}
