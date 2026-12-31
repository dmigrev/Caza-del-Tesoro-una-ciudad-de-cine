import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Camera,
  Check,
  CheckCircle2,
  Clipboard,
  Compass,
  Download,
  FileUp,
  Film,
  Globe,
  HelpCircle,
  Loader2,
  LogOut,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  APP_ADMIN_EMAIL,
  type DefaultHuntConfig,
  type HuntDoc,
  type HuntStatus,
  type LatLngPoint,
  type ReviewStatus,
  type StageDoc,
  type StageTaskType,
  type SubmissionDoc,
  type TeamDoc,
} from '../types';
import {
  clearGlobalDefaultHunt,
  createHunt,
  deleteHuntAndCode,
  exportHuntCsv,
  fetchDefaultHuntConfig,
  fetchPhotoById,
  generateId,
  loadSampleCityHunt,
  removeStage,
  reorderStages,
  restoreDefaultValladolidHunt,
  reviewSubmission,
  saveStage,
  setGlobalDefaultHunt,
  subscribeHuntStages,
  subscribeHuntSubmissions,
  subscribeHuntTeams,
  subscribeTeacherHunts,
  updateHuntSettings,
} from '../lib/firestoreApi';
import { formatCoords, formatDistance } from '../lib/geo';
import { FieldMap, stageDocToMapStage } from './FieldMap';
import { MoodleImportModal } from './MoodleImportModal';
import { AIHuntGenerator } from './AIHuntGenerator';
import { OpenDataHuntGenerator } from './OpenDataHuntGenerator';
import { CineGuidePanel } from './CineGuidePanel';
import { StageImagesGallery } from './StageImagesGallery';
import {
  CINE_METADATA,
  DEFAULT_VALLADOLID_HUNT_TITLE,
  type CineStop,
} from '../data/ciudadDeCine';

interface TeacherStudioProps {
  user: User;
  onExit: () => void;
  onSignOut: () => Promise<void>;
  onDefaultHuntChanged?: (config: DefaultHuntConfig | null) => void;
}

type StudioTab = 'stages' | 'monitor' | 'reviews' | 'guide' | 'settings';

const VALLADOLID_CENTER = { lat: 41.6523, lng: -4.7245 };

const STATUS_LABELS: Record<HuntStatus, string> = {
  draft: 'Borrador',
  active: 'Activa',
  closed: 'Cerrada',
};

const TASK_LABELS: Record<StageTaskType, string> = {
  checkin: 'Control GPS',
  mcq: 'Opción múltiple',
  photo: 'Reto fotográfico',
  mcq_and_photo: 'Test + Foto',
};

function makeBlankStage(order: number, lat: number, lng: number): StageDoc {
  return {
    id: generateId('stg'),
    order,
    title: `Etapa ${order + 1}`,
    clue: '',
    hint: '',
    lat,
    lng,
    radiusMeters: 45,
    polygonWkt: '',
    points: 100,
    taskType: 'checkin',
    photoPrompt: '',
    mcqQuestion: '',
    mcqOptions: ['', ''],
    mcqCorrectIndex: 0,
    mcqExplanation: '',
    clueImageIds: [],
    clueImageUrls: [],
  };
}

export const TeacherStudio: React.FC<TeacherStudioProps> = ({
  user,
  onExit,
  onSignOut,
  onDefaultHuntChanged,
}) => {
  const isAdmin = (user.email ?? '').toLowerCase() === APP_ADMIN_EMAIL.toLowerCase();
  const [hunts, setHunts] = useState<HuntDoc[]>([]);
  const [loadingHunts, setLoadingHunts] = useState(true);
  const [selectedHuntId, setSelectedHuntId] = useState<string | null>(null);
  const [defaultHuntConfig, setDefaultHuntConfig] = useState<DefaultHuntConfig | null>(null);
  const defaultHuntId = defaultHuntConfig?.huntId ?? null;
  const [savingDefault, setSavingDefault] = useState(false);
  const [tab, setTab] = useState<StudioTab>('stages');
  const [importOpen, setImportOpen] = useState(false);
  const [aiGeneratorOpen, setAiGeneratorOpen] = useState(false);
  const [openDataGeneratorOpen, setOpenDataGeneratorOpen] = useState(false);
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);
  const [alsoSetAsDefault, setAlsoSetAsDefault] = useState(true);
  const [restoringDefault, setRestoringDefault] = useState(false);
  const [creatingNew, setCreatingNew] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCity, setNewCity] = useState('Valladolid');
  const [newDesc, setNewDesc] = useState('');
  const [newLat, setNewLat] = useState(String(VALLADOLID_CENTER.lat));
  const [newLng, setNewLng] = useState(String(VALLADOLID_CENTER.lng));
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Active hunt subcollections
  const [stages, setStages] = useState<StageDoc[]>([]);
  const [teams, setTeams] = useState<TeamDoc[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionDoc[]>([]);

  // Stage editor draft state
  const [draftStage, setDraftStage] = useState<StageDoc | null>(null);
  const [isNewStageDraft, setIsNewStageDraft] = useState(false);
  const [savingStage, setSavingStage] = useState(false);
  const [mapClickMode, setMapClickMode] = useState(false);

  // Review state
  const [reviewFilter, setReviewFilter] = useState<'all' | ReviewStatus>('pending');
  const [activeSubmission, setActiveSubmission] = useState<SubmissionDoc | null>(null);
  const [loadedPhotoUrl, setLoadedPhotoUrl] = useState<string | null>(null);
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [reviewPoints, setReviewPoints] = useState(0);
  const [savingReview, setSavingReview] = useState(false);

  // Settings draft
  const [settingsTitle, setSettingsTitle] = useState('');
  const [settingsCity, setSettingsCity] = useState('');
  const [settingsDesc, setSettingsDesc] = useState('');
  const [settingsManual, setSettingsManual] = useState(true);
  const [settingsAdvancePhoto, setSettingsAdvancePhoto] = useState(true);

  const selectedHunt = useMemo(
    () => hunts.find((h) => h.id === selectedHuntId) ?? null,
    [hunts, selectedHuntId]
  );

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  useEffect(() => {
    let cancelled = false;
    void fetchDefaultHuntConfig().then((cfg) => {
      if (cancelled) return;
      setDefaultHuntConfig(cfg);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const unsub = subscribeTeacherHunts(user.uid, (items) => {
      setHunts(items);
      setLoadingHunts(false);
    });
    return unsub;
  }, [user.uid]);

  const handleToggleDefaultHunt = async (hunt: HuntDoc) => {
    if (!isAdmin) {
      showToast('Solo la cuenta administradora puede cambiar la caza predeterminada global');
      return;
    }
    setSavingDefault(true);
    setStudioError(null);
    try {
      if (defaultHuntId === hunt.id) {
        await clearGlobalDefaultHunt();
        setDefaultHuntConfig(null);
        onDefaultHuntChanged?.(null);
        showToast('Se ha quitado la caza predeterminada global');
      } else {
        const cfg = await setGlobalDefaultHunt(hunt);
        setDefaultHuntConfig(cfg);
        onDefaultHuntChanged?.(cfg);
        showToast(`«${hunt.title}» activada y fijada como predeterminada para todos los usuarios`);
      }
    } catch (err) {
      setStudioError(
        err instanceof Error ? err.message : 'No se pudo actualizar la caza predeterminada global.'
      );
    } finally {
      setSavingDefault(false);
    }
  };

  useEffect(() => {
    if (!selectedHuntId) {
      setStages([]);
      setTeams([]);
      setSubmissions([]);
      return;
    }
    const u1 = subscribeHuntStages(selectedHuntId, setStages);
    const u2 = subscribeHuntTeams(selectedHuntId, setTeams);
    const u3 = subscribeHuntSubmissions(selectedHuntId, setSubmissions);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [selectedHuntId]);

  useEffect(() => {
    if (selectedHunt) {
      setSettingsTitle(selectedHunt.title);
      setSettingsCity(selectedHunt.cityName);
      setSettingsDesc(selectedHunt.description);
      setSettingsManual(selectedHunt.allowManualCheckIn);
      setSettingsAdvancePhoto(selectedHunt.advanceOnPhotoSubmit);
    }
  }, [selectedHunt]);

  useEffect(() => {
    if (!activeSubmission || !selectedHuntId || !activeSubmission.hasPhoto || !activeSubmission.photoId) {
      setLoadedPhotoUrl(null);
      return;
    }
    let cancelled = false;
    setLoadingPhoto(true);
    setLoadedPhotoUrl(null);
    fetchPhotoById(selectedHuntId, activeSubmission.photoId)
      .then((doc) => {
        if (!cancelled) setLoadedPhotoUrl(doc?.dataUrl ?? null);
      })
      .catch(() => {
        if (!cancelled) setLoadedPhotoUrl(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingPhoto(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSubmission, selectedHuntId]);

  const mapStages = useMemo(() => {
    const list = stages.map((s) =>
      stageDocToMapStage(
        draftStage && draftStage.id === s.id ? draftStage : s,
        draftStage && draftStage.id === s.id ? 'selected' : 'preview'
      )
    );
    if (draftStage && isNewStageDraft) {
      list.push(stageDocToMapStage(draftStage, 'selected'));
    }
    return list;
  }, [stages, draftStage, isNewStageDraft]);

  const filteredSubmissions = useMemo(() => {
    if (reviewFilter === 'all') return submissions;
    return submissions.filter((s) => s.reviewStatus === reviewFilter);
  }, [submissions, reviewFilter]);

  const pendingCount = useMemo(
    () => submissions.filter((s) => s.reviewStatus === 'pending').length,
    [submissions]
  );

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      showToast(`Código ${code} copiado`);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      showToast(`Código: ${code}`);
    }
  };

  const existingValladolidHunt = useMemo(
    () =>
      hunts.find(
        (h) => h.title.trim().toLowerCase() === DEFAULT_VALLADOLID_HUNT_TITLE.toLowerCase()
      ) ?? null,
    [hunts]
  );

  const handleOpenRestoreValladolid = () => {
    setAlsoSetAsDefault(isAdmin);
    setConfirmRestoreOpen(true);
  };

  const handleConfirmRestoreValladolid = async () => {
    setRestoringDefault(true);
    setStudioError(null);
    setBusyMsg(
      existingValladolidHunt
        ? `Restaurando «${DEFAULT_VALLADOLID_HUNT_TITLE}»…`
        : `Creando «${DEFAULT_VALLADOLID_HUNT_TITLE}»…`
    );
    try {
      const { hunt, restored } = await restoreDefaultValladolidHunt(existingValladolidHunt);
      if (isAdmin && alsoSetAsDefault) {
        const cfg = await setGlobalDefaultHunt(hunt);
        setDefaultHuntConfig(cfg);
        onDefaultHuntChanged?.(cfg);
      }
      setConfirmRestoreOpen(false);
      setCreatingNew(false);
      setAiGeneratorOpen(false);
      setSelectedHuntId(hunt.id);
      setDraftStage(null);
      setTab('stages');
      showToast(
        restored
          ? `«${hunt.title}» restaurada con las 8 paradas originales · Código ${hunt.joinCode}`
          : `«${hunt.title}» creada y activada · Código ${hunt.joinCode}`
      );
    } catch (err) {
      setStudioError(
        err instanceof Error
          ? err.message
          : `No se pudo restaurar «${DEFAULT_VALLADOLID_HUNT_TITLE}».`
      );
    } finally {
      setRestoringDefault(false);
      setBusyMsg(null);
    }
  };

  const handleCreateHunt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setStudioError(null);
    setBusyMsg('Creando caza…');
    try {
      const created = await createHunt({
        title: newTitle.trim(),
        description: newDesc.trim(),
        cityName: newCity.trim() || 'Valladolid',
        centerLat: Number(newLat) || VALLADOLID_CENTER.lat,
        centerLng: Number(newLng) || VALLADOLID_CENTER.lng,
        allowManualCheckIn: true,
        advanceOnPhotoSubmit: true,
        initialStatus: 'draft',
      });
      setCreatingNew(false);
      setNewTitle('');
      setNewDesc('');
      setNewCity('Valladolid');
      setSelectedHuntId(created.id);
      setTab('stages');
      showToast('Caza creada — pulsa Añadir etapa o usa la Guía didáctica');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'No se pudo crear la caza.');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleLoadSample = async () => {
    setStudioError(null);
    setBusyMsg('Cargando ruta de ejemplo…');
    try {
      const sample = await loadSampleCityHunt();
      setSelectedHuntId(sample.id);
      setTab('stages');
      showToast(`Ruta de ejemplo lista · Código ${sample.joinCode}`);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'No se pudo cargar la ruta de ejemplo.');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleStatusChange = async (hunt: HuntDoc, status: HuntStatus) => {
    setStudioError(null);
    try {
      await updateHuntSettings(hunt.id, hunt.joinCode, { status });
      if (defaultHuntId === hunt.id && status !== 'active' && isAdmin) {
        await clearGlobalDefaultHunt();
        setDefaultHuntConfig(null);
        onDefaultHuntChanged?.(null);
        showToast(`Estado cambiado a ${STATUS_LABELS[status]} (retirada como predeterminada global)`);
        return;
      }
      showToast(`Estado cambiado a ${STATUS_LABELS[status]}`);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'No se pudo cambiar el estado de la caza.');
    }
  };

  const handleDeleteHunt = async (hunt: HuntDoc) => {
    setStudioError(null);
    try {
      if (defaultHuntId === hunt.id && isAdmin) {
        await clearGlobalDefaultHunt();
        setDefaultHuntConfig(null);
        onDefaultHuntChanged?.(null);
      }
      await deleteHuntAndCode(hunt.id, hunt.joinCode);
      if (selectedHuntId === hunt.id) setSelectedHuntId(null);
      showToast('Caza eliminada');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'No se pudo eliminar la caza.');
    }
  };

  const handleStartNewStage = () => {
    if (!selectedHunt) return;
    const baseLat = stages.length > 0 ? stages[stages.length - 1].lat + 0.0012 : selectedHunt.centerLat;
    const baseLng = stages.length > 0 ? stages[stages.length - 1].lng + 0.0012 : selectedHunt.centerLng;
    setDraftStage(makeBlankStage(stages.length, baseLat, baseLng));
    setIsNewStageDraft(true);
    setMapClickMode(true);
  };

  const handleMapClick = (coords: LatLngPoint) => {
    if (!selectedHunt || !mapClickMode) return;
    if (draftStage) {
      setDraftStage({ ...draftStage, lat: coords.lat, lng: coords.lng, polygonWkt: '' });
      setMapClickMode(false);
      showToast('Ubicación de la etapa actualizada');
    } else {
      setDraftStage(makeBlankStage(stages.length, coords.lat, coords.lng));
      setIsNewStageDraft(true);
      setMapClickMode(false);
    }
  };

  const handleSaveStage = async () => {
    if (!selectedHunt || !draftStage) return;
    setSavingStage(true);
    setStudioError(null);
    try {
      const nextCount = isNewStageDraft ? stages.length + 1 : stages.length;
      await saveStage(selectedHunt.id, draftStage, nextCount);
      setIsNewStageDraft(false);
      setMapClickMode(false);
      showToast('Etapa guardada');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'No se pudo guardar la etapa.');
    } finally {
      setSavingStage(false);
    }
  };

  const handleDeleteStage = async (stageId: string) => {
    if (!selectedHunt) return;
    setStudioError(null);
    try {
      const remaining = stages.filter((s) => s.id !== stageId);
      await removeStage(selectedHunt.id, stageId, remaining);
      if (draftStage?.id === stageId) {
        setDraftStage(null);
        setIsNewStageDraft(false);
      }
      showToast('Etapa eliminada');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'No se pudo eliminar la etapa.');
    }
  };

  const handleMoveStage = async (idx: number, dir: -1 | 1) => {
    if (!selectedHunt) return;
    const target = idx + dir;
    if (target < 0 || target >= stages.length) return;
    const next = [...stages];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    await reorderStages(selectedHunt.id, next);
  };

  const handleOpenReview = (sub: SubmissionDoc) => {
    setActiveSubmission(sub);
    setReviewFeedback(sub.teacherFeedback || '');
    setReviewPoints(sub.pointsAwarded || (sub.hasPhoto ? sub.maxPoints : 0));
  };

  const handleSubmitReview = async (decision: ReviewStatus) => {
    if (!selectedHunt || !activeSubmission) return;
    setSavingReview(true);
    setStudioError(null);
    try {
      const team = teams.find((t) => t.id === activeSubmission.teamId);
      await reviewSubmission({
        huntId: selectedHunt.id,
        submission: activeSubmission,
        team,
        decision,
        pointsAwarded: decision === 'retry_requested' ? 0 : reviewPoints,
        teacherFeedback: reviewFeedback,
      });
      setActiveSubmission(null);
      showToast(decision === 'approved' ? 'Entrega aprobada' : 'Se ha pedido repetir la foto');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'No se pudo guardar la revisión.');
    } finally {
      setSavingReview(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHunt) return;
    setStudioError(null);
    try {
      const nextTitle = settingsTitle.trim() || selectedHunt.title;
      await updateHuntSettings(selectedHunt.id, selectedHunt.joinCode, {
        title: nextTitle,
        cityName: settingsCity.trim(),
        description: settingsDesc.trim(),
        allowManualCheckIn: settingsManual,
        advanceOnPhotoSubmit: settingsAdvancePhoto,
      });
      if (isAdmin && defaultHuntId === selectedHunt.id && nextTitle !== defaultHuntConfig?.huntTitle) {
        const cfg = await setGlobalDefaultHunt({ ...selectedHunt, title: nextTitle });
        setDefaultHuntConfig(cfg);
        onDefaultHuntChanged?.(cfg);
      }
      showToast('Ajustes guardados');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'No se pudieron guardar los ajustes.');
    }
  };

  const handleCenterOnValladolid = async () => {
    if (!selectedHunt) return;
    setStudioError(null);
    try {
      await updateHuntSettings(selectedHunt.id, selectedHunt.joinCode, {
        cityName: 'Valladolid',
        centerLat: VALLADOLID_CENTER.lat,
        centerLng: VALLADOLID_CENTER.lng,
      });
      setSettingsCity('Valladolid');
      showToast('Mapa centrado en Valladolid');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'No se pudo centrar el mapa en Valladolid.');
    }
  };

  const handleCreateStageFromStop = (stop: CineStop) => {
    if (!selectedHunt) return;
    const baseLat = stages.length > 0 ? stages[stages.length - 1].lat : selectedHunt.centerLat;
    const baseLng = stages.length > 0 ? stages[stages.length - 1].lng : selectedHunt.centerLng;
    const blank = makeBlankStage(stages.length, baseLat, baseLng);
    setDraftStage({
      ...blank,
      title: stop.title,
      clue: stop.clue,
      hint: stop.hint,
      points: stop.points,
      taskType: stop.taskType,
      photoPrompt: stop.photoPrompt,
      mcqQuestion: stop.mcqQuestion ?? '',
      mcqOptions: stop.mcqOptions ? [...stop.mcqOptions] : ['', ''],
      mcqCorrectIndex: stop.mcqCorrectIndex ?? 0,
      mcqExplanation: stop.mcqExplanation ?? '',
    });
    setIsNewStageDraft(true);
    setTab('stages');
    setMapClickMode(true);
    showToast('Haz clic en la ubicación real del edificio en el mapa');
  };

  const handleApplyCineStopToDraft = (stop: CineStop) => {
    if (!draftStage) return;
    setDraftStage({
      ...draftStage,
      title: stop.title,
      clue: stop.clue,
      hint: stop.hint,
      points: stop.points,
      taskType: stop.taskType,
      photoPrompt: stop.photoPrompt,
      mcqQuestion: stop.mcqQuestion ?? draftStage.mcqQuestion,
      mcqOptions: stop.mcqOptions ? [...stop.mcqOptions] : draftStage.mcqOptions,
      mcqCorrectIndex: stop.mcqCorrectIndex ?? draftStage.mcqCorrectIndex,
      mcqExplanation: stop.mcqExplanation ?? draftStage.mcqExplanation,
    });
    setTab('stages');
    showToast('Textos de «Una ciudad de cine» aplicados (coordenadas conservadas)');
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#FAF7EE] text-[#262626] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b-2 border-[#FED560] bg-white/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={
                selectedHunt
                  ? () => setSelectedHuntId(null)
                  : aiGeneratorOpen
                  ? () => setAiGeneratorOpen(false)
                  : onExit
              }
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#57524A] hover:bg-[#F2ECE0] shrink-0"
              aria-label="Volver"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p
                className="text-lg font-semibold text-[#262626] truncate leading-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {selectedHunt
                  ? selectedHunt.title
                  : aiGeneratorOpen
                  ? 'Generador con IA'
                  : 'Panel docente'}
              </p>
              <p className="text-xs text-[#57524A] truncate">
                {selectedHunt
                  ? `${selectedHunt.cityName || 'Valladolid'} · Código ${selectedHunt.joinCode} · ${STATUS_LABELS[selectedHunt.status]}`
                  : user.displayName || user.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {!selectedHunt ? (
              <>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#E4DDCB] bg-white px-3 py-1.5 text-xs sm:text-sm font-medium text-[#262626] hover:bg-[#F2ECE0] whitespace-nowrap"
                >
                  <FileUp className="w-4 h-4" />
                  <span className="hidden sm:inline">Importar Moodle</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium text-[#57524A] hover:bg-[#F2ECE0] whitespace-nowrap"
                >
                  <LogOut className="w-4 h-4" />
                  <span className="hidden sm:inline">Cerrar sesión</span>
                </button>
              </>
            ) : (
              <>
                {isAdmin && (
                  <button
                    type="button"
                    disabled={savingDefault}
                    onClick={() => void handleToggleDefaultHunt(selectedHunt)}
                    title={
                      defaultHuntId === selectedHunt.id
                        ? 'Quitar como caza predeterminada global'
                        : 'Activar y fijar como caza predeterminada para todos los usuarios'
                    }
                    className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border px-2 sm:px-3 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-60 ${
                      defaultHuntId === selectedHunt.id
                        ? 'border-[#C99B1D] bg-[#FFF3CC] text-[#7A5900]'
                        : 'border-[#E4DDCB] bg-white text-[#57524A] hover:bg-[#F2ECE0]'
                    }`}
                  >
                    <Star className={`w-3.5 h-3.5 ${defaultHuntId === selectedHunt.id ? 'fill-[#FED560]' : ''}`} />
                    <span className="hidden sm:inline">
                      {defaultHuntId === selectedHunt.id ? 'Predeterminada' : 'Fijar'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopyCode(selectedHunt.joinCode)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#E4DDCB] bg-[#FAF7EE] px-2 sm:px-3 font-mono text-[11px] sm:text-xs font-semibold text-[#7A5900] hover:bg-[#FFF3CC] whitespace-nowrap"
                >
                  {copiedCode === selectedHunt.joinCode ? <Check className="w-3.5 h-3.5" /> : <Clipboard className="w-3.5 h-3.5" />}
                  {selectedHunt.joinCode}
                </button>
                <select
                  aria-label="Estado de la caza"
                  value={selectedHunt.status}
                  onChange={(e) => void handleStatusChange(selectedHunt, e.target.value as HuntStatus)}
                  className="min-h-[40px] rounded-lg border border-[#E4DDCB] bg-white px-1.5 sm:px-2.5 text-[11px] sm:text-xs font-medium text-[#262626] focus:outline-none focus:border-[#C99B1D]"
                >
                  <option value="draft">Borrador</option>
                  <option value="active">Activa</option>
                  <option value="closed">Cerrada</option>
                </select>
              </>
            )}
          </div>
        </div>

        {/* Sub-nav when editing a hunt */}
        {selectedHunt && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto border-t border-[#F2ECE0]">
            {(
              [
                { id: 'stages', label: `Etapas (${stages.length})` },
                { id: 'monitor', label: `Progreso en vivo (${teams.length})` },
                { id: 'reviews', label: `Revisión de fotos${pendingCount > 0 ? ` (${pendingCount})` : ''}` },
                { id: 'guide', label: 'Guía didáctica' },
                { id: 'settings', label: 'Ajustes' },
              ] as Array<{ id: StudioTab; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[44px] px-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'border-[#C99B1D] text-[#7A5900]'
                    : 'border-transparent text-[#57524A] hover:text-[#262626]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {busyMsg && (
          <div className="mb-4 flex items-center gap-2 rounded-xl bg-[#FFF3CC] px-4 py-3 text-sm font-medium text-[#7A5900]">
            <Loader2 className="w-4 h-4 animate-spin" />
            {busyMsg}
          </div>
        )}
        {studioError && (
          <div
            role="alert"
            className="mb-4 flex items-start justify-between gap-3 rounded-xl bg-[#FBECEC] border border-[#9E2A2B]/25 px-4 py-3 text-sm text-[#9E2A2B]"
          >
            <span className="break-words">{studioError}</span>
            <button
              type="button"
              onClick={() => setStudioError(null)}
              aria-label="Cerrar error"
              className="shrink-0 p-1 rounded hover:bg-[#9E2A2B]/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* AI HUNT GENERATOR */}
        {!selectedHunt && aiGeneratorOpen && (
          <AIHuntGenerator
            user={user}
            onCancel={() => setAiGeneratorOpen(false)}
            onCreated={(hunt, activated) => {
              setAiGeneratorOpen(false);
              setSelectedHuntId(hunt.id);
              setTab('stages');
              showToast(
                activated
                  ? `¡«${hunt.title}» creada y activada! Código para el alumnado: ${hunt.joinCode}`
                  : `Borrador «${hunt.title}» guardado con ${hunt.totalStages} etapas`
              );
            }}
          />
        )}

        {/* OPEN DATA HUNT GENERATOR */}
        {!selectedHunt && openDataGeneratorOpen && (
          <OpenDataHuntGenerator
            onCancel={() => setOpenDataGeneratorOpen(false)}
            onCreated={(hunt, activated) => {
              setOpenDataGeneratorOpen(false);
              setSelectedHuntId(hunt.id);
              setTab('stages');
              showToast(
                activated
                  ? `¡«${hunt.title}» creada y activada! Código para el alumnado: ${hunt.joinCode}`
                  : `Borrador «${hunt.title}» guardado con ${hunt.totalStages} etapas`
              );
            }}
          />
        )}

        {/* HUNT LIBRARY */}
        {!selectedHunt && !aiGeneratorOpen && !openDataGeneratorOpen && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-3xl font-semibold text-[#262626]">Tus cazas del tesoro</h1>
                <p className="text-sm text-[#57524A] mt-1">
                  Crea una ruta nueva, genérala con inteligencia artificial, importa una copia de Moodle <span className="font-mono text-xs">.mbz</span> / <span className="font-mono text-xs">treasurehunt.xml</span> o carga una ruta de ejemplo.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setCreatingNew(false);
                    setAiGeneratorOpen(true);
                  }}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#FED560] px-4 py-2 text-sm font-semibold text-[#262626] hover:bg-[#F2C541]"
                >
                  <Sparkles className="w-4 h-4" />
                  Generar con IA
                </button>
                <button
                  type="button"
                  onClick={() => setCreatingNew(true)}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#E4DDCB] bg-white px-4 py-2 text-sm font-medium text-[#262626] hover:bg-[#F2ECE0]"
                >
                  <Plus className="w-4 h-4" />
                  Nueva caza
                </button>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#E4DDCB] bg-white px-4 py-2 text-sm font-medium text-[#262626] hover:bg-[#F2ECE0]"
                >
                  <FileUp className="w-4 h-4" />
                  Importar copia de Moodle
                </button>
              </div>
            </div>

            {/* Featured AI Generator card */}
            <div className="bg-[#FFF3CC]/60 border border-[#C99B1D]/40 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-semibold text-[#7A5900] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  Diseño asistido por IA
                </p>
                <h2 className="text-lg font-semibold text-[#262626]">
                  Genera una nueva caza a partir de tus indicaciones
                </h2>
                <p className="text-xs text-[#57524A] max-w-2xl">
                  Elige ciudad, número de etapas, curso y materia, añade tus instrucciones y revisa el recorrido sobre el plano antes de guardarlo o activarlo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreatingNew(false);
                  setAiGeneratorOpen(true);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[#FED560] text-[#262626] text-xs font-semibold hover:bg-[#F2C541] transition-colors whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Abrir generador IA
              </button>
            </div>

            {/* Featured «Caza del tesoro por Valladolid (2026)» banner */}
            <div className="bg-white border border-[#C99B1D]/30 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-medium text-[#9A5B13] inline-flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 shrink-0" />
                  {CINE_METADATA.institution}
                </p>
                <h2 className="text-lg font-semibold text-[#262626]">
                  {DEFAULT_VALLADOLID_HUNT_TITLE}
                </h2>
                <p className="text-xs text-[#57524A] max-w-2xl">
                  Caza predeterminada «Una ciudad de cine» de la Valladolid Movie Commission con las 8 paradas originales, lista de comprobación, fotorreportaje y guía didáctica.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenRestoreValladolid}
                className="min-h-[42px] px-4 rounded-xl bg-[#FFF3CC] text-[#7A5900] text-xs font-semibold hover:bg-[#FED560] hover:text-[#262626] transition-colors whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {existingValladolidHunt
                  ? 'Restaurar Valladolid (2026)'
                  : 'Preparar Valladolid (2026)'}
              </button>
            </div>

            {creatingNew && (
              <form
                onSubmit={handleCreateHunt}
                className="bg-white border border-[#E4DDCB] rounded-2xl p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold">Nueva caza del tesoro</h2>
                  <button
                    type="button"
                    onClick={() => setCreatingNew(false)}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#57524A] hover:bg-[#F2ECE0]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#57524A] mb-1">Título de la caza</label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      placeholder="Ruta histórica por Valladolid"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#57524A] mb-1">Ciudad / Campus</label>
                    <input
                      type="text"
                      maxLength={80}
                      placeholder="Valladolid"
                      value={newCity}
                      onChange={(e) => setNewCity(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-[#57524A] mb-1">Lat</label>
                      <input
                        type="number"
                        step="any"
                        value={newLat}
                        onChange={(e) => setNewLat(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-2 font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#57524A] mb-1">Lng</label>
                      <input
                        type="number"
                        step="any"
                        value={newLng}
                        onChange={(e) => setNewLng(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-2 font-mono text-xs tabular-nums"
                      />
                    </div>
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreatingNew(false)}
                    className="min-h-[42px] px-4 rounded-xl border border-[#E4DDCB] text-sm font-medium"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] px-5 rounded-xl bg-[#FED560] text-[#262626] text-sm font-medium hover:bg-[#F2C541]"
                  >
                    Crear caza
                  </button>
                </div>
              </form>
            )}

            {loadingHunts ? (
              <div className="py-16 flex items-center justify-center text-[#57524A] gap-2">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span className="text-sm">Cargando tus cazas…</span>
              </div>
            ) : hunts.length === 0 ? (
              <div className="bg-white border border-[#E4DDCB] rounded-2xl p-10 text-center space-y-4">
                <div className="w-12 h-12 rounded-xl bg-[#FFF3CC] text-[#7A5900] flex items-center justify-center mx-auto">
                  <MapPin className="w-6 h-6" />
                </div>
                <div className="max-w-md mx-auto">
                  <h2 className="text-xl font-semibold text-[#262626]">Aún no tienes cazas del tesoro</h2>
                  <p className="text-sm text-[#57524A] mt-1">
                    Importa una copia de seguridad de Moodle Treasure Hunt, crea un itinerario desde cero o prueba la ruta de ejemplo de 4 paradas.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingNew(false);
                      setAiGeneratorOpen(true);
                    }}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#FED560] px-5 py-2 text-sm font-semibold text-[#262626] hover:bg-[#F2C541]"
                  >
                    <Sparkles className="w-4 h-4" />
                    Generar con IA
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportOpen(true)}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#E4DDCB] bg-white px-5 py-2 text-sm font-medium text-[#262626] hover:bg-[#F2ECE0]"
                  >
                    <FileUp className="w-4 h-4" />
                    Importar copia de Moodle
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSample}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#E4DDCB] bg-white px-5 py-2 text-sm font-medium text-[#262626] hover:bg-[#F2ECE0]"
                  >
                    <Compass className="w-4 h-4" />
                    Cargar ruta de ejemplo
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {hunts.map((hunt) => {
                  const isDefault = defaultHuntId === hunt.id;
                  return (
                    <div
                      key={hunt.id}
                      className={`bg-white border rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors ${
                        isDefault ? 'border-[#C99B1D]' : 'border-[#E4DDCB] hover:border-[#C99B1D]/50'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs text-[#57524A] mb-2">
                          <span>
                            {hunt.cityName || 'Valladolid'} · {STATUS_LABELS[hunt.status]}
                            {isDefault ? ' · Predeterminada' : ''}
                          </span>
                          <span className="font-mono font-semibold text-[#7A5900] tabular-nums">
                            {hunt.joinCode}
                          </span>
                        </div>
                        <h3 className="text-xl font-semibold text-[#262626] leading-snug">
                          {hunt.title}
                        </h3>
                        <p className="text-xs text-[#57524A] mt-1.5 line-clamp-2">
                          {hunt.description || `${hunt.totalStages} etapas configuradas`}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#F2ECE0]">
                        <span className="text-xs font-mono text-[#57524A] tabular-nums">
                          {hunt.totalStages} {hunt.totalStages === 1 ? 'etapa' : 'etapas'}
                          {hunt.sourceType === 'moodle_import' ? ' · Moodle' : ''}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={savingDefault}
                              onClick={() => void handleToggleDefaultHunt(hunt)}
                              title={
                                isDefault
                                  ? 'Quitar como caza predeterminada global'
                                  : 'Activar y fijar como caza predeterminada para todos los usuarios'
                              }
                              aria-label={
                                isDefault
                                  ? `Quitar ${hunt.title} como predeterminada global`
                                  : `Fijar ${hunt.title} como predeterminada global`
                              }
                              className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors disabled:opacity-60 ${
                                isDefault
                                  ? 'bg-[#FFF3CC] text-[#7A5900]'
                                  : 'text-[#57524A] hover:bg-[#F2ECE0]'
                              }`}
                            >
                              <Star className={`w-4 h-4 ${isDefault ? 'fill-[#FED560]' : ''}`} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteHunt(hunt)}
                            aria-label={`Eliminar ${hunt.title}`}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#57524A] hover:bg-[#FBECEC] hover:text-[#9E2A2B]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCreatingNew(false);
                              setAiGeneratorOpen(false);
                              setSelectedHuntId(hunt.id);
                              setDraftStage(null);
                              setTab('stages');
                            }}
                            className="min-h-[38px] px-3.5 rounded-lg bg-[#FED560] text-[#262626] text-xs font-medium hover:bg-[#F2C541]"
                          >
                            Abrir
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Featured Open Data Generator card (bottom of Teacher Panel library) */}
            <div className="bg-[#FFF3CC]/60 border border-[#C99B1D]/40 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-semibold text-[#7A5900] inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  Datos abiertos · Sin límites ni clave
                </p>
                <h2 className="text-lg font-semibold text-[#262626]">
                  Generar con OpenStreetMap + Wikipedia y Wikidata
                </h2>
                <p className="text-xs text-[#57524A] max-w-2xl">
                  Obtén lugares reales con coordenadas GPS exactas y resúmenes históricos públicos de Wikipedia y Wikidata para montar y editar un recorrido en segundos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreatingNew(false);
                  setAiGeneratorOpen(false);
                  setOpenDataGeneratorOpen(true);
                }}
                className="min-h-[42px] px-4 rounded-xl bg-[#FED560] text-[#262626] text-xs font-semibold hover:bg-[#F2C541] transition-colors whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5" />
                Abrir generador abierto
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: STAGE BUILDER */}
        {selectedHunt && tab === 'stages' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#57524A]">
                  {mapClickMode
                    ? 'Haz clic en cualquier punto del mapa para colocar o mover el marcador de la etapa.'
                    : 'Selecciona una etapa en el mapa o añade una nueva parada al recorrido.'}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMapClickMode((v) => !v)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                      mapClickMode
                        ? 'bg-[#9A5B13] text-white border-[#9A5B13]'
                        : 'bg-white text-[#262626] border-[#E4DDCB] hover:bg-[#F2ECE0]'
                    }`}
                  >
                    {mapClickMode ? 'Cancelar ubicación' : 'Mover marcador en el mapa'}
                  </button>
                  <button
                    type="button"
                    onClick={handleStartNewStage}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#FED560] px-3 text-xs font-medium text-[#262626] hover:bg-[#F2C541]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Añadir etapa
                  </button>
                </div>
              </div>

              <div className="h-[460px] lg:h-[600px] rounded-2xl overflow-hidden border border-[#E4DDCB]">
                <FieldMap
                  center={{ lat: selectedHunt.centerLat, lng: selectedHunt.centerLng }}
                  zoom={15}
                  stages={mapStages}
                  selectedStageId={draftStage?.id ?? null}
                  onSelectStage={(id) => {
                    const found = stages.find((s) => s.id === id);
                    if (found) {
                      setDraftStage(found);
                      setIsNewStageDraft(false);
                    }
                  }}
                  onMapClick={mapClickMode ? handleMapClick : undefined}
                  fitBoundsTrigger={`${selectedHunt.id}_${stages.length}`}
                  className="w-full h-full"
                />
              </div>
            </div>

            {/* Right Editor Column */}
            <div className="lg:col-span-5 space-y-4">
              {!draftStage ? (
                <div className="bg-white border border-[#E4DDCB] rounded-2xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#E4DDCB] flex items-center justify-between">
                    <h2 className="text-base font-semibold text-[#262626]">Etapas del recorrido</h2>
                    <span className="text-xs font-mono text-[#57524A] tabular-nums">{stages.length} en total</span>
                  </div>
                  {stages.length === 0 ? (
                    <div className="p-8 text-center text-sm text-[#57524A]">
                      Pulsa <strong>Añadir etapa</strong> arriba para situar el primer punto de control.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F2ECE0]">
                      {stages.map((st, idx) => (
                        <div key={st.id} className="px-5 py-3.5 flex items-center gap-3 hover:bg-[#FAF7EE]/70">
                          <span className="w-7 h-7 rounded-full bg-[#FFF3CC] text-[#7A5900] font-mono text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setDraftStage(st);
                              setIsNewStageDraft(false);
                            }}
                            className="flex-1 text-left min-w-0"
                          >
                            <p className="text-sm font-medium text-[#262626] truncate">{st.title}</p>
                            <p className="text-xs text-[#57524A] truncate">
                              {TASK_LABELS[st.taskType]} · {st.points} pts ·{' '}
                              {st.polygonWkt ? 'Polígono' : `${st.radiusMeters} m`}
                              {((st.clueImageIds?.length ?? 0) + (st.clueImageUrls?.length ?? 0)) > 0
                                ? ` · ${(st.clueImageIds?.length ?? 0) + (st.clueImageUrls?.length ?? 0)} img`
                                : ''}
                            </p>
                          </button>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleMoveStage(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Subir etapa"
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded text-[#57524A] hover:bg-[#F2ECE0] disabled:opacity-30"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleMoveStage(idx, 1)}
                              disabled={idx === stages.length - 1}
                              aria-label="Bajar etapa"
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded text-[#57524A] hover:bg-[#F2ECE0] disabled:opacity-30"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white border border-[#E4DDCB] rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F2ECE0]">
                    <h2 className="text-lg font-semibold text-[#262626]">
                      {isNewStageDraft ? 'Nueva etapa' : `Editar etapa ${draftStage.order + 1}`}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftStage(null);
                        setIsNewStageDraft(false);
                        setMapClickMode(false);
                      }}
                      className="text-xs font-medium text-[#57524A] hover:text-[#262626]"
                    >
                      Volver a la lista
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#57524A] mb-1">Título de la etapa</label>
                    <input
                      type="text"
                      value={draftStage.title}
                      onChange={(e) => setDraftStage({ ...draftStage, title: e.target.value })}
                      className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#57524A] mb-1">
                      Pista para encontrar esta parada
                    </label>
                    <textarea
                      rows={3}
                      value={draftStage.clue}
                      onChange={(e) => setDraftStage({ ...draftStage, clue: e.target.value })}
                      placeholder="Describe referencias o indicaciones para guiar a los alumnos hasta aquí…"
                      className="w-full rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] p-3 text-sm"
                    />
                  </div>

                  <StageImagesGallery
                    huntId={selectedHunt.id}
                    stageId={draftStage.id}
                    imageIds={draftStage.clueImageIds ?? []}
                    imageUrls={draftStage.clueImageUrls ?? []}
                    editable
                    onChange={({ clueImageIds, clueImageUrls }) =>
                      setDraftStage({ ...draftStage, clueImageIds, clueImageUrls })
                    }
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#57524A] mb-1">Puntos</label>
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        value={draftStage.points}
                        onChange={(e) =>
                          setDraftStage({ ...draftStage, points: Number(e.target.value) || 0 })
                        }
                        className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 font-mono text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#57524A] mb-1">
                        Radio: <span className="font-mono tabular-nums">{draftStage.radiusMeters} m</span>
                      </label>
                      <input
                        type="range"
                        min={15}
                        max={250}
                        step={5}
                        value={Math.min(250, Math.max(15, draftStage.radiusMeters))}
                        onChange={(e) =>
                          setDraftStage({ ...draftStage, radiusMeters: Number(e.target.value) })
                        }
                        className="w-full mt-2 accent-[#C99B1D]"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] font-mono text-[#57524A] tabular-nums">
                    Coordenadas: {formatCoords(draftStage.lat, draftStage.lng)}
                    {draftStage.polygonWkt ? ' · Polígono importado de Moodle activo' : ''}
                  </p>

                  <div>
                    <label className="block text-xs font-medium text-[#57524A] mb-1.5">Tipo de prueba</label>
                    <div className="grid grid-cols-2 gap-2">
                      {(Object.keys(TASK_LABELS) as StageTaskType[]).map((tt) => (
                        <button
                          key={tt}
                          type="button"
                          onClick={() => setDraftStage({ ...draftStage, taskType: tt })}
                          className={`min-h-[38px] rounded-lg text-xs font-medium border transition-colors ${
                            draftStage.taskType === tt
                              ? 'bg-[#FED560] text-[#262626] border-[#C99B1D]'
                              : 'bg-white text-[#262626] border-[#E4DDCB] hover:bg-[#F2ECE0]'
                          }`}
                        >
                          {TASK_LABELS[tt]}
                        </button>
                      ))}
                    </div>
                  </div>

                  {(draftStage.taskType === 'photo' || draftStage.taskType === 'mcq_and_photo') && (
                    <div>
                      <label className="block text-xs font-medium text-[#57524A] mb-1">
                        Instrucciones del reto fotográfico
                      </label>
                      <textarea
                        rows={2}
                        value={draftStage.photoPrompt}
                        onChange={(e) => setDraftStage({ ...draftStage, photoPrompt: e.target.value })}
                        placeholder="¿Qué deben fotografiar los alumnos en esta parada?"
                        className="w-full rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] p-3 text-sm"
                      />
                    </div>
                  )}

                  {(draftStage.taskType === 'mcq' || draftStage.taskType === 'mcq_and_photo') && (
                    <div className="space-y-2.5 pt-2 border-t border-[#F2ECE0]">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#262626]">
                        <HelpCircle className="w-3.5 h-3.5 text-[#7A5900]" />
                        Pregunta de opción múltiple
                      </div>
                      <input
                        type="text"
                        placeholder="Escribe la pregunta…"
                        value={draftStage.mcqQuestion}
                        onChange={(e) => setDraftStage({ ...draftStage, mcqQuestion: e.target.value })}
                        className="w-full min-h-[40px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm"
                      />
                      <div className="space-y-2">
                        {draftStage.mcqOptions.map((opt, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="mcq-correct"
                              checked={draftStage.mcqCorrectIndex === idx}
                              onChange={() => setDraftStage({ ...draftStage, mcqCorrectIndex: idx })}
                              className="w-4 h-4 accent-[#C99B1D] shrink-0"
                              aria-label={`Marcar la opción ${idx + 1} como correcta`}
                            />
                            <input
                              type="text"
                              placeholder={`Opción ${idx + 1}`}
                              value={opt}
                              onChange={(e) => {
                                const next = [...draftStage.mcqOptions];
                                next[idx] = e.target.value;
                                setDraftStage({ ...draftStage, mcqOptions: next });
                              }}
                              className="flex-1 min-h-[38px] rounded-lg border border-[#E4DDCB] bg-white px-2.5 text-xs"
                            />
                          </div>
                        ))}
                      </div>
                      {draftStage.mcqOptions.length < 6 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftStage({
                              ...draftStage,
                              mcqOptions: [...draftStage.mcqOptions, ''],
                            })
                          }
                          className="text-xs font-medium text-[#7A5900] hover:underline"
                        >
                          + Añadir opción
                        </button>
                      )}
                      <input
                        type="text"
                        placeholder="Explicación opcional que se muestra al responder"
                        value={draftStage.mcqExplanation}
                        onChange={(e) => setDraftStage({ ...draftStage, mcqExplanation: e.target.value })}
                        className="w-full min-h-[38px] rounded-lg border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-xs"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#57524A] mb-1">
                      Pista adicional opcional
                    </label>
                    <input
                      type="text"
                      value={draftStage.hint}
                      onChange={(e) => setDraftStage({ ...draftStage, hint: e.target.value })}
                      placeholder="Una pequeña ayuda si algún equipo se atasca"
                      className="w-full min-h-[40px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-xs"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#F2ECE0]">
                    {!isNewStageDraft ? (
                      <button
                        type="button"
                        onClick={() => void handleDeleteStage(draftStage.id)}
                        className="min-h-[42px] px-3 rounded-xl text-xs font-medium text-[#9E2A2B] hover:bg-[#FBECEC]"
                      >
                        Eliminar etapa
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={() => void handleSaveStage()}
                      disabled={savingStage}
                      className="min-h-[42px] px-5 rounded-xl bg-[#FED560] text-[#262626] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#F2C541] disabled:opacity-60"
                    >
                      {savingStage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      Guardar etapa
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: LIVE MONITOR */}
        {selectedHunt && tab === 'monitor' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4 text-sm text-[#57524A]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#262626]">
                  <Users className="w-4 h-4 text-[#7A5900]" />
                  <span className="tabular-nums">{teams.length}</span> equipos activos
                </span>
                <span>·</span>
                <span className="tabular-nums">{submissions.length} entregas</span>
                <span>·</span>
                <span className="tabular-nums">{pendingCount} fotos pendientes de revisión</span>
              </div>
              <button
                type="button"
                onClick={() => exportHuntCsv(selectedHunt, stages, teams, submissions)}
                disabled={teams.length === 0}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-[#E4DDCB] bg-white px-4 text-xs font-medium text-[#262626] hover:bg-[#F2ECE0] disabled:opacity-40"
              >
                <Download className="w-4 h-4" />
                Exportar CSV para Moodle
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 bg-white border border-[#E4DDCB] rounded-2xl overflow-hidden">
                {teams.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#57524A]">
                    Comparte el código{' '}
                    <span className="font-mono font-semibold text-[#7A5900]">{selectedHunt.joinCode}</span>{' '}
                    con tus alumnos cuando marques esta caza como <strong>Activa</strong>. Los equipos aparecerán aquí en directo al unirse.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-[#FAF7EE] border-b border-[#E4DDCB] text-left text-xs font-medium text-[#57524A]">
                        <tr>
                          <th className="px-4 py-3">Equipo</th>
                          <th className="px-4 py-3">Progreso</th>
                          <th className="px-4 py-3">Distancia</th>
                          <th className="px-4 py-3 text-right">Puntos</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F2ECE0]">
                        {teams.map((team) => (
                          <tr key={team.id}>
                            <td className="px-4 py-3 font-medium text-[#262626]">
                              {team.name}
                              {team.pendingReviews > 0 && (
                                <span className="block text-[11px] font-normal text-[#9A5B13]">
                                  {team.pendingReviews} {team.pendingReviews === 1 ? 'foto pendiente' : 'fotos pendientes'}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-[#57524A] tabular-nums">
                              {team.completedStageIds.length} / {stages.length}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-[#57524A] tabular-nums">
                              {formatDistance(team.lastKnownDistanceM)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-[#7A5900] tabular-nums">
                              {team.score}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 h-[420px] rounded-2xl overflow-hidden border border-[#E4DDCB]">
                <FieldMap
                  center={{ lat: selectedHunt.centerLat, lng: selectedHunt.centerLng }}
                  zoom={15}
                  stages={stages.map((s) => stageDocToMapStage(s, 'preview'))}
                  teams={teams}
                  fitBoundsTrigger={`mon_${selectedHunt.id}_${stages.length}`}
                  className="w-full h-full"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PHOTO & TASK REVIEW */}
        {selectedHunt && tab === 'reviews' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap max-w-full items-center gap-1 p-1 rounded-xl bg-[#F2ECE0]">
                {(['pending', 'approved', 'retry_requested', 'all'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setReviewFilter(f)}
                    className={`min-h-[36px] px-3 sm:px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      reviewFilter === f
                        ? 'bg-white text-[#262626] shadow-sm'
                        : 'text-[#57524A] hover:text-[#262626]'
                    }`}
                  >
                    {f === 'pending'
                      ? 'Pendientes'
                      : f === 'approved'
                      ? 'Aprobadas'
                      : f === 'retry_requested'
                      ? 'Repetir'
                      : 'Todas'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => exportHuntCsv(selectedHunt, stages, teams, submissions)}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#E4DDCB] bg-white px-3.5 text-xs font-medium text-[#262626] hover:bg-[#F2ECE0]"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar CSV
              </button>
            </div>

            {filteredSubmissions.length === 0 ? (
              <div className="bg-white border border-[#E4DDCB] rounded-2xl p-10 text-center text-sm text-[#57524A]">
                No hay entregas que coincidan con este filtro todavía.
              </div>
            ) : (
              <div className="bg-white border border-[#E4DDCB] rounded-2xl divide-y divide-[#F2ECE0]">
                {filteredSubmissions.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => handleOpenReview(sub)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#FAF7EE]/80 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#262626] truncate">
                        {sub.teamName} — Etapa {sub.stageOrder + 1}: {sub.stageTitle}
                      </p>
                      <p className="text-xs text-[#57524A] mt-0.5">
                        {TASK_LABELS[sub.type]} · {sub.checkInMethod === 'gps' ? 'GPS verificado' : 'Ubicación manual'}
                        {sub.hasPhoto ? ' · Foto adjunta' : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm font-semibold text-[#262626] tabular-nums">
                        {sub.pointsAwarded} / {sub.maxPoints}
                      </p>
                      <p
                        className={`text-xs font-medium ${
                          sub.reviewStatus === 'approved'
                            ? 'text-[#7A5900]'
                            : sub.reviewStatus === 'retry_requested'
                            ? 'text-[#9E2A2B]'
                            : 'text-[#9A5B13]'
                        }`}
                      >
                        {sub.reviewStatus === 'approved'
                          ? 'Aprobada'
                          : sub.reviewStatus === 'retry_requested'
                          ? 'Repetir'
                          : 'Por revisar'}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SETTINGS */}
        {selectedHunt && tab === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            className="max-w-2xl bg-white border border-[#E4DDCB] rounded-2xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold text-[#262626]">Ajustes de la caza</h2>
              <button
                type="button"
                onClick={() => void handleCenterOnValladolid()}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-xs font-medium text-[#7A5900] hover:bg-[#FFF3CC]"
              >
                <MapPin className="w-3.5 h-3.5" />
                Centrar en Valladolid
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#57524A] mb-1">Título</label>
                <input
                  type="text"
                  value={settingsTitle}
                  onChange={(e) => setSettingsTitle(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57524A] mb-1">Ciudad / Zona</label>
                <input
                  type="text"
                  value={settingsCity}
                  onChange={(e) => setSettingsCity(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57524A] mb-1">Descripción</label>
              <textarea
                rows={3}
                value={settingsDesc}
                onChange={(e) => setSettingsDesc(e.target.value)}
                className="w-full rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] p-3 text-sm"
              />
            </div>

            <div className="space-y-3 pt-2 border-t border-[#F2ECE0]">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsManual}
                  onChange={(e) => setSettingsManual(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#C99B1D]"
                />
                <div>
                  <p className="text-sm font-medium text-[#262626]">Permitir «Manda tu ubicación» manual / en interior</p>
                  <p className="text-xs text-[#57524A]">
                    Permite que los equipos pulsen «Manda tu ubicación» sin esperar a la detección automática GPS (útil en el aula o en días de lluvia).
                  </p>
                </div>
              </label>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsAdvancePhoto}
                  onChange={(e) => setSettingsAdvancePhoto(e.target.checked)}
                  className="mt-1 w-4 h-4 accent-[#C99B1D]"
                />
                <div>
                  <p className="text-sm font-medium text-[#262626]">Desbloquear la siguiente pista al enviar la foto</p>
                  <p className="text-xs text-[#57524A]">
                    Permite que los equipos sigan caminando sin esperar a la aprobación manual de la foto.
                  </p>
                </div>
              </label>

              {isAdmin && (
                <div className="pt-3 mt-1 border-t border-[#F2ECE0] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[#262626]">Caza predeterminada para invitados</p>
                    <p className="text-xs text-[#57524A]">
                      {defaultHuntId === selectedHunt.id
                        ? 'Esta caza se abre al pulsar «Iniciar la caza» en la portada. Todos los cambios que guardes se ven al instante para todos los usuarios.'
                        : 'Al marcarla como predeterminada se activará y aparecerá para cualquier visitante sin cuenta.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingDefault}
                    onClick={() => void handleToggleDefaultHunt(selectedHunt)}
                    className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-60 ${
                      defaultHuntId === selectedHunt.id
                        ? 'border-[#C99B1D] bg-[#FFF3CC] text-[#7A5900]'
                        : 'border-[#E4DDCB] bg-white text-[#262626] hover:bg-[#F2ECE0]'
                    }`}
                  >
                    <Star className={`w-3.5 h-3.5 ${defaultHuntId === selectedHunt.id ? 'fill-[#FED560]' : ''}`} />
                    {defaultHuntId === selectedHunt.id ? 'Quitar predeterminada' : 'Fijar como predeterminada'}
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-[#FED560] text-[#262626] text-sm font-medium hover:bg-[#F2C541]"
              >
                Guardar ajustes
              </button>
            </div>
          </form>
        )}

        {/* TAB 5: DIDACTIC GUIDE («UNA CIUDAD DE CINE») */}
        {selectedHunt && tab === 'guide' && (
          <CineGuidePanel
            hasActiveDraft={Boolean(draftStage)}
            onCreateStageFromStop={handleCreateStageFromStop}
            onApplyToDraft={handleApplyCineStopToDraft}
          />
        )}
      </main>

      {/* Review Lightbox Modal */}
      {activeSubmission && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-6">
          <div className="w-full max-w-xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-2xl border border-[#E4DDCB] shadow-2xl flex flex-col overflow-hidden animate-sheet-up">
            <div className="px-6 py-4 border-b border-[#E4DDCB] flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-[#262626]">
                  {activeSubmission.teamName} — {activeSubmission.stageTitle}
                </h3>
                <p className="text-xs text-[#57524A]">
                  {TASK_LABELS[activeSubmission.type]} · Distancia {formatDistance(activeSubmission.distanceMeters)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSubmission(null)}
                aria-label="Cerrar revisión"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#57524A] hover:bg-[#F2ECE0]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {activeSubmission.hasPhoto && (
                <div className="rounded-xl overflow-hidden border border-[#E4DDCB] bg-[#FAF7EE] min-h-[200px] flex items-center justify-center">
                  {loadingPhoto ? (
                    <div className="flex items-center gap-2 text-xs text-[#57524A]">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Cargando foto…
                    </div>
                  ) : loadedPhotoUrl ? (
                    <img
                      src={loadedPhotoUrl}
                      alt={`Entrega de ${activeSubmission.teamName}`}
                      className="w-full max-h-[340px] object-contain bg-[#262626]"
                    />
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-[#57524A]">
                      <Camera className="w-4 h-4" />
                      No se pudo cargar la foto
                    </div>
                  )}
                </div>
              )}

              {activeSubmission.photoCaption && (
                <p className="text-sm text-[#262626] bg-[#FAF7EE] rounded-xl p-3">
                  “{activeSubmission.photoCaption}”
                </p>
              )}

              <div>
                <label className="block text-xs font-medium text-[#57524A] mb-1">
                  Puntos otorgados (máx. {activeSubmission.maxPoints})
                </label>
                <input
                  type="number"
                  min={0}
                  max={activeSubmission.maxPoints}
                  value={reviewPoints}
                  onChange={(e) => setReviewPoints(Number(e.target.value) || 0)}
                  className="w-32 min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 font-mono text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#57524A] mb-1">Comentario del profesor</label>
                <textarea
                  rows={2}
                  value={reviewFeedback}
                  onChange={(e) => setReviewFeedback(e.target.value)}
                  placeholder="¡Buena foto! La próxima vez procurad que se vea bien la inscripción de la fecha."
                  className="w-full rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] p-3 text-sm"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-[#E4DDCB] bg-[#FAF7EE] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={savingReview}
                onClick={() => void handleSubmitReview('retry_requested')}
                className="min-h-[44px] px-4 rounded-xl border border-[#9E2A2B] text-[#9E2A2B] text-sm font-medium inline-flex items-center gap-1.5 hover:bg-[#FBECEC]"
              >
                <RotateCcw className="w-4 h-4" />
                Pedir repetición
              </button>
              <button
                type="button"
                disabled={savingReview}
                onClick={() => void handleSubmitReview('approved')}
                className="min-h-[44px] px-5 rounded-xl bg-[#FED560] text-[#262626] text-sm font-medium inline-flex items-center gap-1.5 hover:bg-[#F2C541]"
              >
                <CheckCircle2 className="w-4 h-4" />
                Aprobar
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmRestoreOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-valladolid-title"
        >
          <div className="bg-white border border-[#E4DDCB] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FFF3CC] text-[#7A5900] flex items-center justify-center shrink-0">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <h3
                  id="restore-valladolid-title"
                  className="text-lg font-semibold text-[#262626] leading-snug"
                >
                  {existingValladolidHunt
                    ? `¿Restaurar «${DEFAULT_VALLADOLID_HUNT_TITLE}»?`
                    : `¿Crear «${DEFAULT_VALLADOLID_HUNT_TITLE}»?`}
                </h3>
              </div>
              <button
                type="button"
                disabled={restoringDefault}
                onClick={() => setConfirmRestoreOpen(false)}
                aria-label="Cerrar confirmación"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#57524A] hover:bg-[#F2ECE0]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-[#57524A] leading-relaxed">
              {existingValladolidHunt ? (
                <>
                  Se reemplazarán los datos generales y todas las etapas de{' '}
                  <strong className="text-[#262626]">«{existingValladolidHunt.title}»</strong>{' '}
                  por las 8 paradas originales de <em>Una ciudad de cine</em>. Se conservará su código de acceso{' '}
                  <strong className="font-mono text-[#7A5900]">{existingValladolidHunt.joinCode}</strong>{' '}
                  y quedará en estado activa.
                </>
              ) : (
                <>
                  Se creará y activará la caza{' '}
                  <strong className="text-[#262626]">«{DEFAULT_VALLADOLID_HUNT_TITLE}»</strong>{' '}
                  con las 8 paradas originales de <em>Una ciudad de cine</em> y un nuevo código de acceso de 6 caracteres.
                </>
              )}
            </p>

            {isAdmin && (
              <label className="flex items-start gap-2.5 rounded-xl bg-[#FAF7EE] border border-[#E4DDCB] p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoSetAsDefault}
                  onChange={(e) => setAlsoSetAsDefault(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#C99B1D]"
                />
                <span className="text-xs text-[#57524A] leading-snug">
                  <strong className="text-[#262626]">Fijar también como predeterminada global</strong>{' '}
                  para que sea la que se abra al pulsar «Iniciar la caza».
                </span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={restoringDefault}
                onClick={() => setConfirmRestoreOpen(false)}
                className="min-h-[42px] px-4 rounded-xl border border-[#E4DDCB] text-sm font-medium text-[#262626] hover:bg-[#F2ECE0] disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={restoringDefault}
                onClick={() => void handleConfirmRestoreValladolid()}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#FED560] text-sm font-semibold text-[#262626] hover:bg-[#F2C541] disabled:opacity-60"
              >
                {restoringDefault ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {existingValladolidHunt ? 'Restaurando…' : 'Creando…'}
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    {existingValladolidHunt ? 'Sí, restaurar' : 'Sí, crear y activar'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <MoodleImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(hunt) => {
          setImportOpen(false);
          setSelectedHuntId(hunt.id);
          setTab('stages');
          showToast(`Importada «${hunt.title}» con ${hunt.totalStages} etapas. Pulsa «Fijar» cuando quieras hacerla predeterminada.`);
        }}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-xl bg-[#262626] text-white px-4 py-2.5 text-xs font-medium shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
};
