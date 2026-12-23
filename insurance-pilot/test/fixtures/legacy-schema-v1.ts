/** Schéma de la première version en production (avant les retours du 2026-12-23), pour tester la migration. */
export const LEGACY_SCHEMA_V1: string[] = [
  `CREATE TABLE IF NOT EXISTS member (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT,
    status TEXT NOT NULL CHECK (status IN ('ACTIVE','INACTIVE')),
    role TEXT NOT NULL DEFAULT 'MEMBER',
    joined_month TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ceiling_version (
    id TEXT PRIMARY KEY,
    effective_month TEXT NOT NULL UNIQUE,
    amount INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS insurable_event (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    amount INTEGER NOT NULL,
    delay_months INTEGER NOT NULL,
    active_from TEXT,
    status TEXT NOT NULL CHECK (status IN ('ACTIVE','INACTIVE')),
    fixed_share INTEGER,
    created_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS insurable_event_label ON insurable_event (lower(label))`,
  `CREATE TABLE IF NOT EXISTS aid_request (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES insurable_event(id),
    member_id TEXT NOT NULL REFERENCES member(id),
    event_date TEXT NOT NULL,
    delay_months INTEGER,
    status TEXT NOT NULL CHECK (status IN ('PENDING','VALIDATED','PAID','REJECTED')),
    balance_at_submission INTEGER NOT NULL,
    validator_id TEXT REFERENCES member(id),
    validated_at TEXT,
    rejected_by_id TEXT REFERENCES member(id),
    rejection_reason TEXT,
    rejected_at TEXT,
    payout_share INTEGER,
    payout_active_members INTEGER,
    payout_paid_amount INTEGER,
    payout_paid_month TEXT,
    payout_end_month TEXT,
    payout_paid_at TEXT,
    payout_fixed_share INTEGER,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS insurance_movement (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL REFERENCES member(id),
    month TEXT NOT NULL,
    at TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('OPENING','CONTRIBUTION','DEDUCTION','FROM_FUND')),
    amount INTEGER NOT NULL CHECK (amount > 0),
    aid_id TEXT REFERENCES aid_request(id),
    fund_movement_id TEXT,
    note TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS insurance_movement_member ON insurance_movement (member_id, month)`,
  `CREATE TABLE IF NOT EXISTS cash_fund (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    suggested_monthly INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS fund_movement (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL REFERENCES member(id),
    month TEXT NOT NULL,
    at TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('CONTRIBUTION','TO_INSURANCE')),
    amount INTEGER NOT NULL CHECK (amount > 0),
    note TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS fund_movement_member ON fund_movement (member_id, month)`,
];
