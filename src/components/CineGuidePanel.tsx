import React from 'react';
import { Backpack, BookOpen, Film, MapPin, Plus } from 'lucide-react';
import {
  BACKPACK_MATERIALS,
  CINE_METADATA,
  CINE_STOPS,
  DEBRIEF_PROMPT,
  MOVIE_COMMISSION_LETTER,
  type CineStop,
} from '../data/ciudadDeCine';

interface CineGuidePanelProps {
  hasActiveDraft: boolean;
  onCreateStageFromStop: (stop: CineStop) => void;
  onApplyToDraft?: (stop: CineStop) => void;
}

export const CineGuidePanel: React.FC<CineGuidePanelProps> = ({
  hasActiveDraft,
  onCreateStageFromStop,
  onApplyToDraft,
}) => {
  return (
    <div className="space-y-6">
      {/* Header & Citation */}
      <div className="bg-white border border-[#E4DDCB] rounded-2xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-xs font-medium text-[#9A5B13]">
          <BookOpen className="w-4 h-4 shrink-0" />
          <span>{CINE_METADATA.institution}</span>
        </div>
        <h2 className="text-2xl font-semibold text-[#262626] leading-snug">
          {CINE_METADATA.title}
        </h2>
        <p className="text-xs text-[#57524A]">
          {CINE_METADATA.authors} · {CINE_METADATA.publication}
        </p>
        <p className="text-xs text-[#57524A] border-t border-[#F2ECE0] pt-3">
          {CINE_METADATA.projectNote}
        </p>
      </div>

      {/* Mission & Backpack Materials */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white border border-[#E4DDCB] rounded-2xl p-5 space-y-3">
          <p className="text-sm font-semibold text-[#262626] inline-flex items-center gap-2">
            <Film className="w-4 h-4 text-[#7A5900]" />
            {MOVIE_COMMISSION_LETTER.sender}
          </p>
          <div className="space-y-2.5 text-sm text-[#57524A] leading-relaxed">
            {MOVIE_COMMISSION_LETTER.paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
          <p className="text-xs text-[#7A5900] bg-[#FFF3CC]/70 rounded-xl p-3">
            <strong>Cierre en el aula:</strong> {DEBRIEF_PROMPT}
          </p>
        </div>

        <div className="lg:col-span-6 bg-white border border-[#E4DDCB] rounded-2xl p-5 space-y-3">
          <p className="text-sm font-semibold text-[#262626] inline-flex items-center gap-2">
            <Backpack className="w-4 h-4 text-[#9A5B13]" />
            Materiales recomendados por equipo (grupos de 4)
          </p>
          <ul className="divide-y divide-[#F2ECE0]">
            {BACKPACK_MATERIALS.map((mat) => (
              <li key={mat.title} className="py-2.5 first:pt-1 last:pb-0">
                <p className="text-sm font-medium text-[#262626]">{mat.title}</p>
                <p className="text-xs text-[#57524A] mt-0.5">{mat.detail}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 8-stop Reference Cards */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-xl font-semibold text-[#262626]">
            Paradas del artículo «Una ciudad de cine»
          </h3>
          <p className="text-xs text-[#57524A]">
            Usa estos textos para enriquecer las etapas de tu caza importada o situarlas sobre el mapa real.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {CINE_STOPS.map((stop) => (
            <div
              key={stop.id}
              className="bg-white border border-[#E4DDCB] rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start gap-2.5">
                  <span className="w-7 h-7 rounded-full bg-[#FFF3CC] text-[#7A5900] font-mono text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums mt-0.5">
                    {stop.order + 1}
                  </span>
                  <div className="min-w-0">
                    <h4 className="text-base font-semibold text-[#262626] leading-snug">
                      {stop.title}
                    </h4>
                    <p className="text-[11px] text-[#57524A] mt-0.5">
                      {stop.linkedPeople}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-[#262626] leading-relaxed">
                  <strong>Antes:</strong> {stop.origin}
                  <br />
                  <strong>Ahora:</strong> {stop.currentUse}
                </p>
                <p className="text-xs text-[#57524A] leading-relaxed">
                  <strong>Actividad:</strong> {stop.taskSummary}
                </p>
                <p className="text-[11px] text-[#9A5B13] leading-snug">
                  <strong>Fuente histórica:</strong> {stop.historicalSource}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F2ECE0]">
                <button
                  type="button"
                  onClick={() => onCreateStageFromStop(stop)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#FED560] px-3 text-xs font-medium text-[#262626] hover:bg-[#F2C541]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Colocar en el mapa
                </button>
                {hasActiveDraft && onApplyToDraft && (
                  <button
                    type="button"
                    onClick={() => onApplyToDraft(stop)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#E4DDCB] bg-white px-3 text-xs font-medium text-[#262626] hover:bg-[#F2ECE0]"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Aplicar a la etapa abierta
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
