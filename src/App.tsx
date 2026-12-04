import { useEffect, useState } from 'react';
import { CapturesDatabaseView } from './components/CapturesDatabaseView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MethodologyView } from './components/MethodologyView';
import { Navbar } from './components/Navbar';
import { TestResultsView } from './components/TestResultsView';
import { TestRunnerView } from './components/TestRunnerView';
import { TestSetupView } from './components/TestSetupView';
import { FirebaseProvider, useFirebase } from './contexts/FirebaseContext';
import { getItemsForMode } from './engine/ravenItems';
import { calculateRavenResult } from './engine/scoring';
import {
  ActiveSessionDraft,
  clearSessionDraft,
  loadSessionDraft,
} from './engine/sessionDraft';
import {
  AppView,
  CalculatedTestResult,
  MatrixItem,
  SessionConfig,
} from './types/raven';

function AppShell() {
  const { user, authReady } = useFirebase();
  const [view, setView] = useState<AppView>('setup');
  const [activeConfig, setActiveConfig] = useState<SessionConfig | null>(null);
  const [activeItems, setActiveItems] = useState<MatrixItem[]>([]);
  const [activeDraft, setActiveDraft] = useState<ActiveSessionDraft | null>(null);
  const [pendingDraft, setPendingDraft] = useState<ActiveSessionDraft | null>(null);
  const [lastResult, setLastResult] = useState<CalculatedTestResult | null>(null);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setPendingDraft(null);
      return;
    }
    setPendingDraft(loadSessionDraft(user.uid));
  }, [authReady, user, view]);

  const handleStartTest = (config: SessionConfig) => {
    if (user) {
      clearSessionDraft(user.uid);
    }
    const items = getItemsForMode(config.mode);
    setActiveDraft(null);
    setPendingDraft(null);
    setActiveConfig(config);
    setActiveItems(items);
    setLastResult(null);
    setView('testing');
  };

  const handleResumeDraft = (draft: ActiveSessionDraft) => {
    const items = getItemsForMode(draft.config.mode);
    setActiveConfig(draft.config);
    setActiveItems(items);
    setActiveDraft(draft);
    setLastResult(null);
    setView('testing');
  };

  const handleDiscardDraft = () => {
    if (user) {
      clearSessionDraft(user.uid);
    }
    setPendingDraft(null);
    setActiveDraft(null);
  };

  const handleCompleteTest = (
    answers: Record<string, number>,
    latenciesMs: Record<string, number>,
    totalDurationMs: number
  ) => {
    if (!activeConfig) return;
    if (user) {
      clearSessionDraft(user.uid);
    }
    setActiveDraft(null);
    setPendingDraft(null);
    const calculated = calculateRavenResult(
      activeItems,
      answers,
      latenciesMs,
      activeConfig,
      totalDurationMs
    );
    setLastResult(calculated);
    setView('results');
  };

  const handleAbortTest = () => {
    if (user) {
      clearSessionDraft(user.uid);
    }
    setActiveDraft(null);
    setPendingDraft(null);
    setView('setup');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <Navbar
        activeView={view}
        onNavigate={setView}
        isTesting={view === 'testing'}
      />

      <div className="flex-1">
        {view === 'setup' && (
          <TestSetupView
            pendingDraft={pendingDraft}
            onStartTest={handleStartTest}
            onResumeDraft={handleResumeDraft}
            onDiscardDraft={handleDiscardDraft}
            onOpenDatabase={() => setView('database')}
          />
        )}

        {view === 'testing' && activeConfig && (
          <TestRunnerView
            userId={user?.uid}
            config={activeConfig}
            items={activeItems}
            initialDraft={activeDraft}
            onComplete={handleCompleteTest}
            onAbort={handleAbortTest}
          />
        )}

        {view === 'results' && activeConfig && lastResult && (
          <TestResultsView
            config={activeConfig}
            result={lastResult}
            onNewTest={() => setView('setup')}
            onOpenDatabase={() => setView('database')}
          />
        )}

        {view === 'database' && (
          <CapturesDatabaseView onStartNewTest={() => setView('setup')} />
        )}

        {view === 'methodology' && (
          <MethodologyView onStartNew={() => setView('setup')} />
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <AppShell />
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
