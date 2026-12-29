import { gunzipSync, strFromU8, unzipSync } from 'fflate';
import {
  LIMITS,
  type ParsedMoodleHunt,
  type ParsedMoodleRoad,
  type ParsedMoodleStage,
  type StageTaskType,
} from '../types';
import { computeCentroidAndRadius, parseWktToPolygon, polygonToWkt } from './geo';
import { compressImageBlob } from './image';

interface MoodleFileEntry {
  contentHash: string;
  filename: string;
  mimetype: string;
  component: string;
  filearea: string;
  itemid: string;
}

interface ExtractedArchive {
  xmlFiles: Record<string, string>;
  contentBlobs: Map<string, Uint8Array>;
}

function normalizeName(name: string): string {
  let decoded = name;
  try {
    decoded = decodeURIComponent(name);
  } catch {
    // keep raw string if malformed URI sequence
  }
  return decoded.normalize('NFC').trim().toLowerCase();
}

function inferMimeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return '';
}

function parseFilesXml(xmlText: string): MoodleFileEntry[] {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  if (xmlDoc.getElementsByTagName('parsererror')[0]) return [];

  const fileEls = Array.from(xmlDoc.getElementsByTagName('file'));
  const entries: MoodleFileEntry[] = [];

  for (const el of fileEls) {
    const contentHash = getDirectChildText(el, 'contenthash').toLowerCase();
    const filename = getDirectChildText(el, 'filename');
    const mimetype = getDirectChildText(el, 'mimetype').toLowerCase();
    const component = getDirectChildText(el, 'component').toLowerCase();
    const filearea = getDirectChildText(el, 'filearea').toLowerCase();
    const itemid = getDirectChildText(el, 'itemid');
    if (!contentHash || !filename || filename === '.') continue;
    entries.push({ contentHash, filename, mimetype, component, filearea, itemid });
  }

  return entries;
}

function decodeHtmlEntities(raw: string): string {
  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea');
    textarea.innerHTML = raw;
    return textarea.value;
  }
  return raw
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"');
}

function extractImageRefs(raw: string | null | undefined): {
  pluginFiles: string[];
  externalUrls: string[];
  dataUrls: string[];
  hasNonImageMedia: boolean;
} {
  if (!raw) {
    return { pluginFiles: [], externalUrls: [], dataUrls: [], hasNonImageMedia: false };
  }
  // Decode HTML entities first so escaped <img src="..."> in Moodle XML are detected cleanly
  const html = /<img\b/i.test(raw) ? raw : decodeHtmlEntities(raw);
  const pluginFiles: string[] = [];
  const externalUrls: string[] = [];
  const dataUrls: string[] = [];

  const imgRegex = /<img[^>]+src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  let match: RegExpExecArray | null;
  while ((match = imgRegex.exec(html)) !== null) {
    const src = decodeHtmlEntities((match[1] ?? match[2] ?? match[3] ?? '').trim());
    if (!src) continue;
    if (src.includes('@@PLUGINFILE@@')) {
      const filePart = src.split('@@PLUGINFILE@@/')[1]?.split('?')[0]?.split('#')[0] ?? '';
      const basename = filePart.split('/').pop() ?? '';
      if (basename) pluginFiles.push(basename);
    } else if (/^https?:\/\//i.test(src)) {
      externalUrls.push(src);
    } else if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(src)) {
      dataUrls.push(src);
    }
  }

  // Also catch any standalone @@PLUGINFILE@@/filename references outside <img>
  const pfRegex = /@@PLUGINFILE@@\/([^\s"'<>?#]+)/gi;
  while ((match = pfRegex.exec(html)) !== null) {
    const basename = (match[1] ?? '').split('/').pop() ?? '';
    if (basename && inferMimeFromFilename(basename)) {
      pluginFiles.push(basename);
    }
  }

  const hasNonImageMedia = /<(video|audio|object|iframe)/i.test(html);
  return {
    pluginFiles: Array.from(new Set(pluginFiles)),
    externalUrls: Array.from(new Set(externalUrls)),
    dataUrls: Array.from(new Set(dataUrls)),
    hasNonImageMedia,
  };
}

function stripHtml(raw: string | null | undefined): string {
  if (!raw) return '';
  const withoutTags = raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]*>/g, ' ');
  const decoded = decodeHtmlEntities(withoutTags);
  return decoded
    .replace(/@@PLUGINFILE@@\/[^\s"']+/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function getDirectChildText(el: Element, tagName: string): string {
  for (const child of Array.from(el.children)) {
    if (child.tagName.toLowerCase() === tagName.toLowerCase()) {
      return child.textContent?.trim() ?? '';
    }
  }
  const found = el.getElementsByTagName(tagName)[0];
  return found?.textContent?.trim() ?? '';
}

function clampStr(str: string, max: number): string {
  return str.length > max ? str.slice(0, max - 1).trimEnd() + '…' : str;
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const [header, b64] = dataUrl.split(',');
    if (!header || !b64) return null;
    const mimeMatch = header.match(/data:([^;]+);base64/i);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

/**
 * Minimal POSIX TAR extractor for Moodle .mbz archives after gunzip.
 * Extracts treasurehunt.xml, moodle_backup.xml, files.xml, and binary blobs under files/.
 */
function extractFromTar(tarBytes: Uint8Array): ExtractedArchive {
  const xmlFiles: Record<string, string> = {};
  const contentBlobs = new Map<string, Uint8Array>();
  let offset = 0;
  const total = tarBytes.length;

  while (offset + 512 <= total) {
    let allZero = true;
    for (let i = 0; i < 512; i++) {
      if (tarBytes[offset + i] !== 0) {
        allZero = false;
        break;
      }
    }
    if (allZero) break;

    const nameRaw = strFromU8(tarBytes.subarray(offset, offset + 100)).replace(/\0.*$/, '');
    const prefixRaw = strFromU8(tarBytes.subarray(offset + 345, offset + 500)).replace(/\0.*$/, '');
    const sizeRaw = strFromU8(tarBytes.subarray(offset + 124, offset + 136))
      .replace(/\0.*$/, '')
      .trim();
    const typeFlag = String.fromCharCode(tarBytes[offset + 156]);
    const fileSize = parseInt(sizeRaw, 8) || 0;
    const fullPath = (prefixRaw ? `${prefixRaw}/${nameRaw}` : nameRaw)
      .replace(/^\.\//, '')
      .toLowerCase();

    const dataStart = offset + 512;
    const dataEnd = Math.min(total, dataStart + fileSize);

    if (typeFlag === '0' || typeFlag === '\0' || typeFlag === '') {
      if (
        fullPath.endsWith('treasurehunt.xml') ||
        fullPath.endsWith('moodle_backup.xml') ||
        fullPath === 'files.xml' ||
        fullPath.endsWith('/files.xml')
      ) {
        xmlFiles[fullPath] = strFromU8(tarBytes.subarray(dataStart, dataEnd));
      } else if (fullPath.startsWith('files/') || fullPath.includes('/files/')) {
        const hash = fullPath.split('/').pop() ?? '';
        // Moodle content hashes are 40-char SHA1 hex strings; skip overly huge files (>15 MB)
        if (/^[a-f0-9]{40}$/.test(hash) && fileSize > 0 && fileSize <= 15 * 1024 * 1024) {
          contentBlobs.set(hash, tarBytes.slice(dataStart, dataEnd));
        }
      }
    }

    offset = dataStart + Math.ceil(fileSize / 512) * 512;
  }

  return { xmlFiles, contentBlobs };
}

async function resolveStageImages(params: {
  rawClue: string;
  rawQuestion: string;
  stageIdAttr: string;
  stageName: string;
  fileEntries: MoodleFileEntry[];
  contentBlobs: Map<string, Uint8Array>;
  warnings: string[];
}): Promise<{
  extractedImages: Array<{ filename: string; dataUrl: string; width: number; height: number }>;
  imageUrls: string[];
  hasUnresolvedMedia: boolean;
}> {
  const { rawClue, rawQuestion, stageIdAttr, stageName, fileEntries, contentBlobs, warnings } = params;
  const clueRefs = extractImageRefs(rawClue);
  const questionRefs = extractImageRefs(rawQuestion);

  const pluginNames = Array.from(new Set([...clueRefs.pluginFiles, ...questionRefs.pluginFiles]));
  const externalUrls = Array.from(new Set([...clueRefs.externalUrls, ...questionRefs.externalUrls])).slice(
    0,
    LIMITS.STAGE_IMAGES_MAX
  );
  const dataUrls = Array.from(new Set([...clueRefs.dataUrls, ...questionRefs.dataUrls]));

  const extractedImages: Array<{ filename: string; dataUrl: string; width: number; height: number }> = [];
  const usedHashes = new Set<string>();
  let hasUnresolvedMedia = clueRefs.hasNonImageMedia || questionRefs.hasNonImageMedia;

  const tryCompressEntry = async (entry: MoodleFileEntry): Promise<boolean> => {
    if (extractedImages.length >= LIMITS.STAGE_IMAGES_MAX) return true;
    const blobBytes = contentBlobs.get(entry.contentHash);
    if (!blobBytes) return false;
    const mime = entry.mimetype || inferMimeFromFilename(entry.filename);
    if (!mime.startsWith('image/')) return false;

    try {
      const compressed = await compressImageBlob(new Blob([new Uint8Array(blobBytes)], { type: mime }));
      extractedImages.push({
        filename: entry.filename,
        dataUrl: compressed.dataUrl,
        width: compressed.width,
        height: compressed.height,
      });
      usedHashes.add(entry.contentHash);
      return true;
    } catch {
      return false;
    }
  };

  // 1) Resolve explicit @@PLUGINFILE@@/<name> references
  for (const rawName of pluginNames) {
    if (extractedImages.length >= LIMITS.STAGE_IMAGES_MAX) break;
    const norm = normalizeName(rawName);
    const matches = fileEntries.filter((fe) => normalizeName(fe.filename) === norm);
    // Prefer matching stage itemid & treasurehunt component when multiple files share a name
    const ordered = [
      ...matches.filter((fe) => stageIdAttr && fe.itemid === stageIdAttr && fe.component.includes('treasurehunt')),
      ...matches.filter((fe) => stageIdAttr && fe.itemid === stageIdAttr),
      ...matches.filter((fe) => fe.component.includes('treasurehunt')),
      ...matches,
    ];
    let resolved = false;
    for (const candidate of ordered) {
      if (await tryCompressEntry(candidate)) {
        resolved = true;
        break;
      }
    }
    if (!resolved) {
      hasUnresolvedMedia = true;
      warnings.push(
        `«${stageName}» hacía referencia a la imagen «${rawName}», que no estaba incluida en el archivo. Puedes subirla manualmente en el editor de etapas.`
      );
    }
  }

  // 2) Fallback: pick any remaining Moodle image attached to this exact stage ID
  if (stageIdAttr && extractedImages.length < LIMITS.STAGE_IMAGES_MAX) {
    const stageFiles = fileEntries.filter(
      (fe) =>
        fe.itemid === stageIdAttr &&
        fe.component.includes('treasurehunt') &&
        (fe.filearea === 'cluetext' || fe.filearea === 'questiontext' || fe.filearea.includes('stage')) &&
        !usedHashes.has(fe.contentHash) &&
        (fe.mimetype.startsWith('image/') || Boolean(inferMimeFromFilename(fe.filename)))
    );
    for (const entry of stageFiles) {
      if (extractedImages.length >= LIMITS.STAGE_IMAGES_MAX) break;
      await tryCompressEntry(entry);
    }
  }

  // 3) Inline data:image/*;base64,... URLs
  for (const dUrl of dataUrls) {
    if (extractedImages.length >= LIMITS.STAGE_IMAGES_MAX) break;
    const blob = dataUrlToBlob(dUrl);
    if (!blob) continue;
    try {
      const compressed = await compressImageBlob(blob);
      extractedImages.push({
        filename: `imagen_${extractedImages.length + 1}.jpg`,
        dataUrl: compressed.dataUrl,
        width: compressed.width,
        height: compressed.height,
      });
    } catch {
      hasUnresolvedMedia = true;
    }
  }

  if (clueRefs.hasNonImageMedia || questionRefs.hasNonImageMedia) {
    warnings.push(
      `«${stageName}» incluía vídeo, audio o contenido incrustado que no se importa automáticamente.`
    );
  }

  return { extractedImages, imageUrls: externalUrls, hasUnresolvedMedia };
}

async function parseTreasurehuntXml(
  xmlText: string,
  sourceFormat: 'mbz' | 'xml',
  archive?: ExtractedArchive
): Promise<ParsedMoodleHunt> {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const parseErr = xmlDoc.getElementsByTagName('parsererror')[0];
  if (parseErr) {
    throw new Error('No se pudo leer el XML de Moodle. Comprueba que sea un archivo treasurehunt.xml válido.');
  }

  const rootHunt = xmlDoc.getElementsByTagName('treasurehunt')[0] ?? xmlDoc.documentElement;
  const rawTitle = getDirectChildText(rootHunt, 'name') || 'Caza importada de Moodle';
  const introRaw = getDirectChildText(rootHunt, 'intro');
  const introText = stripHtml(introRaw);

  const filesXmlKey = archive
    ? Object.keys(archive.xmlFiles).find((k) => k === 'files.xml' || k.endsWith('/files.xml'))
    : undefined;
  const fileEntries = filesXmlKey && archive ? parseFilesXml(archive.xmlFiles[filesXmlKey]) : [];
  const contentBlobs = archive?.contentBlobs ?? new Map<string, Uint8Array>();

  const warnings: string[] = [];
  const introRefs = extractImageRefs(introRaw);
  if (introRefs.hasNonImageMedia) {
    warnings.push('La introducción contenía vídeo o audio de Moodle que no se ha importado.');
  }

  const roadElements = Array.from(xmlDoc.getElementsByTagName('road'));
  const roads: ParsedMoodleRoad[] = [];

  const parseStageList = async (stageEls: Element[], roadIndex: number): Promise<ParsedMoodleStage[]> => {
    const parsed: ParsedMoodleStage[] = [];
    for (let i = 0; i < stageEls.length; i++) {
      const el = stageEls[i];
      const stageIdAttr = el.getAttribute('id') || '';
      const stageName = getDirectChildText(el, 'name') || `Etapa ${i + 1}`;
      const posStr = getDirectChildText(el, 'position');
      const order = Number.isFinite(Number(posStr)) && posStr !== '' ? Math.max(0, Number(posStr) - 1) : i;
      const rawClue = getDirectChildText(el, 'cluetext');
      const rawQuestion = getDirectChildText(el, 'questiontext');
      const clueText = stripHtml(rawClue);
      const questionText = stripHtml(rawQuestion);
      const geom = getDirectChildText(el, 'geom');

      const polyPoints = parseWktToPolygon(geom);
      const { lat, lng, radiusMeters } = computeCentroidAndRadius(polyPoints);
      let polygonWkt = '';
      if (polyPoints.length >= 3) {
        const candidateWkt = polygonToWkt(polyPoints);
        if (candidateWkt.length <= LIMITS.POLYGON_WKT_MAX) {
          polygonWkt = candidateWkt;
        } else {
          warnings.push(
            `El polígono de «${stageName}» se simplificó a un radio de ${radiusMeters} m por superar el límite de coordenadas.`
          );
        }
      } else if (polyPoints.length === 0) {
        warnings.push(`«${stageName}» no contenía geometría WKT legible; ajusta su pin en el editor.`);
      }

      const answerEls = Array.from(el.getElementsByTagName('answer'));
      const mcqOptions: string[] = [];
      let mcqCorrectIndex = -1;
      for (const ans of answerEls) {
        const ansText = stripHtml(getDirectChildText(ans, 'answertext'));
        const isCorrectRaw = getDirectChildText(ans, 'correct');
        if (ansText && mcqOptions.length < LIMITS.MCQ_OPTIONS_MAX) {
          if (isCorrectRaw === '1' || isCorrectRaw.toLowerCase() === 'true') {
            mcqCorrectIndex = mcqOptions.length;
          }
          mcqOptions.push(clampStr(ansText, 180));
        }
      }

      let taskType: StageTaskType = 'checkin';
      if (questionText && mcqOptions.length >= 2) {
        taskType = 'mcq';
        if (mcqCorrectIndex < 0) mcqCorrectIndex = 0;
      }

      const media = await resolveStageImages({
        rawClue,
        rawQuestion,
        stageIdAttr,
        stageName,
        fileEntries,
        contentBlobs,
        warnings,
      });

      parsed.push({
        tempId: `moodle_r${roadIndex}_s${i}_${Date.now()}`,
        order,
        title: clampStr(stageName, LIMITS.STAGE_TITLE_MAX),
        clue: clampStr(clueText || `Dirígete a ${stageName} para desbloquear esta etapa.`, LIMITS.STAGE_CLUE_MAX),
        hint: '',
        lat,
        lng,
        radiusMeters: Math.max(15, Math.min(500, radiusMeters)),
        polygonWkt,
        points: 100,
        taskType,
        photoPrompt: '',
        mcqQuestion: clampStr(questionText, LIMITS.MCQ_QUESTION_MAX),
        mcqOptions,
        mcqCorrectIndex,
        mcqExplanation: '',
        hasEmbeddedMediaWarning: media.hasUnresolvedMedia,
        extractedImages: media.extractedImages,
        imageUrls: media.imageUrls,
      });
    }

    return parsed.sort((a, b) => a.order - b.order).map((s, idx) => ({ ...s, order: idx }));
  };

  if (roadElements.length > 0) {
    for (let rIdx = 0; rIdx < roadElements.length; rIdx++) {
      const roadEl = roadElements[rIdx];
      const roadId = roadEl.getAttribute('id') || `road_${rIdx}`;
      const roadName = getDirectChildText(roadEl, 'name') || `Itinerario ${rIdx + 1}`;
      const stageEls = Array.from(roadEl.getElementsByTagName('stage'));
      if (stageEls.length > 0) {
        roads.push({
          id: roadId,
          name: roadName,
          stages: await parseStageList(stageEls, rIdx),
        });
      }
    }
  } else {
    const stageEls = Array.from(xmlDoc.getElementsByTagName('stage'));
    if (stageEls.length > 0) {
      roads.push({
        id: 'default',
        name: 'Itinerario principal',
        stages: await parseStageList(stageEls, 0),
      });
    }
  }

  if (roads.length === 0) {
    throw new Error('No se encontraron caminos ni etapas en este archivo XML de Moodle.');
  }

  return {
    title: clampStr(rawTitle, LIMITS.HUNT_TITLE_MAX),
    description: clampStr(introText, LIMITS.HUNT_DESC_MAX),
    sourceFormat,
    roads,
    warnings,
  };
}

function parseGeoJson(jsonText: string): ParsedMoodleHunt {
  const data = JSON.parse(jsonText) as {
    type?: string;
    name?: string;
    features?: Array<{
      type?: string;
      geometry?: { type?: string; coordinates?: unknown };
      properties?: Record<string, unknown>;
    }>;
  };
  if (!Array.isArray(data.features) || data.features.length === 0) {
    throw new Error('No se encontraron elementos GeoJSON en este archivo.');
  }

  const warnings: string[] = [];
  const stages: ParsedMoodleStage[] = data.features.map((feat, idx) => {
    const props = feat.properties ?? {};
    const title = String(props.name ?? props.title ?? `Etapa ${idx + 1}`);
    const rawClue = String(props.clue ?? props.cluetext ?? props.description ?? '');
    const clue = stripHtml(rawClue);
    const geom = feat.geometry;
    let lat = 41.6523;
    let lng = -4.7245;
    let radiusMeters = 45;
    let polygonWkt = '';

    if (geom?.type === 'Point' && Array.isArray(geom.coordinates)) {
      lng = Number(geom.coordinates[0]);
      lat = Number(geom.coordinates[1]);
    } else if (geom?.type === 'Polygon' && Array.isArray(geom.coordinates)) {
      const ring = (geom.coordinates[0] as number[][]) ?? [];
      const pts = ring
        .filter((c) => Array.isArray(c) && c.length >= 2)
        .map((c) => ({ lat: Number(c[1]), lng: Number(c[0]) }));
      const center = computeCentroidAndRadius(pts);
      lat = center.lat;
      lng = center.lng;
      radiusMeters = center.radiusMeters;
      const wkt = polygonToWkt(pts);
      if (wkt.length <= LIMITS.POLYGON_WKT_MAX) polygonWkt = wkt;
    } else {
      warnings.push(`El elemento «${title}» tiene un tipo de geometría no compatible.`);
    }

    const question = stripHtml(String(props.question ?? props.mcqQuestion ?? ''));
    const rawOpts = Array.isArray(props.options)
      ? props.options.map((o) => String(o)).slice(0, LIMITS.MCQ_OPTIONS_MAX)
      : [];
    const correctIdx =
      typeof props.correctIndex === 'number' ? props.correctIndex : rawOpts.length > 0 ? 0 : -1;

    const imageUrls: string[] = [];
    if (typeof props.image === 'string' && /^https?:\/\//i.test(props.image)) {
      imageUrls.push(props.image);
    }
    if (Array.isArray(props.images)) {
      props.images.forEach((u) => {
        if (typeof u === 'string' && /^https?:\/\//i.test(u) && imageUrls.length < LIMITS.STAGE_IMAGES_MAX) {
          imageUrls.push(u);
        }
      });
    }

    return {
      tempId: `geojson_s${idx}_${Date.now()}`,
      order: idx,
      title: clampStr(title, LIMITS.STAGE_TITLE_MAX),
      clue: clampStr(clue || `Explora ${title}.`, LIMITS.STAGE_CLUE_MAX),
      hint: clampStr(String(props.hint ?? ''), LIMITS.STAGE_HINT_MAX),
      lat: Number.isFinite(lat) ? lat : 41.6523,
      lng: Number.isFinite(lng) ? lng : -4.7245,
      radiusMeters: Math.max(15, Math.min(500, Number(props.radiusMeters ?? radiusMeters) || 45)),
      polygonWkt,
      points: Math.max(10, Math.min(1000, Number(props.points ?? 100) || 100)),
      taskType: question && rawOpts.length >= 2 ? 'mcq' : 'checkin',
      photoPrompt: clampStr(String(props.photoPrompt ?? ''), LIMITS.PHOTO_PROMPT_MAX),
      mcqQuestion: clampStr(question, LIMITS.MCQ_QUESTION_MAX),
      mcqOptions: rawOpts,
      mcqCorrectIndex: correctIdx,
      mcqExplanation: clampStr(String(props.explanation ?? ''), LIMITS.MCQ_EXPLANATION_MAX),
      hasEmbeddedMediaWarning: false,
      extractedImages: [],
      imageUrls,
    };
  });

  return {
    title: clampStr(String(data.name ?? 'Caza importada desde GeoJSON'), LIMITS.HUNT_TITLE_MAX),
    description: 'Importada desde archivo de itinerario GeoJSON.',
    sourceFormat: 'geojson',
    roads: [{ id: 'geojson', name: 'Ruta GeoJSON', stages }],
    warnings,
  };
}

/**
 * Unified client-side parser for Moodle .mbz archives (gzipped TAR or ZIP),
 * standalone treasurehunt.xml files, and GeoJSON itineraries.
 * Extracts embedded images from files.xml + files/<hash> when present.
 */
export async function parseMoodleBackupFile(file: File): Promise<ParsedMoodleHunt> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.xml')) {
    const text = await file.text();
    return parseTreasurehuntXml(text, 'xml');
  }

  if (lowerName.endsWith('.geojson') || lowerName.endsWith('.json')) {
    const text = await file.text();
    return parseGeoJson(text);
  }

  if (lowerName.endsWith('.mbz') || lowerName.endsWith('.zip') || lowerName.endsWith('.gz')) {
    const buffer = new Uint8Array(await file.arrayBuffer());
    let archive: ExtractedArchive = {
      xmlFiles: {},
      contentBlobs: new Map<string, Uint8Array>(),
    };

    if (buffer[0] === 0x1f && buffer[1] === 0x8b) {
      const tarBytes = gunzipSync(buffer);
      archive = extractFromTar(tarBytes);
    } else if (buffer[0] === 0x50 && buffer[1] === 0x4b) {
      const unzipped = unzipSync(buffer);
      for (const [entryPath, bytes] of Object.entries(unzipped)) {
        const lower = entryPath.replace(/^\.\//, '').toLowerCase();
        if (
          lower.endsWith('treasurehunt.xml') ||
          lower.endsWith('moodle_backup.xml') ||
          lower === 'files.xml' ||
          lower.endsWith('/files.xml')
        ) {
          archive.xmlFiles[lower] = strFromU8(bytes);
        } else if (lower.startsWith('files/') || lower.includes('/files/')) {
          const hash = lower.split('/').pop() ?? '';
          if (/^[a-f0-9]{40}$/.test(hash) && bytes.length > 0 && bytes.length <= 15 * 1024 * 1024) {
            archive.contentBlobs.set(hash, bytes);
          }
        }
      }
    } else {
      const maybeXml = strFromU8(buffer);
      if (maybeXml.trim().startsWith('<')) {
        return parseTreasurehuntXml(maybeXml, 'xml');
      }
      throw new Error('Formato de archivo no reconocido. Sube una copia .mbz de Moodle, treasurehunt.xml o .geojson.');
    }

    const thKey = Object.keys(archive.xmlFiles).find((k) => k.endsWith('treasurehunt.xml'));
    if (!thKey) {
      throw new Error(
        'Este archivo no contiene ningún treasurehunt.xml. Asegúrate de incluir la actividad Caza del tesoro al exportar desde Moodle.'
      );
    }
    return parseTreasurehuntXml(archive.xmlFiles[thKey], 'mbz', archive);
  }

  throw new Error('Tipo de archivo no compatible. Sube un archivo .mbz, .xml, .geojson o .json.');
}
