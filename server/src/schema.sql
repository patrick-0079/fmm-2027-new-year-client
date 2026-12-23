CREATE TABLE auth_state(
    id INTEGER PRIMARY KEY CHECK(id=1), setup TEXT NOT NULL, host_account TEXT NOT NULL
) STRICT;
CREATE TABLE accounts(
    id INTEGER PRIMARY KEY CHECK(id BETWEEN 1 AND 768),
    account TEXT UNIQUE NOT NULL CHECK(account=lower(account)),
    nickname TEXT COLLATE NOCASE UNIQUE NOT NULL,
    auth_id TEXT NOT NULL UNIQUE CHECK(length(auth_id)=64),
    registration TEXT NOT NULL CHECK(length(registration)=256),
    revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
    enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1))
) STRICT;
CREATE TABLE players(
    id INTEGER PRIMARY KEY REFERENCES accounts(id),
    nickname TEXT COLLATE NOCASE UNIQUE NOT NULL CHECK(length(nickname) BETWEEN 1 AND 12),
    badge INTEGER UNIQUE NOT NULL CHECK(badge BETWEEN 0 AND 767),
    initial_suit TEXT NOT NULL, dress TEXT NOT NULL,
    stock TEXT NOT NULL, last_fire INTEGER NOT NULL DEFAULT 0,
    last_dress INTEGER NOT NULL DEFAULT 0,
    art BLOB NOT NULL DEFAULT X''
) STRICT;
CREATE TABLE finds(
    player INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    category TEXT NOT NULL, item TEXT NOT NULL,
    PRIMARY KEY(player,category,item)
) STRICT, WITHOUT ROWID;
PRAGMA user_version=3;
