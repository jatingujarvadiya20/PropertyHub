import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, ChevronLeft, ChevronRight, Star, Inbox, AlertCircle } from 'lucide-react';
import { cn, initials, avatarColor, statusTone, toneClasses } from '../../lib/utils';

const BUTTON_VARIANTS = {
  primary: 'bg-brand-600 text-white shadow-sm shadow-brand-600/20 hover:bg-brand-700 active:bg-brand-800 disabled:bg-brand-300',
  secondary: 'bg-navy-900 text-white hover:bg-navy-800 active:bg-navy-950 disabled:bg-navy-400',
  outline: 'border border-navy-200 bg-white text-navy-800 hover:border-navy-300 hover:bg-navy-50 disabled:opacity-50',
  ghost: 'text-navy-600 hover:bg-navy-100/70 hover:text-navy-900 disabled:opacity-50',
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100 disabled:opacity-50',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 disabled:bg-rose-300',
  'danger-soft': 'bg-rose-50 text-rose-700 hover:bg-rose-100',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-emerald-300',
  white: 'bg-white text-navy-900 shadow-sm hover:bg-navy-50',
};

const BUTTON_SIZES = {
  xs: 'h-8 gap-1.5 rounded-lg px-2.5 text-xs',
  sm: 'h-9 gap-1.5 rounded-lg px-3 text-[13px]',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-12 gap-2 rounded-xl px-5 text-[15px]',
};

export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', loading, className, children, icon: Icon, iconRight: IconRight, fullWidth, as, to, href, disabled, ...props },
  ref
) {
  const classes = cn(
    'inline-flex select-none items-center justify-center font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed',
    BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary,
    BUTTON_SIZES[size] || BUTTON_SIZES.md,
    fullWidth && 'w-full',
    className
  );

  const content = (
    <>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className={cn(size === 'xs' ? 'h-3.5 w-3.5' : 'h-4 w-4')} /> : null}
      {children}
      {IconRight && !loading ? <IconRight className="h-4 w-4" /> : null}
    </>
  );

  if (to) return <Link ref={ref} to={to} className={classes} {...props}>{content}</Link>;
  if (href) return <a ref={ref} href={href} className={classes} {...props}>{content}</a>;

  const Component = as || 'button';
  return (
    <Component ref={ref} className={classes} disabled={disabled || loading} {...props}>
      {content}
    </Component>
  );
});

export const IconButton = forwardRef(function IconButton({ className, variant = 'ghost', size = 'md', icon: Icon, label, children, ...props }, ref) {
  const dims = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex items-center justify-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:opacity-50',
        dims,
        variant === 'outline' ? 'border border-navy-200 bg-white text-navy-600 hover:bg-navy-50' : 'text-navy-500 hover:bg-navy-100 hover:text-navy-900',
        className
      )}
      {...props}
    >
      {Icon ? <Icon className="h-4 w-4" /> : children}
    </button>
  );
});

export function Card({ className, children, as: Component = 'div', hover, ...props }) {
  return (
    <Component
      className={cn('rounded-2xl border border-navy-100/90 bg-white shadow-soft', hover && 'transition hover:-translate-y-0.5 hover:shadow-card', className)}
      {...props}
    >
      {children}
    </Component>
  );
}

export function CardHeader({ title, subtitle, action, icon: Icon, className }) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-navy-100/80 px-5 py-4', className)}>
      <div className="flex items-start gap-3">
        {Icon && (
          <span className="mt-0.5 grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600">
            <Icon className="h-4 w-4" />
          </span>
        )}
        <div>
          <h3 className="text-[15px] font-bold text-navy-900">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-navy-500">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function Badge({ children, tone, status, className, dot, size = 'md' }) {
  const resolved = tone || (status ? statusTone(status) : 'slate');
  const label = children === undefined || children === null ? status : children;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-semibold ring-1 ring-inset capitalize',
        size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]',
        toneClasses[resolved] || toneClasses.slate,
        className
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />}
      {typeof label === 'string' ? label.replace(/_/g, ' ') : label}
    </span>
  );
}

export function Avatar({ user, name, src, size = 'md', className, ring }) {
  const label = name || user?.name || 'User';
  const image = src || user?.avatar;
  const sizes = { xs: 'h-7 w-7 text-[10px]', sm: 'h-9 w-9 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-14 w-14 text-lg', xl: 'h-20 w-20 text-2xl' };
  return image ? (
    <img
      src={image}
      alt={label}
      className={cn('shrink-0 rounded-full object-cover', sizes[size], ring && 'ring-2 ring-white', className)}
    />
  ) : (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-bold uppercase',
        sizes[size],
        avatarColor(label),
        ring && 'ring-2 ring-white',
        className
      )}
      title={label}
    >
      {initials(label) || 'U'}
    </span>
  );
}

export function Field({ label, error, hint, required, htmlFor, children, className }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor} className="label-base">
          {label}
          {required && <span className="ml-0.5 text-rose-500">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-rose-600">
          <AlertCircle className="h-3 w-3" /> {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-navy-400">{hint}</p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef(function Input({ label, error, hint, icon: Icon, className, containerClassName, required, id, suffix, ...props }, ref) {
  return (
    <Field label={label} error={error} hint={hint} required={required} htmlFor={id} className={containerClassName}>
      <div className="relative">
        {Icon && <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />}
        <input
          ref={ref}
          id={id}
          required={required}
          className={cn('input-base', Icon && 'pl-10', error && 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/10', suffix && 'pr-12', className)}
          {...props}
        />
        {suffix && <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-navy-400">{suffix}</span>}
      </div>
    </Field>
  );
});

export const Textarea = forwardRef(function Textarea({ label, error, hint, className, containerClassName, rows = 4, required, id, ...props }, ref) {
  return (
    <Field label={label} error={error} hint={hint} required={required} htmlFor={id} className={containerClassName}>
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        required={required}
        className={cn('input-base resize-y', error && 'border-rose-300 focus:border-rose-400 focus:ring-rose-500/10', className)}
        {...props}
      />
    </Field>
  );
});

export const Select = forwardRef(function Select({ label, error, hint, options = [], placeholder, className, containerClassName, children, required, id, ...props }, ref) {
  return (
    <Field label={label} error={error} hint={hint} required={required} htmlFor={id} className={containerClassName}>
      <select
        ref={ref}
        id={id}
        required={required}
        className={cn('input-base appearance-none bg-[url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 fill=%27none%27 viewBox=%270 0 20 20%27%3E%3Cpath stroke=%27%236379a5%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27 stroke-width=%271.5%27 d=%27m6 8 4 4 4-4%27/%3E%3C/svg%3E")] bg-[length:18px] bg-[right_0.75rem_center] bg-no-repeat pr-10', error && 'border-rose-300', className)}
        {...props}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value ?? o} value={o.value ?? o}>
            {o.label ?? o}
          </option>
        ))}
        {children}
      </select>
    </Field>
  );
});

export const Checkbox = forwardRef(function Checkbox({ label, checked, onChange, className, disabled, description, ...props }, ref) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-2.5 select-none', disabled && 'cursor-not-allowed opacity-60', className)}>
      <input
        {...props}
        ref={ref}
        type="checkbox"
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        className="mt-0.5 h-4 w-4 rounded border-navy-300 text-brand-600 accent-brand-600 focus:ring-brand-500/30"
      />
      <span>
        <span className="text-sm font-medium text-navy-800">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-navy-500">{description}</span>}
      </span>
    </label>
  );
});

export function Toggle({ checked, onChange, label, description, disabled }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        {label && <p className="text-sm font-semibold text-navy-800">{label}</p>}
        {description && <p className="mt-0.5 text-xs text-navy-500">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50',
          checked ? 'bg-brand-600' : 'bg-navy-200'
        )}
      >
        <span className={cn('inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform', checked ? 'translate-x-5' : 'translate-x-0.5')} />
      </button>
    </div>
  );
}

export function Spinner({ className, label }) {
  return (
    <div className={cn('flex items-center justify-center gap-2 text-navy-400', className)}>
      <Loader2 className="h-5 w-5 animate-spin" />
      {label && <span className="text-sm">{label}</span>}
    </div>
  );
}

export function LoadingScreen({ label = 'Loading…' }) {
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <div className="flex flex-col items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50">
          <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
        </div>
        <p className="text-sm font-medium text-navy-500">{label}</p>
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-navy-50 text-navy-400">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-base font-bold text-navy-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-navy-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }) {
  return <div className={cn('skeleton h-4 w-full', className)} />;
}

export function CardSkeleton() {
  return (
    <div className="rounded-2xl border border-navy-100 bg-white p-4 shadow-soft">
      <Skeleton className="h-40 w-full rounded-xl" />
      <Skeleton className="mt-4 h-4 w-3/4" />
      <Skeleton className="mt-2 h-3 w-1/2" />
      <div className="mt-4 flex gap-2">
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-16" />
      </div>
    </div>
  );
}

export function StatCard({ label, value, icon: Icon, hint, trend, tone = 'brand', to, className }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    violet: 'bg-violet-50 text-violet-600',
    cyan: 'bg-cyan-50 text-cyan-600',
    navy: 'bg-navy-100 text-navy-700',
  };
  const Wrapper = to ? Link : 'div';
  return (
    <Wrapper
      to={to}
      className={cn(
        'group relative flex flex-col rounded-2xl border border-navy-100/90 bg-white p-5 shadow-soft transition',
        to && 'hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-semibold text-navy-500">{label}</p>
        {Icon && (
          <span className={cn('grid h-10 w-10 place-items-center rounded-xl transition group-hover:scale-105', tones[tone] || tones.brand)}>
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}
      </div>
      <p className="mt-2 font-display text-[26px] font-extrabold leading-tight tracking-tight text-navy-900">{value}</p>
      {(hint || trend) && (
        <div className="mt-2 flex items-center gap-2 text-xs">
          {trend !== undefined && trend !== null && (
            <span className={cn('font-semibold', Number(trend) >= 0 ? 'text-emerald-600' : 'text-rose-600')}>
              {Number(trend) >= 0 ? '+' : ''}{trend}%
            </span>
          )}
          {hint && <span className="text-navy-400">{hint}</span>}
        </div>
      )}
    </Wrapper>
  );
}

export function PageHeader({ title, description, actions, breadcrumb, children, className }) {
  return (
    <div className={cn('mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div>
        {breadcrumb}
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-navy-900 sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-navy-500">{description}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionTitle({ title, description, action, className }) {
  return (
    <div className={cn('mb-4 flex flex-wrap items-end justify-between gap-3', className)}>
      <div>
        <h2 className="font-display text-lg font-extrabold text-navy-900 sm:text-xl">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-navy-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Progress({ value = 0, tone = 'brand', className, label }) {
  const tones = { brand: 'bg-brand-600', emerald: 'bg-emerald-500', amber: 'bg-amber-500', rose: 'bg-rose-500', navy: 'bg-navy-700' };
  return (
    <div className={className}>
      {label && (
        <div className="mb-1.5 flex justify-between text-xs font-medium text-navy-500">
          <span>{label}</span>
          <span>{Math.round(value)}%</span>
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-navy-100">
        <div className={cn('h-full rounded-full transition-all duration-500', tones[tone] || tones.brand)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </div>
    </div>
  );
}

export function StarRating({ value = 0, size = 'sm', showValue, count, className }) {
  const px = size === 'lg' ? 'h-5 w-5' : size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <span className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star key={i} className={cn(px, i <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'fill-navy-100 text-navy-200')} />
        ))}
      </span>
      {showValue && <span className="text-xs font-bold text-navy-700">{Number(value || 0).toFixed(1)}</span>}
      {count !== undefined && <span className="text-xs text-navy-400">({count})</span>}
    </span>
  );
}

export function Pagination({ page, pages, total, onChange, className }) {
  if (!total) return null;
  const list = [];
  const max = 5;
  let start = Math.max(1, page - Math.floor(max / 2));
  const end = Math.min(pages, start + max - 1);
  start = Math.max(1, end - max + 1);
  for (let i = start; i <= end; i += 1) list.push(i);
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 border-t border-navy-100 px-4 py-3', className)}>
      <p className="text-xs text-navy-500">
        Page <span className="font-semibold text-navy-700">{page}</span> of <span className="font-semibold text-navy-700">{pages || 1}</span> · {total} result{total === 1 ? '' : 's'}
      </p>
      <div className="flex items-center gap-1">
        <IconButton icon={ChevronLeft} label="Previous page" disabled={page <= 1} onClick={() => onChange(page - 1)} />
        {list.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onChange(p)}
            className={cn(
              'h-8 min-w-8 rounded-lg px-2 text-xs font-semibold transition',
              p === page ? 'bg-brand-600 text-white' : 'text-navy-600 hover:bg-navy-100'
            )}
          >
            {p}
          </button>
        ))}
        <IconButton icon={ChevronRight} label="Next page" disabled={page >= pages} onClick={() => onChange(page + 1)} />
      </div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange, className }) {
  return (
    <div className={cn('flex snap-x snap-mandatory gap-1 overflow-x-auto rounded-xl border border-navy-100 bg-white p-1', className)}>
      {tabs.map((t) => {
        const active = value === t.value;
        return (
          <button
            key={t.value}
            type="button"
            onClick={() => onChange(t.value)}
            className={cn(
              'flex shrink-0 snap-start items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition sm:px-3',
              active ? 'bg-navy-900 text-white shadow-sm' : 'text-navy-500 hover:bg-navy-50 hover:text-navy-800'
            )}
          >
            {t.icon && <t.icon className="h-3.5 w-3.5" />}
            {t.label}
            {t.count !== undefined && (
              <span className={cn('rounded-full px-1.5 py-0.5 text-[10px]', active ? 'bg-white/20' : 'bg-navy-100 text-navy-600')}>{t.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function InfoRow({ label, value, icon: Icon, className }) {
  return (
    <div className={cn('flex items-start justify-between gap-4 py-2.5', className)}>
      <span className="flex items-center gap-1.5 text-xs font-medium text-navy-500">
        {Icon && <Icon className="h-3.5 w-3.5" />}
        {label}
      </span>
      <span className="text-right text-sm font-semibold text-navy-900">{value ?? '—'}</span>
    </div>
  );
}

export function Alert({ tone = 'info', title, children, icon: Icon, className, action }) {
  const tones = {
    info: 'border-brand-200 bg-brand-50 text-brand-900',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    warning: 'border-amber-200 bg-amber-50 text-amber-900',
    error: 'border-rose-200 bg-rose-50 text-rose-900',
    slate: 'border-navy-200 bg-navy-50 text-navy-800',
  };
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border px-4 py-3', tones[tone], className)}>
      {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0" />}
      <div className="min-w-0 flex-1 text-sm">
        {title && <p className="font-semibold">{title}</p>}
        <div className={cn(title && 'mt-0.5', 'opacity-90')}>{children}</div>
      </div>
      {action}
    </div>
  );
}
