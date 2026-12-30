"use client";

import { FileSpreadsheet, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import type { HistoryRow, ImportRow } from "@/insurance/application/api";
import type { Dict } from "@/i18n";
import { fmt, money } from "@/i18n/format";
import { ActionForm, SubmitButton } from "@/ui/client";
import { Field, Input, Textarea, td, th } from "@/ui";
import { importHistory, importMembers } from "@app/actions";

const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const amountOf = (v: string) => Number((v || "0").replace(/[\s\u00a0\u202f]/g, ""));

/** Lignes CSV (séparateur ; , ou tabulation), cellules nettoyées. La 1re ligne est ignorée si `isHeader` la reconnaît. */
function rowsOf(text: string, isHeader: (cells: string[]) => boolean): { n: number; cells: string[] }[] {
  return text
    .split(/\r?\n/)
    .map((line, i) => ({ n: i + 1, cells: line.trim() ? line.split(/[;\t]|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.replace(/^"|"$/g, "").trim()) : [] }))
    .filter((r, i) => r.cells.length > 0 && r.cells[0] && !(i === 0 && isHeader(r.cells)));
}

function CsvSource({ d, text, setText, hint, placeholder }: { d: Dict; text: string; setText: (v: string) => void; hint: string; placeholder: string }) {
  return (
    <>
      <Field label={d.import.file}>
        <label className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-primary/40 bg-primary-soft/50 p-4 text-center text-sm font-medium text-primary-strong hover:bg-primary-soft">
          <FileSpreadsheet className="h-6 w-6" />
          .csv
          <input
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
      <Field label={d.import.paste} hint={hint}>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} />
      </Field>
    </>
  );
}

function Problems({ items }: { items: string[] }) {
  return (
    <>
      {items.map((p, i) => (
        <p key={i} className="mb-2 w-fit max-w-full rounded-lg bg-tip px-2.5 py-1.5 text-[13px] text-ink/80">
          {p}
        </p>
      ))}
    </>
  );
}

/** R39, R51 : prénom ; nom ; téléphone ; email ; solde assurance ; solde fonds ; poste ; date de prise de poste. */
export function MembersImport({ d, month, posts }: { d: Dict; month: string; posts: { id: string; label: string }[] }) {
  const [text, setText] = useState("");
  const { rows, problems } = useMemo(() => {
    const rows: (ImportRow & { postLabel: string | null })[] = [];
    const problems: string[] = [];
    for (const { n, cells } of rowsOf(text, (c) => Number.isNaN(amountOf(c[4] ?? "")))) {
      const [firstName = "", lastName = "", phone = "", email = "", ins = "", fund = "", postText = "", since = ""] = cells;
      const openingInsurance = amountOf(ins);
      const openingFund = amountOf(fund);
      if (![openingInsurance, openingFund].every((v) => Number.isInteger(v) && v >= 0)) {
        problems.push(fmt(d.import.invalidRow, { n }));
        continue;
      }
      let position: ImportRow["position"] = null;
      if (postText) {
        const post = posts.find((p) => norm(p.label) === norm(postText));
        if (!post) {
          problems.push(fmt(d.import.invalidRole, { n, r: postText }));
          continue;
        }
        const startDate = since || `${month}-01`;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
          problems.push(fmt(d.import.invalidDate, { n }));
          continue;
        }
        position = { positionId: post.id, startDate };
      }
      rows.push({ firstName, lastName, phone: phone || null, email: email || null, openingInsurance, openingFund, position, postLabel: position ? postText : null });
    }
    return { rows, problems };
  }, [d, text, posts, month]);
  const example = posts[0]?.label ?? "";

  return (
    <ActionForm action={importMembers} className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <Field label={d.import.month} hint={d.import.monthHint}>
          <Input id="month" name="month" type="month" defaultValue={month} max={month} required />
        </Field>
        <CsvSource
          d={d}
          text={text}
          setText={setText}
          hint={d.import.membersHint}
          placeholder={`Amina;Ndiaye;699000001;amina@mail.com;25000;4000;${example};2025-06-01\nPaul;Tchoua;;;10000;2000`}
        />
        <input type="hidden" name="rows" value={JSON.stringify(rows.map(({ postLabel: _, ...r }) => r))} />
        <SubmitButton>
          <Upload className="h-4 w-4" />
          {fmt(d.import.submit, { n: rows.length })}
        </SubmitButton>
      </div>
      <div className="min-w-0">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-bold">{d.import.preview}</h2>
          <span className="text-sm text-mute">{fmt(d.import.rows, { n: rows.length })}</span>
        </div>
        <Problems items={problems} />
        <div className="overflow-x-auto rounded-2xl border border-line bg-card">
          <table className="w-full text-[15px]">
            <thead>
              <tr>
                <th className={th}>{d.common.name}</th>
                <th className={th}>{d.common.phone}</th>
                <th className={`${th} text-right`}>{d.members.balance}</th>
                <th className={`${th} text-right`}>{d.members.fundBalance}</th>
                <th className={th}>{d.member.positions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td className={`${td} text-center text-mute`} colSpan={5}>
                    —
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => (
                  <tr key={i}>
                    <td className={`${td} font-semibold`}>
                      {r.lastName} {r.firstName}
                      {r.email && <div className="text-xs font-normal text-mute">{r.email}</div>}
                    </td>
                    <td className={`${td} text-mute`}>{r.phone ?? "—"}</td>
                    <td className={`${td} tabular text-right`}>{money(d, r.openingInsurance)}</td>
                    <td className={`${td} tabular text-right`}>{money(d, r.openingFund ?? 0)}</td>
                    <td className={td}>
                      {r.postLabel ? (
                        <>
                          {r.postLabel}
                          <span className="block text-xs text-mute">
                            {d.import.since} {r.position!.startDate}
                          </span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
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

/** R40 : nom ; mois ; assurance ; fonds. */
export function HistoryImport({ d, members }: { d: Dict; members: { id: string; name: string; firstName: string; lastName: string }[] }) {
  const [text, setText] = useState("");
  const { rows, problems } = useMemo(() => {
    const rows: (HistoryRow & { name: string })[] = [];
    const problems: string[] = [];
    const byName = new Map(members.flatMap((m) => [[norm(m.name), m], [norm(`${m.firstName} ${m.lastName}`), m]] as const));
    for (const { n, cells } of rowsOf(text, (c) => !/^\d{4}-\d{2}$/.test(c[1] ?? ""))) {
      const [name = "", month = "", ins = "", fund = ""] = cells;
      const member = byName.get(norm(name));
      if (!member) {
        problems.push(fmt(d.import.unknownMember, { n, r: name }));
        continue;
      }
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
        problems.push(fmt(d.import.invalidMonth, { n }));
        continue;
      }
      const insurance = amountOf(ins);
      const fundAmount = amountOf(fund);
      if (![insurance, fundAmount].every((v) => Number.isInteger(v) && v >= 0)) {
        problems.push(fmt(d.import.invalidRow, { n }));
        continue;
      }
      rows.push({ memberId: member.id, name: member.name, month, insurance, fund: fundAmount });
    }
    return { rows, problems };
  }, [d, text, members]);

  return (
    <ActionForm action={importHistory} className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <CsvSource d={d} text={text} setText={setText} hint={d.import.historyHint} placeholder={`${members[0]?.name ?? "Ndiaye Amina"};2025-10;5000;2000\n${members[0]?.name ?? "Ndiaye Amina"};2025-11;5000;2000`} />
        <input type="hidden" name="rows" value={JSON.stringify(rows.map(({ name: _, ...r }) => r))} />
        <SubmitButton>
          <Upload className="h-4 w-4" />
          {fmt(d.import.historySubmit, { n: rows.length })}
        </SubmitButton>
      </div>
      <div className="min-w-0">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-bold">{d.import.preview}</h2>
          <span className="text-sm text-mute">{fmt(d.import.historyRows, { n: rows.length })}</span>
        </div>
        <Problems items={problems} />
        <div className="overflow-x-auto rounded-2xl border border-line bg-card">
          <table className="w-full text-[15px]">
            <thead>
              <tr>
                <th className={th}>{d.common.member}</th>
                <th className={th}>{d.common.month}</th>
                <th className={`${th} text-right`}>{d.entries.insurance}</th>
                <th className={`${th} text-right`}>{d.entries.fund}</th>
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
                    <td className={`${td} tabular`}>{r.month}</td>
                    <td className={`${td} tabular text-right`}>{money(d, r.insurance)}</td>
                    <td className={`${td} tabular text-right`}>{money(d, r.fund)}</td>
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
