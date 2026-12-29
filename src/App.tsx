import { useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import type { DefaultHuntConfig, StudentSession } from './types';
import { auth, signInTeacher, signOutTeacher, testConnection } from './lib/firebase';
import { fetchDefaultHuntConfig, joinHuntAsTeam } from './lib/firestoreApi';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingView } from './components/LandingView';
import { OfflineIndicator } from './components/PWAControls';
import { GUEST_HUNT_ID } from './data/ciudadDeCine';
import { GUEST_PROGRESS_KEY, StudentPlayer } from './components/StudentPlayer';
import { TeacherStudio } from './components/TeacherStudio';

const SESSION_KEY = 'fieldquest_student_session_v1';
const LAST_MODE_KEY = 'fieldquest_last_play_mode_v1';
const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

const DEFAULT_GUEST_SESSION: StudentSession = {
  huntId: GUEST_HUNT_ID,
  huntCode: 'INVITA',
  teamId: 'guest',
  teamName: 'Invitado',
  sessionToken: 'guest',
  isGuest: true,
};

function makeGuestSession(config: DefaultHuntConfig | null): StudentSession {
  if (!config) return DEFAULT_GUEST_SESSION;
  return {
    huntId: config.huntId,
    huntCode: config.joinCode,
    teamId: 'guest',
    teamName: 'Invitado',
    sessionToken: 'guest',
    isGuest: true,
  };
}

type AppView = 'landing' | 'teacher' | 'student';
type PlayMode = 'team' | 'guest';

function hasStoredGuestProgress(): boolean {
  try {
    return Boolean(localStorage.getItem(GUEST_PROGRESS_KEY));
  } catch {
    return false;
  }
}

function loadStoredLastMode(): PlayMode | null {
  try {
    const val = localStorage.getItem(LAST_MODE_KEY);
    return val === 'guest' || val === 'team' ? val : null;
  } catch {
    return null;
  }
}

function loadStoredSession(): StudentSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudentSession;
    if (parsed.huntId && parsed.teamId && parsed.sessionToken) return parsed;
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [teacher, setTeacher] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [view, setView] = useState<AppView>('landing');
  const [studentSession, setStudentSession] = useState<StudentSession | null>(() =>
    loadStoredSession()
  );
  const [defaultHuntConfig, setDefaultHuntConfig] = useState<DefaultHuntConfig | null>(null);
  const [guestSaved, setGuestSaved] = useState<boolean>(() => hasStoredGuestProgress());
  const [activeMode, setActiveMode] = useState<PlayMode>('team');
  const [lastMode, setLastMode] = useState<PlayMode | null>(() => loadStoredLastMode());
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    void testConnection();
    void fetchDefaultHuntConfig().then((cfg) => setDefaultHuntConfig(cfg));
    const unsub = onAuthStateChanged(auth, (u) => {
      setTeacher(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const handleTeacherSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInTeacher();
      setView('teacher');
    } catch (err) {
      console.error('Sign-in failed:', err);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleTeacherSignOut = async () => {
    await signOutTeacher();
    setView('landing');
  };

  const handleJoinHunt = async (code: string, teamName: string) => {
    const result = await joinHuntAsTeam(code, teamName);
    const nextSession: StudentSession = {
      huntId: result.hunt.id,
      huntCode: result.hunt.joinCode,
      teamId: result.team.id,
      teamName: result.team.name,
      sessionToken: result.sessionToken,
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
    localStorage.setItem(LAST_MODE_KEY, 'team');
    setStudentSession(nextSession);
    setActiveMode('team');
    setLastMode('team');
    setView('student');
  };

  const handleStartGuest = () => {
    try {
      localStorage.removeItem(GUEST_PROGRESS_KEY);
      localStorage.setItem(LAST_MODE_KEY, 'guest');
    } catch {
      // ignore storage errors
    }
    setGuestSaved(true);
    setActiveMode('guest');
    setLastMode('guest');
    setView('student');
  };

  const handleLeaveStudent = () => {
    setGuestSaved(hasStoredGuestProgress());
    setView('landing');
  };

  const guestSession = makeGuestSession(defaultHuntConfig);

  const resumableSession: StudentSession | null =
    lastMode === 'guest' && guestSaved
      ? guestSession
      : studentSession
        ? studentSession
        : guestSaved
          ? guestSession
          : null;

  const handleResumeSession = () => {
    if (!resumableSession) return;
    setActiveMode(resumableSession.isGuest ? 'guest' : 'team');
    setView('student');
  };

  const activeSession: StudentSession | null =
    activeMode === 'guest' ? guestSession : studentSession;

  const content = !authReady ? (
    <div className="min-h-screen bg-[#FAF7EE] flex items-center justify-center gap-2 text-[#57524A]">
      <Loader2 className="w-5 h-5 animate-spin text-[#7A5900]" />
      <span className="text-sm">Abriendo Caza del tesoro…</span>
    </div>
  ) : view === 'teacher' && teacher ? (
    <TeacherStudio
      user={teacher}
      onExit={() => setView('landing')}
      onSignOut={handleTeacherSignOut}
      onDefaultHuntChanged={setDefaultHuntConfig}
    />
  ) : view === 'student' && activeSession ? (
    <StudentPlayer session={activeSession} onLeave={handleLeaveStudent} />
  ) : (
    <LandingView
      onJoinHunt={handleJoinHunt}
      onStartGuest={handleStartGuest}
      onTeacherSignIn={handleTeacherSignIn}
      teacherEmail={teacher?.email}
      onOpenTeacherStudio={teacher ? () => setView('teacher') : undefined}
      existingSession={
        resumableSession
          ? {
              huntCode: resumableSession.huntCode,
              teamName: resumableSession.teamName,
              isGuest: resumableSession.isGuest,
            }
          : null
      }
      onResumeSession={resumableSession ? handleResumeSession : undefined}
      authBusy={authBusy}
    />
  );

  return (
    <ErrorBoundary>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Se ha alcanzado el límite de cuota de Google Maps Platform. Si eres el propietario de la app, visita el{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              sitio para desarrolladores de Maps
            </a>{' '}
            para actualizar tu cuenta.
          </span>
        </div>
      )}

      {MAPS_API_KEY ? (
        <APIProvider apiKey={MAPS_API_KEY} language="es" region="ES">{content}</APIProvider>
      ) : (
        content
      )}

      <OfflineIndicator />
    </ErrorBoundary>
  );
}
