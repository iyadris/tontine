import type { Client, InStatement, ResultSet } from "@libsql/client";
import type { Repositories, UnitOfWork } from "../../application/spi";
import type { Month } from "../../domain/month";
import { RowConverter } from "../converter/row-converter";
import { SCHEMA } from "./schema";

/** Client ou transaction : les deux exécutent du SQL. */
interface Executor {
  execute(stmt: InStatement): Promise<ResultSet>;
}

function movementFilter(filter?: { memberId?: string; month?: Month }) {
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
    members: {
      list: () => all("SELECT * FROM member", RowConverter.member),
      get: (id) => one("SELECT * FROM member WHERE id = ?", RowConverter.member, [id]),
      save: async (m) => {
        await db.execute({
          sql: `INSERT INTO member (id, name, phone, status, role, joined_month, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET name = excluded.name, phone = excluded.phone, status = excluded.status, role = excluded.role`,
          args: [m.id, m.name, m.phone, m.status, m.role, m.joinedMonth, m.createdAt],
        });
      },
    },
    ceilings: {
      list: () => all("SELECT * FROM ceiling_version", RowConverter.ceiling),
      save: async (v) => {
        await db.execute({
          sql: `INSERT INTO ceiling_version (id, effective_month, amount, created_at) VALUES (?, ?, ?, ?)
                ON CONFLICT(effective_month) DO UPDATE SET amount = excluded.amount, created_at = excluded.created_at`,
          args: [v.id, v.effectiveMonth, v.amount, v.createdAt],
        });
      },
    },
    events: {
      list: () => all("SELECT * FROM insurable_event", RowConverter.event),
      get: (id) => one("SELECT * FROM insurable_event WHERE id = ?", RowConverter.event, [id]),
      findByLabel: (label) => one("SELECT * FROM insurable_event WHERE lower(label) = lower(?)", RowConverter.event, [label]),
      save: async (e) => {
        await db.execute({
          sql: `INSERT INTO insurable_event (id, label, amount, delay_months, active_from, status, fixed_share, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET label = excluded.label, amount = excluded.amount, delay_months = excluded.delay_months,
                  active_from = excluded.active_from, status = excluded.status, fixed_share = excluded.fixed_share`,
          args: [e.id, e.label, e.amount, e.delayMonths, e.activeFrom, e.status, e.fixedShare, e.createdAt],
        });
      },
    },
    aids: {
      list: () => all("SELECT * FROM aid_request", RowConverter.aid),
      get: (id) => one("SELECT * FROM aid_request WHERE id = ?", RowConverter.aid, [id]),
      save: async (a) => {
        const p = a.payout;
        await db.execute({
          sql: `INSERT INTO aid_request (id, event_id, member_id, event_date, delay_months, status, balance_at_submission, validator_id, validated_at,
                  rejected_by_id, rejection_reason, rejected_at, payout_share, payout_active_members, payout_paid_amount,
                  payout_paid_month, payout_end_month, payout_paid_at, payout_fixed_share, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET status = excluded.status, validator_id = excluded.validator_id,
                  validated_at = excluded.validated_at, rejected_by_id = excluded.rejected_by_id,
                  rejection_reason = excluded.rejection_reason, rejected_at = excluded.rejected_at,
                  payout_share = excluded.payout_share, payout_active_members = excluded.payout_active_members,
                  payout_paid_amount = excluded.payout_paid_amount, payout_paid_month = excluded.payout_paid_month,
                  payout_end_month = excluded.payout_end_month, payout_paid_at = excluded.payout_paid_at,
                  payout_fixed_share = excluded.payout_fixed_share`,
          args: [
            a.id, a.eventId, a.memberId, a.eventDate, a.delayMonths, a.status, a.balanceAtSubmission, a.validatorId, a.validatedAt,
            a.rejectedById, a.rejectionReason, a.rejectedAt, p?.sharePerMember ?? null, p?.activeMembers ?? null,
            p?.paidAmount ?? null, p?.paidMonth ?? null, p?.endMonth ?? null, p?.paidAt ?? null,
            p ? (p.fixedShare ? 1 : 0) : null, a.createdAt,
          ],
        });
      },
    },
    insuranceMovements: {
      list: (f) => {
        const { where, args } = movementFilter(f);
        return all(`SELECT * FROM insurance_movement ${where} ORDER BY at`, RowConverter.insuranceMovement, args);
      },
      add: async (ms) => {
        for (const m of ms) {
          await db.execute({
            sql: `INSERT INTO insurance_movement (id, member_id, month, at, type, amount, aid_id, fund_movement_id, note)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [m.id, m.memberId, m.month, m.at, m.type, m.amount, m.aidId, m.fundMovementId, m.note],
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
      add: async (ms) => {
        for (const m of ms) {
          await db.execute({
            sql: `INSERT INTO fund_movement (id, member_id, month, at, type, amount, note) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            args: [m.id, m.memberId, m.month, m.at, m.type, m.amount, m.note],
          });
        }
      },
    },
  };
}

export async function migrate(client: Client): Promise<void> {
  await client.batch(SCHEMA, "write");
  // Bases créées avant l'ajout des rôles : ajoute la colonne si elle manque.
  const columns = (await client.execute("PRAGMA table_info(member)")).rows.map((r) => String(r.name));
  if (!columns.includes("role")) await client.execute("ALTER TABLE member ADD COLUMN role TEXT NOT NULL DEFAULT 'MEMBER'");
  // Demandes créées avant le délai par demande : on reprend le délai de leur événement.
  const aidColumns = (await client.execute("PRAGMA table_info(aid_request)")).rows.map((r) => String(r.name));
  if (!aidColumns.includes("delay_months")) await client.execute("ALTER TABLE aid_request ADD COLUMN delay_months INTEGER");
  await client.execute(
    "UPDATE aid_request SET delay_months = (SELECT delay_months FROM insurable_event e WHERE e.id = aid_request.event_id) WHERE delay_months IS NULL",
  );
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
