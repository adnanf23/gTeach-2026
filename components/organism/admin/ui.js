"use client";

export function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

export function AdminHero({ label, title, subtitle, actions, className, children }) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-600 via-indigo-500 to-indigo-500 px-6 py-6 text-white shadow-[0_12px_30px_rgba(79,70,229,0.28)] sm:px-9 sm:py-8",
        className,
      )}
    >
      <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/5" />
      <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          {label && <p className="text-[15px] text-indigo-100">{label}</p>}
          {title && (
            <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
              {title}
            </h1>
          )}
          {subtitle && (
            <p className="mt-1 max-w-xl text-sm text-indigo-100/90">
              {subtitle}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            {actions}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

export function HeroButton({ onClick, children, type = "button" }) {
  return (
    <button
      type={type}
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-[13px] font-semibold text-white backdrop-blur transition hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
    >
      {children}
    </button>
  );
}

export function StatGrid({ children, className }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}>
      {children}
    </div>
  );
}

export function StatCard({ icon, label, value, badge, primary = false }) {
  return (
    <div
      className={cn(
        "rounded-3xl p-5 sm:p-6",
        primary
          ? "bg-gradient-to-br from-indigo-600 to-indigo-500 text-white shadow-[0_10px_24px_rgba(79,70,229,0.28)]"
          : "bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)]",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div
          className={cn(
            "flex h-12 w-12 items-center justify-center rounded-2xl",
            primary
              ? "bg-white text-indigo-600"
              : "bg-slate-100 text-slate-500",
          )}
        >
          {icon}
        </div>
        {badge && (
          <span className="max-w-[60%] truncate rounded-lg bg-white/20 px-2.5 py-1 text-[11px] font-semibold text-white">
            {badge}
          </span>
        )}
      </div>
      <p
        className={cn(
          "mt-5 text-[13px]",
          primary ? "text-indigo-100" : "text-slate-500",
        )}
      >
        {label}
      </p>
      <p
        className={cn(
          "mt-0.5 text-3xl font-bold tabular-nums",
          primary ? "text-white" : "text-slate-800",
        )}
      >
        {value}
      </p>
    </div>
  );
}

export function PeriodBar({ label = "Periode", children, note, className }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-3xl bg-white px-4 py-3 shadow-[0_4px_14px_rgba(79,70,229,0.08)] sm:flex-row sm:items-center sm:justify-between sm:px-5",
        className,
      )}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        {label && (
          <span className="text-[12px] font-semibold uppercase tracking-widest text-slate-400">
            {label}
          </span>
        )}
        {children}
      </div>
      {note && (
        <p className="text-[12px] leading-relaxed text-slate-500 sm:max-w-sm sm:text-right">
          {note}
        </p>
      )}
    </div>
  );
}

export function TabPills({ tabs, value, onChange, className }) {
  return (
    <div
      className={cn(
        "inline-flex flex-wrap gap-1 rounded-2xl bg-white p-1 shadow-[0_4px_14px_rgba(79,70,229,0.08)]",
        className,
      )}
    >
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange?.(t.id)}
            className={cn(
              "rounded-xl px-4 py-2 text-[13px] transition",
              active
                ? "bg-indigo-600 font-semibold text-white shadow-sm"
                : "font-medium text-slate-500 hover:bg-slate-100",
            )}
          >
            {t.label}
            {t.count != null && (
              <span
                className={cn(
                  "ml-1.5 text-[11px]",
                  active ? "text-white/80" : "text-slate-400",
                )}
              >
                ({t.count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function AdminButton({
  variant = "primary",
  size = "md",
  type = "button",
  onClick,
  disabled,
  className,
  children,
}) {
  const variants = {
    primary:
      "bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60",
    secondary:
      "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60",
    soft: "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 disabled:opacity-60",
    danger: "bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60",
    ghost: "text-slate-500 hover:bg-slate-100 disabled:opacity-60",
  };
  const sizes = {
    sm: "h-9 px-3 text-[12.5px]",
    md: "h-10 px-4 text-[13px]",
    lg: "h-11 px-5 text-[14px]",
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 disabled:cursor-not-allowed",
        variants[variant],
        sizes[size],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function IconButton({ onClick, title, label, tone = "slate", children }) {
  const tones = {
    slate: "text-slate-500 hover:bg-slate-100 hover:text-slate-800",
    indigo: "text-indigo-500 hover:bg-indigo-50 hover:text-indigo-700",
    rose: "text-rose-500 hover:bg-rose-50 hover:text-rose-700",
  };
  return (
    <div className="relative group/btn">
      <button
        type="button"
        onClick={onClick}
        title={title}
        aria-label={label || title}
        className={cn(
          "flex h-8 w-8 items-center justify-center rounded-lg transition",
          tones[tone],
        )}
      >
        {children}
      </button>
      {label && (
        <span className="pointer-events-none absolute -bottom-7 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-white opacity-0 transition-opacity group-hover/btn:opacity-100">
          {label}
        </span>
      )}
    </div>
  );
}

export function SectionCard({ title, actions, children, className, bodyClassName }) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-3xl bg-white shadow-[0_4px_14px_rgba(79,70,229,0.08)]",
        className,
      )}
    >
      {(title || actions) && (
        <header className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
          {title && (
            <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">
              {title}
            </h3>
          )}
          {actions}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function EmptyState({ icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      {icon && (
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          {icon}
        </span>
      )}
      <p className="mt-4 text-sm font-semibold text-slate-800">{title}</p>
      {description && (
        <p className="mt-1 max-w-xs text-sm text-slate-500">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
