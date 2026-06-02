import { useState, useRef, useEffect, type FormEvent } from 'react';
import { useStore } from '../store';
import type { MessageRecord } from '../services/localdb';

export default function Dialog() {
  const activeChatId = useStore((s) => s.activeChatId);
  const chats = useStore((s) => s.chats);
  const messagesMap = useStore((s) => s.messages);
  const presence = useStore((s) => s.presence);
  const sendText = useStore((s) => s.sendText);
  const setView = useStore((s) => s.setView);
  const contacts = useStore((s) => s.contacts);

  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const chat = chats.find((c) => c.chatId === activeChatId);
  const messages = activeChatId ? (messagesMap[activeChatId] ?? []) : [];
  const peer = chat?.peerUsername ?? '';
  const verified = peer ? contacts[peer]?.verified : false;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function onSend(e: FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    setText('');
    await sendText(value);
  }

  if (!chat) {
    return (
      <div className="flex h-full items-center justify-center">
        <button onClick={() => setView('list')} className="text-indigo-600">
          ← К списку чатов
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col">
      {/* Шапка */}
      <header className="flex items-center justify-between border-b border-slate-200 p-4 dark:border-slate-700">
        <button onClick={() => setView('list')} className="text-sm text-indigo-600">
          ← Назад
        </button>
        <div className="text-center">
          <div className="flex items-center gap-1 font-medium">
            <span title="E2EE-шифрование всегда активно">🔒</span>
            {peer}
            {verified && <span title="Контакт подтверждён">✔️</span>}
          </div>
          <div className="text-xs text-slate-400">
            {presence[peer] ? '● онлайн' : '○ офлайн'} · сквозное шифрование
          </div>
        </div>
        <button
          onClick={() => setView('contact')}
          className="text-sm text-indigo-600"
          title="Сведения о контакте и отпечаток ключа"
        >
          Ключ
        </button>
      </header>

      {/* Сообщения */}
      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {messages.map((m, i) => (
          <Bubble key={m.localId ?? m.serverId ?? i} message={m} />
        ))}
        <div ref={endRef} />
      </div>

      {/* Ввод */}
      <form onSubmit={onSend} className="flex gap-2 border-t border-slate-200 p-4 dark:border-slate-700">
        <input
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-700"
          placeholder="Зашифрованное сообщение…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button
          type="submit"
          className="rounded-lg bg-indigo-600 px-4 font-medium text-white hover:bg-indigo-700"
        >
          Отправить
        </button>
      </form>
    </div>
  );
}

function Bubble({ message }: { message: MessageRecord }) {
  const out = message.direction === 'out';
  return (
    <div className={`flex ${out ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[75%] rounded-2xl px-3 py-2 ${
          out
            ? 'bg-indigo-600 text-white'
            : 'bg-white text-slate-900 dark:bg-slate-700 dark:text-slate-100'
        }`}
      >
        <div className="whitespace-pre-wrap break-words">{message.plaintext}</div>
        <div className={`mt-1 text-right text-[10px] ${out ? 'text-indigo-200' : 'text-slate-400'}`}>
          {new Date(message.createdAt).toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit',
          })}
          {out && <StatusTick status={message.status} />}
        </div>
      </div>
    </div>
  );
}

function StatusTick({ status }: { status: MessageRecord['status'] }) {
  // ✓ отправлено · ✓✓ доставлено · ✓✓ (голубые) прочитано
  if (status === 'read')
    return (
      <span title="Прочитано" className="text-sky-300">
        {' '}
        ✓✓
      </span>
    );
  if (status === 'delivered') return <span title="Доставлено"> ✓✓</span>;
  return <span title="Отправлено"> ✓</span>;
}
