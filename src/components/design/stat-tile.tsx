import { cn } from "@/lib/utils";

export function StatTile({
  label,
  value,
  hint,
  className,
  tone = "default",
  onClick,
  expanded = false,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  className?: string;
  tone?: "default" | "ember" | "moss";
  onClick?: () => void;
  expanded?: boolean;
}) {
  const interactive = typeof onClick === "function";
  const classes = cn(
    "flex h-full min-h-[6.5rem] min-w-0 flex-col rounded-2xl border px-3.5 py-4 sm:min-h-[7rem] sm:px-4 text-left hearth-elevate transition-colors",
    tone === "default" &&
      "border-border/70 bg-[color-mix(in_srgb,var(--hearth-paper)_35%,white)]",
    tone === "ember" &&
      "border-[color-mix(in_srgb,var(--hearth-ember)_28%,var(--border))] bg-[color-mix(in_srgb,var(--hearth-ember)_10%,white)]",
    tone === "moss" &&
      "border-hearth-moss/25 bg-[color-mix(in_srgb,var(--hearth-moss)_10%,white)]",
    interactive &&
      "cursor-pointer hover:border-hearth-moss/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-hearth-moss/35",
    expanded && "border-hearth-moss/45 ring-2 ring-hearth-moss/20",
    className,
  );

  const body = (
    <>
      <p className="min-h-[2.5rem] text-[11px] sm:min-h-[2.75rem] font-medium uppercase leading-snug tracking-[0.1em] text-muted-foreground">
        {label}
      </p>
      <p className="mt-auto pt-2 font-heading text-lg leading-tight tracking-tight break-words text-hearth-ink tabular-money min-[400px]:text-xl sm:text-2xl sm:leading-none">
        {value}
      </p>
      {hint ? (
        <p className="mt-1.5 text-xs text-hearth-ink/50">{hint}</p>
      ) : null}
    </>
  );

  if (interactive) {
    return (
      <button
        type="button"
        className={classes}
        onClick={onClick}
        aria-expanded={expanded}
      >
        {body}
      </button>
    );
  }

  return <div className={classes}>{body}</div>;
}
