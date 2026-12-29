import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clipboard,
  Loader2,
  LogIn,
  MapPin,
  MousePointerClick,
  Rocket,
  Save,
  Sparkles,
} from 'lucide-react';

interface AIGuideSectionProps {
  teacherEmail?: string | null;
  onOpenTeacherStudio?: () => void;
  onTeacherSignIn: () => Promise<void>;
  authBusy: boolean;
}

const WindowChrome: React.FC<{ label: string; step: string }> = ({ label, step }) => (
  <div className="px-3.5 py-2 bg-[#F2ECE0] border-b border-[#E4DDCB] flex items-center justify-between gap-2">
    <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
      <span className="w-2.5 h-2.5 rounded-full bg-[#E4DDCB]" />
      <span className="w-2.5 h-2.5 rounded-full bg-[#E4DDCB]" />
      <span className="w-2.5 h-2.5 rounded-full bg-[#E4DDCB]" />
    </div>
    <span className="text-[10px] font-mono text-[#57524A] truncate">{label}</span>
    <span className="text-[10px] font-mono font-semibold text-[#7A5900] tabular-nums shrink-0">
      {step}
    </span>
  </div>
);

export const AIGuideSection: React.FC<AIGuideSectionProps> = ({
  teacherEmail,
  onOpenTeacherStudio,
  onTeacherSignIn,
  authBusy,
}) => {
  return (
    <section id="ia" className="border-t border-[#E4DDCB] bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12 lg:py-16 space-y-10">
        {/* Section header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold text-[#7A5900] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              Para el profesorado · Diseño asistido por IA
            </p>
            <h2 className="text-3xl font-semibold text-[#262626] leading-tight">
              Crea una ruta personalizada con inteligencia artificial
            </h2>
            <p className="text-sm sm:text-base text-[#57524A] leading-relaxed">
              Además de la ruta de Valladolid, cualquier docente puede generar en menos de un minuto una caza del tesoro completa adaptada a su ciudad, curso y materia. Responde a un breve formulario, revisa las paradas sobre el plano y actívala con un código de aula.
            </p>
          </div>

          <div className="shrink-0">
            {teacherEmail && onOpenTeacherStudio ? (
              <button
                type="button"
                onClick={onOpenTeacherStudio}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FED560] px-5 py-2.5 text-sm font-semibold text-[#262626] hover:bg-[#F2C541] transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                Abrir Panel Profesor
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void onTeacherSignIn()}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FED560] px-5 py-2.5 text-sm font-semibold text-[#262626] hover:bg-[#F2C541] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {authBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <LogIn className="w-4 h-4 shrink-0" />
                )}
                Entrar al Panel Profesor
              </button>
            )}
          </div>
        </div>

        {/* 4-step visual guide with crisp UI screenshots */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
          {/* STEP 1 */}
          <article className="flex flex-col gap-3.5 min-w-0">
            <div className="rounded-2xl border border-[#E4DDCB] bg-[#FAF7EE] overflow-hidden shadow-xs select-none">
              <WindowChrome label="Inicio › Panel Profesor" step="1/4" />
              <div className="p-4 space-y-3">
                {/* Mini top bar */}
                <div className="bg-white border border-[#E4DDCB] border-b-2 border-b-[#FED560] rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-5 h-5 rounded-md bg-[#FED560] text-[#262626] text-[9px] font-bold flex items-center justify-center shrink-0">
                      Va
                    </span>
                    <span className="text-[11px] font-semibold text-[#262626] truncate">
                      Una ciudad de cine
                    </span>
                  </div>
                  <div className="relative shrink-0">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#FED560] px-2.5 py-1 text-[10px] font-semibold text-[#262626] ring-2 ring-[#C99B1D] ring-offset-2">
                      Panel Profesor
                      <ArrowRight className="w-2.5 h-2.5" />
                    </span>
                    <MousePointerClick
                      className="w-4 h-4 text-[#262626] absolute -bottom-3 -right-2 fill-white"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* Mini library header */}
                <div className="bg-white border border-[#E4DDCB] rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#262626]">
                      Tus cazas del tesoro
                    </span>
                    <span className="text-[10px] font-mono text-[#57524A]">Google Auth</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#FED560] px-2.5 py-1.5 text-[10px] font-semibold text-[#262626] ring-2 ring-[#C99B1D]/70">
                      <Sparkles className="w-3 h-3" />
                      Generar con IA
                    </span>
                    <span className="inline-flex items-center rounded-lg border border-[#E4DDCB] bg-white px-2.5 py-1.5 text-[10px] text-[#57524A]">
                      + Nueva caza
                    </span>
                    <span className="inline-flex items-center rounded-lg border border-[#E4DDCB] bg-white px-2.5 py-1.5 text-[10px] text-[#57524A]">
                      Importar Moodle
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#FFF3CC]/70 border border-[#C99B1D]/30 px-2.5 py-2 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-[#7A5900] font-medium truncate">
                      Diseño asistido por IA · Borrador editable
                    </span>
                    <span className="text-[10px] font-semibold text-[#262626] shrink-0">
                      Abrir →
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-lg font-semibold text-[#262626]">
                1. Accede al Panel Profesor
              </h3>
              <p className="mt-1 text-sm text-[#57524A] leading-relaxed">
                Pulsa <strong className="text-[#262626]">«Panel Profesor»</strong> en la parte superior, inicia sesión con tu cuenta de Google y entra en <strong className="text-[#262626]">«Generar con IA»</strong> dentro de la vista general de tus cazas.
              </p>
            </div>
          </article>

          {/* STEP 2 */}
          <article className="flex flex-col gap-3.5 min-w-0">
            <div className="rounded-2xl border border-[#E4DDCB] bg-[#FAF7EE] overflow-hidden shadow-xs select-none">
              <WindowChrome label="Generador con IA › 1. Preguntas clave" step="2/4" />
              <div className="p-4">
                <div className="bg-white border border-[#E4DDCB] rounded-xl p-3.5 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-[9px] font-semibold text-[#57524A] mb-1">
                        Ciudad o localidad *
                      </p>
                      <div className="rounded-lg border border-[#C99B1D] bg-[#FAF7EE] px-2 py-1.5 text-[11px] font-medium text-[#262626]">
                        Salamanca
                      </div>
                    </div>
                    <div>
                      <p className="text-[9px] font-semibold text-[#57524A] mb-1">
                        Curso / etapa educativa
                      </p>
                      <div className="rounded-lg border border-[#E4DDCB] bg-[#FAF7EE] px-2 py-1.5 text-[11px] text-[#262626] truncate">
                        1.º–2.º de ESO
                      </div>
                    </div>
                    <div>
                      <p className="text-[9px] font-semibold text-[#57524A] mb-1">
                        Materia o enfoque
                      </p>
                      <div className="rounded-lg border border-[#E4DDCB] bg-[#FAF7EE] px-2 py-1.5 text-[11px] text-[#262626] truncate">
                        Historia y patrimonio
                      </div>
                    </div>
                    <div>
                      <p className="text-[9px] font-semibold text-[#57524A] mb-1">
                        Duración aproximada
                      </p>
                      <div className="rounded-lg border border-[#E4DDCB] bg-[#FAF7EE] px-2 py-1.5 text-[11px] text-[#262626]">
                        60 min
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div>
                      <p className="text-[9px] font-semibold text-[#57524A] mb-1">
                        Número de etapas
                      </p>
                      <div className="flex items-center gap-1">
                        {[3, 4, 5, 6, 8].map((n) => (
                          <span
                            key={n}
                            className={`w-6 h-6 rounded-md text-[10px] font-semibold flex items-center justify-center border tabular-nums ${
                              n === 5
                                ? 'bg-[#FED560] border-[#C99B1D] text-[#262626]'
                                : 'bg-[#FAF7EE] border-[#E4DDCB] text-[#57524A]'
                            }`}
                          >
                            {n}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-[9px] font-semibold text-[#57524A] mb-1">
                        Tipo de pruebas
                      </p>
                      <span className="inline-block rounded-lg border border-[#C99B1D] bg-[#FFF3CC] px-2 py-1 text-[10px] font-semibold text-[#7A5900]">
                        Variado (test + foto)
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-lg font-semibold text-[#262626]">
                2. Completa el formulario base
              </h3>
              <p className="mt-1 text-sm text-[#57524A] leading-relaxed">
                Indica la ciudad, zona preferente, número de paradas, curso, materia, duración, tono narrativo y si prefieres preguntas tipo test, retos fotográficos o una mezcla variada.
              </p>
            </div>
          </article>

          {/* STEP 3 */}
          <article className="flex flex-col gap-3.5 min-w-0">
            <div className="rounded-2xl border border-[#E4DDCB] bg-[#FAF7EE] overflow-hidden shadow-xs select-none">
              <WindowChrome label="Generador con IA › 2. Instrucciones" step="3/4" />
              <div className="p-4">
                <div className="bg-white border border-[#E4DDCB] rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-[#262626]">
                      Instrucciones adicionales
                    </span>
                    <span className="font-mono text-[#57524A] tabular-nums">148/1500</span>
                  </div>
                  <div className="rounded-lg border border-[#E4DDCB] bg-[#FAF7EE] p-2.5 text-[11px] text-[#262626] leading-snug">
                    «Empieza en la Plaza Mayor y termina en la fachada de la Universidad. Incluye preguntas sobre fechas y detalles arquitectónicos. Recorrido accesible.»
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-md border border-[#E4DDCB] bg-white px-2 py-0.5 text-[9px] text-[#57524A]">
                      + Recorrido accesible
                    </span>
                    <span className="rounded-md border border-[#E4DDCB] bg-white px-2 py-0.5 text-[9px] text-[#57524A]">
                      + Curiosidades locales
                    </span>
                  </div>
                  <div className="pt-1 flex items-center justify-between gap-2 border-t border-[#F2ECE0]">
                    <span className="text-[9px] text-[#57524A] truncate">
                      Vista previa antes de publicar
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#FED560] px-3 py-1.5 text-[10px] font-semibold text-[#262626] shrink-0">
                      <Sparkles className="w-3 h-3" />
                      Generar caza con IA
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-lg font-semibold text-[#262626]">
                3. Añade tus indicaciones
              </h3>
              <p className="mt-1 text-sm text-[#57524A] leading-relaxed">
                Escribe un texto breve con monumentos que quieras incluir o evitar, criterios de accesibilidad o el enfoque didáctico. Al generar, la IA propone paradas reales ordenadas a pie con coordenadas, pistas y pruebas.
              </p>
            </div>
          </article>

          {/* STEP 4 */}
          <article className="flex flex-col gap-3.5 min-w-0">
            <div className="rounded-2xl border border-[#E4DDCB] bg-[#FAF7EE] overflow-hidden shadow-xs select-none">
              <WindowChrome label="Generador con IA › Vista previa y activación" step="4/4" />
              <div className="p-4 space-y-2.5">
                {/* Mini stylized map preview */}
                <div className="relative h-28 rounded-xl border border-[#E4DDCB] bg-[#EFE9D8] overflow-hidden">
                  {/* Subtle street grid */}
                  <svg
                    viewBox="0 0 360 112"
                    className="w-full h-full"
                    aria-hidden="true"
                    preserveAspectRatio="xMidYMid slice"
                  >
                    <path d="M0 30 L360 18 M0 78 L360 88 M75 0 L62 112 M175 0 L190 112 M285 0 L270 112" stroke="#E4DDCB" strokeWidth="6" fill="none" />
                    <path d="M40 52 Q120 20 180 56 T320 42" stroke="#262626" strokeWidth="2.2" strokeDasharray="5 5" strokeOpacity="0.65" fill="none" />
                    {[
                      { x: 40, y: 52, n: '1', active: true },
                      { x: 112, y: 31, n: '2', active: false },
                      { x: 180, y: 56, n: '3', active: false },
                      { x: 248, y: 69, n: '4', active: false },
                      { x: 320, y: 42, n: '5', active: false },
                    ].map((p) => (
                      <g key={p.n}>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={p.active ? 11 : 9}
                          fill={p.active ? '#FED560' : '#FFFFFF'}
                          stroke="#262626"
                          strokeWidth="2"
                        />
                        <text
                          x={p.x}
                          y={p.y + 3.5}
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight="700"
                          fill="#262626"
                        >
                          {p.n}
                        </text>
                      </g>
                    ))}
                  </svg>
                  <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-white/95 border border-[#E4DDCB] px-2 py-0.5 text-[9px] font-medium text-[#262626]">
                    <MapPin className="w-2.5 h-2.5 text-[#7A5900]" />
                    5 paradas reales · 600 pts
                  </span>
                </div>

                {/* Save / activate strip */}
                <div className="bg-white border border-[#E4DDCB] rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#7A5900]">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Lista para revisar</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[#C99B1D] bg-[#FFF3CC] px-2 py-1 text-[9px] font-semibold text-[#7A5900]">
                      <Save className="w-2.5 h-2.5" />
                      Borrador
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#FED560] px-2 py-1 text-[9px] font-semibold text-[#262626]">
                      <Rocket className="w-2.5 h-2.5" />
                      Activar ahora
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-[#FFF3CC]/70 border border-[#C99B1D]/30 px-2.5 py-1.5 text-[10px]">
                  <span className="text-[#57524A]">Código de clase generado automáticamente</span>
                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#7A5900]">
                    <Clipboard className="w-2.5 h-2.5" />
                    SAL26A
                  </span>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-lg font-semibold text-[#262626]">
                4. Revisa, edita y activa la caza
              </h3>
              <p className="mt-1 text-sm text-[#57524A] leading-relaxed">
                Comprueba cada etapa en el plano, ajusta títulos, pistas o respuestas si lo necesitas y elige <strong className="text-[#262626]">«Guardar como borrador»</strong> o <strong className="text-[#262626]">«Guardar y activar ahora»</strong> para compartir el código con el alumnado.
              </p>
            </div>
          </article>
        </div>

        {/* Helpful note */}
        <div className="rounded-2xl bg-[#FAF7EE] border border-[#E4DDCB] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#57524A]">
          <p className="leading-relaxed">
            <strong className="text-[#262626]">Consejo didáctico:</strong> revisa siempre las chinchetas en la pestaña <em>Etapas</em> tras guardar la propuesta; puedes mover cualquier parada con un clic y añadir fotografías históricas propias antes de salir con el grupo.
          </p>
          <span className="font-mono text-[11px] text-[#7A5900] shrink-0">
            Solo cuentas docentes verificadas
          </span>
        </div>
      </div>
    </section>
  );
};
