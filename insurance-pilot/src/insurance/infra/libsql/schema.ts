/** Schéma SQLite (libsql / Turso). Idempotent : rejouable à chaque démarrage. */

export const insuranceMovementTable = (name: string) => `CREATE TABLE IF NOT EXISTS ${name} (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL REFERENCES member(id),
    month TEXT NOT NULL,
    at TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('OPENING','CONTRIBUTION','DEDUCTION','FROM_FUND','WITHDRAWAL','PENALTY')),
    amount INTEGER NOT NULL CHECK (amount <> 0),
    aid_id TEXT REFERENCES aid_request(id),
    fund_movement_id TEXT,
    reverses_id TEXT,
    note TEXT
  )`;

export const fundMovementTable = (name: string) => `CREATE TABLE IF NOT EXISTS ${name} (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL REFERENCES member(id),
    month TEXT NOT NULL,
    at TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('OPENING','CONTRIBUTION','TO_INSURANCE')),
    amount INTEGER NOT NULL CHECK (amount <> 0),
    reverses_id TEXT,
    note TEXT
  )`;

export const INSURANCE_MOVEMENT_INDEX = `CREATE INDEX IF NOT EXISTS insurance_movement_member ON insurance_movement (member_id, month)`;
export const FUND_MOVEMENT_INDEX = `CREATE INDEX IF NOT EXISTS fund_movement_member ON fund_movement (member_id, month)`;

export const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS association_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL DEFAULT '',
    short_amounts INTEGER NOT NULL DEFAULT 0,
    insurance_active INTEGER NOT NULL DEFAULT 0,
    insurance_start_month TEXT,
    insurance_activated_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS member (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    first_name TEXT NOT NULL DEFAULT '',
    last_name TEXT NOT NULL DEFAULT '',
    email TEXT,
    phone TEXT,
    status TEXT NOT NULL CHECK (status IN ('ACTIVE','INACTIVE')),
    diaspora INTEGER NOT NULL DEFAULT 0,
    joined_month TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS position (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    can_validate INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS position_label ON position (lower(label))`,
  `CREATE TABLE IF NOT EXISTS position_assignment (
    id TEXT PRIMARY KEY,
    position_id TEXT NOT NULL REFERENCES position(id),
    member_id TEXT NOT NULL REFERENCES member(id),
    start_date TEXT NOT NULL,
    end_date TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ceiling_version (
    id TEXT PRIMARY KEY,
    effective_month TEXT NOT NULL UNIQUE,
    amount INTEGER NOT NULL,
    transport INTEGER NOT NULL DEFAULT 0,
    penalty INTEGER NOT NULL DEFAULT 0,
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
    transport INTEGER,
    penalty INTEGER,
    created_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS insurable_event_label ON insurable_event (lower(label))`,
  `CREATE TABLE IF NOT EXISTS event_terms (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES insurable_event(id),
    effective_month TEXT NOT NULL,
    amount INTEGER NOT NULL,
    delay_months INTEGER NOT NULL,
    fixed_share INTEGER,
    transport INTEGER,
    penalty INTEGER,
    change_request_id TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (event_id, effective_month)
  )`,
  `CREATE TABLE IF NOT EXISTS event_change_request (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL REFERENCES insurable_event(id),
    effective_month TEXT NOT NULL,
    amount INTEGER NOT NULL,
    delay_months INTEGER NOT NULL,
    fixed_share INTEGER,
    transport INTEGER,
    penalty INTEGER,
    reason TEXT,
    status TEXT NOT NULL CHECK (status IN ('PENDING','APPLIED','REJECTED')),
    created_at TEXT NOT NULL,
    validator_id TEXT REFERENCES member(id),
    applied_at TEXT,
    rejected_by_id TEXT REFERENCES member(id),
    rejection_reason TEXT,
    rejected_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS aid_request (
    id TEXT PRIMARY KEY,
    origin TEXT NOT NULL DEFAULT 'REQUEST',
    event_id TEXT NOT NULL REFERENCES insurable_event(id),
    member_id TEXT NOT NULL REFERENCES member(id),
    event_date TEXT NOT NULL,
    delay_months INTEGER,
    transport INTEGER,
    penalty INTEGER,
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
    payout_transport INTEGER,
    payout_penalty INTEGER,
    attendance_by_id TEXT REFERENCES member(id),
    attendance_at TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS withdrawal (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL REFERENCES member(id),
    amount INTEGER NOT NULL CHECK (amount > 0),
    note TEXT,
    status TEXT NOT NULL CHECK (status IN ('PENDING','VALIDATED','PAID','REJECTED')),
    created_at TEXT NOT NULL,
    validator_id TEXT REFERENCES member(id),
    validated_at TEXT,
    rejected_by_id TEXT REFERENCES member(id),
    rejection_reason TEXT,
    rejected_at TEXT,
    paid_at TEXT,
    paid_month TEXT
  )`,
  insuranceMovementTable("insurance_movement"),
  INSURANCE_MOVEMENT_INDEX,
  `CREATE TABLE IF NOT EXISTS cash_fund (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    suggested_monthly INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )`,
  fundMovementTable("fund_movement"),
  FUND_MOVEMENT_INDEX,
  `CREATE TABLE IF NOT EXISTS correction (
    id TEXT PRIMARY KEY,
    ledger TEXT NOT NULL CHECK (ledger IN ('INSURANCE','FUND')),
    movement_id TEXT NOT NULL,
    member_id TEXT NOT NULL REFERENCES member(id),
    month TEXT NOT NULL,
    movement_type TEXT NOT NULL,
    old_amount INTEGER NOT NULL,
    new_amount INTEGER NOT NULL,
    reason TEXT NOT NULL,
    at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS correction_month ON correction (month)`,
  `CREATE TABLE IF NOT EXISTS entry_period (
    id TEXT PRIMARY KEY,
    month TEXT NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('OPEN','CLOSE','REOPEN')),
    by_id TEXT REFERENCES member(id),
    reason TEXT,
    at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS opening_waiver (
    id TEXT PRIMARY KEY,
    member_id TEXT NOT NULL REFERENCES member(id),
    authorized_by_id TEXT NOT NULL REFERENCES member(id),
    reason TEXT NOT NULL,
    required INTEGER NOT NULL,
    opened INTEGER NOT NULL,
    at TEXT NOT NULL
  )`,
];
