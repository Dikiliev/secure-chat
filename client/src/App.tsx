import { useStore } from './store';
import Login from './screens/Login';
import Register from './screens/Register';
import ChatList from './screens/ChatList';
import Dialog from './screens/Dialog';
import ContactInfo from './screens/ContactInfo';
import Settings from './screens/Settings';
import { ShieldIcon } from './components/Icons';

export default function App() {
  const ready = useStore((s) => s.ready);
  const session = useStore((s) => s.session);
  const view = useStore((s) => s.view);

  if (!ready) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600">
            <ShieldIcon className="h-6 w-6 text-white" />
          </div>
          <div className="text-center">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">SecureChat</p>
            <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">Инициализация криптографии...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full bg-slate-100 dark:bg-slate-950">
      {!session ? (
        view === 'register' ? (
          <Register />
        ) : (
          <Login />
        )
      ) : (
        <Screen view={view} />
      )}
    </div>
  );
}

function Screen({ view }: { view: string }) {
  switch (view) {
    case 'dialog':
      return <Dialog />;
    case 'contact':
      return <ContactInfo />;
    case 'settings':
      return <Settings />;
    case 'list':
    default:
      return <ChatList />;
  }
}
