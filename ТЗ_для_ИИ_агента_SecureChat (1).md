# Техническое задание для ИИ-агента: реализация мессенджера SecureChat

> Документ предназначен для исполнения ИИ-агентом (Claude Code и т. п.).
> Все решения должны строго соответствовать тексту ВКР, чтобы демонстрация совпадала с написанным.
> Запрещено добавлять функциональность сверх перечисленной (никаких групповых чатов, файлов, исчезающих сообщений, поиска, QR, голосовых звонков).

---

## 1. Цель и границы

Собрать рабочий прототип браузерного мессенджера с E2EE личной переписки «один на один».

**В объёме:** регистрация/вход, генерация ключей в браузере, личный зашифрованный чат в реальном времени, верификация текстовых отпечатков ключей, индикаторы доставки/прочтения, зашифрованное хранение истории и ключей в IndexedDB.

**Вне объёма (только «дальнейшее развитие», не реализовывать):** групповые чаты, передача файлов, исчезающие сообщения, поиск по истории, QR-коды, аудио/видео, мобильные клиенты, ГОСТ-криптография.

---

## 2. Технологический стек (зафиксирован)

- **Сервер:** Node.js 20 LTS, TypeScript 5.x, Express 4, Socket.IO 4.x, PostgreSQL 16
- **Клиент:** React 18, TypeScript 5.x, Vite, Zustand, Tailwind CSS
- **Криптография:** `libsodium-wrappers` — используется на сервере (для Argon2id) и на клиенте (весь E2EE)
- **Клиентское хранилище:** IndexedDB (через библиотеку `idb` для удобного Promise-API)
- **Тесты:** Jest, Artillery

Весь код на TypeScript. Криптографический модуль выделить в отдельный изолированный пакет `packages/crypto` (без зависимостей от сети и UI) — это обеспечивает заявленную в ВКР изоляцию и архитектурную возможность замены примитивов на ГОСТ.

---

## 3. Структура репозитория (монорепозиторий)

```
securechat/
  packages/
    crypto/                  # изолированный крипто-модуль
      src/index.ts
      src/index.test.ts
      package.json
  server/
    src/
      index.ts               # запуск Express + Socket.IO
      db.ts                  # пул PostgreSQL
      routes/
        auth.ts              # register, login
        users.ts             # GET /users/:username/keys
        chats.ts             # CRUD чатов + история
      services/
      repositories/
      sockets.ts             # Socket.IO обработчики
      middleware/auth.ts     # проверка Bearer-токена
    migrations/001_init.sql
    test/integration.test.ts
    loadtest/scenario.yml    # Artillery
    package.json
  client/
    src/
      App.tsx
      screens/
        Login.tsx
        Register.tsx
        ChatList.tsx
        Dialog.tsx
        ContactInfo.tsx      # отпечаток + кнопка "проверен"
        Settings.tsx
      store/                 # Zustand
      services/
        api.ts               # REST-запросы
        socket.ts            # Socket.IO клиент
        localdb.ts           # IndexedDB через idb
        crypto-bridge.ts     # вызовы packages/crypto
    index.html
    vite.config.ts
    package.json
  docker-compose.yml         # postgres
  package.json               # корень монорепозитория (workspaces)
  README.md
```

---

## 4. Криптографический модуль (`packages/crypto`) — ядро

Использовать только высокоуровневые функции libsodium-wrappers. Перед использованием вызвать `await sodium.ready`.

### 4.1 Генерация ключей (при регистрации, в браузере)
- Идентификационная пара **Ed25519**: `crypto_sign_keypair()` — для подписи/верификации.
- Пара **X25519**: `crypto_box_keypair()` — для согласования сеансовых ключей.
- Оба публичных ключа отправляются на сервер. Приватные ключи не покидают браузер.

### 4.2 Защита приватных ключей в IndexedDB
1. Сгенерировать случайную соль 16 байт.
2. Вывести ключ хранилища из пароля: `crypto_pwhash(32, password, salt, opslimit=3, memlimit=64*1024*1024, ALG_ARGON2ID13)`.
3. Зашифровать каждый приватный ключ: `crypto_secretbox_easy(privKey, nonce24, storageKey)`.
4. В IndexedDB записать объект `{ name, salt, nonce, ciphertext }`.  
   Пароль и ключ хранилища в хранилище **не записывать**.

### 4.3 Отправка сообщения A → B
1. Получить публичный X25519-ключ B с сервера.
2. Сгенерировать эфемерную пару X25519: `eph = crypto_box_keypair()` — **новая на каждое сообщение**.
3. `shared = crypto_scalarmult(eph.privateKey, B_x25519_pub)`
4. `sessionKey = crypto_generichash(32, concat(shared, eph.publicKey, B_x25519_pub))`
5. `nonce = randombytes_buf(24)`
6. `ciphertext = crypto_secretbox_easy(plaintext_bytes, nonce, sessionKey)`
7. `signature = crypto_sign_detached(concat(eph.publicKey, nonce, ciphertext), A_ed25519_priv)`
8. Передать `{ ephemeralPub, nonce, ciphertext, signature }`. Эфемерный приватный ключ сразу обнулить.

### 4.4 Приём сообщения у B
1. `crypto_sign_verify_detached(signature, concat(ephemeralPub, nonce, ciphertext), A_ed25519_pub)` — при ошибке отклонить.
2. `shared = crypto_scalarmult(B_x25519_priv, ephemeralPub)`
3. `sessionKey = crypto_generichash(32, concat(shared, ephemeralPub, B_x25519_pub))`
4. `plaintext = crypto_secretbox_open_easy(ciphertext, nonce, sessionKey)` — при ошибке (испорчен MAC) отклонить.

### 4.5 Отпечаток для верификации контакта
```ts
fingerprint(aKeys, bKeys) {
  const sorted = [concat(aKeys.ed, aKeys.x), concat(bKeys.ed, bKeys.x)].sort();
  const hash = crypto_generichash(32, concat(...sorted));
  return toHex(hash).match(/.{4}/g).join(' '); // "a1b2 c3d4 ..."
}
```
Одинаков у обеих сторон за счёт сортировки.

### 4.6 Экспортируемый API пакета
```ts
generateIdentity(): { ed25519: KeyPair, x25519: KeyPair }
deriveStorageKey(password: Uint8Array, salt: Uint8Array): Uint8Array
sealKey(privKey, storageKey): { nonce, ciphertext }
openKey(sealed, storageKey): Uint8Array
encryptMessage(plaintext, recipientX25519Pub, senderEd25519Priv): EncryptedMessage
decryptMessage(msg: EncryptedMessage, recipientX25519Priv, senderEd25519Pub): Uint8Array
fingerprint(aKeys, bKeys): string
```

---

## 5. Схема БД сервера (`migrations/001_init.sql`)

```sql
CREATE TABLE users (
  id            BIGSERIAL PRIMARY KEY,
  username      TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,        -- crypto_pwhash_str (Argon2id)
  ed25519_pub   BYTEA NOT NULL,
  x25519_pub    BYTEA NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT now(),
  last_seen     TIMESTAMPTZ
);

CREATE TABLE sessions (
  token      TEXT PRIMARY KEY,
  user_id    BIGINT REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
-- IP-адрес намеренно не хранится (минимизация метаданных, см. ВКР раздел 2.3)

CREATE TABLE chats (
  id         BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE chat_members (
  chat_id BIGINT REFERENCES chats(id) ON DELETE CASCADE,
  user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (chat_id, user_id)
);

CREATE TABLE messages (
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

CREATE INDEX idx_messages_chat_time  ON messages(chat_id, created_at);
CREATE INDEX idx_messages_undelivered ON messages(chat_id) WHERE delivered = false;
```

**Клиентское IndexedDB** содержит три объектных хранилища:
- `keys` — `{ name, salt, nonce, ciphertext }` (зашифрованные приватные ключи)
- `contacts` — `{ username, ed25519Pub, x25519Pub, verified }`
- `messages` — `{ chatId, direction, plaintext, createdAt }` (только расшифрованные)

---

## 6. Серверный API

**REST** (кроме register/login требуют `Authorization: Bearer <token>`):

| Метод | Путь | Тело / Ответ |
|---|---|---|
| POST | `/api/register` | `{ username, password, ed25519Pub, x25519Pub }` → 201 |
| POST | `/api/login` | `{ username, password }` → `{ token }` |
| GET | `/api/users/:username/keys` | → `{ ed25519Pub, x25519Pub }` |
| POST | `/api/chats` | `{ peerUsername }` → `{ chatId }` (идемпотентно) |
| GET | `/api/chats` | → `[{ chatId, peerUsername, lastMessage }]` |
| GET | `/api/chats/:id/messages` | `?after=<id>` → `[EncryptedMessage]` |

**Socket.IO** (auth-токен в `handshake.auth.token`; без токена — отклонять):

| Событие | Направление | Данные |
|---|---|---|
| `message:send` | клиент → сервер | `{ chatId, ephemeralPub, nonce, ciphertext, signature }` |
| `message:new` | сервер → клиент | `{ id, chatId, senderId, ephemeralPub, nonce, ciphertext, signature, createdAt }` |
| `message:read` | клиент → сервер | `{ messageId }` |
| `message:read_ack` | сервер → клиент | `{ messageId }` |
| `presence:online/offline` | сервер → клиент | `{ username }` |

Каждый клиент входит в комнату `user:<id>`. Сервер проверяет принадлежность отправителя к чату перед сохранением и маршрутизацией (защита от Elevation of Privilege).

---

## 7. Клиент (React SPA)

**Запуск:** `npm run dev` в папке `client/` → Vite поднимает dev-сервер, открыть `http://localhost:5173`.

**Экраны:**
- `Login` / `Register` — форма; при входе пароль расшифровывает IndexedDB (неверный пароль → ошибка secretbox_open → сообщение «Неверный пароль»).
- `ChatList` — список чатов, поиск контакта для нового чата, индикатор соединения.
- `Dialog` — список сообщений с разграничением входящих/исходящих, поле ввода, иконка замка в шапке (E2EE всегда активен), индикаторы «доставлено» / «прочитано».
- `ContactInfo` — текстовый отпечаток (fingerprint) публичного ключа, разбитый на группы по 4 символа, кнопка «Подтвердить».
- `Settings` — переключение светлой/тёмной темы.

**Правила:**
- Всё шифрование/дешифрование — через `crypto-bridge.ts`, который вызывает `packages/crypto`. UI не работает с ключами напрямую.
- Открытый текст сохраняется только в IndexedDB локально; на сервер уходит только зашифрованный объект.
- Socket.IO переподключается автоматически; после восстановления соединения подгружать недоставленные сообщения через REST.

---

## 8. Требования безопасности

- TLS 1.3 на транспорте (для локального прогона — self-signed; зафиксировать в README).
- Rate limiting на REST: `express-rate-limit`, не более 20 запросов/мин на IP для `/api/login`.
- Токены сессий — `crypto_randombytes(32)` в hex; срок действия 24 ч, проверяется на каждом запросе.
- Сервер при любых обстоятельствах не получает приватные ключи или открытый текст.
- Авторизация проверяется в слое сервисов независимо от клиента (нельзя читать чужие чаты подменой chatId).

---

## 9. План тестирования (числа совпадают с таблицами ВКР)

### Модульные тесты `packages/crypto` — итог **135** кейсов

| Группа | Кол-во | Что проверять |
|---|---|---|
| Согласование ключа (симметрия A↔B) | 30 | `shared_A == shared_B`, `sessionKey_A == sessionKey_B` |
| Шифрование/дешифрование (round-trip) | 40 | `decrypt(encrypt(m)) == m` на случайных сообщениях |
| Обнаружение фальсификации | 30 | Порча 1 бита в ciphertext/nonce → `secretbox_open` бросает исключение |
| Верификация подписей Ed25519 | 20 | 10 валидных подписей + 10 невалидных (изменён 1 бит) |
| Прямая секретность | 15 | Два сообщения → два разных ephemeralPub → два разных sessionKey |

Использовать `test.each` с генерацией случайных входов для заполнения нужного количества кейсов.

### Интеграционный тест
- Регистрация двух пользователей → создание чата → отправка сообщения → получатель дешифрует.
- Проверить в БД: поле `ciphertext` не содержит открытого текста (`!Buffer.from(ciphertext).toString().includes(plaintext)`).

### Нагрузочный тест (Artillery, `loadtest/scenario.yml`)
Сценарии: 50 / 100 / 200 WebSocket-клиентов, 5 сообщений/с/клиент.  
Целевые показатели (таблица 7 ВКР): `p50 latency` ≤ 500 мс, CPU ≤ 80 %, ошибки ≤ 1 %.  
**Зафиксировать реальные цифры** после прогона и обновить таблицу 7 в ВКР под фактические значения.

---

## 10. Критерии приёмки (Definition of Done)

1. `docker-compose up` → PostgreSQL запущен; `npm run migrate` → схема применена.
2. `npm test` в `packages/crypto` → **135/135** зелёных.
3. `npm test` в `server/` → интеграционный тест зелёный.
4. Два вкладки браузера открывают `localhost:5173` → обмен сообщениями в реальном времени.
5. В БД сервера `messages.ciphertext` содержит только бинарные данные (не открытый текст).
6. Отпечаток ключа одинаков у обоих пользователей; статус «Подтверждён» сохраняется в IndexedDB.
7. Неверный пароль при входе → сообщение об ошибке, ключи не доступны.
8. README содержит: запуск сервера, запуск клиента, прогон тестов, прогон Artillery.

---

## 11. Порядок реализации (рекомендуемый)

1. **`packages/crypto` + тесты** — собрать 135/135. Это главный артефакт ВКР — начинать с него.
2. **Сервер** — миграции БД → REST (register/login/keys/chats) → Socket.IO → интеграционный тест.
3. **Клиент** — `localdb.ts` (IndexedDB) + `crypto-bridge.ts` → экраны (Login → ChatList → Dialog) → ContactInfo.
4. **Нагрузочный тест** — Artillery, зафиксировать метрики, обновить таблицу 7 в ВКР.
5. README + финальная сверка с критериями приёмки.
