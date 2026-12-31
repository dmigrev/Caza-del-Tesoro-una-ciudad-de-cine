import type { StageTaskType } from '../types';

export type OpenDataCategory = 'mixed' | 'heritage' | 'culture' | 'religious' | 'squares';

export interface OpenDataHuntRequest {
  city: string;
  area?: string;
  stageCount: number;
  radiusMeters: number;
  category: OpenDataCategory;
  taskPreference: 'mixed' | StageTaskType;
  prioritizeWiki: boolean;
  allowManualCheckIn: boolean;
  onProgress?: (message: string) => void;
}

export interface OpenDataStageDraft {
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
  sources: string[];
  wikipediaUrl?: string;
  osmUrl?: string;
}

export interface OpenDataHuntDraft {
  title: string;
  description: string;
  cityName: string;
  centerLat: number;
  centerLng: number;
  allowManualCheckIn: boolean;
  stages: OpenDataStageDraft[];
}

interface RawOsmCandidate {
  id: number;
  osmType: 'node' | 'way' | 'relation';
  name: string;
  lat: number;
  lng: number;
  kindLabel: string;
  wikipediaTag?: string;
  wikidataTag?: string;
  architect?: string;
  startDate?: string;
  heritage?: string;
  descriptionTag?: string;
  score: number;
}

interface EnrichedCandidate extends RawOsmCandidate {
  wikiExtract?: string;
  wikiDescription?: string;
  wikiUrl?: string;
  wikidataDescription?: string;
  usedWikipedia: boolean;
  usedWikidata: boolean;
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

function clampStr(val: string, max: number): string {
  return val.trim().slice(0, max);
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 15000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function inferKindLabel(tags: Record<string, string | undefined>): string {
  const h = tags.historic;
  const t = tags.tourism;
  const a = tags.amenity;
  const l = tags.leisure;
  const p = tags.place;

  if (h === 'castle') return 'Castillo o fortaleza';
  if (h === 'palace') return 'Palacio histórico';
  if (h === 'monument') return 'Monumento histórico';
  if (h === 'memorial') return 'Memorial';
  if (h === 'archaeological_site') return 'Yacimiento arqueológico';
  if (h === 'ruins') return 'Ruinas históricas';
  if (h === 'city_gate') return 'Antigua puerta de la ciudad';
  if (h === 'monastery' || a === 'monastery') return 'Monasterio o convento';
  if (h) return 'Lugar histórico';
  if (t === 'museum') return 'Museo';
  if (t === 'gallery') return 'Galería de arte';
  if (t === 'artwork') return 'Escultura u obra pública';
  if (t === 'attraction') return 'Enclave de interés';
  if (t === 'viewpoint') return 'Mirador';
  if (a === 'place_of_worship') {
    if (tags.building === 'cathedral') return 'Catedral';
    if (tags.building === 'church') return 'Iglesia';
    if (tags.building === 'chapel') return 'Capilla o ermita';
    return 'Edificio religioso';
  }
  if (a === 'theatre') return 'Teatro';
  if (a === 'library') return 'Biblioteca histórica';
  if (a === 'townhall') return 'Ayuntamiento / Casa consistorial';
  if (a === 'arts_centre') return 'Centro cultural';
  if (a === 'fountain') return 'Fuente histórica';
  if (p === 'square') return 'Plaza';
  if (l === 'park' || l === 'garden') return 'Parque o jardín';
  return 'Lugar de interés';
}

function buildOverpassQuery(lat: number, lng: number, radius: number, category: OpenDataCategory): string {
  const clauses: string[] = [];
  const around = `(around:${radius},${lat.toFixed(6)},${lng.toFixed(6)})`;

  if (category === 'heritage' || category === 'mixed') {
    clauses.push(
      `nwr["historic"~"monument|memorial|castle|palace|archaeological_site|ruins|city_gate|monastery"]["name"]${around};`,
      `nwr["tourism"="attraction"]["name"]${around};`,
      `nwr["tourism"="artwork"]["name"]${around};`
    );
  }
  if (category === 'culture' || category === 'mixed') {
    clauses.push(
      `nwr["tourism"~"museum|gallery"]["name"]${around};`,
      `nwr["amenity"~"theatre|library|arts_centre|townhall"]["name"]${around};`
    );
  }
  if (category === 'religious' || category === 'mixed') {
    clauses.push(
      `nwr["amenity"="place_of_worship"]["name"]${around};`,
      `nwr["historic"="monastery"]["name"]${around};`
    );
  }
  if (category === 'squares' || category === 'mixed') {
    clauses.push(
      `nwr["place"="square"]["name"]${around};`,
      `nwr["leisure"~"park|garden"]["name"]${around};`,
      `nwr["tourism"="viewpoint"]["name"]${around};`,
      `nwr["amenity"="fountain"]["name"]${around};`
    );
  }

  return `[out:json][timeout:20];(\n${clauses.join('\n')}\n);out center tags 180;`;
}

async function geocodePlace(city: string, area?: string): Promise<{
  lat: number;
  lng: number;
  cityLabel: string;
}> {
  const query = area?.trim() ? `${area.trim()}, ${city.trim()}` : city.trim();
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=es&q=${encodeURIComponent(query)}`;
  const res = await fetchWithTimeout(url, {
    headers: { Accept: 'application/json' },
  }, 12000);

  if (!res.ok) {
    throw new Error('No se pudo localizar la ciudad en OpenStreetMap. Inténtalo de nuevo en unos segundos.');
  }

  const data = (await res.json()) as Array<{ lat?: string; lon?: string; name?: string; display_name?: string }>;
  const first = data[0];
  if (!first || !first.lat || !first.lon) {
    throw new Error(`No se encontró ninguna ubicación para «${query}». Prueba con otro nombre de ciudad o barrio.`);
  }

  const lat = Number(first.lat);
  const lng = Number(first.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new Error('Las coordenadas devueltas por OpenStreetMap no son válidas.');
  }

  return {
    lat,
    lng,
    cityLabel: city.trim(),
  };
}

async function fetchOsmCandidates(
  lat: number,
  lng: number,
  radius: number,
  category: OpenDataCategory,
  prioritizeWiki: boolean
): Promise<RawOsmCandidate[]> {
  const query = buildOverpassQuery(lat, lng, radius, category);
  let lastError: unknown;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            Accept: 'application/json',
          },
          body: `data=${encodeURIComponent(query)}`,
        },
        18000
      );
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const payload = (await res.json()) as {
        elements?: Array<{
          id: number;
          type: 'node' | 'way' | 'relation';
          lat?: number;
          lon?: number;
          center?: { lat: number; lon: number };
          tags?: Record<string, string | undefined>;
        }>;
      };

      const elements = payload.elements ?? [];
      const seenNames = new Set<string>();
      const candidates: RawOsmCandidate[] = [];

      for (const el of elements) {
        const tags = el.tags ?? {};
        const name = (tags['name:es'] || tags.name || '').trim();
        if (!name || name.length < 3) continue;

        const normName = name.toLowerCase();
        if (seenNames.has(normName)) continue;

        const pLat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
        const pLng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
        if (typeof pLat !== 'number' || typeof pLng !== 'number') continue;

        const wikipediaTag = tags['wikipedia:es']
          ? `es:${tags['wikipedia:es']}`
          : tags.wikipedia;
        const wikidataTag = tags.wikidata;

        let score = 1;
        if (wikipediaTag && wikipediaTag.toLowerCase().startsWith('es:')) score += 10;
        else if (wikipediaTag) score += 5;
        if (wikidataTag) score += 6;
        if (tags.historic) score += 4;
        if (tags.tourism === 'museum' || tags.tourism === 'attraction') score += 4;
        if (tags.heritage) score += 3;
        if (tags.architect || tags.start_date) score += 2;
        if (tags.description) score += 2;
        if (tags.place === 'square') score += 2;

        // Slightly favor places closer to the center
        const dist = haversineMeters(lat, lng, pLat, pLng);
        score += Math.max(0, 3 - dist / Math.max(radius, 300) * 3);

        if (!prioritizeWiki && (wikipediaTag || wikidataTag)) {
          score -= 10; // Keep balanced variety when teacher disables prioritization
        }

        seenNames.add(normName);
        candidates.push({
          id: el.id,
          osmType: el.type,
          name,
          lat: Number(pLat.toFixed(6)),
          lng: Number(pLng.toFixed(6)),
          kindLabel: inferKindLabel(tags),
          wikipediaTag,
          wikidataTag,
          architect: tags.architect,
          startDate: tags.start_date,
          heritage: tags.heritage,
          descriptionTag: tags['description:es'] || tags.description,
          score,
        });
      }

      candidates.sort((a, b) => b.score - a.score);
      return candidates;
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(
    `Los servidores públicos de OpenStreetMap están saturados en este momento (${lastError instanceof Error ? lastError.message : 'error de red'}). Inténtalo de nuevo en unos segundos.`
  );
}

function selectWellSpaced(candidates: RawOsmCandidate[], count: number): RawOsmCandidate[] {
  const picked: RawOsmCandidate[] = [];
  const minSpacingM = 45;

  for (const c of candidates) {
    if (picked.length >= count) break;
    const tooClose = picked.some(
      (p) => haversineMeters(p.lat, p.lng, c.lat, c.lng) < minSpacingM
    );
    if (!tooClose) picked.push(c);
  }

  // Fill remaining slots if spacing filter was too strict
  if (picked.length < count) {
    for (const c of candidates) {
      if (picked.length >= count) break;
      if (!picked.some((p) => p.id === c.id && p.osmType === c.osmType)) {
        picked.push(c);
      }
    }
  }

  return picked;
}

function orderWalkableRoute<T extends { lat: number; lng: number }>(items: T[]): T[] {
  if (items.length <= 2) return items;
  const remaining = [...items];
  // Start with the first (highest-relevance) landmark
  const ordered: T[] = [remaining.shift()!];

  while (remaining.length > 0) {
    const last = ordered[ordered.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineMeters(last.lat, last.lng, remaining[i].lat, remaining[i].lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }
  return ordered;
}

async function fetchWikidataInfo(qIds: string[]): Promise<
  Record<string, { description?: string; esWikiTitle?: string }>
> {
  const unique = Array.from(new Set(qIds.filter((q) => /^Q\d+$/.test(q)))).slice(0, 20);
  if (unique.length === 0) return {};

  try {
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(unique.join('|'))}&props=descriptions|sitelinks&languages=es&sitefilter=eswiki&format=json&origin=*`;
    const res = await fetchWithTimeout(url, {}, 10000);
    if (!res.ok) return {};
    const data = (await res.json()) as {
      entities?: Record<
        string,
        {
          descriptions?: { es?: { value?: string } };
          sitelinks?: { eswiki?: { title?: string } };
        }
      >;
    };

    const result: Record<string, { description?: string; esWikiTitle?: string }> = {};
    for (const [qid, entity] of Object.entries(data.entities ?? {})) {
      result[qid] = {
        description: entity.descriptions?.es?.value,
        esWikiTitle: entity.sitelinks?.eswiki?.title,
      };
    }
    return result;
  } catch {
    return {};
  }
}

async function fetchSpanishWikiSummary(title: string): Promise<{
  extract?: string;
  description?: string;
  url?: string;
} | null> {
  const cleanTitle = title.replace(/^es:/i, '').trim();
  if (!cleanTitle) return null;
  try {
    const url = `https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(cleanTitle.replace(/\s+/g, '_'))}`;
    const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 9000);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      extract?: string;
      description?: string;
      type?: string;
      content_urls?: { desktop?: { page?: string } };
    };
    if (data.type === 'disambiguation') return null;
    return {
      extract: data.extract?.trim(),
      description: data.description?.trim(),
      url: data.content_urls?.desktop?.page,
    };
  } catch {
    return null;
  }
}

async function enrichCandidates(
  picked: RawOsmCandidate[]
): Promise<EnrichedCandidate[]> {
  const qIds = picked.map((c) => c.wikidataTag).filter((q): q is string => Boolean(q));
  const wikidataMap = await fetchWikidataInfo(qIds);

  const enriched = await Promise.all(
    picked.map(async (c): Promise<EnrichedCandidate> => {
      const wd = c.wikidataTag ? wikidataMap[c.wikidataTag] : undefined;
      let esTitle: string | undefined;

      if (c.wikipediaTag && c.wikipediaTag.toLowerCase().startsWith('es:')) {
        esTitle = c.wikipediaTag.slice(3).trim();
      } else if (wd?.esWikiTitle) {
        esTitle = wd.esWikiTitle;
      }

      const wikiSummary = esTitle ? await fetchSpanishWikiSummary(esTitle) : null;

      return {
        ...c,
        wikiExtract: wikiSummary?.extract,
        wikiDescription: wikiSummary?.description,
        wikiUrl: wikiSummary?.url,
        wikidataDescription: wd?.description,
        usedWikipedia: Boolean(wikiSummary?.extract || wikiSummary?.url),
        usedWikidata: Boolean(wd?.description || wd?.esWikiTitle),
      };
    })
  );

  return enriched;
}

function summarizeSentence(text: string, maxChars = 420): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxChars) return cleaned;
  const cut = cleaned.slice(0, maxChars);
  const lastPeriod = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.'));
  if (lastPeriod > 140) return cut.slice(0, lastPeriod + 1).trim();
  return `${cut.trim()}…`;
}

function pickTaskType(
  idx: number,
  preference: 'mixed' | StageTaskType,
  hasEnoughMcqOptions: boolean
): StageTaskType {
  if (preference !== 'mixed') {
    if ((preference === 'mcq' || preference === 'mcq_and_photo') && !hasEnoughMcqOptions) {
      return preference === 'mcq_and_photo' ? 'photo' : 'checkin';
    }
    return preference;
  }
  const cycle: StageTaskType[] = ['mcq_and_photo', 'photo', 'mcq', 'mcq_and_photo', 'checkin'];
  const chosen = cycle[idx % cycle.length];
  if ((chosen === 'mcq' || chosen === 'mcq_and_photo') && !hasEnoughMcqOptions) {
    return 'photo';
  }
  return chosen;
}

function buildFactDescription(item: EnrichedCandidate): string {
  if (item.wikidataDescription) {
    return item.wikidataDescription.charAt(0).toUpperCase() + item.wikidataDescription.slice(1);
  }
  if (item.wikiDescription) {
    return item.wikiDescription.charAt(0).toUpperCase() + item.wikiDescription.slice(1);
  }
  return item.kindLabel;
}

function categoryLabel(category: OpenDataCategory): string {
  switch (category) {
    case 'heritage':
      return 'patrimonio histórico';
    case 'culture':
      return 'arte y cultura';
    case 'religious':
      return 'patrimonio religioso';
    case 'squares':
      return 'plazas y espacios urbanos';
    default:
      return 'patrimonio y cultura';
  }
}

export async function generateHuntFromOpenData(
  req: OpenDataHuntRequest
): Promise<OpenDataHuntDraft> {
  const city = req.city.trim();
  if (city.length < 2) {
    throw new Error('Indica la ciudad o localidad donde quieres crear la ruta.');
  }

  const stageCount = Math.max(2, Math.min(12, Math.round(req.stageCount)));
  const radius = Math.max(400, Math.min(4000, Math.round(req.radiusMeters)));

  req.onProgress?.(`Localizando «${req.area?.trim() ? `${req.area.trim()}, ${city}` : city}» en OpenStreetMap…`);
  const geo = await geocodePlace(city, req.area);

  req.onProgress?.('Buscando lugares reales y coordenadas GPS verificadas en OpenStreetMap…');
  const candidates = await fetchOsmCandidates(
    geo.lat,
    geo.lng,
    radius,
    req.category,
    req.prioritizeWiki
  );

  if (candidates.length === 0) {
    throw new Error(
      'No se encontraron suficientes lugares públicos con esa categoría en el radio seleccionado. Prueba a ampliar el radio o elegir «Variado».'
    );
  }

  const picked = selectWellSpaced(candidates, stageCount);
  const ordered = orderWalkableRoute(picked);

  req.onProgress?.(`Enriqueciendo ${ordered.length} paradas con Wikipedia y Wikidata…`);
  const enriched = await enrichCandidates(ordered);

  // Pool of descriptions across stops for factual, non-invented MCQ distractors
  const descPool = enriched.map((item) => ({
    id: `${item.osmType}_${item.id}`,
    name: item.name,
    desc: buildFactDescription(item),
  }));

  const stages: OpenDataStageDraft[] = enriched.map((item, idx) => {
    const itemId = `${item.osmType}_${item.id}`;
    const correctDesc = buildFactDescription(item);

    const distractorCandidates = Array.from(
      new Set(
        descPool
          .filter((d) => d.id !== itemId && d.desc.toLowerCase() !== correctDesc.toLowerCase())
          .map((d) => d.desc)
      )
    ).slice(0, 3);

    const hasEnoughMcqOptions = distractorCandidates.length >= 2;
    const taskType = pickTaskType(idx, req.taskPreference, hasEnoughMcqOptions);
    const hasMcq = taskType === 'mcq' || taskType === 'mcq_and_photo';
    const hasPhoto = taskType === 'photo' || taskType === 'mcq_and_photo';

    // Build deterministic rotated options so correct answer isn't always index 0
    let mcqOptions: string[] = [];
    let mcqCorrectIndex = -1;
    let mcqQuestion = '';
    let mcqExplanation = '';

    if (hasMcq && hasEnoughMcqOptions) {
      const combined = [correctDesc, ...distractorCandidates];
      const shift = idx % combined.length;
      mcqOptions = combined.map((_, i) => combined[(i + shift) % combined.length].slice(0, 180));
      mcqCorrectIndex = (combined.length - shift) % combined.length;
      mcqQuestion = `Según los datos de esta parada, ¿qué describe mejor a «${item.name}»?`;
      mcqExplanation = item.wikiExtract
        ? summarizeSentence(item.wikiExtract, 260)
        : `«${item.name}» figura registrado como: ${correctDesc}.`;
    }

    // Build clue from real Wikipedia extract or OSM tags
    const extraFacts: string[] = [];
    if (item.startDate) extraFacts.push(`Fecha registrada: ${item.startDate}.`);
    if (item.architect) extraFacts.push(`Autoría / arquitectura: ${item.architect}.`);
    if (item.descriptionTag && !item.wikiExtract) extraFacts.push(item.descriptionTag);

    const clueParts: string[] = [];
    if (item.wikiExtract) {
      clueParts.push(summarizeSentence(item.wikiExtract, 380));
    } else {
      clueParts.push(
        `Dirígete a «${item.name}» (${item.kindLabel.toLowerCase()}) y observa sus elementos principales desde la vía pública.`
      );
    }
    if (extraFacts.length > 0) {
      clueParts.push(extraFacts.join(' '));
    }

    const prevStop = idx > 0 ? enriched[idx - 1] : null;
    const distFromPrev = prevStop
      ? Math.round(haversineMeters(prevStop.lat, prevStop.lng, item.lat, item.lng))
      : 0;
    const hint = prevStop
      ? `Está a unos ${distFromPrev} m en línea recta desde la parada anterior (${prevStop.name}).`
      : `Punto de inicio recomendado en ${geo.cityLabel} (${item.kindLabel}).`;

    const sources = ['OpenStreetMap'];
    if (item.usedWikipedia) sources.push('Wikipedia');
    if (item.usedWikidata) sources.push('Wikidata');

    return {
      tempId: `osm_${item.osmType}_${item.id}_${idx}`,
      title: clampStr(item.name, 120),
      clue: clampStr(clueParts.join('\n\n'), 2000),
      hint: clampStr(hint, 600),
      lat: item.lat,
      lng: item.lng,
      radiusMeters: 45,
      points: 100,
      taskType,
      photoPrompt: hasPhoto
        ? `Haz una fotografía general de «${item.name}» desde la vía pública destacando su elemento más representativo.`
        : '',
      mcqQuestion: clampStr(mcqQuestion, 800),
      mcqOptions,
      mcqCorrectIndex,
      mcqExplanation: clampStr(mcqExplanation, 600),
      sources,
      wikipediaUrl: item.wikiUrl,
      osmUrl: `https://www.openstreetmap.org/${item.osmType}/${item.id}`,
    };
  });

  const centerLat = Number(
    (stages.reduce((acc, s) => acc + s.lat, 0) / stages.length).toFixed(6)
  );
  const centerLng = Number(
    (stages.reduce((acc, s) => acc + s.lng, 0) / stages.length).toFixed(6)
  );

  const areaSuffix = req.area?.trim() ? ` (${req.area.trim()})` : '';

  return {
    title: clampStr(`Ruta de ${categoryLabel(req.category)} por ${geo.cityLabel}${areaSuffix}`, 120),
    description: clampStr(
      `Itinerario geolocalizado de ${stages.length} paradas reales por ${geo.cityLabel}, creado con coordenadas verificadas de OpenStreetMap y fichas públicas de Wikipedia y Wikidata.`,
      1000
    ),
    cityName: clampStr(geo.cityLabel, 80),
    centerLat,
    centerLng,
    allowManualCheckIn: req.allowManualCheckIn,
    stages,
  };
}
