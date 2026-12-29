"use client";

import { Calendar, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import {
  Children,
  createContext,
  Fragment,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { cn, inputClass } from "./cn";

// ---------- Textes et langue ----------

export interface PickerTexts {
  locale: string;
  today: string;
  clear: string;
  search: string;
  noResults: string;
  previous: string;
  next: string;
  chooseDate: string;
  chooseMonth: string;
  errors: ErrorTexts;
}

export interface ErrorTexts {
  required: string;
  choose: string;
  check: string;
  email: string;
  number: string;
  min: string;
  max: string;
  invalid: string;
}

const fallback: PickerTexts = {
  locale: "fr-FR",
  today: "Aujourd'hui",
  clear: "Effacer",
  search: "Rechercher…",
  noResults: "Aucun résultat",
  previous: "Précédent",
  next: "Suivant",
  chooseDate: "Choisir une date",
  chooseMonth: "Choisir un mois",
  errors: {
    required: "Ce champ est obligatoire.",
    choose: "Faites un choix.",
    check: "Cochez cette case pour continuer.",
    email: "Adresse email invalide.",
    number: "Un nombre entier est attendu.",
    min: "Minimum : {n}.",
    max: "Maximum : {n}.",
    invalid: "Saisie invalide.",
  },
};

const Texts = createContext<PickerTexts>(fallback);

export const useFieldTexts = () => useContext(Texts);

/** Fournit la langue et les libellés des contrôles (posé dans la mise en page racine). */
export function PickerProvider({ texts, children }: { texts: PickerTexts; children: ReactNode }) {
  return <Texts.Provider value={texts}>{children}</Texts.Provider>;
}

// ---------- Mécanique commune ----------

type FieldEl = HTMLInputElement | HTMLSelectElement;

/**
 * Valeur contrôlée ou non, comme un champ natif. Un élément natif caché porte la valeur :
 * il part avec le formulaire, porte `required`, et suit la remise à zéro du formulaire.
 */
function useFieldValue<E extends FieldEl>(value: unknown, defaultValue: unknown, initial: string, onChange?: (e: ChangeEvent<E>) => void) {
  const controlled = value !== undefined;
  const start = defaultValue !== undefined ? String(defaultValue) : initial;
  const [inner, setInner] = useState(start);
  const current = controlled ? String(value ?? "") : inner;
  const ref = useRef<E>(null);
  const commit = (v: string) => {
    if (!controlled) setInner(v);
    const el = ref.current;
    if (el) {
      el.value = v;
      onChange?.({ target: el, currentTarget: el } as unknown as ChangeEvent<E>);
      // Le champ caché n'émet rien de lui-même : on prévient l’affichage des erreurs (R82).
      el.dispatchEvent(new Event("validity", { bubbles: true }));
    }
  };
  useEffect(() => {
    const form = ref.current?.form;
    if (!form || controlled) return;
    const reset = () => setInner(start);
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [controlled, start]);
  return { current, commit, ref };
}

/** Panneau flottant au-dessus de tout (y compris les panneaux latéraux), sous ou au-dessus du champ. */
function Popover({
  anchor,
  open,
  onClose,
  children,
  minWidth = 0,
  height = 320,
  label,
}: {
  anchor: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  minWidth?: number;
  height?: number;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });

  const place = useCallback(() => {
    const a = anchor.current;
    if (!a) return;
    const r = a.getBoundingClientRect();
    const w = Math.min(Math.max(r.width, minWidth), window.innerWidth - 16);
    const left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
    const below = window.innerHeight - r.bottom;
    const up = below < height + 12 && r.top > below;
    setStyle(up ? { left, width: w, bottom: window.innerHeight - r.top + 6 } : { left, width: w, top: r.bottom + 6 });
  }, [anchor, minWidth, height]);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!box.current?.contains(t) && !anchor.current?.contains(t)) onClose();
    };
    const move = (e: Event) => {
      if (box.current?.contains(e.target as Node)) return;
      place();
    };
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
      anchor.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", move, true);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", move, true);
    };
  }, [open, onClose, place, anchor]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label={label}
      style={style}
      className="fixed z-[70] overflow-hidden rounded-2xl border border-line bg-card text-ink shadow-[0_12px_40px_rgba(8,26,46,.22)]"
    >
      {children}
    </div>,
    document.body,
  );
}

const triggerClass = cn(inputClass, "relative flex items-center gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60 aria-expanded:border-primary aria-expanded:ring-3 aria-expanded:ring-primary/20");
const hiddenClass = "pointer-events-none absolute inset-0 h-full w-full opacity-0";

// ---------- Liste déroulante ----------

interface Opt {
  value: string;
  label: string;
  disabled: boolean;
}

const textOf = (n: ReactNode): string => {
  if (n === null || n === undefined || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(n)) return textOf(n.props.children);
  return "";
};

function optionsOf(children: ReactNode): Opt[] {
  const out: Opt[] = [];
  Children.forEach(children, (c) => {
    if (!isValidElement<{ value?: unknown; disabled?: boolean; children?: ReactNode }>(c)) return;
    if (c.type === Fragment) {
      out.push(...optionsOf(c.props.children));
      return;
    }
    const label = textOf(c.props.children);
    out.push({ value: c.props.value === undefined ? label : String(c.props.value), label, disabled: !!c.props.disabled });
  });
  return out;
}

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function SelectField({
  id,
  name,
  value,
  defaultValue,
  onChange,
  required,
  disabled,
  className,
  children,
  form,
  "aria-label": ariaLabel,
}: ComponentProps<"select">) {
  const t = useContext(Texts);
  const options = useMemo(() => optionsOf(children), [children]);
  const firstEnabled = options.find((o) => !o.disabled)?.value ?? "";
  const { current, commit, ref } = useFieldValue<HTMLSelectElement>(value, defaultValue, firstEnabled, onChange);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();

  const selected = options.find((o) => o.value === current);
  // Une option vide désactivée sert d'invite, comme dans un select natif.
  const choices = options.filter((o) => !(o.disabled && o.value === ""));
  const searchable = choices.length > 7;
  const shown = query ? choices.filter((o) => fold(o.label).includes(fold(query))) : choices;

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
  }, []);
  const show = () => {
    if (disabled) return;
    setOpen(true);
    setActive(Math.max(0, choices.findIndex((o) => o.value === current)));
  };
  const pick = (o: Opt) => {
    if (o.disabled) return;
    if (o.value !== current) commit(o.value);
    close();
    button.current?.focus();
  };

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const step = (dir: 1 | -1) => {
    if (shown.length === 0) return;
    let i = active;
    for (let k = 0; k < shown.length; k++) {
      i = (i + dir + shown.length) % shown.length;
      if (!shown[i]!.disabled) break;
    }
    setActive(i);
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      step(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      step(-1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const o = shown[active];
      if (o) pick(o);
    } else if (e.key === "Tab") close();
  };

  return (
    <div className={cn("relative w-full", className)}>
      <button
        ref={button}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        className={triggerClass}
        onClick={() => (open ? close() : show())}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === " ")) {
            e.preventDefault();
            show();
          } else if (open && !searchable) keys(e);
        }}
      >
        <span className={cn("min-w-0 flex-1 truncate", (!selected || selected.value === "") && "text-mute")}>{selected?.label || "\u00a0"}</span>
        <ChevronDown className={cn("h-4 w-4 flex-none text-mute transition-transform", open && "rotate-180")} />
      </button>
      <select
        ref={ref}
        name={name}
        form={form}
        required={required}
        disabled={disabled}
        value={current}
        onChange={() => {}}
        onFocus={() => button.current?.focus()}
        tabIndex={-1}
        aria-hidden="true"
        className={hiddenClass}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <Popover anchor={button} open={open} onClose={close} minWidth={220} height={searchable ? 330 : Math.min(choices.length * 44 + 12, 300)} label={ariaLabel ?? selected?.label ?? ""}>
        {searchable && (
          <div className="flex items-center gap-2 border-b border-line px-3">
            <Search className="h-4 w-4 flex-none text-mute" />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={keys}
              placeholder={t.search}
              aria-controls={listId}
              className="min-h-11 w-full bg-transparent text-[15px] outline-none placeholder:text-mute/70"
            />
          </div>
        )}
        <ul ref={list} id={listId} role="listbox" tabIndex={-1} className="max-h-72 overflow-y-auto p-1.5">
          {shown.length === 0 && <li className="px-3 py-2.5 text-sm text-mute">{t.noResults}</li>}
          {shown.map((o, i) => {
            const isSel = o.value === current;
            return (
              <li
                key={o.value}
                data-index={i}
                role="option"
                aria-selected={isSel}
                aria-disabled={o.disabled || undefined}
                onPointerMove={() => !o.disabled && setActive(i)}
                onClick={() => pick(o)}
                className={cn(
                  "flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-[15px]",
                  i === active && "bg-primary-soft",
                  isSel && "font-semibold text-primary-strong",
                  o.disabled && "cursor-not-allowed opacity-45",
                  o.value === "" && !isSel && "text-mute",
                )}
              >
                <span className="min-w-0 flex-1">{o.label}</span>
                {isSel && <Check className="h-4 w-4 flex-none" />}
              </li>
            );
          })}
        </ul>
      </Popover>
    </div>
  );
}

// ---------- Dates et mois ----------

const pad = (n: number) => String(n).padStart(2, "0");
const isoDay = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const todayIso = () => {
  const n = new Date();
  return isoDay(n.getFullYear(), n.getMonth(), n.getDate());
};
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type InputProps = Omit<ComponentProps<"input">, "type">;

function HiddenInput({ inputRef, name, value, required, disabled, form, focusTo }: { inputRef: RefObject<HTMLInputElement | null>; name?: string; value: string; required?: boolean; disabled?: boolean; form?: string; focusTo: RefObject<HTMLButtonElement | null> }) {
  return (
    <input
      ref={inputRef}
      name={name}
      form={form}
      value={value}
      required={required}
      disabled={disabled}
      onChange={() => {}}
      onFocus={() => focusTo.current?.focus()}
      tabIndex={-1}
      aria-hidden="true"
      className={hiddenClass}
    />
  );
}

const navBtn = "grid h-9 w-9 place-items-center rounded-lg text-ink hover:bg-primary-soft disabled:pointer-events-none disabled:opacity-30";

export function DateField({ id, name, value, defaultValue, onChange, required, disabled, min, max, className, form, "aria-label": ariaLabel }: InputProps) {
  const t = useContext(Texts);
  const { current, commit, ref } = useFieldValue<HTMLInputElement>(value, defaultValue, "", onChange);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const lo = typeof min === "string" && min ? min : null;
  const hi = typeof max === "string" && max ? max : null;
  const base = current || (hi && todayIso() > hi ? hi : lo && todayIso() < lo ? lo : todayIso());
  const [view, setView] = useState(() => ({ y: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) - 1 }));
  const close = useCallback(() => setOpen(false), []);

  const show = () => {
    if (disabled) return;
    setView({ y: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) - 1 });
    setOpen(true);
  };
  const allowed = (iso: string) => (!lo || iso >= lo) && (!hi || iso <= hi);
  const pick = (iso: string) => {
    if (!allowed(iso)) return;
    commit(iso);
    setOpen(false);
    button.current?.focus();
  };

  const label = current ? new Intl.DateTimeFormat(t.locale, { day: "numeric", month: "long", year: "numeric" }).format(new Date(`${current}T12:00:00`)) : "";
  const monday = !t.locale.startsWith("en");
  const first = new Date(view.y, view.m, 1);
  const lead = (first.getDay() - (monday ? 1 : 0) + 7) % 7;
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(t.locale, { weekday: "narrow" }).format(new Date(2024, 0, (monday ? 1 : 7) + i)),
  );
  const title = capital(new Intl.DateTimeFormat(t.locale, { month: "long", year: "numeric" }).format(first));
  const shift = (k: number) => setView((v) => ({ y: v.m + k < 0 ? v.y - 1 : v.m + k > 11 ? v.y + 1 : v.y, m: (v.m + k + 12) % 12 }));
  const prevOk = !lo || isoDay(view.y, view.m, 1) > lo;
  const nextOk = !hi || isoDay(view.y, view.m, days) < hi;
  const today = todayIso();

  return (
    <div className={cn("relative w-full", className)}>
      <button ref={button} id={id} type="button" aria-label={ariaLabel} aria-haspopup="dialog" aria-expanded={open} disabled={disabled} className={triggerClass} onClick={() => (open ? close() : show())}>
        <CalendarDays className="h-4 w-4 flex-none text-mute" />
        <span className={cn("min-w-0 flex-1 truncate", !current && "text-mute")}>{label || t.chooseDate}</span>
      </button>
      <HiddenInput inputRef={ref} name={name} value={current} required={required} disabled={disabled} form={form} focusTo={button} />
      <Popover anchor={button} open={open} onClose={close} minWidth={296} height={360} label={t.chooseDate}>
        <div className="p-3">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" className={navBtn} onClick={() => shift(-1)} disabled={!prevOk} aria-label={t.previous}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-bold">{title}</span>
            <button type="button" className={navBtn} onClick={() => shift(1)} disabled={!nextOk} aria-label={t.next}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {weekdays.map((w, i) => (
              <span key={i} className="py-1 text-xs font-semibold uppercase text-mute">
                {w}
              </span>
            ))}
            {Array.from({ length: lead }, (_, i) => (
              <span key={`l${i}`} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const iso = isoDay(view.y, view.m, i + 1);
              const ok = allowed(iso);
              const sel = iso === current;
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={!ok}
                  autoFocus={sel}
                  onClick={() => pick(iso)}
                  aria-pressed={sel}
                  aria-label={new Intl.DateTimeFormat(t.locale, { dateStyle: "full" }).format(new Date(`${iso}T12:00:00`))}
                  className={cn(
                    "tabular grid h-9 place-items-center rounded-lg text-sm",
                    sel ? "bg-primary font-bold text-on-primary" : "hover:bg-primary-soft",
                    !sel && iso === today && "font-bold text-primary ring-1 ring-primary/40",
                    !ok && "pointer-events-none opacity-30",
                  )}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
            {!required && current ? (
              <button type="button" className="min-h-9 rounded-lg px-2 text-sm font-semibold text-mute hover:bg-primary-soft hover:text-ink" onClick={() => pick("")}>
                {t.clear}
              </button>
            ) : (
              <span />
            )}
            <button type="button" disabled={!allowed(today)} className="min-h-9 rounded-lg px-2 text-sm font-semibold text-primary hover:bg-primary-soft disabled:opacity-40" onClick={() => pick(today)}>
              {t.today}
            </button>
          </div>
        </div>
      </Popover>
    </div>
  );
}

export function MonthField({ id, name, value, defaultValue, onChange, required, disabled, min, max, className, form, "aria-label": ariaLabel }: InputProps) {
  const t = useContext(Texts);
  const { current, commit, ref } = useFieldValue<HTMLInputElement>(value, defaultValue, "", onChange);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const lo = typeof min === "string" && min ? min : null;
  const hi = typeof max === "string" && max ? max : null;
  const now = todayIso().slice(0, 7);
  const base = current || (hi && now > hi ? hi : lo && now < lo ? lo : now);
  const [year, setYear] = useState(() => Number(base.slice(0, 4)));
  const close = useCallback(() => setOpen(false), []);
  const allowed = (m: string) => (!lo || m >= lo) && (!hi || m <= hi);
  const show = () => {
    if (disabled) return;
    setYear(Number(base.slice(0, 4)));
    setOpen(true);
  };
  const pick = (m: string) => {
    if (m && !allowed(m)) return;
    commit(m);
    setOpen(false);
    button.current?.focus();
  };
  const label = current ? capital(new Intl.DateTimeFormat(t.locale, { month: "long", year: "numeric" }).format(new Date(Number(current.slice(0, 4)), Number(current.slice(5, 7)) - 1, 1))) : "";

  return (
    <div className={cn("relative w-full", className)}>
      <button ref={button} id={id} type="button" aria-label={ariaLabel} aria-haspopup="dialog" aria-expanded={open} disabled={disabled} className={triggerClass} onClick={() => (open ? close() : show())}>
        <Calendar className="h-4 w-4 flex-none text-mute" />
        <span className={cn("min-w-0 flex-1 truncate", !current && "text-mute")}>{label || t.chooseMonth}</span>
      </button>
      <HiddenInput inputRef={ref} name={name} value={current} required={required} disabled={disabled} form={form} focusTo={button} />
      <Popover anchor={button} open={open} onClose={close} minWidth={280} height={250} label={t.chooseMonth}>
        <div className="p-3">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" className={navBtn} onClick={() => setYear((y) => y - 1)} disabled={!!lo && `${year}-01` <= lo} aria-label={t.previous}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="tabular font-bold">{year}</span>
            <button type="button" className={navBtn} onClick={() => setYear((y) => y + 1)} disabled={!!hi && `${year}-12` >= hi} aria-label={t.next}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {Array.from({ length: 12 }, (_, i) => {
              const m = `${year}-${pad(i + 1)}`;
              const ok = allowed(m);
              const sel = m === current;
              return (
                <button
                  key={m}
                  type="button"
                  disabled={!ok}
                  autoFocus={sel}
                  onClick={() => pick(m)}
                  aria-pressed={sel}
                  className={cn(
                    "min-h-10 rounded-lg text-sm font-medium",
                    sel ? "bg-primary font-bold text-on-primary" : "hover:bg-primary-soft",
                    !sel && m === now && "font-bold text-primary ring-1 ring-primary/40",
                    !ok && "pointer-events-none opacity-30",
                  )}
                >
                  {capital(new Intl.DateTimeFormat(t.locale, { month: "short" }).format(new Date(year, i, 1)).replace(".", ""))}
                </button>
              );
            })}
          </div>
          {!required && current && (
            <div className="mt-2 border-t border-line pt-2">
              <button type="button" className="min-h-9 rounded-lg px-2 text-sm font-semibold text-mute hover:bg-primary-soft hover:text-ink" onClick={() => pick("")}>
                {t.clear}
              </button>
            </div>
          )}
        </div>
      </Popover>
    </div>
  );
}
