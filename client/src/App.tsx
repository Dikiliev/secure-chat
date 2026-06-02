import { useStore } from './store';
import Login from './screens/Login';
import Register from './screens/Register';
import ChatList from './screens/ChatList';
import Dialog from './screens/Dialog';
import ContactInfo from './screens/ContactInfo';
import Settings from './screens/Settings';

export default function App() {
  const ready = useStore((s) => s.ready);
  const session = useStore((s) => s.session);
  const view = useStore((s) => s.view);

  if (!ready) {
    return (
      <div className="flex h-full items-center justify-center bg-slate-100 text-slate-500 dark:bg-slate-900 dark:text-slate-400">
        Инициализация криптографии…
      </div>
    );
  }

  return (
    <div className="h-full bg-slate-100 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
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
