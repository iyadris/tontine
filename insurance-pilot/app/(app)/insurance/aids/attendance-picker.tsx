"use client";

import { useState } from "react";
import type { Dict } from "@/i18n";
import { fmt, money } from "@/i18n/format";
import { Badge } from "@/ui";

/** R92, R93 : on coche les absents ; la diaspora est cochée d'avance, à décocher si le membre était là. */
export function AttendancePicker({ d, penalty, rows }: { d: Dict; penalty: number; rows: { memberId: string; name: string; diaspora: boolean; absent: boolean }[] }) {
  const [absent, setAbsent] = useState(() => new Set(rows.filter((r) => r.absent).map((r) => r.memberId)));
  const toggle = (id: string) =>
    setAbsent((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return (
    <fieldset className="mb-2 flex flex-col gap-2">
      <legend className="mb-2 text-sm font-bold">{d.attendance.pick}</legend>
      <ul className="max-h-[45vh] divide-y divide-line overflow-y-auto rounded-xl border border-line">
        {rows.map((r) => (
          <li key={r.memberId}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-primary-soft/40">
              <input type="checkbox" name="absentId" value={r.memberId} checked={absent.has(r.memberId)} onChange={() => toggle(r.memberId)} className="h-4 w-4 flex-none accent-[var(--p)]" />
              <span className="flex-1 font-semibold">{r.name}</span>
              {r.diaspora && <Badge>{d.members.diaspora}</Badge>}
              <span className={absent.has(r.memberId) ? "font-semibold text-warn" : "text-mute"}>{absent.has(r.memberId) ? d.attendance.absent : d.attendance.present}</span>
            </label>
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="tabular rounded-lg bg-primary-soft px-3 py-2 text-sm text-primary-strong">
        {absent.size === 0 ? d.attendance.nobody : fmt(d.attendance.total, { n: absent.size, p: money(d, penalty), t: money(d, absent.size * penalty) })}
      </p>
    </fieldset>
  );
}
