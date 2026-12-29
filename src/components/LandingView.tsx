import React, { useState } from 'react';
import {
  ArrowRight,
  Camera,
  ClipboardCheck,
  FileUp,
  Film,
  Loader2,
  LogIn,
  MapPin,
  Play,
} from 'lucide-react';
import {
  DEBRIEF_PROMPT,
  INFO_CHECKLIST_ITEMS,
  MOVIE_COMMISSION_LETTER,
  PHOTO_CHECKLIST_ITEMS,
} from '../data/ciudadDeCine';
import { PWAInstallButton } from './PWAControls';
import { AIGuideSection } from './AIGuideSection';

interface LandingViewProps {
  onJoinHunt: (code: string, teamName: string) => Promise<void>;
  onStartGuest: () => void;
  onTeacherSignIn: () => Promise<void>;
  teacherEmail?: string | null;
  onOpenTeacherStudio?: () => void;
  existingSession?: { huntCode: string; teamName: string; isGuest?: boolean } | null;
  onResumeSession?: () => void;
  authBusy: boolean;
}

export const LandingView: React.FC<LandingViewProps> = ({
  onJoinHunt,
  onStartGuest,
  onTeacherSignIn,
  teacherEmail,
  onOpenTeacherStudio,
  existingSession,
  onResumeSession,
  authBusy,
}) => {
  const [code, setCode] = useState('');
  const [teamName, setTeamName] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length !== 6) {
      setError('Introduce el código de caza de 6 caracteres que te ha dado tu profesor.');
      return;
    }
    if (!teamName.trim()) {
      setError('Introduce el nombre de tu equipo o alumno.');
      return;
    }
    setJoining(true);
    try {
      await onJoinHunt(cleanCode, teamName.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No es posible unirse a esta caza ahora mismo.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#FAF7EE] text-[#262626] flex flex-col">
      {/* Strict 3-zone top bar */}
      <header className="w-full border-b-2 border-[#FED560] bg-[#FAF7EE]/95 sticky top-0 z-30 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-3 sm:gap-8">
          <a
            href="#top"
            className="inline-flex items-center gap-2 sm:gap-2.5 text-base sm:text-xl font-semibold tracking-tight text-[#262626] min-w-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <img
              src="/app-logo.png"
              alt="Logo Una ciudad de cine"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg object-cover border border-[#262626]/10 shrink-0"
            />
            <span className="truncate">Una ciudad de cine</span>
          </a>

          <nav className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium text-[#57524A]">
            <a href="#join" className="hover:text-[#262626] transition-colors whitespace-nowrap shrink-0">
              Unirse
            </a>
            <a href="#mision" className="hover:text-[#262626] transition-colors whitespace-nowrap shrink-0">
              La misión
            </a>
            <a href="#metodo" className="hover:text-[#262626] transition-colors whitespace-nowrap shrink-0">
              Cómo funciona
            </a>
            <a href="#ia" className="hover:text-[#262626] transition-colors whitespace-nowrap shrink-0">
              Crea tu propia ruta con IA
            </a>
          </nav>

          <div className="shrink-0">
            {teacherEmail && onOpenTeacherStudio ? (
              <button
                type="button"
                onClick={onOpenTeacherStudio}
                className="min-h-[38px] sm:min-h-[40px] inline-flex items-center gap-1.5 sm:gap-2 rounded-lg bg-[#FED560] px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-[#262626] hover:bg-[#F2C541] transition-colors whitespace-nowrap shrink-0"
              >
                Panel Profesor
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onTeacherSignIn}
                disabled={authBusy}
                className="min-h-[38px] sm:min-h-[40px] inline-flex items-center gap-1.5 sm:gap-2 rounded-lg bg-[#FED560] px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-[#262626] hover:bg-[#F2C541] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {authBusy ? <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" /> : <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
                Panel Profesor
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1 w-full">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-4 sm:px-8 pt-6 pb-10 sm:pt-8 sm:pb-12 lg:pt-12 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Left column: Title + Join card */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-7 min-w-0">
              <div className="min-w-0">
                <p className="text-xs font-medium tracking-wide text-[#9A5B13] mb-3">
                  Grupo VaDHis (Universidad de Valladolid)
                </p>
                <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.08] text-[#262626] break-words">
                  Una ciudad de cine: explora Valladolid mediante una caza del tesoro
                </h1>
                <p className="mt-4 text-sm sm:text-base text-[#57524A] leading-relaxed max-w-xl">
                  Recorre el centro histórico en equipos, sigue las pistas geolocalizadas y reúne fotografías y datos históricos para proponer los mejores escenarios de rodaje.
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onStartGuest}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FED560] px-5 py-2.5 text-sm font-medium text-[#262626] hover:bg-[#F2C541] transition-colors whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 shrink-0 fill-current" />
                    Iniciar la caza
                  </button>
                  {existingSession && onResumeSession && (
                    <button
                      type="button"
                      onClick={onResumeSession}
                      title={
                        existingSession.isGuest
                          ? 'Continuar partida de invitado'
                          : `Continuar ${existingSession.teamName} (${existingSession.huntCode})`
                      }
                      aria-label={
                        existingSession.isGuest
                          ? 'Continuar partida de invitado'
                          : `Continuar ${existingSession.teamName} (${existingSession.huntCode})`
                      }
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#C99B1D] bg-[#FFF3CC] px-5 py-2.5 text-sm font-medium text-[#7A5900] hover:bg-[#FCE8A6] transition-colors whitespace-nowrap"
                    >
                      Continuar
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  )}
                  <PWAInstallButton variant="inline" />
                </div>
              </div>

              {/* Student Join Panel */}
              <form
                id="join"
                onSubmit={handleSubmit}
                className="bg-white border border-[#E4DDCB] rounded-2xl p-6 shadow-sm"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 mb-4">
                  <h2 className="text-lg sm:text-xl font-semibold text-[#262626] leading-snug">
                    Unirse a la caza con el código del profesor
                  </h2>
                  <span className="text-xs font-mono text-[#57524A] shrink-0">Sin cuenta</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5">
                    <label htmlFor="hunt-code" className="block text-xs font-medium text-[#57524A] mb-1.5">
                      Código de 6 caracteres
                    </label>
                    <input
                      id="hunt-code"
                      type="text"
                      inputMode="text"
                      autoCapitalize="characters"
                      maxLength={6}
                      placeholder="VAL42A"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                      className="w-full min-h-[46px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3.5 font-mono text-base font-medium tracking-widest text-[#262626] placeholder:text-[#8F887A] focus:outline-none focus:border-[#C99B1D] focus:bg-white transition-colors"
                    />
                  </div>

                  <div className="sm:col-span-7">
                    <label htmlFor="team-name" className="block text-xs font-medium text-[#57524A] mb-1.5">
                      Nombre del equipo
                    </label>
                    <input
                      id="team-name"
                      type="text"
                      maxLength={60}
                      placeholder="Equipo Localización 1"
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      className="w-full min-h-[46px] rounded-xl border border-[#E4DDCB] bg-[#FAF7EE] px-3.5 text-sm text-[#262626] placeholder:text-[#8F887A] focus:outline-none focus:border-[#C99B1D] focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                {error && (
                  <p role="alert" className="mt-3 text-xs font-medium text-[#9E2A2B]">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={joining}
                  className="mt-4 w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FED560] px-5 py-2.5 text-sm font-medium text-[#262626] hover:bg-[#F2C541] disabled:opacity-60 transition-colors"
                >
                  {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : <Film className="w-4 h-4" />}
                  {joining ? 'Uniéndose a la caza…' : 'Iniciar recorrido por Valladolid'}
                </button>
              </form>
            </div>

            {/* Right column: Full-height sunlit city exploration photo */}
            <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-[#E4DDCB] bg-[#F2ECE0] min-h-[280px] sm:min-h-[360px]">
              <img
                src="/src/assets/images/real_san_pablo_1.jpg"
                alt="Fachada principal de la Iglesia de San Pablo en Valladolid"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1F1D18]/80 via-[#1F1D18]/20 to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-6 text-white">
                <p className="font-mono text-xs tracking-wide text-white/85">
                  Exploración urbana · GPS y dossier fotográfico
                </p>
                <p className="mt-1 text-lg font-medium leading-snug" style={{ fontFamily: 'var(--font-display)' }}>
                  {MOVIE_COMMISSION_LETTER.heading}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Mission Section (Spoiler-free) */}
        <section id="mision" className="border-t border-[#E4DDCB] bg-white">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              {/* Official Commission Letter */}
              <div className="lg:col-span-7 space-y-5">
                <div>
                  <p className="text-xs font-medium text-[#9A5B13] mb-1.5">
                    {MOVIE_COMMISSION_LETTER.sender}
                  </p>
                  <h2 className="text-3xl font-semibold text-[#262626] leading-tight">
                    La misión del equipo
                  </h2>
                </div>
                <div className="bg-[#FAF7EE] border border-[#E4DDCB] rounded-2xl p-6 sm:p-7 space-y-4 text-sm sm:text-base text-[#262626] leading-relaxed">
                  {MOVIE_COMMISSION_LETTER.paragraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                  <p className="pt-4 border-t border-[#E4DDCB] text-sm text-[#57524A]">
                    <strong className="text-[#262626]">Cierre en el aula:</strong> {DEBRIEF_PROMPT}
                  </p>
                </div>
              </div>

              {/* Dossier Checklist Summary (no stops revealed) */}
              <div className="lg:col-span-5 space-y-5">
                <div className="bg-white border border-[#E4DDCB] rounded-2xl p-6 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#7A5900]">
                    <ClipboardCheck className="w-4 h-4 shrink-0" />
                    <span>Qué recogeréis en cada escenario</span>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#262626]">Información clave</p>
                    <ul className="space-y-1.5 text-sm text-[#57524A]">
                      {INFO_CHECKLIST_ITEMS.map((item) => (
                        <li key={item.id} className="flex items-baseline gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#9A5B13] shrink-0 translate-y-[-1px]" />
                          <span>{item.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2 pt-4 border-t border-[#F2ECE0]">
                    <p className="text-xs font-semibold text-[#262626]">Fotorreportaje del lugar</p>
                    <ol className="space-y-1.5 text-sm text-[#57524A]">
                      {PHOTO_CHECKLIST_ITEMS.map((item, i) => (
                        <li key={item.id} className="flex items-baseline gap-2.5">
                          <span className="font-mono text-xs font-semibold text-[#7A5900] tabular-nums">{i + 1}.</span>
                          <span>{item.label}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works + concise educational value (Spoiler-free) */}
        <section id="metodo" className="border-t border-[#E4DDCB] bg-[#FAF7EE]">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12 lg:py-16 space-y-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#7A5900] mb-1.5">
                Metodología de campo
              </p>
              <h2 className="text-3xl font-semibold text-[#262626] leading-tight">
                Cómo funciona
              </h2>
              <p className="mt-2 text-sm sm:text-base text-[#57524A] leading-relaxed">
                Un recorrido activo que convierte la ciudad en aula abierta para aprender Historia trabajando con fuentes reales y en equipo.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-10">
              <div className="flex flex-col gap-4 min-w-0">
                <div className="aspect-[4/3] rounded-xl overflow-hidden border border-[#E4DDCB] bg-[#F2ECE0]">
                  <img
                    src="/src/assets/images/real_san_pablo_1820.jpg"
                    alt="Acuarela histórica de la Plaza de San Pablo en Valladolid (Valentín Carderera, 1820, dominio público)"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-[#7A5900] mb-1">
                    <MapPin className="w-4 h-4 shrink-0" />
                    <span>01. Desbloqueo por GPS</span>
                  </div>
                  <h3 className="text-xl font-semibold text-[#262626]">Fuentes históricas sobre el terreno</h3>
                  <p className="mt-1.5 text-sm text-[#57524A] leading-relaxed">
                    Al acercaros a cada punto se desbloquean pistas con imágenes y planos antiguos para comparar cambios y continuidades en el patrimonio real.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-4 min-w-0">
                <div className="aspect-[4/3] rounded-xl overflow-hidden border border-[#E4DDCB] bg-[#F2ECE0]">
                  <img
                    src="/src/assets/images/real_san_gregorio.jpg"
                    alt="Detalle escultórico heráldico en piedra caliza en Valladolid"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-[#7A5900] mb-1">
                    <Camera className="w-4 h-4 shrink-0" />
                    <span>02. Dossier y cooperación</span>
                  </div>
                  <h3 className="text-xl font-semibold text-[#262626]">Investigación visual en equipo</h3>
                  <p className="mt-1.5 text-sm text-[#57524A] leading-relaxed">
                    En grupos de cuatro consensuáis cada respuesta, capturáis las cinco fotografías del fotorreportaje y preparáis vuestra defensa para el aula.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-4 justify-between min-w-0">
                <div className="aspect-[4/3] rounded-xl border border-[#E4DDCB] bg-white p-5 sm:p-6 flex flex-col justify-between">
                  <div className="text-xs font-medium text-[#9A5B13]">
                    Espacio docente
                  </div>
                  <div className="space-y-3 my-3">
                    <div className="border-b border-[#E4DDCB] pb-2">
                      <p className="text-sm font-semibold text-[#262626]">Pistas con imágenes y mapas</p>
                      <p className="text-xs text-[#57524A]">Añade fotografías históricas o impórtalas junto con tu recorrido.</p>
                    </div>
                    <div className="border-b border-[#E4DDCB] pb-2">
                      <p className="text-sm font-semibold text-[#262626]">Evaluación formativa en vivo</p>
                      <p className="text-xs text-[#57524A]">Sigue el avance de los equipos y comenta sus fotografías en directo.</p>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#262626]">Resultados exportables</p>
                      <p className="text-xs text-[#57524A]">Descarga las puntuaciones en CSV listas para tu aula virtual.</p>
                    </div>
                  </div>
                  <p className="text-xs text-[#57524A]">
                    Adaptable a cualquier recorrido patrimonial o actividad de campo.
                  </p>
                </div>
                <div>
                  <div className="flex items-center gap-2 text-xs font-medium text-[#7A5900] mb-1">
                    <FileUp className="w-4 h-4 shrink-0" />
                    <span>03. Flexible para otras rutas</span>
                  </div>
                  <h3 className="text-xl font-semibold text-[#262626]">Diseña o importa actividades</h3>
                  <p className="mt-1.5 text-sm text-[#57524A] leading-relaxed">
                    El profesorado puede crear itinerarios nuevos desde cero o importar copias de seguridad de Moodle y mapas GeoJSON en pocos pasos.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <AIGuideSection
          teacherEmail={teacherEmail}
          onOpenTeacherStudio={onOpenTeacherStudio}
          onTeacherSignIn={onTeacherSignIn}
          authBusy={authBusy}
        />
      </main>

      <footer className="border-t border-[#E4DDCB] bg-[#FAF7EE]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-6 flex flex-col gap-2 text-xs text-[#57524A]">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
            <span className="font-medium text-[#262626]">
              Una ciudad de cine: explora Valladolid mediante una caza del tesoro
            </span>
            <span>Aplicación educativa para el aprendizaje de la Historia en el entorno local</span>
          </div>
          <p className="text-[11px] text-[#57524A]/80">
            Imágenes de Wikimedia Commons: Iglesia de San Pablo (Fernandopascullo, CC BY-SA 4.0) · Acuarela de 1820 (Valentín Carderera y Solano, dominio público) · Detalle escultórico (Rowanwindwhistler, CC BY-SA 3.0).
          </p>
        </div>
      </footer>
    </div>
  );
};
