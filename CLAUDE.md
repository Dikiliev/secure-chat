# CLAUDE.md — SecureChat

Контекст для будущих сессий Claude Code в этом репозитории.

## Что это

Прототип браузерного мессенджера со сквозным шифрованием (E2EE) личной переписки
«один на один». **Дипломный проект (ВКР)** — реализация обязана строго соответствовать
`ТЗ_для_ИИ_агента_SecureChat (1).md`. Демонстрация на защите сверяется с текстом и
таблицами диплома.

### Жёсткие границы (НЕ нарушать)

- **Не добавлять функциональность сверх ТЗ.** Запрещены: групповые чаты, передача файлов,
  исчезающие сообщения, поиск по истории, QR-коды, аудио/видео, мобильные клиенты,
  ГОСТ-криптография. Это «дальнейшее развитие», а не объём работы.
- **Крипто-тесты — ровно 135 кейсов из ТЗ** (30 согласование + 40 round-trip +
  30 фальсификация + 20 подписи Ed25519 + 15 forward secrecy). Сейчас в файле также есть
  3 доп-теста (Argon2id × 2, отпечаток) — они идут сверх 135, не путать. Итого `jest`
  показывает 138 passed. Менять распределение нельзя без сверки с таблицами ВКР.

## Архитектура (монорепо, npm workspaces)

```
packages/crypto/   изолированное крипто-ядро E2EE (без сети и UI) + тесты
server/            Express 4 + Socket.IO 4 + PostgreSQL 16 (TypeScript)
client/            React 18 + Vite + Zustand + Tailwind + idb (IndexedDB)
```

- Весь E2EE — только через `packages/crypto`. На клиенте единственная точка доступа к
  криптографии — `client/src/services/crypto-bridge.ts` (UI с ключами напрямую не работает).
- Сервер хранит только шифртекст и публичные ключи; приватные ключи и открытый текст
  никогда не покидают браузер (открытый текст — в IndexedDB локально).
- Протокол сообщения: на каждое сообщение новая эфемерная пара X25519 → `scalarmult` →
  `generichash` = sessionKey → `secretbox` → подпись Ed25519. См. раздел 4 ТЗ и
  `packages/crypto/src/index.ts`.

## Команды (из корня репозитория)

```bash
npm install
npm run build --workspace packages/crypto   # ОБЯЗАТЕЛЬНО собрать crypto перед server/client
npm run test:crypto      # 138 passed (включая 135 кейсов ТЗ)
npm run migrate          # применить миграции (нужен запущенный Postgres)
npm run test:server      # интеграционный тест (нужен Postgres)
npm run dev:server       # http://localhost:3000
npm run dev:client       # http://localhost:5173
npm run loadtest         # Artillery (нужны Postgres + запущенный сервер)
npm run build            # сборка всех воркспейсов
```

## Важные технические нюансы (легко наступить)

- **libsodium: только `libsodium-wrappers-sumo`.** Обычный `libsodium-wrappers` НЕ содержит
  `crypto_pwhash` (Argon2id) — тесты на защиту ключей упадут.
- **Vite + libsodium:** ESM-сборка `libsodium-wrappers-sumo` битая (ссылается на
  несуществующий `./libsodium-sumo.mjs`). В `client/vite.config.ts` стоит alias на её
  самодостаточную CJS-сборку через `require.resolve`. Не убирать.
- **crypto собирается дважды** (CJS для Node/сервера + ESM для Vite) через
  `tsconfig.json` и `tsconfig.esm.json`; поле `exports` в `packages/crypto/package.json`
  разводит `import`/`require`. После правок в crypto — пересобрать (`npm run build -w packages/crypto`).
- **PostgreSQL:** подключение задаётся `DATABASE_URL` (см. `server/src/config.ts` и
  `server/.env.example`). Раньше использовался docker-compose на хостовом порту 5433
  (чтобы не конфликтовать с локальным PG на 5432). Сейчас проект настроен на локальный
  PostgreSQL пользователя на 5432; docker-compose оставлен как опция.
- **Тесты crypto** запускаются ts-jest по исходникам (`src/**/*.test.ts`), сборка для них
  не нужна. Тесты server (ts-jest) и интеграция требуют реальный Postgres.

## Проверка после изменений

1. `npm run test:crypto` — 138/138.
2. Если трогал сервер: `npm run migrate` + `npm run test:server` (нужен Postgres).
3. Если трогал клиент: `npm run build --workspace client` (typecheck + бандл).

## UI / дизайн клиента

Скилл taste-skill установлен локально: `.claude/skills/taste-skill/SKILL.md`.

- **Шрифт:** Inter (Google Fonts, подключён в `client/index.html`); задан в `tailwind.config.js`.
- **Иконки:** только SVG — `client/src/components/Icons.tsx`. Emoji в UI запрещены.
- **Accent:** единственный — indigo-600 (`#4F46E5`); использовать последовательно во всех
  кнопках, focus-ring, иконках бренда. Второй акцент не вводить.
- **Скругления:** единая система `rounded-xl` (поля, карточки) / `rounded-2xl` (модальные
  карточки, кнопки submit, пузыри сообщений).
- **Фавикон:** `client/public/favicon.svg` — щит с замком в indigo.
- **Тёмная тема:** `darkMode: 'class'` в Tailwind; переключатель — `useStore(s => s.toggleTheme)`.
  Тестировать в обоих режимах.

## Стиль / язык

- Общение с пользователем — на русском. Комментарии в коде — на русском.
- Коммиты осмысленные, на русском, в формате `тип(scope): описание`.
