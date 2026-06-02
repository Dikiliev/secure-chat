import { useStore } from '../store';

export default function ContactInfo() {
  const activeChatId = useStore((s) => s.activeChatId);
  const chats = useStore((s) => s.chats);
  const contacts = useStore((s) => s.contacts);
  const getFingerprint = useStore((s) => s.getFingerprint);
  const verifyContact = useStore((s) => s.verifyContact);
  const setView = useStore((s) => s.setView);

  const chat = chats.find((c) => c.chatId === activeChatId);
  const peer = chat?.peerUsername ?? '';
  const contact = peer ? contacts[peer] : undefined;
  const fingerprint = peer ? getFingerprint(peer) : null;

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col">
      <header className="flex items-center gap-3 border-b border-slate-200 p-4 dark:border-slate-700">
        <button onClick={() => setView('dialog')} className="text-sm text-indigo-600">
          ← Назад
        </button>
        <h1 className="font-bold">Сведения о контакте</h1>
      </header>

      <div className="space-y-6 p-6">
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-indigo-100 text-2xl font-bold text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200">
            {peer[0]?.toUpperCase()}
          </div>
          <h2 className="mt-2 text-lg font-medium">{peer}</h2>
          <p className="mt-1 text-sm">
            {contact?.verified ? (
              <span className="text-green-600 dark:text-green-400">✔️ Контакт подтверждён</span>
            ) : (
              <span className="text-amber-600 dark:text-amber-400">Не подтверждён</span>
            )}
          </p>
        </div>

        <div className="rounded-xl bg-white p-4 dark:bg-slate-800">
          <h3 className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Отпечаток ключа
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Сверьте эту последовательность с собеседником по другому каналу (вслух, при встрече).
            Если она совпадает — соединение не перехвачено.
          </p>
          <code className="mt-3 block break-words rounded-lg bg-slate-100 p-3 font-mono text-sm tracking-wider dark:bg-slate-900">
            {fingerprint ?? '—'}
          </code>
        </div>

        {contact && (
          <button
            onClick={() => verifyContact(peer, !contact.verified)}
            className={`w-full rounded-lg py-3 font-medium text-white ${
              contact.verified
                ? 'bg-slate-500 hover:bg-slate-600'
                : 'bg-green-600 hover:bg-green-700'
            }`}
          >
            {contact.verified ? 'Снять подтверждение' : 'Подтвердить'}
          </button>
        )}
      </div>
    </div>
  );
}
