-- Sweethearts (shared/src/romance.ts): how far somebody is with each of them.
-- step 5 is going out together, and that's only ever with one.
CREATE TABLE hearts (
  account_id   INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  who          TEXT NOT NULL,
  step         INTEGER NOT NULL,
  changed_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, who)
);
CREATE UNIQUE INDEX one_sweetheart ON hearts (account_id) WHERE step = 5;
