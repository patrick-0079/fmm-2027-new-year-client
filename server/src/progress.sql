-- A save epoch belongs to one incarnation of the character, not to a
-- WebSocket and not to the account password. Resetting progress must never
-- reuse an epoch. The last committed ticket resolves a lost acknowledgement.
CREATE TABLE IF NOT EXISTS profile_revisions(
    epoch INTEGER PRIMARY KEY AUTOINCREMENT,
    player INTEGER NOT NULL UNIQUE REFERENCES players(id) ON DELETE CASCADE,
    version INTEGER NOT NULL DEFAULT 0 CHECK(version>=0),
    ticket TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE TRIGGER IF NOT EXISTS clear_player_progress AFTER DELETE ON players BEGIN
    DELETE FROM profile_revisions WHERE player=OLD.id;
    DELETE FROM finds WHERE player=OLD.id;
    UPDATE accounts SET revision=revision+1 WHERE id=OLD.id;
END;
-- Also fence a manual partial progress clear by an offline maintenance tool.
CREATE TRIGGER IF NOT EXISTS clear_find_progress AFTER DELETE ON finds
WHEN EXISTS(SELECT 1 FROM profile_revisions WHERE player=OLD.player)
AND EXISTS(SELECT 1 FROM players WHERE id=OLD.player) BEGIN
    DELETE FROM profile_revisions WHERE player=OLD.player;
    UPDATE accounts SET revision=revision+1 WHERE id=OLD.player;
END;
