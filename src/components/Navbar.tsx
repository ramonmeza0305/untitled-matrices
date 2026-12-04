import { LogIn, LogOut } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { AppView } from '../types/raven';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  isTesting: boolean;
}

export function Navbar({ activeView, onNavigate, isTesting }: NavbarProps) {
  const { user, authLoading, signInWithGoogle, signOutUser } = useFirebase();

  const navItems: { id: AppView; label: string }[] = [
    { id: 'setup', label: 'Evaluación' },
    { id: 'database', label: 'Base de Datos' },
    { id: 'methodology', label: 'Metodología' },
  ];

  const handleAction = () => {
    if (user) {
      void signOutUser();
    } else {
      void signInWithGoogle();
    }
  };

  return (
    <header className="bg-white border-b border-slate-200 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => !isTesting && onNavigate('setup')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Raven Digital
        </button>

        <nav className="flex items-center gap-6 sm:gap-8 overflow-x-auto">
          {navItems.map((item) => {
            const isActive =
              activeView === item.id ||
              (item.id === 'setup' &&
                (activeView === 'testing' || activeView === 'results'));
            return (
              <button
                key={item.id}
                type="button"
                disabled={isTesting && item.id !== 'setup'}
                onClick={() => onNavigate(item.id)}
                className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isActive
                    ? 'text-sky-700 border-sky-600'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            disabled={authLoading || isTesting}
            onClick={handleAction}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              user
                ? 'bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-200'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            {user ? (
              <>
                <LogOut className="w-4 h-4 shrink-0" />
                <span className="max-w-[140px] truncate">
                  {user.displayName?.split(' ')[0] || 'Cuenta'} · Salir
                </span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4 shrink-0" />
                <span>{authLoading ? 'Conectando...' : 'Iniciar Sesión'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
