-- First boot: both empty files and v3 saves pass through the same transaction.
ALTER TABLE players ADD COLUMN last_large INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN wardrobe TEXT NOT NULL DEFAULT '[]';
CREATE TABLE account_perks(
    player INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    perk TEXT NOT NULL CHECK(perk IN ('cow','starlight')),
    PRIMARY KEY(player,perk)
) STRICT, WITHOUT ROWID;
PRAGMA user_version=4;
