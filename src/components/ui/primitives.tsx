/**
 * File: src/components/ui/primitives.tsx
 * Author: Asifur Rahman
 * Purpose: Design-system building blocks: container, headers, panels, buttons, fields and controls.
 */

/**
 * Shared building blocks for every redesigned page.
 * Compare, Map, Deals, Saved, Market dashboard and the text pages are all built from these.
 */
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router-dom";

/* Layout ------------------------------------------------------------ */

export const Container = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={`mx-auto w-full max-w-[1360px] px-5 md:px-10 ${className}`}>{children}</div>
);

/** Page title block used at the top of every inner page. */
export function PageHeader({
  eyebrow,
  title,
  lede,
  aside,
}: {
  eyebrow: string;
  title: string;
  lede?: string;
  aside?: ReactNode; // right side: a big mono figure or actions
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-5">
      <div className="flex max-w-[760px] flex-col gap-3 xl:max-w-[1000px]">
        <span className="ps-eyebrow">{eyebrow}</span>
        <h1 className="text-[38px] font-semibold leading-none tracking-[-0.04em] md:text-[56px]">{title}</h1>
        {lede && <p className="text-[17px] leading-normal text-ps-ink-2">{lede}</p>}
      </div>
      {aside}
    </div>
  );
}

/** Bordered box with an optional mono header strip. */
export function Panel({
  label,
  right,
  dark = false,
  children,
  className = "",
}: {
  label?: string;
  right?: ReactNode;
  dark?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`flex min-w-0 flex-col border border-ps-ink ${
        dark ? "bg-ps-ink text-ps-dark-text" : "bg-ps-surface"
      } ${className}`}
    >
      {label && (
        <div
          className={`ps-mono flex items-center justify-between gap-3 border-b px-5 py-3.5 text-xs uppercase tracking-[0.12em] ${
            dark ? "border-ps-dark-line text-[#B5B3AD]" : "border-ps-ink"
          }`}
        >
          <span>{label}</span>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

/* Data ------------------------------------------------------------- */

/** Label + big mono value. Put several in a grid with border-r/border-b. */
export function StatTile({
  label,
  value,
  hint,
  valueClass = "",
  className = "",
}: {
  label: string;
  value: string;
  hint?: string;
  valueClass?: string;
  className?: string;
}) {
  return (
    <div className={`border-ps-line px-5 py-4 md:px-6 ${className}`}>
      <div className="ps-mono text-[11px] uppercase tracking-[0.1em] text-ps-muted">{label}</div>
      <div className={`ps-mono mb-0.5 mt-1.5 text-[26px] md:text-[30px] ${valueClass}`}>{value}</div>
      {hint && <div className="text-xs text-ps-muted">{hint}</div>}
    </div>
  );
}

/** Horizontal gauge for a percentage on a fixed scale. */
export function Gauge({ value, max = 10, label }: { value: number; max?: number; label: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className="h-1.5 flex-1 bg-ps-track"
    >
      <div className="h-1.5 bg-ps-accent" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Live indicator dot. */
export const LiveDot = ({ size = 8 }: { size?: number }) => (
  <span aria-hidden="true" className="inline-block rounded-full bg-ps-accent" style={{ width: size, height: size }} />
);

/* Controls ---------------------------------------------------------- */

type Variant = "primary" | "dark" | "outline" | "ghost";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-ps-accent text-ps-ink border border-ps-ink font-semibold ps-sweep-accent",
  dark: "bg-ps-ink text-white border border-ps-ink font-semibold ps-sweep-dark",
  outline: "bg-transparent text-ps-ink border border-ps-ink font-medium ps-sweep",
  ghost: "bg-transparent text-ps-ink-2 border border-ps-line-strong hover:border-ps-ink",
};
const SIZES = { sm: "h-9 px-3 text-sm", md: "h-11 px-4 text-sm", lg: "h-[52px] px-6 text-base" };

export function Button({
  variant = "outline",
  size = "md",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: keyof typeof SIZES }) {
  return (
    <button
      type="button"
      {...rest}
      className={`ps-focus inline-flex items-center justify-center gap-2 transition-[background-color,color,transform] active:translate-y-px disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
    />
  );
}

export function ButtonLink({
  to,
  variant = "outline",
  size = "md",
  className = "",
  children,
}: {
  to: string;
  variant?: Variant;
  size?: keyof typeof SIZES;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link to={to} className={`ps-focus inline-flex items-center justify-center gap-2 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}>
      {children}
    </Link>
  );
}

/** Toggle chip, e.g. market pickers on Compare and layer switches on Map. */
export function Chip({
  selected,
  onClick,
  children,
}: {
  selected?: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={!!selected}
      onClick={onClick}
      className={`ps-focus h-10 border px-3.5 text-sm transition-colors ${
        selected
          ? "border-ps-ink bg-ps-ink font-semibold text-white"
          : "border-ps-line-strong bg-ps-field text-ps-ink hover:border-ps-ink"
      }`}
    >
      {children}
    </button>
  );
}

/** Segmented control (Table | Cards | Map, 1Y | 5Y | 10Y | All …). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex w-max shrink-0 border border-ps-ink">
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`ps-focus h-10 shrink-0 whitespace-nowrap px-4 text-sm ${i > 0 ? "border-l border-ps-line" : ""} ${
            o.value === value ? "bg-ps-ink font-semibold text-white" : "bg-ps-surface text-ps-ink-2"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Labelled input with optional prefix/suffix and helper line. */
export function Field({
  id,
  label,
  prefix,
  suffix,
  helper,
  value,
  onChange,
  inputMode = "decimal",
  placeholder,
}: {
  id: string;
  label: string;
  prefix?: string;
  suffix?: string;
  helper?: ReactNode;
  value: string | number;
  onChange: (v: string) => void;
  inputMode?: "decimal" | "numeric" | "text";
  placeholder?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[13px] font-medium text-ps-ink-2">
        {label}
      </label>
      <div className="flex h-12 items-center gap-2 border border-ps-line-strong bg-ps-field px-3.5 focus-within:border-ps-ink focus-within:outline focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-ps-accent">
        {prefix && <span className="ps-mono text-ps-muted">{prefix}</span>}
        <input
          id={id}
          inputMode={inputMode}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="ps-mono min-w-0 flex-1 bg-transparent text-base text-ps-ink outline-none placeholder:text-ps-muted"
        />
        {suffix && <span className="ps-mono whitespace-nowrap text-ps-muted">{suffix}</span>}
      </div>
      {helper && <div className="ps-mono text-xs text-ps-muted">{helper}</div>}
    </div>
  );
}

/** Numbered fieldset section: "01 PROPERTY". Children laid out in a grid with no empty cells. */
export function FieldSection({
  n,
  title,
  cols = 2,
  last,
  children,
}: {
  n: string;
  title: string;
  cols?: 1 | 2 | 3;
  last?: boolean;
  children: ReactNode;
}) {
  const grid = { 1: "grid-cols-1", 2: "grid-cols-1 sm:grid-cols-2", 3: "grid-cols-1 sm:grid-cols-3" }[cols];
  return (
    <fieldset className={last ? "" : "border-b border-ps-ink"}>
      <legend className="ps-mono float-left flex w-full gap-3 border-b border-ps-line px-5 py-3.5 text-xs uppercase tracking-[0.12em]">
        <span className="text-ps-accent">{n}</span>
        <span>{title}</span>
      </legend>
      <div className={`clear-both grid gap-4 p-5 ${grid}`}>{children}</div>
    </fieldset>
  );
}

/** Prose wrapper for Data sources / Methodology / Privacy / Terms. */
export function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-[68ch] text-[17px] leading-relaxed text-ps-ink-2 [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mb-3 [&_h2]:mt-12 [&_h2]:text-[26px] [&_h2]:font-semibold [&_h2]:tracking-[-0.02em] [&_h2]:text-ps-ink [&_li]:mb-2 [&_p]:mb-4 [&_ul]:mb-4 [&_ul]:list-[square] [&_ul]:pl-5">
      {children}
    </div>
  );
}
