import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clipboard,
  ClipboardCheck,
  Film,
  Lock,
} from 'lucide-react';
import type { StageDoc } from '../types';
import {
  DEBRIEF_PROMPT,
  INFO_CHECKLIST_ITEMS,
  MOVIE_COMMISSION_LETTER,
  PHOTO_CHECKLIST_ITEMS,
} from '../data/ciudadDeCine';

export interface StageDossierEntry {
  info: Record<string, string>;
  photos: Record<string, boolean>;
  justification: string;
}

export type DossierMap = Record<string, StageDossierEntry>;

export function getStageDossierProgress(entry: StageDossierEntry | undefined): {
  done: number;
  total: number;
  complete: boolean;
} {
  const total = PHOTO_CHECKLIST_ITEMS.length;
  const done = entry
    ? PHOTO_CHECKLIST_ITEMS.filter((item) => Boolean(entry.photos[item.id])).length
    : 0;
  return { done, total, complete: total > 0 && done >= total };
}

interface DossierViewProps {
  huntTitle: string;
  teamName: string;
  stages: StageDoc[];
  entries: DossierMap;
  onEntriesChange: React.Dispatch<React.SetStateAction<DossierMap>>;
  taskCompletedIds: string[];
  activeStageId: string | null;
  focusStageId?: string | null;
  onGoToNextClue?: () => void;
  onGoToTask?: () => void;
}

function emptyEntry(stageTitle?: string): StageDossierEntry {
  return {
    info: stageTitle ? { name: stageTitle } : {},
    photos: {},
    justification: '',
  };
}

export const DossierView: React.FC<DossierViewProps> = ({
  huntTitle,
  teamName,
  stages,
  entries,
  onEntriesChange,
  taskCompletedIds,
  activeStageId,
  focusStageId,
  onGoToNextClue,
  onGoToTask,
}) => {
  const [selectedStageId, setSelectedStageId] = useState<string>(
    focusStageId || activeStageId || stages[0]?.id || ''
  );
  const [letterOpen, setLetterOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (focusStageId) {
      setSelectedStageId(focusStageId);
    }
  }, [focusStageId]);

  useEffect(() => {
    if (!selectedStageId && (activeStageId || stages[0]?.id)) {
      setSelectedStageId(activeStageId || stages[0].id);
    }
  }, [activeStageId, stages, selectedStageId]);

  const activeStageIndex = useMemo(() => {
    if (!activeStageId) return stages.length;
    const idx = stages.findIndex((s) => s.id === activeStageId);
    return idx >= 0 ? idx : stages.length;
  }, [stages, activeStageId]);

  const selectedStage = useMemo(
    () => stages.find((s) => s.id === selectedStageId) ?? stages[0] ?? null,
    [stages, selectedStageId]
  );

  const currentEntry: StageDossierEntry = useMemo(() => {
    if (!selectedStage) return emptyEntry();
    return entries[selectedStage.id] ?? emptyEntry(selectedStage.title);
  }, [entries, selectedStage]);

  const selectedTaskDone = selectedStage ? taskCompletedIds.includes(selectedStage.id) : false;
  const selectedDossierProgress = getStageDossierProgress(
    selectedStage ? entries[selectedStage.id] : undefined
  );
  const allStagesDone = stages.length > 0 && !activeStageId;

  const updateInfo = (fieldId: string, value: string) => {
    if (!selectedStage) return;
    onEntriesChange((prev) => {
      const base = prev[selectedStage.id] ?? emptyEntry(selectedStage.title);
      return {
        ...prev,
        [selectedStage.id]: {
          ...base,
          info: { ...base.info, [fieldId]: value },
        },
      };
    });
  };

  const togglePhoto = (photoId: string) => {
    if (!selectedStage) return;
    onEntriesChange((prev) => {
      const base = prev[selectedStage.id] ?? emptyEntry(selectedStage.title);
      return {
        ...prev,
        [selectedStage.id]: {
          ...base,
          photos: { ...base.photos, [photoId]: !base.photos[photoId] },
        },
      };
    });
  };

  const updateJustification = (value: string) => {
    if (!selectedStage) return;
    onEntriesChange((prev) => {
      const base = prev[selectedStage.id] ?? emptyEntry(selectedStage.title);
      return {
        ...prev,
        [selectedStage.id]: {
          ...base,
          justification: value,
        },
      };
    });
  };

  const stats = useMemo(() => {
    const totalChecks = stages.length * PHOTO_CHECKLIST_ITEMS.length;
    let doneChecks = 0;
    stages.forEach((s) => {
      const entry = entries[s.id];
      if (!entry) return;
      PHOTO_CHECKLIST_ITEMS.forEach((p) => {
        if (entry.photos[p.id]) doneChecks += 1;
      });
    });
    return { doneChecks, totalChecks };
  }, [stages, entries]);

  const handleCopyBook = async () => {
    const lines: string[] = [
      `BOOK DE LOCALIZACIONES — ${huntTitle}`,
      `Equipo: ${teamName}`,
      '',
    ];
    stages.forEach((st) => {
      const e = entries[st.id];
      const infoLines = INFO_CHECKLIST_ITEMS.map((item) => {
        const val = e?.info[item.id]?.trim();
        return `  - ${item.label}: ${val || '—'}`;
      });
      const donePhotos = PHOTO_CHECKLIST_ITEMS.filter((p) => e?.photos[p.id]).map((p) => p.label);
      lines.push(`PARADA ${st.order + 1}: ${st.title}`);
      lines.push(...infoLines);
      lines.push(
        `  - Fotorreportaje (${donePhotos.length}/${PHOTO_CHECKLIST_ITEMS.length}): ${
          donePhotos.length > 0 ? donePhotos.join('; ') : 'Sin marcar'
        }`
      );
      if (e?.justification?.trim()) {
        lines.push(`  - Propuesta para la película: ${e.justification.trim()}`);
      }
      lines.push('');
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-5 max-w-2xl mx-auto space-y-4 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-[#262626]">Dossier de rodaje</h2>
          <p className="text-xs text-[#57524A] mt-0.5 tabular-nums">
            Lista de comprobación del equipo · {stats.doneChecks}/{stats.totalChecks} fotos marcadas
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleCopyBook()}
          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#E4DDCB] bg-white px-3.5 text-xs font-medium text-[#7A5900] hover:bg-[#FFF3CC] whitespace-nowrap"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Clipboard className="w-3.5 h-3.5" />}
          {copied ? 'Book copiado' : 'Copiar book'}
        </button>
      </div>

      {/* Collapsible Mission Letter */}
      <div className="bg-white border border-[#E4DDCB] rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setLetterOpen((v) => !v)}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF7EE]/70"
        >
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#262626]">
            <Film className="w-4 h-4 text-[#9A5B13] shrink-0" />
            Carta de la Valladolid Movie Commission
          </span>
          {letterOpen ? (
            <ChevronUp className="w-4 h-4 text-[#57524A] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#57524A] shrink-0" />
          )}
        </button>
        {letterOpen && (
          <div className="px-4 pb-4 pt-1 border-t border-[#F2ECE0] space-y-2.5 text-xs text-[#262626] leading-relaxed bg-[#FAF7EE]/60">
            {MOVIE_COMMISSION_LETTER.paragraphs.map((p, idx) => (
              <p key={idx}>{p}</p>
            ))}
            <p className="text-[#57524A] pt-1">
              <strong>Puesta en común:</strong> {DEBRIEF_PROMPT}
            </p>
          </div>
        )}
      </div>

      {stages.length === 0 ? (
        <div className="bg-white border border-[#E4DDCB] rounded-2xl p-8 text-center text-sm text-[#57524A]">
          Cuando el profesor añada paradas al recorrido, aparecerán aquí para completar vuestro book.
        </div>
      ) : (
        <>
          {/* Stage selector (future stages stay locked until task + dossier of previous stage are done) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {stages.map((st, idx) => {
              const active = st.id === selectedStage?.id;
              const isLocked = idx > activeStageIndex;
              const progress = getStageDossierProgress(entries[st.id]);
              const stageTaskDone = taskCompletedIds.includes(st.id);
              const fullyDone = stageTaskDone && progress.complete;
              return (
                <button
                  key={st.id}
                  type="button"
                  disabled={isLocked}
                  title={
                    isLocked
                      ? 'Completa la tarea y marca todo en el dossier del escenario anterior para desbloquearlo'
                      : `${st.title} (${progress.done}/${progress.total})`
                  }
                  onClick={() => setSelectedStageId(st.id)}
                  className={`min-h-[38px] px-3 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1 transition-colors tabular-nums ${
                    active
                      ? 'border-[#C99B1D] bg-[#FED560] text-[#262626]'
                      : isLocked
                      ? 'border-[#E4DDCB] bg-[#F2ECE0]/70 text-[#8F887A] cursor-not-allowed'
                      : fullyDone
                      ? 'border-[#C99B1D]/50 bg-[#FFF3CC] text-[#262626] hover:bg-[#FCE8A6]'
                      : 'border-[#E4DDCB] bg-white text-[#262626] hover:bg-[#F2ECE0]'
                  }`}
                >
                  {isLocked ? (
                    <Lock className="w-3 h-3 shrink-0" />
                  ) : fullyDone ? (
                    <Check className="w-3.5 h-3.5 shrink-0 text-[#7A5900]" />
                  ) : null}
                  {st.order + 1}. {progress.done}/{progress.total}
                </button>
              );
            })}
          </div>

          {selectedStage && (
            <div className="bg-white border border-[#E4DDCB] rounded-2xl p-5 space-y-5">
              <div className="pb-3 border-b border-[#F2ECE0] space-y-2.5">
                <div>
                  <p className="text-[11px] font-mono text-[#57524A] tabular-nums">
                    Escenario {selectedStage.order + 1} de {stages.length}
                  </p>
                  <h3 className="text-lg font-semibold text-[#262626] leading-snug">
                    {selectedStage.title}
                  </h3>
                </div>

                {/* Clear stage completion gate status */}
                <div
                  className={`rounded-xl p-3 text-xs leading-snug flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    selectedTaskDone && selectedDossierProgress.complete
                      ? 'bg-[#FFF3CC] border border-[#C99B1D]/50 text-[#262626]'
                      : 'bg-[#FAF7EE] border border-[#E4DDCB] text-[#57524A]'
                  }`}
                >
                  <p>
                    {selectedTaskDone && selectedDossierProgress.complete ? (
                      allStagesDone ? (
                        <strong>¡Escenario y recorrido completados! Ya puedes copiar vuestro book.</strong>
                      ) : (
                        <strong>¡Escenario completado! Ya puedes pasar a la siguiente parada.</strong>
                      )
                    ) : selectedTaskDone ? (
                      <>
                        <strong>Tarea resuelta.</strong> Marca las {selectedDossierProgress.total} casillas del fotorreportaje ({selectedDossierProgress.done}/{selectedDossierProgress.total}) para pasar al siguiente escenario.
                      </>
                    ) : selectedDossierProgress.complete ? (
                      <>
                        <strong>Dossier completo ({selectedDossierProgress.done}/{selectedDossierProgress.total}).</strong> Falta resolver la tarea de esta etapa para avanzar.
                      </>
                    ) : (
                      <>
                        Para desbloquear el siguiente escenario: resuelve la tarea y marca las {selectedDossierProgress.total} casillas del fotorreportaje ({selectedDossierProgress.done}/{selectedDossierProgress.total}).
                      </>
                    )}
                  </p>

                  {selectedTaskDone && selectedDossierProgress.complete && !allStagesDone && onGoToNextClue && (
                    <button
                      type="button"
                      onClick={() => {
                        if (activeStageId) setSelectedStageId(activeStageId);
                        onGoToNextClue();
                      }}
                      className="min-h-[38px] px-3.5 rounded-lg bg-[#FED560] text-[#262626] text-xs font-semibold hover:bg-[#F2C541] whitespace-nowrap shrink-0"
                    >
                      Ir a la siguiente pista
                    </button>
                  )}

                  {!selectedTaskDone && selectedDossierProgress.complete && onGoToTask && (
                    <button
                      type="button"
                      onClick={onGoToTask}
                      className="min-h-[38px] px-3.5 rounded-lg bg-[#FED560] text-[#262626] text-xs font-semibold hover:bg-[#F2C541] whitespace-nowrap shrink-0"
                    >
                      Ir a la etapa
                    </button>
                  )}
                </div>
              </div>

              {/* Key Info fields */}
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#7A5900]">Información clave</p>
                {INFO_CHECKLIST_ITEMS.map((item) => (
                  <div key={item.id}>
                    <label
                      htmlFor={`dossier-${selectedStage.id}-${item.id}`}
                      className="block text-xs font-medium text-[#57524A] mb-1"
                    >
                      {item.label}
                    </label>
                    <input
                      id={`dossier-${selectedStage.id}-${item.id}`}
                      type="text"
                      value={currentEntry.info[item.id] ?? ''}
                      onChange={(e) => updateInfo(item.id, e.target.value)}
                      placeholder={item.placeholder}
                      className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm text-[#262626] focus:outline-none focus:border-[#C99B1D] focus:bg-white"
                    />
                  </div>
                ))}
              </div>

              {/* Photo reportage checkboxes */}
              <div className="space-y-2.5 pt-3 border-t border-[#F2ECE0]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#7A5900] inline-flex items-center gap-1.5">
                    <ClipboardCheck className="w-4 h-4" />
                    Fotorreportaje del lugar
                  </p>
                  <span className="text-[11px] font-mono font-semibold text-[#7A5900] tabular-nums">
                    {selectedDossierProgress.done}/{selectedDossierProgress.total}
                    {selectedDossierProgress.complete ? ' ✓' : ''}
                  </span>
                </div>
                <div className="space-y-2">
                  {PHOTO_CHECKLIST_ITEMS.map((item) => {
                    const checked = Boolean(currentEntry.photos[item.id]);
                    return (
                      <label
                        key={item.id}
                        className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                          checked
                            ? 'border-[#C99B1D]/40 bg-[#FFF3CC]/60 text-[#262626]'
                            : 'border-[#E4DDCB] bg-[#FAF7EE]/60 text-[#57524A] hover:bg-[#FAF7EE]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePhoto(item.id)}
                          className="mt-0.5 w-4 h-4 accent-[#C99B1D] shrink-0"
                        />
                        <span className="text-xs sm:text-sm leading-snug">{item.label}</span>
                      </label>
                    );
                  })}
                </div>

                {selectedTaskDone && selectedDossierProgress.complete && !allStagesDone && onGoToNextClue && (
                  <button
                    type="button"
                    onClick={() => {
                      if (activeStageId) setSelectedStageId(activeStageId);
                      onGoToNextClue();
                    }}
                    className="mt-2 w-full min-h-[44px] px-4 rounded-xl bg-[#FED560] text-[#262626] text-xs font-semibold hover:bg-[#F2C541]"
                  >
                    ¡Escenario completado! Ir a la siguiente pista
                  </button>
                )}

                {!selectedTaskDone && selectedDossierProgress.complete && onGoToTask && (
                  <button
                    type="button"
                    onClick={onGoToTask}
                    className="mt-2 w-full min-h-[44px] px-4 rounded-xl bg-[#FED560] text-[#262626] text-xs font-semibold hover:bg-[#F2C541]"
                  >
                    Dossier completo · Ir a la tarea de la etapa
                  </button>
                )}
              </div>

              {/* Justification */}
              <div className="pt-3 border-t border-[#F2ECE0]">
                <label
                  htmlFor={`dossier-just-${selectedStage.id}`}
                  className="block text-xs font-medium text-[#57524A] mb-1"
                >
                  ¿Por qué elegirías este escenario para la película histórica?
                </label>
                <textarea
                  id={`dossier-just-${selectedStage.id}`}
                  rows={3}
                  value={currentEntry.justification}
                  onChange={(e) => updateJustification(e.target.value)}
                  placeholder="Anota argumentos históricos, estéticos o de rodaje para la puesta en común en clase…"
                  className="w-full rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] p-3 text-sm text-[#262626] focus:outline-none focus:border-[#C99B1D] focus:bg-white"
                />
              </div>

              <p className="text-[11px] text-[#57524A]">
                Los apuntes del dossier se guardan automáticamente en este dispositivo.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
};
