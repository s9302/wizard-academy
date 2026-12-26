-- Errands (shared/src/quests.ts): one row for each one somebody said yes to.
-- got: which of its things they've picked up, a bit for each.
CREATE TABLE quests (
  account_id   INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  quest_id     TEXT NOT NULL,
  got          INTEGER NOT NULL DEFAULT 0,
  accepted_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  done_at      TIMESTAMPTZ,
  PRIMARY KEY (account_id, quest_id)
);
