import { useState, useRef, useEffect, type FormEvent } from 'react';
import { useStore } from '../store';
import type { MessageRecord } from '../services/localdb';
import { ChevronLeftIcon, LockIcon, KeyIcon, CheckCircleIcon, SendIcon } from '../components/Icons';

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
      <div className="flex h-full items-center justify-center bg-white dark:bg-slate-900">
        <button
          onClick={() => setView('list')}
          className="flex items-center gap-1.5 text-sm text-indigo-600 dark:text-indigo-400"
        >
          <ChevronLeftIcon className="h-4 w-4" />
          К списку чатов
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col bg-white dark:bg-slate-900">
      {/* Шапка */}
      <header className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
        <button
          onClick={() => setView('list')}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </button>

        <div className="min-w-0 flex-1 text-center">
          <div className="flex items-center justify-center gap-1.5">
            <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-50">
              {peer}
            </span>
            {verified && (
              <span title="Контакт подтверждён">
                <CheckCircleIcon className="h-4 w-4 shrink-0 text-emerald-500" />
              </span>
            )}
            <span title="E2EE шифрование активно">
              <LockIcon className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
            </span>
          </div>
          <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
            <span
              className={`h-1.5 w-1.5 rounded-full ${presence[peer] ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}
            />
            <span>{presence[peer] ? 'в сети' : 'не в сети'}</span>
            <span className="text-slate-200 dark:text-slate-700">·</span>
            <span>сквозное шифрование</span>
          </div>
        </div>

        <button
          onClick={() => setView('contact')}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          title="Сведения о контакте"
        >
          <KeyIcon className="h-4 w-4" />
        </button>
      </header>

      {/* Сообщения */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="space-y-1.5">
          {messages.map((m, i) => (
            <Bubble key={m.localId ?? m.serverId ?? i} message={m} />
          ))}
          <div ref={endRef} />
        </div>
      </div>

      {/* Ввод */}
      <form
        onSubmit={onSend}
        className="flex items-end gap-2 border-t border-slate-100 px-4 py-3 dark:border-slate-800"
      >
        <input
          className="flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-indigo-400"
          placeholder="Сообщение..."
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button
          type="submit"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white transition hover:bg-indigo-500 active:scale-95 disabled:opacity-50"
          disabled={!text.trim()}
        >
          <SendIcon className="h-4 w-4" />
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
        className={`max-w-[75%] rounded-2xl px-3.5 py-2 ${
          out
            ? 'bg-indigo-600 text-white'
            : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
        }`}
      >
        <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">
          {message.plaintext}
        </div>
        <div
          className={`mt-0.5 flex items-center justify-end gap-1 text-[10px] ${
            out ? 'text-indigo-200' : 'text-slate-400 dark:text-slate-500'
          }`}
        >
          <span>
            {new Date(message.createdAt).toLocaleTimeString('ru-RU', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
          {out && <StatusTick status={message.status} />}
        </div>
      </div>
    </div>
  );
}

function StatusTick({ status }: { status: MessageRecord['status'] }) {
  if (status === 'read')
    return <span title="Прочитано" className="text-sky-300">✓✓</span>;
  if (status === 'delivered') return <span title="Доставлено">✓✓</span>;
  return <span title="Отправлено">✓</span>;
}
