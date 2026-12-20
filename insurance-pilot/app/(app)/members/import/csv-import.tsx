"use client";

import { FileSpreadsheet, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { MEMBER_ROLES, type MemberRole } from "@/insurance/domain/model";
import type { Dict } from "@/i18n";
import { fmt, money } from "@/i18n/format";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Field, Input, Textarea, td, th } from "@/ui";
import { importMembers } from "../../../actions";

interface Row {
  name: string;
  phone: string | null;
  role: MemberRole;
  openingInsurance: number;
}

const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");

/** Poste lu par son code (TREASURER) ou son libellé (Trésorier, tresorier…). Vide = membre. */
function readRole(d: Dict, value: string): MemberRole | null {
  if (!value) return "MEMBER";
  const v = norm(value);
  return MEMBER_ROLES.find((r) => norm(r) === v || norm(d.roles[r]) === v) ?? null;
}

/** Lit « nom ; téléphone ; montant ; poste » (séparateur ; , ou tabulation). La première ligne est ignorée si c'est un en-tête. */
function parse(d: Dict, text: string): { rows: Row[]; skipped: number[]; badRoles: { n: number; r: string }[] } {
  const rows: Row[] = [];
  const skipped: number[] = [];
  const badRoles: { n: number; r: string }[] = [];
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .forEach((line, i) => {
      if (!line) return;
      const cells = line.split(/[;\t]|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.replace(/^"|"$/g, "").trim());
      const [name = "", phone = "", amount = "0", roleText = ""] = cells;
      const value = Number(amount.replace(/[\s\u00a0\u202f]/g, "") || "0");
      if (i === 0 && Number.isNaN(value)) return; // en-tête
      if (!name) return;
      if (!Number.isInteger(value) || value < 0) return void skipped.push(i + 1);
      const role = readRole(d, roleText);
      if (!role) return void badRoles.push({ n: i + 1, r: roleText });
      rows.push({ name, phone: phone || null, role, openingInsurance: value });
    });
  return { rows, skipped, badRoles };
}

export function CsvImport({ d, month }: { d: Dict; month: string }) {
  const [text, setText] = useState("");
  const { rows, skipped, badRoles } = useMemo(() => parse(d, text), [d, text]);

  return (
    <ActionForm action={importMembers} className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <Field label={d.import.month} hint={d.import.monthHint}>
          <Input id="month" name="month" type="month" defaultValue={month} max={month} required />
        </Field>
        <Field label={d.import.file}>
          <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-primary/40 bg-primary-soft/50 p-4 text-center text-sm font-medium text-primary-strong hover:bg-primary-soft">
            <FileSpreadsheet className="h-6 w-6" />
            .csv
            <input
              id="file"
              type="file"
              accept=".csv,text/csv,text/plain"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setText(await f.text());
              }}
            />
          </label>
        </Field>
        <Field label={d.import.paste} hint={`${d.import.example} : Amina Ndiaye ; 699000001 ; 25000 ; ${d.roles.TREASURER}`}>
          <Textarea id="paste" value={text} onChange={(e) => setText(e.target.value)} placeholder={`Amina Ndiaye;699000001;25000;${d.roles.TREASURER}\nPaul Tchoua;;10000`} />
        </Field>
        <input type="hidden" name="rows" value={JSON.stringify(rows)} />
        <SubmitButton>
          <Upload className="h-4 w-4" />
          {fmt(d.import.submit, { n: rows.length })}
        </SubmitButton>
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-bold">{d.import.preview}</h2>
          <span className="text-sm text-mute">{fmt(d.import.rows, { n: rows.length })}</span>
        </div>
        {badRoles.map(({ n, r }) => (
          <p key={`r${n}`} className="mb-2 text-sm text-warn">
            {fmt(d.import.invalidRole, { n, r })}
          </p>
        ))}
        {skipped.map((n) => (
          <p key={n} className="mb-2 text-sm text-warn">
            {fmt(d.import.invalidRow, { n })}
          </p>
        ))}
        <div className="overflow-x-auto rounded-2xl border border-line bg-card">
          <table className="w-full text-[15px]">
            <thead>
              <tr>
                <th className={th}>{d.common.name}</th>
                <th className={th}>{d.common.phone}</th>
                <th className={th}>{d.members.role}</th>
                <th className={`${th} text-right`}>{d.members.opening}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td className={`${td} text-center text-mute`} colSpan={4}>
                    —
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => (
                  <tr key={i}>
                    <td className={`${td} font-semibold`}>{r.name}</td>
                    <td className={`${td} text-mute`}>{r.phone ?? "—"}</td>
                    <td className={td}>{d.roles[r.role]}</td>
                    <td className={`${td} tabular text-right`}>{money(d, r.openingInsurance)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </ActionForm>
  );
}
