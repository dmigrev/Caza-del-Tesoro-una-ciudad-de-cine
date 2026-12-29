import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileUp, Loader2, X } from 'lucide-react';
import type { HuntDoc, ParsedMoodleHunt } from '../types';
import { parseMoodleBackupFile } from '../lib/moodleParser';
import { importMoodleRoadAsHunt } from '../lib/firestoreApi';
import { FieldMap, type FieldMapStage } from './FieldMap';

interface MoodleImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: (hunt: HuntDoc) => void;
}

export const MoodleImportModal: React.FC<MoodleImportModalProps> = ({
  open,
  onClose,
  onImported,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedMoodleHunt | null>(null);
  const [selectedRoadIdx, setSelectedRoadIdx] = useState(0);
  const [huntTitle, setHuntTitle] = useState('');
  const [cityName, setCityName] = useState('');

  const activeRoad = parsed?.roads[selectedRoadIdx] ?? null;

  const previewStages = useMemo<FieldMapStage[]>(() => {
    if (!activeRoad) return [];
    return activeRoad.stages.map((s) => ({
      id: s.tempId,
      order: s.order,
      title: s.title,
      lat: s.lat,
      lng: s.lng,
      radiusMeters: s.radiusMeters,
      polygonWkt: s.polygonWkt,
      state: 'preview',
    }));
  }, [activeRoad]);

  const mapCenter = useMemo(() => {
    if (previewStages.length === 0) return { lat: 41.6523, lng: -4.7245 };
    return {
      lat: previewStages.reduce((a, b) => a + b.lat, 0) / previewStages.length,
      lng: previewStages.reduce((a, b) => a + b.lng, 0) / previewStages.length,
    };
  }, [previewStages]);

  if (!open) return null;

  const handleFile = async (file: File) => {
    setError(null);
    setParsing(true);
    try {
      const result = await parseMoodleBackupFile(file);
      setParsed(result);
      setSelectedRoadIdx(0);
      setHuntTitle(result.title);
      setCityName('Valladolid');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer ese archivo de copia de seguridad.');
    } finally {
      setParsing(false);
    }
  };

  const handleImport = async () => {
    if (!parsed || !activeRoad) return;
    if (!huntTitle.trim()) {
      setError('Introduce un título para la caza antes de importarla.');
      return;
    }
    setError(null);
    setImporting(true);
    try {
      const created = await importMoodleRoadAsHunt({
        title: huntTitle.trim(),
        description: parsed.description || `Importada desde Moodle (${parsed.sourceFormat.toUpperCase()}).`,
        cityName: cityName.trim() || 'Valladolid',
        road: activeRoad,
      });
      setParsed(null);
      onImported(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la caza importada.');
    } finally {
      setImporting(false);
    }
  };

  const reset = () => {
    setParsed(null);
    setError(null);
    setSelectedRoadIdx(0);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-6">
      <div className="w-full max-w-4xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-2xl border border-[#E4DDCB] shadow-2xl flex flex-col overflow-hidden animate-sheet-up">
        <div className="px-6 py-4 border-b border-[#E4DDCB] flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-xl font-semibold text-[#262626]">Importar caza del tesoro de Moodle</h2>
            <p className="text-xs text-[#57524A] mt-0.5">
              Admite copias <span className="font-mono">.mbz</span>, <span className="font-mono">treasurehunt.xml</span> e itinerarios <span className="font-mono">.geojson</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar importador"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#57524A] hover:bg-[#F2ECE0]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {!parsed ? (
            <div>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleFile(file);
                }}
                onClick={() => fileRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-colors ${
                  dragging
                    ? 'border-[#C99B1D] bg-[#FFF3CC]'
                    : 'border-[#E4DDCB] bg-[#FAF7EE] hover:border-[#C99B1D]/60'
                }`}
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept=".mbz,.xml,.zip,.gz,.geojson,.json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFile(file);
                    e.target.value = '';
                  }}
                />
                {parsing ? (
                  <div className="flex flex-col items-center gap-3 text-[#7A5900]">
                    <Loader2 className="w-8 h-8 animate-spin" />
                    <p className="text-sm font-medium">Leyendo la copia de seguridad en tu navegador…</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-white border border-[#E4DDCB] flex items-center justify-center text-[#7A5900]">
                      <FileUp className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#262626]">
                        Arrastra aquí tu copia de Moodle o haz clic para seleccionarla
                      </p>
                      <p className="text-xs text-[#57524A] mt-1">
                        Los archivos se procesan en local dentro de tu navegador antes de guardarse en tu cuenta.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {error && (
                <div role="alert" className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#FBECEC] border border-[#9E2A2B]/25 p-3.5 text-sm text-[#9E2A2B]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[#57524A]">
                <div className="border-t border-[#E4DDCB] pt-3">
                  <p className="font-semibold text-[#262626] mb-1">Caminos y orden de etapas</p>
                  <p>Si una actividad de Moodle contiene varios itinerarios, podrás elegir cuál importar.</p>
                </div>
                <div className="border-t border-[#E4DDCB] pt-3">
                  <p className="font-semibold text-[#262626] mb-1">Zonas WKT conservadas</p>
                  <p>Los límites POINT y POLYGON se muestran directamente en Google Maps para la geocerca.</p>
                </div>
                <div className="border-t border-[#E4DDCB] pt-3">
                  <p className="font-semibold text-[#262626] mb-1">Pistas, imágenes y preguntas</p>
                  <p>Extrae automáticamente las imágenes incrustadas en copias <span className="font-mono">.mbz</span> y conserva las preguntas tipo test.</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm text-[#7A5900] font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Copia {parsed.sourceFormat.toUpperCase()} procesada · {parsed.roads.length}{' '}
                    {parsed.roads.length === 1 ? 'itinerario encontrado' : 'itinerarios encontrados'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={reset}
                  className="text-xs font-medium text-[#57524A] hover:text-[#262626] underline"
                >
                  Elegir otro archivo
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#57524A] mb-1">Título de la caza</label>
                  <input
                    type="text"
                    value={huntTitle}
                    onChange={(e) => setHuntTitle(e.target.value)}
                    maxLength={120}
                    className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm text-[#262626] focus:outline-none focus:border-[#C99B1D] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57524A] mb-1">Ciudad / Zona</label>
                  <input
                    type="text"
                    placeholder="ej., Centro histórico de Valladolid"
                    value={cityName}
                    onChange={(e) => setCityName(e.target.value)}
                    maxLength={80}
                    className="w-full min-h-[42px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3 text-sm text-[#262626] focus:outline-none focus:border-[#C99B1D] focus:bg-white"
                  />
                </div>
              </div>

              {parsed.roads.length > 1 && (
                <div>
                  <label className="block text-xs font-medium text-[#57524A] mb-1.5">
                    Selecciona el itinerario que deseas importar
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {parsed.roads.map((road, idx) => (
                      <button
                        key={road.id}
                        type="button"
                        onClick={() => setSelectedRoadIdx(idx)}
                        className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium border transition-colors ${
                          idx === selectedRoadIdx
                            ? 'bg-[#FED560] text-[#262626] border-[#C99B1D]'
                            : 'bg-white text-[#262626] border-[#E4DDCB] hover:bg-[#F2ECE0]'
                        }`}
                      >
                        {road.name} ({road.stages.length})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 h-[280px] rounded-xl overflow-hidden border border-[#E4DDCB]">
                  <FieldMap
                    center={mapCenter}
                    zoom={15}
                    stages={previewStages}
                    fitBoundsTrigger={`import_${selectedRoadIdx}_${previewStages.length}`}
                    className="w-full h-full"
                  />
                </div>
                <div className="lg:col-span-5 max-h-[280px] overflow-y-auto divide-y divide-[#E4DDCB] border border-[#E4DDCB] rounded-xl bg-[#FAF7EE]">
                  {activeRoad?.stages.map((st) => {
                    const imgCount = (st.extractedImages?.length ?? 0) + (st.imageUrls?.length ?? 0);
                    const firstThumb = st.extractedImages?.[0]?.dataUrl ?? st.imageUrls?.[0] ?? '';
                    return (
                      <div key={st.tempId} className="p-3 bg-white first:rounded-t-xl last:rounded-b-xl flex gap-3 items-start">
                        {firstThumb && (
                          <img
                            src={firstThumb}
                            alt={`Miniatura de ${st.title}`}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-lg object-cover border border-[#E4DDCB] shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-sm font-medium text-[#262626] truncate">
                              {st.order + 1}. {st.title}
                            </p>
                            <span className="font-mono text-[11px] text-[#57524A] shrink-0 tabular-nums">
                              {st.polygonWkt ? 'Polígono' : `${st.radiusMeters} m`}
                            </span>
                          </div>
                          <p className="text-xs text-[#57524A] mt-1 line-clamp-2">{st.clue}</p>
                          <p className="text-[11px] text-[#7A5900] mt-1 font-medium">
                            {st.taskType === 'mcq'
                              ? `Test · ${st.mcqOptions.length} opciones`
                              : 'Control GPS (puedes añadir foto o test después)'}
                            {imgCount > 0 ? ` · ${imgCount} ${imgCount === 1 ? 'imagen' : 'imágenes'}` : ''}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {parsed.warnings.length > 0 && (
                <div className="rounded-xl bg-[#FBF1E1] border border-[#9A5B13]/25 p-3.5 text-xs text-[#9A5B13] space-y-1">
                  <p className="font-semibold">Notas de importación ({parsed.warnings.length})</p>
                  {parsed.warnings.slice(0, 4).map((w, i) => (
                    <p key={i}>• {w}</p>
                  ))}
                  {parsed.warnings.length > 4 && (
                    <p>• Y {parsed.warnings.length - 4} nota(s) más para revisar en el editor de etapas.</p>
                  )}
                </div>
              )}

              {error && (
                <div role="alert" className="text-xs font-medium text-[#9E2A2B]">
                  {error}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[#E4DDCB] bg-[#FAF7EE] flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-[#E4DDCB] bg-white text-sm font-medium text-[#262626] hover:bg-[#F2ECE0]"
          >
            Cancelar
          </button>
          {parsed && (
            <button
              type="button"
              onClick={handleImport}
              disabled={importing || !activeRoad || activeRoad.stages.length === 0}
              className="min-h-[44px] px-5 rounded-xl bg-[#FED560] text-[#262626] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#F2C541] disabled:opacity-60"
            >
              {importing && <Loader2 className="w-4 h-4 animate-spin" />}
              Importar {activeRoad?.stages.length ?? 0} etapas como borrador
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
