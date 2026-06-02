-- SecureChat — начальная схема БД (раздел 5 ТЗ).
-- Сервер хранит только зашифрованные данные и публичные ключи.

CREATE TABLE IF NOT EXISTS users (
  id            BIGSERIAL PRIMARY KEY,
  username      TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,        -- crypto_pwhash_str (Argon2id)
  ed25519_pub   BYTEA NOT NULL,
  x25519_pub    BYTEA NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT now(),
  last_seen     TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    BIGINT REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
-- IP-адрес намеренно не хранится (минимизация метаданных, см. ВКР раздел 2.3)

CREATE TABLE IF NOT EXISTS chats (
  id         BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chat_members (
  chat_id BIGINT REFERENCES chats(id) ON DELETE CASCADE,
  user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (chat_id, user_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id            BIGSERIAL PRIMARY KEY,
  chat_id       BIGINT REFERENCES chats(id) ON DELETE CASCADE,
  sender_id     BIGINT REFERENCES users(id),
  ephemeral_pub BYTEA NOT NULL,
  nonce         BYTEA NOT NULL,
  ciphertext    BYTEA NOT NULL,   -- сервер не может расшифровать
  signature     BYTEA NOT NULL,
  delivered     BOOLEAN DEFAULT false,
  read          BOOLEAN DEFAULT false,
  created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_chat_time   ON messages(chat_id, created_at);
CREATE INDEX IF NOT EXISTS idx_messages_undelivered ON messages(chat_id) WHERE delivered = false;
