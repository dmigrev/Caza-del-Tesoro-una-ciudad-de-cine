import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Lightbulb,
  Loader2,
  Lock,
  LogOut,
  Map as MapIcon,
  Navigation,
  ScrollText,
  Sun,
  Unlock,
  X,
} from 'lucide-react';
import type {
  HuntDoc,
  LatLngPoint,
  StageDoc,
  StudentSession,
  SubmissionDoc,
  TeamDoc,
} from '../types';
import {
  fetchActiveHunt,
  fetchStages,
  submitStageTask,
  subscribeTeam,
  subscribeTeamSubmissions,
  updateTeamLocation,
} from '../lib/firestoreApi';
import { formatDistance, haversineDistanceMeters, isInsideStageGeofence } from '../lib/geo';
import { compressPhotoFile, formatBytes, type CompressedPhoto } from '../lib/image';
import { useWakeLock } from '../hooks/usePWAInstall';
import { FieldMap, stageDocToMapStage } from './FieldMap';
import { buildGuestCineHunt, GUEST_HUNT_ID } from '../data/ciudadDeCine';
import {
  DossierView,
  getStageDossierProgress,
  type DossierMap,
} from './DossierView';
import { StageImagesGallery } from './StageImagesGallery';

export const GUEST_PROGRESS_KEY = 'fieldquest_guest_progress_v1';

interface GuestProgressPayload {
  huntId: string;
  team: TeamDoc;
  submissions: SubmissionDoc[];
}

function createInitialGuestTeam(huntId: string, centerLat: number, centerLng: number): TeamDoc {
  return {
    id: 'guest',
    huntId,
    name: 'Invitado',
    sessionToken: 'guest',
    currentStageIndex: 0,
    completedStageIds: [],
    score: 0,
    pendingReviews: 0,
    lastKnownDistanceM: -1,
    lastLat: centerLat,
    lastLng: centerLng,
    status: 'playing',
  };
}

function loadGuestProgress(huntId: string, centerLat: number, centerLng: number): GuestProgressPayload {
  try {
    const raw = localStorage.getItem(GUEST_PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GuestProgressPayload>;
      const matchesHunt =
        parsed.huntId === huntId || (!parsed.huntId && huntId === GUEST_HUNT_ID);
      if (matchesHunt && parsed.team && Array.isArray(parsed.submissions)) {
        return {
          huntId,
          team: parsed.team,
          submissions: parsed.submissions,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    huntId,
    team: createInitialGuestTeam(huntId, centerLat, centerLng),
    submissions: [],
  };
}

function saveGuestProgress(payload: GuestProgressPayload): void {
  try {
    localStorage.setItem(GUEST_PROGRESS_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

interface StudentPlayerProps {
  session: StudentSession;
  onLeave: () => void;
}

type PlayerTab = 'map' | 'clue' | 'dossier' | 'log';

export const StudentPlayer: React.FC<StudentPlayerProps> = ({ session, onLeave }) => {
  const [hunt, setHunt] = useState<HuntDoc | null>(null);
  const [stages, setStages] = useState<StageDoc[]>([]);
  const [team, setTeam] = useState<TeamDoc | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<PlayerTab>('map');

  // GPS state
  const [userLoc, setUserLoc] = useState<LatLngPoint | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const lastSyncRef = useRef<{ time: number; loc: LatLngPoint | null }>({ time: 0, loc: null });
  const wakeLock = useWakeLock();

  // Task Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [selectedOpt, setSelectedOpt] = useState<number>(-1);
  const [photo, setPhoto] = useState<CompressedPhoto | null>(null);
  const [photoCaption, setPhotoCaption] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{
    message: string;
    detail?: string;
    tone: 'ok' | 'warn';
  } | null>(null);
  const [lastSubmittedStageId, setLastSubmittedStageId] = useState<string | null>(null);

  // Lifted dossier state so stage progression requires BOTH task completion AND full dossier checklist
  const dossierStorageKey = `fieldquest_dossier_${hunt?.id ?? session.huntId}_${session.teamId}`;
  const [dossierEntries, setDossierEntries] = useState<DossierMap>(() => {
    try {
      const raw = window.localStorage.getItem(
        `fieldquest_dossier_${session.huntId}_${session.teamId}`
      );
      return raw ? (JSON.parse(raw) as DossierMap) : {};
    } catch {
      return {};
    }
  });
  const [dossierFocusStageId, setDossierFocusStageId] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(dossierStorageKey, JSON.stringify(dossierEntries));
    } catch {
      // ignore storage errors
    }
  }, [dossierStorageKey, dossierEntries]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load hunt & stages once on mount (supports both live Firestore hunts and fallback built-in guest hunt)
  useEffect(() => {
    if (session.isGuest && session.huntId === GUEST_HUNT_ID) {
      const { hunt: guestHunt, stages: guestStages } = buildGuestCineHunt();
      const saved = loadGuestProgress(guestHunt.id, guestHunt.centerLat, guestHunt.centerLng);
      setHunt(guestHunt);
      setStages(guestStages);
      setTeam(saved.team);
      setSubmissions(saved.submissions);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([fetchActiveHunt(session.huntId), fetchStages(session.huntId)])
      .then(([h, s]) => {
        if (cancelled) return;
        if (!h || (session.isGuest && h.status !== 'active')) {
          setError('Esta caza del tesoro ya no está disponible.');
          return;
        }
        setHunt(h);
        setStages(s);
        if (session.isGuest) {
          const saved = loadGuestProgress(h.id, h.centerLat, h.centerLng);
          setTeam(saved.team);
          setSubmissions(saved.submissions);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            session.isGuest
              ? 'La caza predeterminada no está abierta ahora mismo. Inténtalo de nuevo más tarde.'
              : err instanceof Error
                ? err.message
                : 'No se pudo cargar la caza.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session.huntId, session.isGuest]);

  // Live team & submissions subscriptions (skip for guest mode)
  useEffect(() => {
    if (session.isGuest) return;
    const u1 = subscribeTeam(session.huntId, session.teamId, setTeam);
    const u2 = subscribeTeamSubmissions(session.huntId, session.teamId, setSubmissions);
    return () => {
      u1();
      u2();
    };
  }, [session.huntId, session.teamId, session.isGuest]);

  // Active stage calculation: advance ONLY after task is resolved AND all dossier checks are marked
  const completedIds = useMemo(() => team?.completedStageIds ?? [], [team]);
  const fullyCompletedIds = useMemo(
    () =>
      stages
        .filter(
          (s) =>
            completedIds.includes(s.id) &&
            getStageDossierProgress(dossierEntries[s.id]).complete
        )
        .map((s) => s.id),
    [stages, completedIds, dossierEntries]
  );

  const activeStage = useMemo(() => {
    if (stages.length === 0) return null;
    const next = stages.find(
      (s) =>
        !completedIds.includes(s.id) ||
        !getStageDossierProgress(dossierEntries[s.id]).complete
    );
    return next ?? null;
  }, [stages, completedIds, dossierEntries]);

  const activeStageTaskDone = activeStage ? completedIds.includes(activeStage.id) : false;
  const activeStageDossier = getStageDossierProgress(
    activeStage ? dossierEntries[activeStage.id] : undefined
  );

  const geofenceStatus = useMemo(() => {
    if (!activeStage || !userLoc) return { inside: false, distanceMeters: -1 };
    return isInsideStageGeofence(userLoc, activeStage);
  }, [activeStage, userLoc]);

  const canUnlock = geofenceStatus.inside || Boolean(hunt?.allowManualCheckIn);

  // Watch live device GPS
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('La ubicación no está disponible en este dispositivo.');
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nextLoc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLoc(nextLoc);
        setGpsAccuracy(Math.round(pos.coords.accuracy));
        setGpsError(null);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError('El acceso a la ubicación está bloqueado. Activa el GPS en los ajustes del navegador Android para desbloquear paradas automáticamente.');
        } else {
          setGpsError('Esperando una señal GPS estable en el exterior…');
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // Throttle live position writes to Firestore (every >= 30s and >= 15m moved)
  useEffect(() => {
    if (session.isGuest || !hunt || !team || !activeStage || !userLoc) return;
    const now = Date.now();
    const elapsed = now - lastSyncRef.current.time;
    const moved = lastSyncRef.current.loc
      ? haversineDistanceMeters(lastSyncRef.current.loc, userLoc)
      : Infinity;
    if (elapsed < 30000 || moved < 15) return;

    lastSyncRef.current = { time: now, loc: userLoc };
    void updateTeamLocation(hunt.id, team, userLoc.lat, userLoc.lng, geofenceStatus.distanceMeters);
  }, [session.isGuest, hunt, team, activeStage, userLoc, geofenceStatus.distanceMeters]);

  const mapStages = useMemo(() => {
    return stages.map((st) => {
      if (fullyCompletedIds.includes(st.id)) return stageDocToMapStage(st, 'completed');
      if (activeStage?.id === st.id) return stageDocToMapStage(st, 'active');
      return stageDocToMapStage(st, 'locked');
    });
  }, [stages, fullyCompletedIds, activeStage]);

  const handlePhotoChange = async (file: File) => {
    setCompressing(true);
    setSubmitResult(null);
    try {
      const compressed = await compressPhotoFile(file);
      setPhoto(compressed);
    } catch (err) {
      setSubmitResult({
        message: err instanceof Error ? err.message : 'No se pudo procesar la foto.',
        tone: 'warn',
      });
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmitTask = async () => {
    if (!hunt || !team || !activeStage) return;
    const needsMcq = activeStage.taskType === 'mcq' || activeStage.taskType === 'mcq_and_photo';
    const needsPhoto = activeStage.taskType === 'photo' || activeStage.taskType === 'mcq_and_photo';
    if (needsMcq && selectedOpt < 0) {
      setSubmitResult({ message: 'Selecciona una respuesta primero.', tone: 'warn' });
      return;
    }
    if (needsPhoto && !photo) {
      setSubmitResult({ message: 'Haz o sube una foto antes de enviar.', tone: 'warn' });
      return;
    }

    setSubmitting(true);
    setSubmitResult(null);
    try {
      if (session.isGuest) {
        const isCorrect = needsMcq ? selectedOpt === activeStage.mcqCorrectIndex : true;
        const pointsAwarded = needsMcq
          ? isCorrect
            ? activeStage.points
            : needsPhoto
              ? Math.round(activeStage.points * 0.5)
              : 0
          : activeStage.points;
        const submission: SubmissionDoc = {
          id: `guest_sub_${activeStage.id}_${Date.now()}`,
          huntId: hunt.id,
          teamId: team.id,
          teamName: team.name,
          stageId: activeStage.id,
          stageTitle: activeStage.title,
          stageOrder: activeStage.order,
          type: activeStage.taskType,
          checkInMethod: geofenceStatus.inside ? 'gps' : 'manual',
          distanceMeters: geofenceStatus.distanceMeters >= 0 ? Math.round(geofenceStatus.distanceMeters) : 0,
          selectedOptionIndex: needsMcq ? selectedOpt : -1,
          isCorrect,
          hasPhoto: Boolean(photo && needsPhoto),
          photoId: '',
          photoCaption: photoCaption.trim(),
          pointsAwarded,
          maxPoints: activeStage.points,
          reviewStatus: 'approved',
          teacherFeedback: '',
        };
        const alreadyDone = team.completedStageIds.includes(activeStage.id);
        const nextCompleted = alreadyDone
          ? team.completedStageIds
          : [...team.completedStageIds, activeStage.id];
        const nextTeam: TeamDoc = {
          ...team,
          completedStageIds: nextCompleted,
          currentStageIndex: Math.min(stages.length, Math.max(team.currentStageIndex, activeStage.order + 1)),
          score: team.score + (alreadyDone ? 0 : pointsAwarded),
          lastKnownDistanceM: submission.distanceMeters,
          status: nextCompleted.length >= stages.length ? 'finished' : 'playing',
        };
        const nextSubmissions = [...submissions, submission].sort((a, b) => a.stageOrder - b.stageOrder);
        const submittedDossier = getStageDossierProgress(dossierEntries[activeStage.id]);
        setTeam(nextTeam);
        setSubmissions(nextSubmissions);
        setLastSubmittedStageId(activeStage.id);
        saveGuestProgress({ huntId: hunt.id, team: nextTeam, submissions: nextSubmissions });

        const expl = activeStage.mcqExplanation;
        if (needsMcq && !isCorrect) {
          setSubmitResult({
            message: 'Respuesta registrada — no era la correcta.',
            detail: expl || undefined,
            tone: 'warn',
          });
        } else if (needsPhoto) {
          setSubmitResult({
            message: `¡Etapa completada en modo invitado! · +${pointsAwarded} puntos`,
            detail: submittedDossier.complete
              ? 'Tu foto y comentario quedan registrados en este dispositivo.'
              : `Ahora completa las ${submittedDossier.total} casillas del dossier (${submittedDossier.done}/${submittedDossier.total}) para pasar al siguiente escenario.`,
            tone: 'ok',
          });
        } else {
          setSubmitResult({
            message: `Etapa superada · +${pointsAwarded} puntos`,
            detail: submittedDossier.complete
              ? expl || undefined
              : `Ahora marca las ${submittedDossier.total} casillas del dossier (${submittedDossier.done}/${submittedDossier.total}) para pasar al siguiente escenario.`,
            tone: 'ok',
          });
        }

        setSelectedOpt(-1);
        setPhoto(null);
        setPhotoCaption('');
        setShowHint(false);
        return;
      }

      const res = await submitStageTask({
        hunt,
        team,
        stage: activeStage,
        totalStages: stages.length,
        checkInMethod: geofenceStatus.inside ? 'gps' : 'manual',
        distanceMeters: geofenceStatus.distanceMeters >= 0 ? geofenceStatus.distanceMeters : 0,
        selectedOptionIndex: selectedOpt,
        photo,
        photoCaption,
      });

      const expl = activeStage.mcqExplanation;
      const submittedDossier = getStageDossierProgress(dossierEntries[activeStage.id]);
      setLastSubmittedStageId(activeStage.id);
      if (res.reviewStatus === 'pending') {
        setSubmitResult({
          message: '¡Enviada! Tu foto está esperando la revisión del profesor.',
          detail: !submittedDossier.complete
            ? `Marca las ${submittedDossier.total} casillas del dossier (${submittedDossier.done}/${submittedDossier.total}) para pasar al siguiente escenario.`
            : hunt.advanceOnPhotoSubmit
            ? 'La siguiente pista ya está desbloqueada para que podáis seguir caminando.'
            : expl || undefined,
          tone: 'ok',
        });
      } else if (needsMcq && !res.isCorrect) {
        setSubmitResult({
          message: 'Respuesta registrada — no era la correcta.',
          detail: expl || undefined,
          tone: 'warn',
        });
      } else {
        setSubmitResult({
          message: `Etapa superada · +${res.pointsAwarded} puntos`,
          detail: !submittedDossier.complete
            ? `Marca las ${submittedDossier.total} casillas del dossier (${submittedDossier.done}/${submittedDossier.total}) para pasar al siguiente escenario.`
            : expl || undefined,
          tone: 'ok',
        });
      }

      setSelectedOpt(-1);
      setPhoto(null);
      setPhotoCaption('');
      setShowHint(false);
    } catch (err) {
      setSubmitResult({
        message: err instanceof Error ? err.message : 'Error al enviar — comprueba la conexión e inténtalo de nuevo.',
        tone: 'warn',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF7EE] flex flex-col items-center justify-center gap-3 text-[#57524A]">
        <Loader2 className="w-6 h-6 animate-spin text-[#7A5900]" />
        <p className="text-sm">Cargando recorrido…</p>
      </div>
    );
  }

  if (error || !hunt) {
    return (
      <div className="min-h-screen bg-[#FAF7EE] flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white border border-[#E4DDCB] rounded-2xl p-6 text-center space-y-4">
          <p className="text-base font-semibold text-[#262626]">{error || 'Caza no disponible'}</p>
          <button
            type="button"
            onClick={onLeave}
            className="w-full min-h-[44px] rounded-xl bg-[#FED560] text-[#262626] text-sm font-medium"
          >
            Volver al inicio
          </button>
        </div>
      </div>
    );
  }

  const allDone = stages.length > 0 && !activeStage;

  return (
    <div className="min-h-screen h-[100dvh] w-full max-w-full overflow-x-clip bg-[#FAF7EE] text-[#262626] flex flex-col overflow-hidden">
      {/* Compact 52px top bar (keeps aggregate sticky chrome <= 15% of phone screen) */}
      <header className="h-[52px] shrink-0 border-b-2 border-[#FED560] bg-white/95 backdrop-blur-sm px-3 sm:px-5 flex items-center justify-between gap-3 z-30">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#262626] truncate leading-tight">
            {hunt.title}
          </p>
          <p className="text-[11px] text-[#57524A] truncate font-mono tabular-nums">
            {session.teamName} · {team?.score ?? 0} pts · {fullyCompletedIds.length}/{stages.length}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {wakeLock.supported && (
            <button
              type="button"
              onClick={() => void wakeLock.toggle()}
              aria-label="Mantener pantalla encendida"
              title="Mantener la pantalla encendida en exterior"
              className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg ${
                wakeLock.active ? 'bg-[#FFF3CC] text-[#7A5900]' : 'text-[#57524A] hover:bg-[#F2ECE0]'
              }`}
            >
              <Sun className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onLeave}
            aria-label="Salir de la caza"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#57524A] hover:bg-[#F2ECE0]"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 relative overflow-hidden">
        {tab === 'map' && (
          <div className="w-full h-full relative">
            <FieldMap
              center={
                activeStage
                  ? { lat: activeStage.lat, lng: activeStage.lng }
                  : { lat: hunt.centerLat, lng: hunt.centerLng }
              }
              zoom={16}
              stages={mapStages}
              userLocation={userLoc}
              selectedStageId={activeStage?.id ?? null}
              fitBoundsTrigger={`player_${hunt.id}_${stages.length}`}
              className="w-full h-full"
            />

            {/* Floating Active Stage Card (above bottom bar) */}
            <div className="absolute left-3 right-3 bottom-3 sm:left-5 sm:right-auto sm:w-[380px] z-20">
              {allDone ? (
                <div className="bg-white/95 backdrop-blur-md border border-[#C99B1D]/30 rounded-2xl p-4 shadow-lg">
                  <div className="flex items-center gap-2 text-[#7A5900] font-semibold text-sm">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>¡Recorrido completado!</span>
                  </div>
                  <p className="text-xs text-[#57524A] mt-1">
                    Puntuación final: <strong className="font-mono text-[#262626] tabular-nums">{team?.score ?? 0} puntos</strong>. Revisa <strong>Dossier</strong> para copiar vuestro book de localizaciones y <strong>Registro</strong> para ver las correcciones del profesor.
                  </p>
                </div>
              ) : activeStage ? (
                <div className="bg-white/95 backdrop-blur-md border border-[#E4DDCB] rounded-2xl p-4 shadow-lg space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-mono text-[#57524A] tabular-nums">
                        Etapa {activeStage.order + 1} de {stages.length} · {activeStage.points} pts
                      </p>
                      <h2 className="text-base font-semibold text-[#262626] truncate">
                        {activeStage.title}
                      </h2>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium shrink-0 ${
                        geofenceStatus.inside ? 'text-[#7A5900]' : 'text-[#9A5B13]'
                      }`}
                    >
                      {geofenceStatus.inside ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      {geofenceStatus.inside
                        ? 'En zona'
                        : geofenceStatus.distanceMeters >= 0
                        ? formatDistance(geofenceStatus.distanceMeters)
                        : 'GPS…'}
                    </span>
                  </div>

                  {gpsError && (
                    <p className="text-[11px] text-[#9A5B13] leading-snug">{gpsError}</p>
                  )}

                  {gpsAccuracy !== null && !gpsError && (
                    <p className="text-[11px] font-mono text-[#57524A] tabular-nums inline-flex items-center gap-1">
                      <Navigation className="w-3 h-3" />
                      Precisión GPS ±{gpsAccuracy} m
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium">
                    <span className={activeStageTaskDone ? 'text-[#7A5900]' : 'text-[#57524A]'}>
                      {activeStageTaskDone ? '✓ Tarea resuelta' : '○ Tarea pendiente'}
                    </span>
                    <span className={activeStageDossier.complete ? 'text-[#7A5900]' : 'text-[#57524A]'}>
                      {activeStageDossier.complete
                        ? `✓ Dossier (${activeStageDossier.done}/${activeStageDossier.total})`
                        : `○ Dossier (${activeStageDossier.done}/${activeStageDossier.total})`}
                    </span>
                  </div>

                  <p className="text-xs text-[#57524A] leading-snug">
                    {activeStageTaskDone && !activeStageDossier.complete
                      ? '¡Tarea resuelta! Marca todas las casillas en el dossier para pasar al siguiente escenario.'
                      : geofenceStatus.inside
                      ? '¡Ya estás en el sitio! Pulsa «Manda tu ubicación» y completa el dossier.'
                      : hunt.allowManualCheckIn
                      ? '1. Lee la siguiente pista. 2. Al llegar, pulsa «Manda tu ubicación» y completa el dossier.'
                      : 'Lee la pista y acércate a la zona marcada en el plano para desbloquear esta etapa.'}
                  </p>

                  {activeStageTaskDone && !activeStageDossier.complete ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDossierFocusStageId(activeStage.id);
                        setTab('dossier');
                      }}
                      className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FED560] px-3 py-2 text-xs font-semibold text-[#262626] hover:bg-[#F2C541]"
                    >
                      <ClipboardCheck className="w-4 h-4 shrink-0" />
                      <span>
                        Completar dossier ({activeStageDossier.done}/{activeStageDossier.total})
                      </span>
                    </button>
                  ) : (
                    <div className="flex items-stretch gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('clue')}
                        className="min-h-[44px] flex-1 inline-flex items-center justify-center rounded-xl border border-[#E4DDCB] bg-white px-2.5 py-2 text-xs font-medium text-[#262626] text-center leading-tight hover:bg-[#F2ECE0]"
                      >
                        Lee la siguiente pista
                      </button>
                      <button
                        type="button"
                        disabled={!canUnlock}
                        onClick={() => {
                          setSubmitResult(null);
                          setDrawerOpen(true);
                        }}
                        className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FED560] px-2.5 py-2 text-xs font-medium text-[#262626] text-center leading-tight hover:bg-[#F2C541] disabled:opacity-45"
                      >
                        {canUnlock && <Check className="w-4 h-4 shrink-0" />}
                        <span>{canUnlock ? 'Manda tu ubicación' : 'Acércate más'}</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        )}

        {tab === 'clue' && (
          <div className="h-full overflow-y-auto p-5 max-w-2xl mx-auto space-y-5 pb-10">
            {allDone ? (
              <div className="bg-white border border-[#E4DDCB] rounded-2xl p-8 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#7A5900] mx-auto" />
                <h2 className="text-2xl font-semibold">Todas las etapas completadas</h2>
                <p className="text-sm text-[#57524A]">
                  Habéis completado todas las paradas de <strong>{hunt.title}</strong> con{' '}
                  <strong className="font-mono text-[#7A5900] tabular-nums">{team?.score ?? 0}</strong> puntos.
                </p>
              </div>
            ) : activeStage ? (
              <>
                <div className="bg-white border border-[#E4DDCB] rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between text-xs font-mono text-[#57524A] tabular-nums">
                    <span>
                      Etapa {activeStage.order + 1} / {stages.length}
                    </span>
                    <span>{activeStage.points} pts</span>
                  </div>
                  <h2 className="text-2xl font-semibold text-[#262626]">{activeStage.title}</h2>
                  <p className="text-base text-[#262626] leading-relaxed whitespace-pre-wrap">
                    {activeStage.clue}
                  </p>

                  <StageImagesGallery
                    huntId={hunt.id}
                    stageId={activeStage.id}
                    imageIds={activeStage.clueImageIds}
                    imageUrls={activeStage.clueImageUrls}
                  />

                  {activeStage.hint && (
                    <div className="pt-2 border-t border-[#F2ECE0]">
                      {showHint ? (
                        <p className="text-sm text-[#9A5B13] bg-[#FBF1E1] rounded-xl p-3.5">
                          <strong>Ayuda:</strong> {activeStage.hint}
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowHint(true)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-medium text-[#9A5B13] hover:underline"
                        >
                          <Lightbulb className="w-4 h-4" />
                          ¿Necesitas una ayuda?
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="bg-white border border-[#E4DDCB] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                        geofenceStatus.inside
                          ? 'bg-[#FFF3CC] text-[#7A5900]'
                          : 'bg-[#FBF1E1] text-[#9A5B13]'
                      }`}
                    >
                      <Compass className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#262626]">
                        {geofenceStatus.inside
                          ? 'Dentro de la zona GPS'
                          : geofenceStatus.distanceMeters >= 0
                          ? `A ${formatDistance(geofenceStatus.distanceMeters)} del punto`
                          : 'Localizando mediante GPS…'}
                      </p>
                      <p className="text-xs text-[#57524A] leading-snug">
                        {activeStageTaskDone && !activeStageDossier.complete
                          ? `¡Tarea resuelta! Completa las ${activeStageDossier.total} casillas del dossier (${activeStageDossier.done}/${activeStageDossier.total}) para pasar al siguiente escenario.`
                          : geofenceStatus.inside
                          ? '¡Ya estás en el sitio! Ve al Plano para pulsar «Manda tu ubicación» y resolver la prueba.'
                          : hunt.allowManualCheckIn
                          ? 'Cuando llegues al lugar descrito, ve al Plano para pulsar «Manda tu ubicación» y completar el dossier.'
                          : `Ve al Plano y acércate a la zona objetivo (${activeStage.polygonWkt ? 'área importada' : `radio de ${activeStage.radiusMeters} m`}) para mandar tu ubicación.`}
                      </p>
                    </div>
                  </div>
                  {activeStageTaskDone && !activeStageDossier.complete ? (
                    <button
                      type="button"
                      onClick={() => {
                        setDossierFocusStageId(activeStage.id);
                        setTab('dossier');
                      }}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#FED560] text-[#262626] text-xs font-semibold whitespace-nowrap shrink-0 hover:bg-[#F2C541]"
                    >
                      <ClipboardCheck className="w-4 h-4 shrink-0" />
                      <span>
                        Completar dossier ({activeStageDossier.done}/{activeStageDossier.total})
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setTab('map')}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#FED560] text-[#262626] text-xs font-medium whitespace-nowrap shrink-0 hover:bg-[#F2C541]"
                    >
                      <MapIcon className="w-4 h-4 shrink-0" />
                      <span>Ir al Plano</span>
                    </button>
                  )}
                </div>
              </>
            ) : null}
          </div>
        )}

        {tab === 'dossier' && (
          <DossierView
            huntTitle={hunt.title}
            teamName={session.teamName}
            stages={stages}
            entries={dossierEntries}
            onEntriesChange={setDossierEntries}
            taskCompletedIds={completedIds}
            activeStageId={activeStage?.id ?? null}
            focusStageId={dossierFocusStageId}
            onGoToNextClue={() => {
              setDossierFocusStageId(null);
              setTab('clue');
            }}
            onGoToTask={() => setTab('clue')}
          />
        )}

        {tab === 'log' && (
          <div className="h-full overflow-y-auto p-5 max-w-2xl mx-auto space-y-4 pb-10">
            <h2 className="text-2xl font-semibold text-[#262626]">Registro del equipo</h2>
            {submissions.length === 0 ? (
              <div className="bg-white border border-[#E4DDCB] rounded-2xl p-8 text-center text-sm text-[#57524A]">
                Todavía no hay etapas completadas. Dirígete a la Etapa 1 en el plano para empezar.
              </div>
            ) : (
              <div className="bg-white border border-[#E4DDCB] rounded-2xl divide-y divide-[#F2ECE0]">
                {submissions.map((sub) => (
                  <div key={sub.id} className="p-4 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-[#262626]">
                        {sub.stageOrder + 1}. {sub.stageTitle}
                      </p>
                      <span className="font-mono text-xs font-semibold text-[#7A5900] shrink-0 tabular-nums">
                        {sub.pointsAwarded}/{sub.maxPoints}
                      </span>
                    </div>
                    <p className="text-xs text-[#57524A]">
                      {sub.reviewStatus === 'approved'
                        ? 'Aprobada'
                        : sub.reviewStatus === 'retry_requested'
                        ? 'El profesor ha pedido repetirla'
                        : 'Foto esperando revisión del profesor'}
                      {' · '}
                      {sub.checkInMethod === 'gps'
                        ? 'Ubicación GPS verificada'
                        : 'Ubicación enviada manualmente'}
                    </p>
                    {sub.teacherFeedback && (
                      <p className="text-xs text-[#262626] bg-[#FAF7EE] rounded-lg p-2.5 mt-1">
                        <strong>Profesor:</strong> {sub.teacherFeedback}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Fixed 64px Bottom Navigation Bar (Natural Thumb Zone) */}
      <nav
        aria-label="Navegación del recorrido"
        className="h-16 shrink-0 pb-safe border-t border-[#E4DDCB] bg-white/95 backdrop-blur-md grid grid-cols-4 items-center z-30"
      >
        {(
          [
            { id: 'map', label: 'Plano', icon: MapIcon },
            { id: 'clue', label: 'Prueba', icon: Compass },
            { id: 'dossier', label: 'Dossier', icon: ClipboardCheck },
            { id: 'log', label: 'Registro', icon: ScrollText },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active ? 'text-[#7A5900]' : 'text-[#57524A]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Slide-Up Stage Task Drawer */}
      {drawerOpen && activeStage && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center">
          <div className="w-full max-w-lg max-h-[90dvh] bg-white rounded-t-3xl sm:rounded-2xl border border-[#E4DDCB] shadow-2xl flex flex-col overflow-hidden animate-sheet-up">
            <div className="pt-2.5 sm:pt-0">
              <div className="sm:hidden w-10 h-1.5 rounded-full bg-[#E4DDCB] mx-auto mb-2" />
              <div className="px-5 pb-3 sm:py-4 border-b border-[#F2ECE0] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-mono text-[#57524A] tabular-nums">
                    Etapa {activeStage.order + 1} · {geofenceStatus.inside ? 'Ubicación GPS verificada' : 'Manda tu ubicación'}
                  </p>
                  <h3 className="text-lg font-semibold text-[#262626] truncate">
                    {activeStage.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Cerrar prueba"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#57524A] hover:bg-[#F2ECE0]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <StageImagesGallery
                huntId={hunt.id}
                stageId={activeStage.id}
                imageIds={activeStage.clueImageIds}
                imageUrls={activeStage.clueImageUrls}
                compact
              />

              {(activeStage.taskType === 'mcq' || activeStage.taskType === 'mcq_and_photo') && (
                <div className="space-y-2.5">
                  <p className="text-sm font-semibold text-[#262626]">
                    {activeStage.mcqQuestion || 'Responde la pregunta de esta parada:'}
                  </p>
                  <div className="space-y-2">
                    {activeStage.mcqOptions.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedOpt(idx)}
                        className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl border text-left text-sm transition-colors ${
                          selectedOpt === idx
                            ? 'border-[#C99B1D] bg-[#FFF3CC] text-[#7A5900] font-medium'
                            : 'border-[#E4DDCB] bg-white text-[#262626] hover:bg-[#FAF7EE]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(activeStage.taskType === 'photo' || activeStage.taskType === 'mcq_and_photo') && (
                <div className="space-y-3">
                  <p className="text-sm font-semibold text-[#262626]">
                    {activeStage.photoPrompt || 'Haz una foto que demuestre que el equipo ha llegado a este lugar.'}
                  </p>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handlePhotoChange(f);
                      e.target.value = '';
                    }}
                  />

                  {photo ? (
                    <div className="space-y-2">
                      <img
                        src={photo.dataUrl}
                        alt="Vista previa de la foto capturada"
                        className="w-full max-h-56 object-cover rounded-xl border border-[#E4DDCB]"
                      />
                      <div className="flex items-center justify-between text-xs text-[#57524A]">
                        <span className="font-mono tabular-nums">
                          {photo.width}×{photo.height} · {formatBytes(photo.byteEstimate)}
                        </span>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="font-medium text-[#7A5900] hover:underline"
                        >
                          Repetir foto
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={compressing}
                      className="w-full min-h-[108px] rounded-xl border-2 border-dashed border-[#E4DDCB] bg-[#FAF7EE] flex flex-col items-center justify-center gap-2 text-[#7A5900] hover:border-[#C99B1D]"
                    >
                      {compressing ? (
                        <>
                          <Loader2 className="w-6 h-6 animate-spin" />
                          <span className="text-xs font-medium">Optimizando foto…</span>
                        </>
                      ) : (
                        <>
                          <Camera className="w-6 h-6" />
                          <span className="text-sm font-medium">Abrir cámara / Subir foto</span>
                        </>
                      )}
                    </button>
                  )}

                  <input
                    type="text"
                    maxLength={300}
                    placeholder="Comentario o nota opcional para el profesor"
                    value={photoCaption}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm"
                  />
                </div>
              )}

              {activeStage.taskType === 'checkin' && (
                <p className="text-sm text-[#57524A] leading-relaxed">
                  Habéis llegado a <strong>{activeStage.title}</strong>. Pulsa debajo para confirmar vuestra ubicación y desbloquear la siguiente pista.
                </p>
              )}

              {submitResult && (
                <div
                  role="status"
                  className={`rounded-xl p-3.5 text-sm space-y-1 ${
                    submitResult.tone === 'ok'
                      ? 'bg-[#FFF3CC] text-[#7A5900]'
                      : 'bg-[#FBF1E1] text-[#9A5B13]'
                  }`}
                >
                  <p className="font-semibold">{submitResult.message}</p>
                  {submitResult.detail && <p className="text-xs opacity-90">{submitResult.detail}</p>}
                </div>
              )}
            </div>

            <div className="px-5 py-4 pb-safe border-t border-[#F2ECE0] bg-[#FAF7EE]">
              {submitResult && submitResult.tone === 'ok' ? (
                (() => {
                  const targetId = lastSubmittedStageId ?? activeStage.id;
                  const targetProgress = getStageDossierProgress(dossierEntries[targetId]);
                  if (!targetProgress.complete) {
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          setSubmitResult(null);
                          setDrawerOpen(false);
                          setDossierFocusStageId(targetId);
                          setTab('dossier');
                        }}
                        className="w-full min-h-[48px] rounded-xl bg-[#FED560] text-[#262626] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#F2C541]"
                      >
                        <ClipboardCheck className="w-4 h-4 shrink-0" />
                        Completar dossier ({targetProgress.done}/{targetProgress.total})
                      </button>
                    );
                  }
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitResult(null);
                        setDrawerOpen(false);
                        setTab('clue');
                      }}
                      className="w-full min-h-[48px] rounded-xl bg-[#FED560] text-[#262626] text-sm font-semibold hover:bg-[#F2C541]"
                    >
                      Continuar a la siguiente pista
                    </button>
                  );
                })()
              ) : (
                <button
                  type="button"
                  disabled={submitting || compressing}
                  onClick={() => void handleSubmitTask()}
                  className="w-full min-h-[48px] rounded-xl bg-[#FED560] text-[#262626] text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#F2C541] disabled:opacity-55"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : activeStage.taskType === 'checkin' ? (
                    <Check className="w-4 h-4 shrink-0" />
                  ) : null}
                  {activeStage.taskType === 'checkin' ? 'Confirmar ubicación' : 'Enviar respuesta'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
