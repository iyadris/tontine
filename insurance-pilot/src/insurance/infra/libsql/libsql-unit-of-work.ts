import type { Client, InStatement, ResultSet } from "@libsql/client";
import type { MovementFilter, Repositories, UnitOfWork } from "../../application/spi";
import { RowConverter } from "../converter/row-converter";
import { FUND_MOVEMENT_INDEX, fundMovementTable, INSURANCE_MOVEMENT_INDEX, insuranceMovementTable, SCHEMA } from "./schema";

/** Client ou transaction : les deux exécutent du SQL. */
interface Executor {
  execute(stmt: InStatement): Promise<ResultSet>;
}

function movementFilter(filter?: MovementFilter) {
  const where: string[] = [];
  const args: string[] = [];
  if (filter?.memberId) (where.push("member_id = ?"), args.push(filter.memberId));
  if (filter?.month) (where.push("month = ?"), args.push(filter.month));
  return { where: where.length ? `WHERE ${where.join(" AND ")}` : "", args };
}

function repositories(db: Executor): Repositories {
  const all = async <T>(sql: string, map: (r: ResultSet["rows"][number]) => T, args: (string | number | null)[] = []) =>
    (await db.execute({ sql, args })).rows.map(map);
  const one = async <T>(sql: string, map: (r: ResultSet["rows"][number]) => T, args: (string | number | null)[]) =>
    (await all(sql, map, args))[0] ?? null;

  return {
    settings: {
      get: () => one("SELECT * FROM association_settings WHERE id = 1", RowConverter.settings, []),
      save: async (v) => {
        await db.execute({
          sql: "INSERT INTO association_settings (id, name, short_amounts) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, short_amounts = excluded.short_amounts",
          args: [v.name, v.shortAmounts ? 1 : 0],
        });
      },
    },
    waivers: {
      list: () => all("SELECT * FROM opening_waiver ORDER BY at", RowConverter.waiver),
      add: async (w) => {
        await db.execute({
          sql: "INSERT INTO opening_waiver (id, member_id, authorized_by_id, reason, required, opened, at) VALUES (?, ?, ?, ?, ?, ?, ?)",
          args: [w.id, w.memberId, w.authorizedById, w.reason, w.required, w.opened, w.at],
        });
      },
    },
    members: {
      list: () => all("SELECT * FROM member", RowConverter.member),
      get: (id) => one("SELECT * FROM member WHERE id = ?", RowConverter.member, [id]),
      save: async (m) => {
        await db.execute({
          sql: `INSERT INTO member (id, name, first_name, last_name, email, phone, status, diaspora, joined_month, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET name = excluded.name, first_name = excluded.first_name, last_name = excluded.last_name,
                  email = excluded.email, phone = excluded.phone, status = excluded.status, diaspora = excluded.diaspora`,
          args: [m.id, m.name, m.firstName, m.lastName, m.email, m.phone, m.status, m.diaspora ? 1 : 0, m.joinedMonth, m.createdAt],
        });
      },
      purge: async (id) => {
        // Les tables qui renvoient au membre d'abord, le membre en dernier (clés étrangères).
        for (const table of ["insurance_movement", "fund_movement", "correction", "withdrawal", "aid_request", "position_assignment", "opening_waiver"])
          await db.execute({ sql: `DELETE FROM ${table} WHERE member_id = ?`, args: [id] });
        await db.execute({ sql: "DELETE FROM member WHERE id = ?", args: [id] });
      },
    },
    positions: {
      list: () => all("SELECT * FROM position", RowConverter.position),
      get: (id) => one("SELECT * FROM position WHERE id = ?", RowConverter.position, [id]),
      findByLabel: (label) => one("SELECT * FROM position WHERE lower(label) = lower(?)", RowConverter.position, [label]),
      save: async (p) => {
        await db.execute({
          sql: `INSERT INTO position (id, label, can_validate, created_at) VALUES (?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET label = excluded.label, can_validate = excluded.can_validate`,
          args: [p.id, p.label, p.canValidate ? 1 : 0, p.createdAt],
        });
      },
    },
    assignments: {
      list: () => all("SELECT * FROM position_assignment", RowConverter.assignment),
      get: (id) => one("SELECT * FROM position_assignment WHERE id = ?", RowConverter.assignment, [id]),
      save: async (a) => {
        await db.execute({
          sql: `INSERT INTO position_assignment (id, position_id, member_id, start_date, end_date, created_at) VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET end_date = excluded.end_date`,
          args: [a.id, a.positionId, a.memberId, a.startDate, a.endDate, a.createdAt],
        });
      },
    },
    ceilings: {
      list: () => all("SELECT * FROM ceiling_version", RowConverter.ceiling),
      save: async (v) => {
        await db.execute({
          sql: `INSERT INTO ceiling_version (id, effective_month, amount, transport, penalty, created_at) VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(effective_month) DO UPDATE SET amount = excluded.amount, transport = excluded.transport, penalty = excluded.penalty, created_at = excluded.created_at`,
          args: [v.id, v.effectiveMonth, v.amount, v.transport, v.penalty, v.createdAt],
        });
      },
    },
    events: {
      list: () => all("SELECT * FROM insurable_event", RowConverter.event),
      get: (id) => one("SELECT * FROM insurable_event WHERE id = ?", RowConverter.event, [id]),
      findByLabel: (label) => one("SELECT * FROM insurable_event WHERE lower(label) = lower(?)", RowConverter.event, [label]),
      save: async (e) => {
        await db.execute({
          sql: `INSERT INTO insurable_event (id, label, amount, delay_months, active_from, status, fixed_share, transport, penalty, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET label = excluded.label, amount = excluded.amount, delay_months = excluded.delay_months,
                  active_from = excluded.active_from, status = excluded.status, fixed_share = excluded.fixed_share, transport = excluded.transport, penalty = excluded.penalty`,
          args: [e.id, e.label, e.amount, e.delayMonths, e.activeFrom, e.status, e.fixedShare, e.transport, e.penalty, e.createdAt],
        });
      },
    },
    eventTerms: {
      list: () => all("SELECT * FROM event_terms", RowConverter.eventTerms),
      save: async (v) => {
        await db.execute({
          sql: `INSERT INTO event_terms (id, event_id, effective_month, amount, delay_months, fixed_share, transport, penalty, change_request_id, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(event_id, effective_month) DO UPDATE SET amount = excluded.amount, delay_months = excluded.delay_months,
                  fixed_share = excluded.fixed_share, transport = excluded.transport, penalty = excluded.penalty, change_request_id = excluded.change_request_id, created_at = excluded.created_at`,
          args: [v.id, v.eventId, v.effectiveMonth, v.amount, v.delayMonths, v.fixedShare, v.transport, v.penalty, v.changeRequestId, v.createdAt],
        });
      },
    },
    changeRequests: {
      list: () => all("SELECT * FROM event_change_request", RowConverter.changeRequest),
      get: (id) => one("SELECT * FROM event_change_request WHERE id = ?", RowConverter.changeRequest, [id]),
      save: async (q) => {
        await db.execute({
          sql: `INSERT INTO event_change_request (id, event_id, effective_month, amount, delay_months, fixed_share, transport, penalty, reason, status, created_at,
                  validator_id, applied_at, rejected_by_id, rejection_reason, rejected_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET status = excluded.status, validator_id = excluded.validator_id, applied_at = excluded.applied_at,
                  rejected_by_id = excluded.rejected_by_id, rejection_reason = excluded.rejection_reason, rejected_at = excluded.rejected_at`,
          args: [
            q.id, q.eventId, q.effectiveMonth, q.amount, q.delayMonths, q.fixedShare, q.transport, q.penalty, q.reason, q.status, q.createdAt,
            q.validatorId, q.appliedAt, q.rejectedById, q.rejectionReason, q.rejectedAt,
          ],
        });
      },
    },
    withdrawals: {
      list: () => all("SELECT * FROM withdrawal", RowConverter.withdrawal),
      get: (id) => one("SELECT * FROM withdrawal WHERE id = ?", RowConverter.withdrawal, [id]),
      save: async (w) => {
        await db.execute({
          sql: `INSERT INTO withdrawal (id, member_id, amount, note, status, created_at, validator_id, validated_at, rejected_by_id,
                  rejection_reason, rejected_at, paid_at, paid_month)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET status = excluded.status, validator_id = excluded.validator_id, validated_at = excluded.validated_at,
                  rejected_by_id = excluded.rejected_by_id, rejection_reason = excluded.rejection_reason, rejected_at = excluded.rejected_at,
                  paid_at = excluded.paid_at, paid_month = excluded.paid_month`,
          args: [
            w.id, w.memberId, w.amount, w.note, w.status, w.createdAt, w.validatorId, w.validatedAt, w.rejectedById,
            w.rejectionReason, w.rejectedAt, w.paidAt, w.paidMonth,
          ],
        });
      },
    },
    corrections: {
      list: (f) =>
        f?.month
          ? all("SELECT * FROM correction WHERE month = ? ORDER BY at", RowConverter.correction, [f.month])
          : all("SELECT * FROM correction ORDER BY at", RowConverter.correction),
    },
    periods: {
      list: () => all("SELECT * FROM entry_period ORDER BY at", RowConverter.period),
      add: async (e) => {
        await db.execute({
          sql: "INSERT INTO entry_period (id, month, action, by_id, reason, at) VALUES (?, ?, ?, ?, ?, ?)",
          args: [e.id, e.month, e.action, e.byId, e.reason, e.at],
        });
      },
    },
    aids: {
      list: () => all("SELECT * FROM aid_request", RowConverter.aid),
      get: (id) => one("SELECT * FROM aid_request WHERE id = ?", RowConverter.aid, [id]),
      save: async (a) => {
        const p = a.payout;
        await db.execute({
          sql: `INSERT INTO aid_request (id, origin, event_id, member_id, event_date, delay_months, transport, penalty, status, balance_at_submission, validator_id, validated_at,
                  rejected_by_id, rejection_reason, rejected_at, payout_share, payout_active_members, payout_paid_amount,
                  payout_paid_month, payout_end_month, payout_paid_at, payout_fixed_share,
                  payout_transport, payout_penalty, attendance_by_id, attendance_at, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET status = excluded.status, validator_id = excluded.validator_id,
                  validated_at = excluded.validated_at, rejected_by_id = excluded.rejected_by_id,
                  rejection_reason = excluded.rejection_reason, rejected_at = excluded.rejected_at,
                  payout_share = excluded.payout_share, payout_active_members = excluded.payout_active_members,
                  payout_paid_amount = excluded.payout_paid_amount, payout_paid_month = excluded.payout_paid_month,
                  payout_end_month = excluded.payout_end_month, payout_paid_at = excluded.payout_paid_at,
                  payout_fixed_share = excluded.payout_fixed_share, payout_transport = excluded.payout_transport,
                  payout_penalty = excluded.payout_penalty, attendance_by_id = excluded.attendance_by_id, attendance_at = excluded.attendance_at`,
          args: [
            a.id, a.origin, a.eventId, a.memberId, a.eventDate, a.delayMonths, a.transport, a.penalty, a.status, a.balanceAtSubmission, a.validatorId, a.validatedAt,
            a.rejectedById, a.rejectionReason, a.rejectedAt, p?.sharePerMember ?? null, p?.activeMembers ?? null,
            p?.paidAmount ?? null, p?.paidMonth ?? null, p?.endMonth ?? null, p?.paidAt ?? null,
            p ? (p.fixedShare ? 1 : 0) : null, p?.transport ?? null, p?.penalty ?? null,
            a.attendance?.validatorId ?? null, a.attendance?.at ?? null, a.createdAt,
          ],
        });
      },
    },
    insuranceMovements: {
      list: (f) => {
        const { where, args } = movementFilter(f);
        return all(`SELECT * FROM insurance_movement ${where} ORDER BY at`, RowConverter.insuranceMovement, args);
      },
      get: (id) => one("SELECT * FROM insurance_movement WHERE id = ?", RowConverter.insuranceMovement, [id]),
      add: async (ms) => {
        for (const m of ms) {
          await db.execute({
            sql: `INSERT INTO insurance_movement (id, member_id, month, at, type, amount, aid_id, fund_movement_id, reverses_id, note)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [m.id, m.memberId, m.month, m.at, m.type, m.amount, m.aidId, m.fundMovementId, m.reversesId, m.note],
          });
        }
      },
    },
    fund: {
      get: () => one("SELECT * FROM cash_fund WHERE singleton = 1", RowConverter.fund, []),
      save: async (f) => {
        await db.execute({
          sql: `INSERT INTO cash_fund (singleton, suggested_monthly, created_at) VALUES (1, ?, ?)
                ON CONFLICT(singleton) DO UPDATE SET suggested_monthly = excluded.suggested_monthly`,
          args: [f.suggestedMonthly, f.createdAt],
        });
      },
    },
    fundMovements: {
      list: (f) => {
        const { where, args } = movementFilter(f);
        return all(`SELECT * FROM fund_movement ${where} ORDER BY at`, RowConverter.fundMovement, args);
      },
      get: (id) => one("SELECT * FROM fund_movement WHERE id = ?", RowConverter.fundMovement, [id]),
      add: async (ms) => {
        for (const m of ms) {
          await db.execute({
            sql: `INSERT INTO fund_movement (id, member_id, month, at, type, amount, reverses_id, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [m.id, m.memberId, m.month, m.at, m.type, m.amount, m.reversesId, m.note],
          });
        }
      },
    },
  };
}

const columnsOf = async (client: Client, table: string) =>
  (await client.execute(`PRAGMA table_info(${table})`)).rows.map((r) => String(r.name));

const tableSql = async (client: Client, table: string) =>
  String((await client.execute({ sql: "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?", args: [table] })).rows[0]?.sql ?? "");

/** SQLite ne modifie pas un CHECK : on reconstruit la table (copie, suppression, renommage), en une transaction. */
async function rebuild(client: Client, table: string, create: (name: string) => string, index: string, columns: string) {
  await client.batch(
    [
      create(`${table}_new`),
      `INSERT INTO ${table}_new (${columns}) SELECT ${columns} FROM ${table}`,
      `DROP TABLE ${table}`,
      `ALTER TABLE ${table}_new RENAME TO ${table}`,
      index,
    ],
    "write",
  );
}

/** R27 : anciens postes fixes → postes et affectations datées du 1er jour du mois d'entrée. */
const LEGACY_POSITIONS: [role: string, label: string, canValidate: boolean][] = [
  ["PRESIDENT", "Président", false],
  ["TREASURER", "Trésorier", true],
  ["SECRETARY_GENERAL", "Secrétaire général", false],
  ["AUDITOR", "Commissaire aux comptes", true],
  ["CENSOR", "Censeur", false],
];

async function convertLegacyRoles(client: Client) {
  if (!(await columnsOf(client, "member")).includes("role")) return;
  const holders = (await client.execute("SELECT id, role, joined_month FROM member WHERE role <> 'MEMBER'")).rows;
  if (holders.length === 0) return;
  const now = new Date().toISOString();
  const statements: InStatement[] = [];
  for (const [role, label, canValidate] of LEGACY_POSITIONS) {
    const members = holders.filter((h) => String(h.role) === role);
    if (members.length === 0) continue;
    const existing = (await client.execute({ sql: "SELECT id FROM position WHERE lower(label) = lower(?)", args: [label] })).rows[0];
    const positionId = existing ? String(existing.id) : crypto.randomUUID();
    if (!existing)
      statements.push({ sql: "INSERT INTO position (id, label, can_validate, created_at) VALUES (?, ?, ?, ?)", args: [positionId, label, canValidate ? 1 : 0, now] });
    for (const m of members)
      statements.push({
        sql: "INSERT INTO position_assignment (id, position_id, member_id, start_date, end_date, created_at) VALUES (?, ?, ?, ?, NULL, ?)",
        args: [crypto.randomUUID(), positionId, String(m.id), `${String(m.joined_month)}-01`, now],
      });
  }
  statements.push("UPDATE member SET role = 'MEMBER'");
  await client.batch(statements, "write");
}

/** R55 : prénom = premier mot du nom existant, nom = le reste. */
async function splitLegacyNames(client: Client) {
  const columns = await columnsOf(client, "member");
  const statements: InStatement[] = [];
  if (!columns.includes("first_name")) statements.push("ALTER TABLE member ADD COLUMN first_name TEXT NOT NULL DEFAULT ''");
  if (!columns.includes("last_name")) statements.push("ALTER TABLE member ADD COLUMN last_name TEXT NOT NULL DEFAULT ''");
  if (!columns.includes("email")) statements.push("ALTER TABLE member ADD COLUMN email TEXT");
  if (statements.length) await client.batch(statements, "write");
  const rows = (await client.execute("SELECT id, name FROM member WHERE first_name = '' AND last_name = ''")).rows;
  if (rows.length === 0) return;
  await client.batch(
    rows.map((row) => {
      const [first = "", ...rest] = String(row.name).trim().split(/\s+/);
      const last = rest.join(" ");
      return { sql: "UPDATE member SET first_name = ?, last_name = ?, name = ? WHERE id = ?", args: [first, last, last ? `${first} ${last}` : first, String(row.id)] };
    }),
    "write",
  );
}

/** R63 : une base qui a déjà des cotisations a pour mois ouvert le dernier mois saisi. */
async function openLegacyPeriod(client: Client) {
  if ((await client.execute("SELECT 1 FROM entry_period LIMIT 1")).rows.length > 0) return;
  const last = (
    await client.execute(
      "SELECT MAX(month) AS m FROM (SELECT month FROM insurance_movement WHERE type = 'CONTRIBUTION' UNION ALL SELECT month FROM fund_movement WHERE type = 'CONTRIBUTION')",
    )
  ).rows[0]?.m;
  if (last === null || last === undefined) return;
  await client.execute({
    sql: "INSERT INTO entry_period (id, month, action, by_id, reason, at) VALUES (?, ?, 'OPEN', NULL, NULL, ?)",
    args: [crypto.randomUUID(), String(last), new Date().toISOString()],
  });
}

/** R90 à R93, R101 : colonnes ajoutées aux tables existantes. */
const ADDED_COLUMNS: Record<string, [name: string, type: string][]> = {
  association_settings: [["short_amounts", "INTEGER NOT NULL DEFAULT 0"]],
  member: [["diaspora", "INTEGER NOT NULL DEFAULT 0"]],
  ceiling_version: [["transport", "INTEGER NOT NULL DEFAULT 0"], ["penalty", "INTEGER NOT NULL DEFAULT 0"]],
  insurable_event: [["transport", "INTEGER"], ["penalty", "INTEGER"]],
  event_terms: [["transport", "INTEGER"], ["penalty", "INTEGER"]],
  event_change_request: [["transport", "INTEGER"], ["penalty", "INTEGER"]],
  aid_request: [
    ["transport", "INTEGER"],
    ["penalty", "INTEGER"],
    ["payout_transport", "INTEGER"],
    ["payout_penalty", "INTEGER"],
    ["attendance_by_id", "TEXT REFERENCES member(id)"],
    ["attendance_at", "TEXT"],
  ],
};

async function addColumns(client: Client) {
  const tables = Object.entries(ADDED_COLUMNS);
  const existing = await Promise.all(tables.map(([table]) => columnsOf(client, table)));
  const statements = tables.flatMap(([table, columns], i) =>
    columns.filter(([name]) => !existing[i]!.includes(name)).map(([name, type]) => `ALTER TABLE ${table} ADD COLUMN ${name} ${type}`),
  );
  if (statements.length) await client.batch(statements, "write");
}

export async function migrate(client: Client): Promise<void> {
  // Colonnes ajoutées au membre avant le schéma (il pourrait un jour s'en servir dans un index).
  if ((await tableSql(client, "member")) !== "") await splitLegacyNames(client);
  await client.batch(SCHEMA, "write");
  await addColumns(client);
  // Demandes créées avant le délai par demande : on reprend le délai de leur événement.
  const aidColumns = await columnsOf(client, "aid_request");
  if (!aidColumns.includes("delay_months")) await client.execute("ALTER TABLE aid_request ADD COLUMN delay_months INTEGER");
  if (!aidColumns.includes("origin")) await client.execute("ALTER TABLE aid_request ADD COLUMN origin TEXT NOT NULL DEFAULT 'REQUEST'");
  await client.execute(
    "UPDATE aid_request SET delay_months = (SELECT delay_months FROM insurable_event e WHERE e.id = aid_request.event_id) WHERE delay_months IS NULL",
  );
  // Nouveaux types de mouvement (retrait R33, ouverture du fonds R39) et correctifs en ligne négative (R62).
  const movementSql = await tableSql(client, "insurance_movement");
  if (!movementSql.includes("PENALTY"))
    await rebuild(
      client,
      "insurance_movement",
      insuranceMovementTable,
      INSURANCE_MOVEMENT_INDEX,
      `id, member_id, month, at, type, amount, aid_id, fund_movement_id, note${movementSql.includes("reverses_id") ? ", reverses_id" : ""}`,
    );
  if (!(await tableSql(client, "fund_movement")).includes("reverses_id"))
    await rebuild(client, "fund_movement", fundMovementTable, FUND_MOVEMENT_INDEX, "id, member_id, month, at, type, amount, note");
  await convertLegacyRoles(client);
  await openLegacyPeriod(client);
}

/** Adapter SPI libsql : SQL explicite, écritures en transaction. */
export class LibsqlUnitOfWork implements UnitOfWork {
  constructor(private readonly client: Client) {}

  read<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    return work(repositories(this.client));
  }

  async write<T>(work: (repos: Repositories) => Promise<T>): Promise<T> {
    const tx = await this.client.transaction("write");
    try {
      const result = await work(repositories(tx));
      await tx.commit();
      return result;
    } catch (error) {
      await tx.rollback();
      throw error;
    } finally {
      tx.close();
    }
  }
}
