import clsx, { type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...v: ClassValue[]) => twMerge(clsx(v));

export const inputClass =
  "min-h-11 w-full rounded-xl border border-line bg-card px-3 text-[16px] text-ink placeholder:text-mute/70 focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/20";
