import type { HuntDoc, StageDoc } from '../types';

export interface CineStop {
  id: string;
  order: number;
  title: string;
  shortLabel: string;
  origin: string;
  currentUse: string;
  linkedPeople: string;
  clue: string;
  hint: string;
  taskSummary: string;
  historicalSource: string;
  taskType: 'checkin' | 'mcq' | 'photo' | 'mcq_and_photo';
  photoPrompt: string;
  mcqQuestion?: string;
  mcqOptions?: string[];
  mcqCorrectIndex?: number;
  mcqExplanation?: string;
  nextTransition: string;
  points: number;
  lat: number;
  lng: number;
  radiusMeters: number;
}

export const DEFAULT_VALLADOLID_HUNT_TITLE = 'Caza del tesoro por Valladolid (2026)';

export const CINE_METADATA = {
  title: 'Una ciudad de cine: explora Valladolid mediante una caza del tesoro',
  shortTitle: 'Una ciudad de cine · Valladolid',
  authors: 'Mercedes de la Calle Carracedo, Esther López Torres y Diego Miguel-Revilla',
  institution: 'GID INNÓDICS · Universidad de Valladolid',
  publication: 'Íber. Didáctica de las Ciencias Sociales, Geografía e Historia, núm. 124 (pp. 15–19), julio 2026',
  projectNote:
    'PID «La Caza del Tesoro con IA y otras tecnologías emergentes para la enseñanza-aprendizaje del entorno local» (Vicerrectorado de Innovación Docente y Transformación Digital, UVa).',
};

export const MOVIE_COMMISSION_LETTER = {
  sender: 'Oficina Técnica · Valladolid Movie Commission',
  heading: 'Encargo de localizaciones para una película histórica',
  paragraphs: [
    'La oficina técnica de Valladolid Movie Commission ha recibido el encargo de una productora audiovisual que busca localizaciones exteriores para rodar una película de contenido histórico en nuestra ciudad.',
    'Como miembros del equipo técnico (grupos de cuatro estudiantes), tendréis que elaborar un book visual con fotografías y datos clave de diferentes escenarios del centro histórico de Valladolid. En cada parada superaréis una prueba y comprobaréis qué información y qué fotografías necesitáis reunir.',
    'La decisión de filmar la película en nuestra ciudad dependerá de la calidad de vuestro trabajo y de su capacidad para proyectar el patrimonio local como recurso histórico, cultural y turístico.',
  ],
};

export const BACKPACK_MATERIALS = [
  {
    title: 'Carta inicial de la Valladolid Movie Commission',
    detail: 'Plantea el reto narrativo: proponer escenarios justificados para una película histórica.',
  },
  {
    title: 'Lista de comprobación y plano guía',
    detail: 'Hoja de registro individual por parada (datos clave y fotorreportaje) y plano guía de Valladolid.',
  },
  {
    title: 'Gafas de realidad virtual',
    detail: 'Para visualizar en 3D la pista hacia el entorno de la Plaza de Fabio Nelli.',
  },
  {
    title: 'Móvil con la caza geolocalizada',
    detail: 'Acceso mediante el código de 6 caracteres para seguir las pistas GPS y subir evidencias.',
  },
];

export const INFO_CHECKLIST_ITEMS = [
  { id: 'name', label: 'Nombre del edificio o escenario', placeholder: 'Ej.: Palacio de Pimentel' },
  { id: 'origin', label: '¿Qué era el edificio en su origen?', placeholder: 'Uso o función histórica original…' },
  { id: 'current', label: '¿Qué es el edificio ahora?', placeholder: 'Uso actual (museo, sede institucional, archivo…)' },
  { id: 'people', label: 'Personaje(s) histórico(s) vinculado(s)', placeholder: 'Reyes, artistas, poetas o mecenas relacionados…' },
] as const;

export const PHOTO_CHECKLIST_ITEMS = [
  { id: 'general', label: 'Foto general del espacio / edificio' },
  { id: 'corner', label: 'Plano de una esquina del edificio' },
  { id: 'opening', label: 'Foto de puerta y/o ventana destacada' },
  { id: 'detail', label: 'Foto detalle de la fachada, decoración o material' },
  { id: 'personal', label: 'Impresión personal del estilo o entorno (detalles que llamen la atención)' },
] as const;

export const CINE_STOPS: CineStop[] = [
  {
    id: 'casa-beneficencia',
    order: 0,
    title: 'Antigua Casa de Beneficencia (s. XVI)',
    shortLabel: 'Casa de Beneficencia',
    origin: 'Casa de Beneficencia (siglo XVI)',
    currentUse: 'Edificio administrativo universitario (UVa)',
    linkedPeople: 'Población y beneficiarios históricos de Valladolid',
    clue: 'Comenzamos el recorrido en el punto de encuentro inicial: un edificio histórico del siglo XVI vinculado hoy a la gestión universitaria. Observa su fachada y comprueba cómo ha cambiado su función con el paso del tiempo.',
    hint: 'Busca en la fachada pistas de sus distintos usos históricos antes de pasar a la placa conmemorativa de 1469.',
    taskSummary: 'Analizar la fachada y revisar las distintas funciones que ha tenido el edificio (cambio y continuidad).',
    historicalSource: 'Observación directa de la fachada y placa conmemorativa de la boda de los Reyes Católicos (1469).',
    taskType: 'photo',
    photoPrompt: 'Toma una foto general de la fachada y un detalle arquitectónico que ayude a valorar su uso como escenario de época.',
    nextTransition: 'La imagen de una placa que conmemora la boda de los Reyes Católicos en 1469 conduce al siguiente escenario.',
    points: 100,
    lat: 41.65694,
    lng: -4.72000,
    radiusMeters: 50,
  },
  {
    id: 'palacio-vivero',
    order: 1,
    title: 'Palacio de los Vivero',
    shortLabel: 'Palacio de los Vivero',
    origin: 'Residencia señorial donde se celebró la boda de los Reyes Católicos (1469)',
    currentUse: 'Sede del Archivo Histórico Provincial de Valladolid',
    linkedPeople: 'Isabel de Castilla y Fernando de Aragón (Reyes Católicos)',
    clue: 'Sigue el rastro de la placa que recuerda la boda de los Reyes Católicos en 1469. Cuando llegues al palacio donde tuvo lugar aquel acontecimiento, compara su aspecto con el pasado y detecta qué elementos han cambiado.',
    hint: 'Fíjate en la portada, los escudos y los cambios en el entorno de la calle.',
    taskSummary: 'Detectar cambios y continuidades respecto al pasado en el edificio que acogió la boda de 1469.',
    historicalSource: 'Placa conmemorativa de 1469 y contraste entre fuentes visuales históricas y entorno actual.',
    taskType: 'photo',
    photoPrompt: 'Fotografía la entrada o un elemento de la fachada que muestre el contraste entre el pasado señorial y su función actual como Archivo Histórico Provincial.',
    nextTransition: 'La figura de la reina Isabel lleva hasta su confesor, Alonso de Burgos, y al colegio fundado por iniciativa suya.',
    points: 100,
    lat: 41.65650,
    lng: -4.72050,
    radiusMeters: 45,
  },
  {
    id: 'colegio-san-gregorio',
    order: 2,
    title: 'Colegio de San Gregorio',
    shortLabel: 'San Gregorio',
    origin: 'Colegio dominico fundado por iniciativa de Alonso de Burgos',
    currentUse: 'Museo Nacional de Escultura',
    linkedPeople: 'Alonso de Burgos (confesor de Isabel la Católica) y papa San Gregorio',
    clue: 'Busca el edificio impulsado por Alonso de Burgos, confesor de la reina Isabel. Examina con atención su impresionante fachada tallada: debes localizar al papa San Gregorio y descubrir el símbolo característico del escudo del confesor.',
    hint: 'El símbolo heráldico que se repite en el escudo de Alonso de Burgos es una flor estilizada muy reconocible.',
    taskSummary: 'Identificar en la fachada al papa San Gregorio y el símbolo del escudo del confesor (la flor de lis).',
    historicalSource: 'Análisis iconográfico directo de la portada escultórica del Colegio de San Gregorio.',
    taskType: 'mcq_and_photo',
    photoPrompt: 'Captura un plano detalle de la fachada donde se distinga la escultura del papa San Gregorio o el escudo con la flor de lis.',
    mcqQuestion: '¿Qué símbolo caracteriza el escudo de Alonso de Burgos en la fachada del Colegio de San Gregorio?',
    mcqOptions: ['La flor de lis', 'Un león rampante', 'Una concha de peregrino', 'Un castillo de tres torres'],
    mcqCorrectIndex: 0,
    mcqExplanation: 'La flor de lis identifica el escudo de armas de fray Alonso de Burgos, promotor del Colegio de San Gregorio.',
    nextTransition: 'La siguiente pista parte de una fotografía de la inauguración en 1982 de la escultura Lo profundo es el aire.',
    points: 150,
    lat: 41.65710,
    lng: -4.72370,
    radiusMeters: 45,
  },
  {
    id: 'lo-profundo-es-el-aire',
    order: 3,
    title: 'Escultura «Lo profundo es el aire»',
    shortLabel: 'Lo profundo es el aire',
    origin: 'Escultura inaugurada en 1982, homenaje poético a Jorge Guillén',
    currentUse: 'Escultura pública en el espacio urbano',
    linkedPeople: 'Eduardo Chillida (escultor) y Jorge Guillén (poeta vallisoletano)',
    clue: 'Dirígete al lugar donde en 1982 se inauguró una escultura de Eduardo Chillida inspirada en los versos del poeta vallisoletano Jorge Guillén. Observa cómo dialoga el metal con el entorno histórico.',
    hint: 'Reflexiona sobre qué diría esta escultura si pudiera hablar a los viandantes para no pasar desapercibida.',
    taskSummary: 'Elaborar unos versos breves (con apoyo opcional de IA generativa) que podría pronunciar la escultura para no pasar desapercibida.',
    historicalSource: 'Fotografía histórica de la inauguración de 1982 y versos de Jorge Guillén.',
    taskType: 'photo',
    photoPrompt: 'Haz una fotografía creativa de la escultura encuadrada con su entorno y añade en el comentario unos versos que podría pronunciar para no pasar desapercibida.',
    nextTransition: 'El retrato de Felipe II pintado por Sofonisba Anguissola guía hasta el palacio en el que nació el monarca.',
    points: 150,
    lat: 41.65580,
    lng: -4.72250,
    radiusMeters: 45,
  },
  {
    id: 'palacio-pimentel',
    order: 4,
    title: 'Palacio de Pimentel y estatua de Felipe II',
    shortLabel: 'Palacio de Pimentel',
    origin: 'Palacio renacentista donde nació Felipe II',
    currentUse: 'Sede de la Diputación Provincial de Valladolid',
    linkedPeople: 'Felipe II (retratado por Sofonisba Anguissola)',
    clue: 'Has superado la prueba anterior. Dirígete al palacio en el que nació el nieto de los Reyes Católicos, un rey cuyo retrato realizó la pintora Sofonisba Anguissola. Consulta el plano para localizar la famosa ventana vinculada a su bautizo en San Pablo y observa el zaguán de azulejos y su ventana plateresca.',
    hint: 'Después, resuelve la adivinanza hacia la estatua de Felipe II y fíjate en los elementos de su indumentaria.',
    taskSummary: 'Localizar la ventana del bautizo, recorrer el zaguán con azulejos históricos y observar la ventana plateresca y la estatua de Felipe II.',
    historicalSource: 'Retrato de Felipe II (Sofonisba Anguissola), plano del edificio y colección de azulejos del zaguán.',
    taskType: 'photo',
    photoPrompt: 'Fotografía la ventana de esquina o el zaguán de azulejos históricos (o la estatua de Felipe II fijándote en su indumentaria para proponer otro personaje histórico en el comentario).',
    nextTransition: 'Una adivinanza sobre la estatua de Felipe II y el paso de la Corte abre camino hacia el Palacio Real.',
    points: 150,
    lat: 41.65640,
    lng: -4.72440,
    radiusMeters: 45,
  },
  {
    id: 'palacio-real',
    order: 5,
    title: 'Palacio Real',
    shortLabel: 'Palacio Real',
    origin: 'Residencia real durante la estancia de la Corte en Valladolid (1601–1606); lugar de nacimiento de Felipe IV (1605)',
    currentUse: 'Edificio institucional / militar en la plaza de San Pablo',
    linkedPeople: 'Felipe III y Felipe IV',
    clue: 'Llega hasta la residencia real de Felipe III durante los años en que Valladolid fue capital de la Corte (1601–1606), donde nació Felipe IV (1605). Compara la fachada y la plaza actual con fuentes del siglo XVIII para identificar qué permanece y qué ha cambiado.',
    hint: 'Fíjate en la simetría de la fachada, los vanos y el trazado de la plaza frente al edificio.',
    taskSummary: 'Identificar continuidades y cambios comparando la realidad con un dibujo del s. XVIII, el plano de Ventura Seco (1738) y una acuarela de la época.',
    historicalSource: 'Dibujo de la fachada (s. XVIII), plano de Ventura Seco (1738) y acuarela de la plaza en el s. XVIII.',
    taskType: 'photo',
    photoPrompt: 'Toma una foto frontal del Palacio Real y la plaza que permita compararla con las fuentes del siglo XVIII (indica un cambio o continuidad en el comentario).',
    nextTransition: 'Con las gafas de realidad virtual, visualiza la imagen en 3D para dirigirte al entorno de la Plaza de Fabio Nelli.',
    points: 150,
    lat: 41.65640,
    lng: -4.72580,
    radiusMeters: 50,
  },
  {
    id: 'entorno-fabio-nelli',
    order: 6,
    title: 'Entorno de Fabio Nelli y Palacio de Valverde',
    shortLabel: 'Fabio Nelli / Valverde',
    origin: 'Conjunto del siglo XVI: Palacio de Fabio Nelli, Iglesia de San Miguel y San Julián y Palacio de los Marqueses de Valverde',
    currentUse: 'Museo de Valladolid (Fabio Nelli), templo parroquial y patrimonio histórico urbano',
    linkedPeople: 'Fabio Nelli y la marquesa de Valverde',
    clue: 'Gracias a la fotografía aérea, identifica tres edificios del siglo XVI en esta plaza: el Palacio de Fabio Nelli (hoy Museo de Valladolid), la Iglesia de San Miguel y San Julián, y el Palacio de los Marqueses de Valverde. Ahora fíjate en el Palacio de Valverde, rodeado de una leyenda sobre la marquesa.',
    hint: 'Observa las estatuas de la fachada del Palacio de Valverde e investiga el papel real de la marquesa en su construcción.',
    taskSummary: 'Localizar en la vista aérea los tres edificios del s. XVI y contrastar la leyenda de la marquesa de Valverde con la evidencia histórica.',
    historicalSource: 'Imagen 3D en realidad virtual y fotografía aérea con los tres hitos numerados del siglo XVI.',
    taskType: 'mcq',
    photoPrompt: '',
    mcqQuestion: 'En el Palacio de Valverde, rodeado de una leyenda sobre la marquesa, ¿por qué ella es una de las estatuas de la fachada?',
    mcqOptions: [
      'Porque fue quien encargó y financió la construcción del edificio',
      'Porque fue la primera gobernadora militar de Valladolid',
      'Porque pintó los murales interiores del zaguán',
      'Porque cedió la plaza para celebrar mercados semanales',
    ],
    mcqCorrectIndex: 0,
    mcqExplanation: 'Más allá de la leyenda popular, la marquesa tuvo un papel determinante como promotora y financiadora de la obra.',
    nextTransition: 'Una última pista con fotografía histórica lleva hasta el cierre del itinerario en el Viejo Coso.',
    points: 150,
    lat: 41.65611,
    lng: -4.72889,
    radiusMeters: 55,
  },
  {
    id: 'viejo-coso',
    order: 7,
    title: 'El Viejo Coso (cierre)',
    shortLabel: 'Viejo Coso',
    origin: 'Antigua plaza de toros de Valladolid',
    currentUse: 'Espacio urbano residencial y patrimonial',
    linkedPeople: 'Memoria urbana y vida cotidiana de la ciudad',
    clue: 'Has llegado a la última parada del itinerario. Observa la forma poligonal del espacio y compárala con una fotografía histórica para reconocer su función original como plaza de toros. Aquí haremos la puesta en común de los equipos.',
    hint: 'Fíjate en la planta octogonal y los antiguos accesos perimetrales del recinto.',
    taskSummary: 'Reconocer su función original con fotografía histórica y realizar la puesta en común final para preparar la propuesta de escenarios de cine.',
    historicalSource: 'Fotografía histórica del Viejo Coso como plaza de toros.',
    taskType: 'checkin',
    photoPrompt: '',
    nextTransition: 'En el aula, utilizad las fotografías y la lista de comprobación para defender vuestro book de localizaciones.',
    points: 100,
    lat: 41.65656,
    lng: -4.72836,
    radiusMeters: 55,
  },
];

export const DEBRIEF_PROMPT =
  'Con las fotografías y la lista de comprobación recogidas en cada parada, cada equipo elabora una propuesta justificada de escenarios de cine para una película de contenido histórico ambientada en Valladolid.';

export const GUEST_HUNT_ID = 'guest_ciudad_de_cine';

export function buildGuestCineHunt(): { hunt: HuntDoc; stages: StageDoc[] } {
  const centerLat = CINE_STOPS.reduce((sum, s) => sum + s.lat, 0) / CINE_STOPS.length;
  const centerLng = CINE_STOPS.reduce((sum, s) => sum + s.lng, 0) / CINE_STOPS.length;

  const hunt: HuntDoc = {
    id: GUEST_HUNT_ID,
    teacherUid: 'guest',
    teacherName: 'Grupo VaDHis (UVa)',
    title: CINE_METADATA.title,
    description: MOVIE_COMMISSION_LETTER.heading,
    cityName: 'Valladolid',
    joinCode: 'INVITA',
    status: 'active',
    centerLat,
    centerLng,
    allowManualCheckIn: true,
    advanceOnPhotoSubmit: true,
    totalStages: CINE_STOPS.length,
    sourceType: 'sample',
  };

  const stages: StageDoc[] = CINE_STOPS.map((stop) => ({
    id: stop.id,
    order: stop.order,
    title: `${stop.order + 1}. ${stop.title}`,
    clue: stop.clue,
    hint: stop.hint,
    lat: stop.lat,
    lng: stop.lng,
    radiusMeters: stop.radiusMeters,
    polygonWkt: '',
    points: stop.points,
    taskType: stop.taskType,
    photoPrompt: stop.photoPrompt,
    mcqQuestion: stop.mcqQuestion ?? '',
    mcqOptions: stop.mcqOptions ?? [],
    mcqCorrectIndex: stop.mcqCorrectIndex ?? -1,
    mcqExplanation: stop.mcqExplanation ?? '',
  }));

  return { hunt, stages };
}
