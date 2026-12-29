import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  MapPin,
  RefreshCw,
  Rocket,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { HuntDoc, StageTaskType } from '../types';
import { createHuntWithStages } from '../lib/firestoreApi';
import { formatCoords } from '../lib/geo';
import { FieldMap, type FieldMapStage } from './FieldMap';

interface AIHuntGeneratorProps {
  user: User;
  onCancel: () => void;
  onCreated: (hunt: HuntDoc, activated: boolean) => void;
}

type TaskPreference = 'mixed' | StageTaskType;

interface GeneratedStageDraft {
  tempId: string;
  title: string;
  clue: string;
  hint: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  points: number;
  taskType: StageTaskType;
  photoPrompt: string;
  mcqQuestion: string;
  mcqOptions: string[];
  mcqCorrectIndex: number;
  mcqExplanation: string;
}

interface GeneratedHuntDraft {
  title: string;
  description: string;
  cityName: string;
  centerLat: number;
  centerLng: number;
  allowManualCheckIn: boolean;
  stages: GeneratedStageDraft[];
}

const GRADE_LEVELS = [
  '5.º–6.º de Primaria',
  '1.º–2.º de ESO',
  '3.º–4.º de ESO',
  '1.º–2.º de Bachillerato',
  'Formación Profesional',
  'Universidad',
  'Público general / Familias',
];

const SUBJECTS = [
  'Historia y patrimonio',
  'Lengua y literatura',
  'Geografía y urbanismo',
  'Arte y arquitectura',
  'Cine y cultura',
  'Ciencias y naturaleza',
  'Interdisciplinar',
];

const DURATIONS = ['30–45 min', '60 min', '90 min', '2 horas'];

const TONES = [
  'Didáctico y cercano',
  'Aventura y misterio',
  'Rigor histórico',
  'Divulgativo para familias',
];

const STAGE_COUNT_OPTIONS = [3, 4, 5, 6, 7, 8, 10];

const TASK_PREF_OPTIONS: Array<{ id: TaskPreference; label: string; desc: string }> = [
  { id: 'mixed', label: 'Variado', desc: 'Combina test, foto y GPS' },
  { id: 'mcq', label: 'Solo test', desc: 'Opción múltiple' },
  { id: 'photo', label: 'Solo foto', desc: 'Retos fotográficos' },
  { id: 'mcq_and_photo', label: 'Test + foto', desc: 'Ambas pruebas' },
  { id: 'checkin', label: 'Solo GPS', desc: 'Llegada al punto' },
];

const TASK_LABELS: Record<StageTaskType, string> = {
  checkin: 'Control GPS',
  mcq: 'Opción múltiple',
  photo: 'Reto fotográfico',
  mcq_and_photo: 'Test + Foto',
};

const QUICK_INSTRUCTION_CHIPS = [
  'Recorrido accesible sin escaleras',
  'Incluye curiosidades poco conocidas',
  'Enfoca las preguntas en la observación del edificio',
  'Céntralo en un radio de paseo corto',
];

export const AIHuntGenerator: React.FC<AIHuntGeneratorProps> = ({
  user,
  onCancel,
  onCreated,
}) => {
  // Form inputs
  const [city, setCity] = useState('Valladolid');
  const [area, setArea] = useState('');
  const [stageCount, setStageCount] = useState(5);
  const [gradeLevel, setGradeLevel] = useState('1.º–2.º de ESO');
  const [subject, setSubject] = useState('Historia y patrimonio');
  const [theme, setTheme] = useState('');
  const [duration, setDuration] = useState('60 min');
  const [taskPreference, setTaskPreference] = useState<TaskPreference>('mixed');
  const [tone, setTone] = useState('Didáctico y cercano');
  const [allowManualCheckIn, setAllowManualCheckIn] = useState(true);
  const [instructions, setInstructions] = useState('');

  // Generation & saving state
  const [generating, setGenerating] = useState(false);
  const [savingMode, setSavingMode] = useState<'draft' | 'active' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<GeneratedHuntDraft | null>(null);
  const [selectedStageId, setSelectedStageId] = useState<string | null>(null);

  const mapStages = useMemo<FieldMapStage[]>(() => {
    if (!preview) return [];
    return preview.stages.map((s, idx) => ({
      id: s.tempId,
      order: idx,
      title: s.title,
      lat: s.lat,
      lng: s.lng,
      radiusMeters: s.radiusMeters,
      polygonWkt: '',
      state: selectedStageId === s.tempId ? 'selected' : 'preview',
    }));
  }, [preview, selectedStageId]);

  const totalPoints = useMemo(() => {
    if (!preview) return 0;
    return preview.stages.reduce((acc, s) => acc + (Number(s.points) || 0), 0);
  }, [preview]);

  const handleAppendChip = (text: string) => {
    setInstructions((prev) => {
      const trimmed = prev.trim();
      if (trimmed.includes(text)) return prev;
      const next = trimmed ? `${trimmed}. ${text}` : text;
      return next.slice(0, 1500);
    });
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmedCity = city.trim();
    if (trimmedCity.length < 2) {
      setError('Indica la ciudad o localidad donde se realizará la caza.');
      return;
    }

    setError(null);
    setGenerating(true);

    try {
      const idToken = await user.getIdToken();
      const response = await fetch('/api/ai/generate-hunt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          city: trimmedCity,
          area: area.trim(),
          stageCount,
          gradeLevel,
          subject,
          theme: theme.trim(),
          duration,
          taskPreference,
          tone,
          allowManualCheckIn,
          instructions: instructions.trim(),
        }),
      });

      let payload: { hunt?: Omit<GeneratedHuntDraft, 'stages'> & { stages: Omit<GeneratedStageDraft, 'tempId'>[] }; error?: string } = {};
      try {
        payload = await response.json();
      } catch {
        payload = {};
      }

      if (!response.ok || !payload.hunt) {
        throw new Error(
          payload.error || 'No se pudo generar la caza del tesoro con IA. Inténtalo de nuevo.'
        );
      }

      const stagesWithIds: GeneratedStageDraft[] = payload.hunt.stages.map((st, idx) => ({
        ...st,
        tempId: `ai_${Date.now()}_${idx}`,
      }));

      setPreview({
        title: payload.hunt.title,
        description: payload.hunt.description,
        cityName: payload.hunt.cityName,
        centerLat: payload.hunt.centerLat,
        centerLng: payload.hunt.centerLng,
        allowManualCheckIn: payload.hunt.allowManualCheckIn,
        stages: stagesWithIds,
      });
      setSelectedStageId(stagesWithIds[0]?.tempId ?? null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Ocurrió un error al conectar con el generador de IA.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const updateStageDraft = (tempId: string, patch: Partial<GeneratedStageDraft>) => {
    setPreview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        stages: prev.stages.map((s) => (s.tempId === tempId ? { ...s, ...patch } : s)),
      };
    });
  };

  const removeStageDraft = (tempId: string) => {
    setPreview((prev) => {
      if (!prev || prev.stages.length <= 1) return prev;
      const nextStages = prev.stages.filter((s) => s.tempId !== tempId);
      const centerLat = Number(
        (nextStages.reduce((acc, s) => acc + s.lat, 0) / nextStages.length).toFixed(6)
      );
      const centerLng = Number(
        (nextStages.reduce((acc, s) => acc + s.lng, 0) / nextStages.length).toFixed(6)
      );
      if (selectedStageId === tempId) {
        setSelectedStageId(nextStages[0]?.tempId ?? null);
      }
      return { ...prev, centerLat, centerLng, stages: nextStages };
    });
  };

  const handleSaveHunt = async (activate: boolean) => {
    if (!preview || preview.stages.length === 0) return;
    setError(null);
    setSavingMode(activate ? 'active' : 'draft');

    try {
      const created = await createHuntWithStages({
        title: preview.title.trim() || `Ruta por ${preview.cityName}`,
        description: preview.description.trim(),
        cityName: preview.cityName.trim() || city.trim(),
        centerLat: preview.centerLat,
        centerLng: preview.centerLng,
        allowManualCheckIn: preview.allowManualCheckIn,
        advanceOnPhotoSubmit: true,
        initialStatus: activate ? 'active' : 'draft',
        stages: preview.stages.map((s) => ({
          title: s.title,
          clue: s.clue,
          hint: s.hint,
          lat: s.lat,
          lng: s.lng,
          radiusMeters: s.radiusMeters,
          points: s.points,
          taskType: s.taskType,
          photoPrompt: s.photoPrompt,
          mcqQuestion: s.mcqQuestion,
          mcqOptions: s.mcqOptions,
          mcqCorrectIndex: s.mcqCorrectIndex,
          mcqExplanation: s.mcqExplanation,
        })),
      });
      onCreated(created, activate);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo guardar la caza generada.'
      );
    } finally {
      setSavingMode(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57524A] hover:text-[#262626] mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Volver a mis cazas
          </button>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FED560] text-[#262626] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-[#262626] leading-tight">
                Crear caza con inteligencia artificial
              </h1>
              <p className="text-sm text-[#57524A]">
                Responde a unas preguntas clave, añade tus indicaciones y genera un borrador completo listo para revisar y activar.
              </p>
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#FBECEC] border border-[#9E2A2B]/25 px-4 py-3 text-sm text-[#9E2A2B]"
        >
          {error}
        </div>
      )}

      {/* STEP 1 & 2: FORM */}
      {!preview && (
        <form onSubmit={handleGenerate} className="space-y-5">
          {/* Card 1: Key questions */}
          <div className="bg-white border border-[#E4DDCB] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="border-b border-[#F2ECE0] pb-3">
              <h2 className="text-lg font-semibold text-[#262626]">
                1. Preguntas clave de la ruta
              </h2>
              <p className="text-xs text-[#57524A] mt-0.5">
                Estos datos permiten adaptar las paradas reales, la dificultad y el tono al grupo.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="ai-city"
                  className="block text-xs font-semibold text-[#262626] mb-1.5"
                >
                  Ciudad o localidad *
                </label>
                <input
                  id="ai-city"
                  type="text"
                  required
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ej.: Valladolid, Salamanca, Toledo…"
                  className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm text-[#262626] focus:outline-none focus:border-[#C99B1D]"
                />
              </div>

              <div>
                <label
                  htmlFor="ai-area"
                  className="block text-xs font-semibold text-[#262626] mb-1.5"
                >
                  Zona o barrio (opcional)
                </label>
                <input
                  id="ai-area"
                  type="text"
                  maxLength={120}
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="Ej.: Centro histórico, Plaza Mayor…"
                  className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm text-[#262626] focus:outline-none focus:border-[#C99B1D]"
                />
              </div>

              <div>
                <label
                  htmlFor="ai-grade"
                  className="block text-xs font-semibold text-[#262626] mb-1.5"
                >
                  Curso / etapa educativa
                </label>
                <select
                  id="ai-grade"
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm text-[#262626] focus:outline-none focus:border-[#C99B1D]"
                >
                  {GRADE_LEVELS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ai-subject"
                  className="block text-xs font-semibold text-[#262626] mb-1.5"
                >
                  Materia o enfoque
                </label>
                <select
                  id="ai-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm text-[#262626] focus:outline-none focus:border-[#C99B1D]"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ai-duration"
                  className="block text-xs font-semibold text-[#262626] mb-1.5"
                >
                  Duración aproximada
                </label>
                <select
                  id="ai-duration"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm text-[#262626] focus:outline-none focus:border-[#C99B1D]"
                >
                  {DURATIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ai-tone"
                  className="block text-xs font-semibold text-[#262626] mb-1.5"
                >
                  Tono narrativo
                </label>
                <select
                  id="ai-tone"
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm text-[#262626] focus:outline-none focus:border-[#C99B1D]"
                >
                  {TONES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-1">
              <div>
                <span className="block text-xs font-semibold text-[#262626] mb-2">
                  Número de etapas
                </span>
                <div className="flex flex-wrap gap-2">
                  {STAGE_COUNT_OPTIONS.map((num) => {
                    const active = stageCount === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setStageCount(num)}
                        className={`min-h-[40px] min-w-[46px] rounded-xl border px-3 text-sm font-semibold tabular-nums transition-colors ${
                          active
                            ? 'border-[#C99B1D] bg-[#FED560] text-[#262626]'
                            : 'border-[#E4DDCB] bg-[#FAF7EE] text-[#57524A] hover:bg-[#F2ECE0]'
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="ai-theme"
                  className="block text-xs font-semibold text-[#262626] mb-2"
                >
                  Temática o hilo conductor (opcional)
                </label>
                <input
                  id="ai-theme"
                  type="text"
                  maxLength={160}
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  placeholder="Ej.: El Siglo de Oro, mujeres en la historia, arquitectura mudéjar…"
                  className="w-full min-h-[40px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm text-[#262626] focus:outline-none focus:border-[#C99B1D]"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#262626] mb-2">
                Tipo de pruebas en las paradas
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {TASK_PREF_OPTIONS.map((opt) => {
                  const active = taskPreference === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTaskPreference(opt.id)}
                      className={`text-left rounded-xl border px-3 py-2.5 transition-colors ${
                        active
                          ? 'border-[#C99B1D] bg-[#FFF3CC] text-[#262626]'
                          : 'border-[#E4DDCB] bg-[#FAF7EE] text-[#57524A] hover:bg-[#F2ECE0]'
                      }`}
                    >
                      <p className="text-xs font-semibold text-[#262626]">{opt.label}</p>
                      <p className="text-[11px] text-[#57524A] leading-snug mt-0.5">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={allowManualCheckIn}
                onChange={(e) => setAllowManualCheckIn(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#C99B1D]"
              />
              <span className="text-xs text-[#57524A] leading-snug">
                <strong className="text-[#262626]">Permitir «Manda tu ubicación» manual:</strong> útil si alguna parada está en interior, bajo soportales o con cobertura GPS irregular.
              </span>
            </label>
          </div>

          {/* Card 2: Free instructions */}
          <div className="bg-white border border-[#E4DDCB] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-end justify-between gap-2 border-b border-[#F2ECE0] pb-3">
              <div>
                <h2 className="text-lg font-semibold text-[#262626]">
                  2. Instrucciones adicionales
                </h2>
                <p className="text-xs text-[#57524A] mt-0.5">
                  Indica monumentos obligatorios, lo que quieres evitar, objetivos didácticos o cualquier detalle especial.
                </p>
              </div>
              <span className="font-mono text-[11px] text-[#57524A] tabular-nums shrink-0">
                {instructions.length}/1500
              </span>
            </div>

            <textarea
              id="ai-instructions"
              rows={4}
              maxLength={1500}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Ej.: Quiero que empiece en la Plaza Mayor y termine cerca de la Universidad. Incluye preguntas sobre fechas y estilos arquitectónicos. Tono motivador para trabajar en grupos de 3."
              className="w-full rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] p-3.5 text-sm text-[#262626] placeholder:text-[#8F887A] focus:outline-none focus:border-[#C99B1D]"
            />

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-[#57524A]">Ideas rápidas:</span>
              {QUICK_INSTRUCTION_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleAppendChip(chip)}
                  className="rounded-lg border border-[#E4DDCB] bg-white px-2.5 py-1 text-[11px] text-[#57524A] hover:bg-[#FFF3CC] hover:border-[#C99B1D]/50 hover:text-[#262626] transition-colors"
                >
                  + {chip}
                </button>
              ))}
            </div>
          </div>

          {/* Submit Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#E4DDCB] rounded-2xl p-4 sm:px-6">
            <p className="text-xs text-[#57524A] leading-snug max-w-xl">
              La caza se mostrará primero en <strong>vista previa editable</strong> con su plano. No se publicará hasta que pulses guardar o activar.
            </p>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={generating}
                onClick={onCancel}
                className="min-h-[44px] px-4 rounded-xl border border-[#E4DDCB] text-sm font-medium text-[#262626] hover:bg-[#F2ECE0] disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={generating}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FED560] px-5 text-sm font-semibold text-[#262626] hover:bg-[#F2C541] disabled:opacity-60 whitespace-nowrap"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generando caza…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Generar caza con IA
                  </>
                )}
              </button>
            </div>
          </div>

          {generating && (
            <div className="rounded-2xl bg-[#FFF3CC] border border-[#C99B1D]/30 p-5 flex items-center gap-3.5 text-sm text-[#7A5900]">
              <Loader2 className="w-5 h-5 animate-spin shrink-0" />
              <div>
                <p className="font-semibold text-[#262626]">
                  Diseñando el recorrido en {city.trim() || 'la ciudad'}…
                </p>
                <p className="text-xs text-[#57524A] mt-0.5">
                  Seleccionando {stageCount} paradas reales, ubicando coordenadas y redactando las pistas y pruebas para {gradeLevel}. Puede tardar unos 10–25 segundos.
                </p>
              </div>
            </div>
          )}
        </form>
      )}

      {/* STEP 3: PREVIEW & ACTIVATE */}
      {preview && (
        <div className="space-y-5">
          {/* Action bar */}
          <div className="bg-white border border-[#C99B1D]/40 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7A5900]">
                <CheckCircle2 className="w-4 h-4" />
                Propuesta generada con IA · {preview.stages.length} etapas · {totalPoints} pts en total
              </div>
              <p className="text-xs text-[#57524A]">
                Revisa los textos y las chinchetas en el plano. Puedes guardarla como borrador o activarla al instante con su código de aula.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={savingMode !== null || generating}
                onClick={() => setPreview(null)}
                className="min-h-[42px] px-3.5 rounded-xl border border-[#E4DDCB] bg-white text-xs font-medium text-[#262626] hover:bg-[#F2ECE0] disabled:opacity-50"
              >
                Ajustar formulario
              </button>
              <button
                type="button"
                disabled={savingMode !== null || generating}
                onClick={() => void handleGenerate()}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-[#E4DDCB] bg-white text-xs font-medium text-[#262626] hover:bg-[#F2ECE0] disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
                Regenerar
              </button>
              <button
                type="button"
                disabled={savingMode !== null || generating}
                onClick={() => void handleSaveHunt(false)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl border border-[#C99B1D] bg-[#FFF3CC] text-xs font-semibold text-[#7A5900] hover:bg-[#FCE8A6] disabled:opacity-50"
              >
                {savingMode === 'draft' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                Guardar como borrador
              </button>
              <button
                type="button"
                disabled={savingMode !== null || generating}
                onClick={() => void handleSaveHunt(true)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-[#FED560] text-xs font-semibold text-[#262626] hover:bg-[#F2C541] disabled:opacity-50"
              >
                {savingMode === 'active' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Rocket className="w-3.5 h-3.5" />
                )}
                Guardar y activar ahora
              </button>
            </div>
          </div>

          {/* General hunt details + Map preview */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-white border border-[#E4DDCB] rounded-2xl p-5 space-y-4">
              <h2 className="text-base font-semibold text-[#262626]">Datos generales</h2>
              <div>
                <label className="block text-xs font-medium text-[#57524A] mb-1">
                  Título de la caza
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={preview.title}
                  onChange={(e) => setPreview({ ...preview, title: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm font-medium text-[#262626]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57524A] mb-1">
                  Ciudad
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={preview.cityName}
                  onChange={(e) => setPreview({ ...preview, cityName: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm text-[#262626]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57524A] mb-1">
                  Descripción / misión para el alumnado
                </label>
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={preview.description}
                  onChange={(e) => setPreview({ ...preview, description: e.target.value })}
                  className="w-full rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] p-3 text-sm text-[#262626]"
                />
              </div>
              <p className="text-[11px] text-[#57524A] bg-[#FAF7EE] rounded-xl p-3 border border-[#F2ECE0] leading-snug">
                <strong className="text-[#262626]">Consejo:</strong> tras guardar, podrás mover cualquier chincheta con un clic en la pestaña <em>Etapas</em> y añadir imágenes o fichas didácticas.
              </p>
            </div>

            <div className="lg:col-span-7 bg-white border border-[#E4DDCB] rounded-2xl overflow-hidden flex flex-col min-h-[340px]">
              <div className="px-4 py-2.5 border-b border-[#F2ECE0] flex items-center justify-between text-xs text-[#57524A]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#262626]">
                  <MapPin className="w-3.5 h-3.5 text-[#7A5900]" />
                  Vista previa del plano ({preview.stages.length} paradas)
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  {formatCoords(preview.centerLat, preview.centerLng)}
                </span>
              </div>
              <div className="flex-1 relative min-h-[300px]">
                <FieldMap
                  center={{ lat: preview.centerLat, lng: preview.centerLng }}
                  zoom={14}
                  stages={mapStages}
                  selectedStageId={selectedStageId}
                  onSelectStage={(id) => setSelectedStageId(id)}
                  fitBoundsTrigger={`ai_preview_${preview.stages.map((s) => s.tempId).join('_')}`}
                  className="w-full h-full min-h-[300px]"
                />
              </div>
            </div>
          </div>

          {/* Stage cards */}
          <div className="space-y-3">
            <h2 className="text-lg font-semibold text-[#262626]">
              Etapas propuestas ({preview.stages.length})
            </h2>
            {preview.stages.map((stage, idx) => {
              const expanded = selectedStageId === stage.tempId;
              const hasMcq = stage.taskType === 'mcq' || stage.taskType === 'mcq_and_photo';
              const hasPhoto = stage.taskType === 'photo' || stage.taskType === 'mcq_and_photo';
              return (
                <div
                  key={stage.tempId}
                  className={`bg-white border rounded-2xl overflow-hidden transition-colors ${
                    expanded ? 'border-[#C99B1D]' : 'border-[#E4DDCB]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedStageId(expanded ? null : stage.tempId)}
                    className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF7EE]/70"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-full bg-[#FED560] text-[#262626] font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#262626] truncate">
                          {stage.title}
                        </p>
                        <p className="text-[11px] text-[#57524A] truncate">
                          {TASK_LABELS[stage.taskType]} · {stage.points} pts · Radio {stage.radiusMeters} m ·{' '}
                          <span className="font-mono">{formatCoords(stage.lat, stage.lng)}</span>
                        </p>
                      </div>
                    </div>
                    {expanded ? (
                      <ChevronUp className="w-4 h-4 text-[#57524A] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#57524A] shrink-0" />
                    )}
                  </button>

                  {expanded && (
                    <div className="px-5 pb-5 pt-2 border-t border-[#F2ECE0] space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-6">
                          <label className="block text-[11px] font-medium text-[#57524A] mb-1">
                            Nombre del lugar
                          </label>
                          <input
                            type="text"
                            maxLength={120}
                            value={stage.title}
                            onChange={(e) =>
                              updateStageDraft(stage.tempId, { title: e.target.value })
                            }
                            className="w-full min-h-[38px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-[#57524A] mb-1">
                            Puntos
                          </label>
                          <input
                            type="number"
                            min={10}
                            max={500}
                            value={stage.points}
                            onChange={(e) =>
                              updateStageDraft(stage.tempId, {
                                points: Math.max(10, Math.min(500, Number(e.target.value) || 0)),
                              })
                            }
                            className="w-full min-h-[38px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 font-mono text-xs tabular-nums"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-[#57524A] mb-1">
                            Radio (m)
                          </label>
                          <input
                            type="number"
                            min={20}
                            max={300}
                            value={stage.radiusMeters}
                            onChange={(e) =>
                              updateStageDraft(stage.tempId, {
                                radiusMeters: Math.max(20, Math.min(300, Number(e.target.value) || 45)),
                              })
                            }
                            className="w-full min-h-[38px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 font-mono text-xs tabular-nums"
                          />
                        </div>
                        <div className="sm:col-span-2 flex items-end">
                          <button
                            type="button"
                            disabled={preview.stages.length <= 1}
                            onClick={() => removeStageDraft(stage.tempId)}
                            className="w-full min-h-[38px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#E4DDCB] text-xs font-medium text-[#9E2A2B] hover:bg-[#FBECEC] disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Quitar
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-[#57524A] mb-1">
                          Pista para encontrar el lugar
                        </label>
                        <textarea
                          rows={3}
                          maxLength={2000}
                          value={stage.clue}
                          onChange={(e) =>
                            updateStageDraft(stage.tempId, { clue: e.target.value })
                          }
                          className="w-full rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] p-3 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-[#57524A] mb-1">
                          Ayuda breve opcional
                        </label>
                        <input
                          type="text"
                          maxLength={600}
                          value={stage.hint}
                          onChange={(e) =>
                            updateStageDraft(stage.tempId, { hint: e.target.value })
                          }
                          className="w-full min-h-[38px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm"
                        />
                      </div>

                      {hasMcq && (
                        <div className="rounded-xl bg-[#FAF7EE] border border-[#E4DDCB] p-4 space-y-3">
                          <p className="text-xs font-semibold text-[#262626]">
                            Pregunta de opción múltiple
                          </p>
                          <input
                            type="text"
                            maxLength={800}
                            value={stage.mcqQuestion}
                            onChange={(e) =>
                              updateStageDraft(stage.tempId, { mcqQuestion: e.target.value })
                            }
                            className="w-full min-h-[38px] rounded-lg border border-[#E4DDCB] bg-white px-3 text-sm"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {stage.mcqOptions.map((opt, optIdx) => (
                              <label
                                key={optIdx}
                                className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 cursor-pointer ${
                                  stage.mcqCorrectIndex === optIdx
                                    ? 'border-[#C99B1D] bg-[#FFF3CC]'
                                    : 'border-[#E4DDCB] bg-white'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`mcq_${stage.tempId}`}
                                  checked={stage.mcqCorrectIndex === optIdx}
                                  onChange={() =>
                                    updateStageDraft(stage.tempId, { mcqCorrectIndex: optIdx })
                                  }
                                  className="accent-[#C99B1D]"
                                />
                                <input
                                  type="text"
                                  maxLength={180}
                                  value={opt}
                                  onChange={(e) => {
                                    const nextOpts = [...stage.mcqOptions];
                                    nextOpts[optIdx] = e.target.value;
                                    updateStageDraft(stage.tempId, { mcqOptions: nextOpts });
                                  }}
                                  className="flex-1 bg-transparent text-xs focus:outline-none min-w-0"
                                />
                              </label>
                            ))}
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-[#57524A] mb-1">
                              Explicación didáctica
                            </label>
                            <input
                              type="text"
                              maxLength={600}
                              value={stage.mcqExplanation}
                              onChange={(e) =>
                                updateStageDraft(stage.tempId, { mcqExplanation: e.target.value })
                              }
                              className="w-full min-h-[36px] rounded-lg border border-[#E4DDCB] bg-white px-3 text-xs"
                            />
                          </div>
                        </div>
                      )}

                      {hasPhoto && (
                        <div className="rounded-xl bg-[#FAF7EE] border border-[#E4DDCB] p-4 space-y-2">
                          <label className="block text-xs font-semibold text-[#262626]">
                            Consigna del reto fotográfico
                          </label>
                          <textarea
                            rows={2}
                            maxLength={500}
                            value={stage.photoPrompt}
                            onChange={(e) =>
                              updateStageDraft(stage.tempId, { photoPrompt: e.target.value })
                            }
                            className="w-full rounded-lg border border-[#E4DDCB] bg-white p-2.5 text-sm"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
