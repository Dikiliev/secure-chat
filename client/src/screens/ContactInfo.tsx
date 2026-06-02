import { useStore } from '../store';
import { ChevronLeftIcon, CheckCircleIcon } from '../components/Icons';

const AVATAR_COLORS = [
  'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
  'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
];

function avatarColor(name: string) {
  return AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length];
}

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
    <div className="mx-auto flex h-full max-w-2xl flex-col bg-white dark:bg-slate-900">
      <header className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
        <button
          onClick={() => setView('dialog')}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </button>
        <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
          Сведения о контакте
        </h1>
      </header>

      <div className="space-y-3 p-4">
        {/* Аватар */}
        <div className="flex flex-col items-center gap-2 py-4">
          <span
            className={`flex h-16 w-16 items-center justify-center rounded-full text-2xl font-semibold ${avatarColor(peer)}`}
          >
            {peer[0]?.toUpperCase()}
          </span>
          <div className="text-center">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">{peer}</h2>
            {contact?.verified ? (
              <div className="mt-1 flex items-center justify-center gap-1 text-sm text-emerald-600 dark:text-emerald-400">
                <CheckCircleIcon className="h-4 w-4" />
                <span>Контакт подтверждён</span>
              </div>
            ) : (
              <p className="mt-1 text-sm text-amber-600 dark:text-amber-400">Не подтверждён</p>
            )}
          </div>
        </div>

        {/* Отпечаток */}
        <div className="rounded-2xl bg-slate-50 px-4 py-3.5 ring-1 ring-slate-100 dark:bg-slate-800 dark:ring-slate-700">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Отпечаток ключа
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Сверьте эту последовательность с собеседником по другому каналу. Если совпадает — соединение не перехвачено.
          </p>
          <code className="mt-3 block break-all rounded-xl bg-white px-3.5 py-3 font-mono text-xs tracking-wider text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
            {fingerprint ?? 'Ключ недоступен'}
          </code>
        </div>

        {/* Кнопка подтверждения */}
        {contact && (
          <button
            onClick={() => verifyContact(peer, !contact.verified)}
            className={`w-full rounded-2xl py-3 text-sm font-semibold text-white transition active:scale-[0.99] ${
              contact.verified
                ? 'bg-slate-500 hover:bg-slate-400 dark:bg-slate-600 dark:hover:bg-slate-500'
                : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            {contact.verified ? 'Снять подтверждение' : 'Подтвердить контакт'}
          </button>
        )}
      </div>
    </div>
  );
}
