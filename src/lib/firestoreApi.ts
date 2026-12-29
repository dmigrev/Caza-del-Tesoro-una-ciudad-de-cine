import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  LIMITS,
  type CheckInMethod,
  type DefaultHuntConfig,
  type HuntDoc,
  type HuntStatus,
  type ParsedMoodleRoad,
  type ReviewStatus,
  type StageDoc,
  type StageMediaDoc,
  type SubmissionDoc,
  type SubmissionPhotoDoc,
  type TeamDoc,
} from '../types';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  CINE_STOPS,
  DEFAULT_VALLADOLID_HUNT_TITLE,
  MOVIE_COMMISSION_LETTER,
} from '../data/ciudadDeCine';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomString(length: number, alphabet: string): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function generateJoinCode(): string {
  return randomString(6, CODE_ALPHABET);
}

export function generateId(prefix: string): string {
  return `${prefix}_${randomString(14, 'abcdefghijklmnopqrstuvwxyz0123456789')}`;
}

export function clampText(val: string, max: number): string {
  return val.trim().slice(0, max);
}

// ---------------------------------------------------------------------------
// Global Default Guest Hunt Config (appConfig/defaultHunt)
// ---------------------------------------------------------------------------

export async function fetchDefaultHuntConfig(): Promise<DefaultHuntConfig | null> {
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'defaultHunt'));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (!data?.huntId || !data?.joinCode) return null;
    return {
      huntId: String(data.huntId),
      huntTitle: String(data.huntTitle ?? ''),
      joinCode: String(data.joinCode),
      teacherUid: String(data.teacherUid ?? ''),
      updatedAt: data.updatedAt,
    };
  } catch (err) {
    console.warn('No se pudo leer la caza predeterminada global:', err);
    return null;
  }
}

export async function setGlobalDefaultHunt(hunt: HuntDoc): Promise<DefaultHuntConfig> {
  const user = auth.currentUser;
  if (!user) throw new Error('Inicia sesión como profesor primero.');

  const payload = {
    huntId: hunt.id,
    huntTitle: clampText(hunt.title, LIMITS.HUNT_TITLE_MAX),
    joinCode: hunt.joinCode,
    teacherUid: user.uid,
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  if (hunt.status !== 'active') {
    batch.update(doc(db, 'hunts', hunt.id), {
      status: 'active',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'joinCodes', hunt.joinCode), {
      isActive: true,
      updatedAt: serverTimestamp(),
    });
  }
  batch.set(doc(db, 'appConfig', 'defaultHunt'), payload);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'appConfig/defaultHunt');
  }

  return {
    huntId: payload.huntId,
    huntTitle: payload.huntTitle,
    joinCode: payload.joinCode,
    teacherUid: payload.teacherUid,
  };
}

export async function clearGlobalDefaultHunt(): Promise<void> {
  try {
    await deleteDoc(doc(db, 'appConfig', 'defaultHunt'));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'appConfig/defaultHunt');
  }
}

// ---------------------------------------------------------------------------
// Join Code & Student Session
// ---------------------------------------------------------------------------

export async function lookupJoinCode(rawCode: string): Promise<{ huntId: string; isActive: boolean } | null> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) {
    throw new Error('Introduce un código de caza de 6 caracteres (letras y números).');
  }
  const path = `joinCodes/${code}`;
  try {
    const snap = await getDoc(doc(db, 'joinCodes', code));
    if (!snap.exists()) return null;
    const data = snap.data();
    return { huntId: String(data.huntId), isActive: Boolean(data.isActive) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function joinHuntAsTeam(
  rawCode: string,
  rawTeamName: string
): Promise<{ hunt: HuntDoc; team: TeamDoc; sessionToken: string }> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const teamName = clampText(rawTeamName, LIMITS.TEAM_NAME_MAX);
  if (!teamName) {
    throw new Error('Introduce el nombre de tu equipo o alumno.');
  }

  const lookup = await lookupJoinCode(code);
  if (!lookup) {
    throw new Error(`No se encontró ninguna caza con el código "${code}". Compruébalo con tu profesor.`);
  }
  if (!lookup.isActive) {
    throw new Error('Esta caza del tesoro no está abierta en este momento. Pide a tu profesor que la active.');
  }

  const huntPath = `hunts/${lookup.huntId}`;
  let hunt: HuntDoc;
  try {
    const huntSnap = await getDoc(doc(db, 'hunts', lookup.huntId));
    if (!huntSnap.exists()) {
      throw new Error('No se pudo cargar esta caza del tesoro.');
    }
    hunt = { id: huntSnap.id, ...(huntSnap.data() as Omit<HuntDoc, 'id'>) };
    if (hunt.status !== 'active') {
      throw new Error('Esta caza del tesoro está cerrada actualmente.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('cerrada actualmente')) throw err;
    handleFirestoreError(err, OperationType.GET, huntPath);
  }

  const teamId = generateId('team');
  const sessionToken = randomString(24, 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789');
  const teamPath = `hunts/${hunt.id}/teams/${teamId}`;

  const payload = {
    huntId: hunt.id,
    name: teamName,
    sessionToken,
    currentStageIndex: 0,
    completedStageIds: [] as string[],
    score: 0,
    pendingReviews: 0,
    lastKnownDistanceM: -1,
    lastLat: hunt.centerLat,
    lastLng: hunt.centerLng,
    status: 'playing' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'hunts', hunt.id, 'teams', teamId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, teamPath);
  }

  return {
    hunt,
    team: { id: teamId, ...payload },
    sessionToken,
  };
}

export async function fetchActiveHunt(huntId: string): Promise<HuntDoc | null> {
  const path = `hunts/${huntId}`;
  try {
    const snap = await getDoc(doc(db, 'hunts', huntId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<HuntDoc, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function fetchStages(huntId: string): Promise<StageDoc[]> {
  const path = `hunts/${huntId}/stages`;
  try {
    const q = query(collection(db, 'hunts', huntId, 'stages'), orderBy('order', 'asc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StageDoc, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeTeam(
  huntId: string,
  teamId: string,
  onData: (team: TeamDoc | null) => void
): Unsubscribe {
  const path = `hunts/${huntId}/teams/${teamId}`;
  return onSnapshot(
    doc(db, 'hunts', huntId, 'teams', teamId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...(snap.data() as Omit<TeamDoc, 'id'>) });
    },
    (err) => {
      handleFirestoreError(err, OperationType.GET, path);
    }
  );
}

export function subscribeTeamSubmissions(
  huntId: string,
  teamId: string,
  onData: (subs: SubmissionDoc[]) => void
): Unsubscribe {
  const path = `hunts/${huntId}/submissions`;
  const q = query(
    collection(db, 'hunts', huntId, 'submissions'),
    where('huntId', '==', huntId),
    where('teamId', '==', teamId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<SubmissionDoc, 'id'>) }))
        .sort((a, b) => a.stageOrder - b.stageOrder);
      onData(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function updateTeamLocation(
  huntId: string,
  team: TeamDoc,
  lat: number,
  lng: number,
  distanceMeters: number
): Promise<void> {
  const path = `hunts/${huntId}/teams/${team.id}`;
  try {
    await updateDoc(doc(db, 'hunts', huntId, 'teams', team.id), {
      lastLat: lat,
      lastLng: lng,
      lastKnownDistanceM: Math.max(0, Math.round(distanceMeters)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('No se pudo sincronizar la posición del equipo:', err, path);
  }
}

export async function submitStageTask(params: {
  hunt: HuntDoc;
  team: TeamDoc;
  stage: StageDoc;
  totalStages: number;
  checkInMethod: CheckInMethod;
  distanceMeters: number;
  selectedOptionIndex: number;
  photo?: { dataUrl: string; width: number; height: number } | null;
  photoCaption: string;
}): Promise<{ submissionId: string; isCorrect: boolean; pointsAwarded: number; reviewStatus: ReviewStatus }> {
  const { hunt, team, stage, totalStages, checkInMethod, distanceMeters, selectedOptionIndex, photo, photoCaption } =
    params;

  const hasMcq = stage.taskType === 'mcq' || stage.taskType === 'mcq_and_photo';
  const requiresPhoto = stage.taskType === 'photo' || stage.taskType === 'mcq_and_photo';
  const hasPhoto = Boolean(photo && requiresPhoto);

  const isCorrect = hasMcq ? selectedOptionIndex === stage.mcqCorrectIndex : true;
  let pointsAwarded = 0;
  if (hasMcq && !requiresPhoto) {
    pointsAwarded = isCorrect ? stage.points : 0;
  } else if (!hasMcq && !requiresPhoto) {
    pointsAwarded = stage.points;
  } else if (hasMcq && requiresPhoto) {
    // Half on MCQ immediately, remaining awarded on photo approval
    pointsAwarded = isCorrect ? Math.round(stage.points * 0.5) : 0;
  }

  const reviewStatus: ReviewStatus = hasPhoto ? 'pending' : 'approved';
  const submissionId = generateId('sub');
  const photoId = hasPhoto ? generateId('ph') : '';

  const batch = writeBatch(db);

  if (hasPhoto && photo) {
    batch.set(doc(db, 'hunts', hunt.id, 'photos', photoId), {
      huntId: hunt.id,
      teamId: team.id,
      stageId: stage.id,
      dataUrl: photo.dataUrl,
      width: photo.width,
      height: photo.height,
      createdAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'hunts', hunt.id, 'submissions', submissionId), {
    huntId: hunt.id,
    teamId: team.id,
    teamName: clampText(team.name, LIMITS.TEAM_NAME_MAX),
    stageId: stage.id,
    stageTitle: clampText(stage.title, LIMITS.STAGE_TITLE_MAX),
    stageOrder: stage.order,
    type: stage.taskType,
    checkInMethod,
    distanceMeters: Math.max(0, Math.round(distanceMeters)),
    selectedOptionIndex: hasMcq ? selectedOptionIndex : -1,
    isCorrect,
    hasPhoto,
    photoId,
    photoCaption: clampText(photoCaption, LIMITS.PHOTO_CAPTION_MAX),
    pointsAwarded,
    maxPoints: stage.points,
    reviewStatus,
    teacherFeedback: '',
    submittedAt: serverTimestamp(),
  });

  const alreadyCompleted = team.completedStageIds.includes(stage.id);
  const canAdvance = !hasPhoto || hunt.advanceOnPhotoSubmit;
  const nextCompleted =
    !alreadyCompleted && canAdvance ? [...team.completedStageIds, stage.id].slice(0, 100) : team.completedStageIds;
  const nextStageIdx =
    !alreadyCompleted && canAdvance
      ? Math.min(totalStages, Math.max(team.currentStageIndex, stage.order + 1))
      : team.currentStageIndex;
  const isFinished = nextCompleted.length >= totalStages && totalStages > 0;

  batch.update(doc(db, 'hunts', hunt.id, 'teams', team.id), {
    completedStageIds: nextCompleted,
    currentStageIndex: nextStageIdx,
    score: team.score + (alreadyCompleted ? 0 : pointsAwarded),
    pendingReviews: team.pendingReviews + (hasPhoto ? 1 : 0),
    lastKnownDistanceM: Math.max(0, Math.round(distanceMeters)),
    status: isFinished ? 'finished' : 'playing',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `hunts/${hunt.id}/submissions/${submissionId}`);
  }

  return { submissionId, isCorrect, pointsAwarded, reviewStatus };
}

// ---------------------------------------------------------------------------
// Teacher Auth-Protected Operations
// ---------------------------------------------------------------------------

export function subscribeTeacherHunts(
  teacherUid: string,
  onData: (hunts: HuntDoc[]) => void
): Unsubscribe {
  const path = 'hunts';
  const q = query(
    collection(db, 'hunts'),
    where('teacherUid', '==', teacherUid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<HuntDoc, 'id'>) }));
      items.sort((a, b) => {
        const ta = (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        const tb = (b.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeHuntStages(huntId: string, onData: (stages: StageDoc[]) => void): Unsubscribe {
  const path = `hunts/${huntId}/stages`;
  const q = query(collection(db, 'hunts', huntId, 'stages'), orderBy('order', 'asc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StageDoc, 'id'>) })));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeHuntTeams(huntId: string, onData: (teams: TeamDoc[]) => void): Unsubscribe {
  const path = `hunts/${huntId}/teams`;
  const q = query(collection(db, 'hunts', huntId, 'teams'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TeamDoc, 'id'>) }));
      items.sort((a, b) => b.score - a.score || b.completedStageIds.length - a.completedStageIds.length);
      onData(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export function subscribeHuntSubmissions(
  huntId: string,
  onData: (subs: SubmissionDoc[]) => void
): Unsubscribe {
  const path = `hunts/${huntId}/submissions`;
  const q = query(collection(db, 'hunts', huntId, 'submissions'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubmissionDoc, 'id'>) }));
      items.sort((a, b) => {
        const ta = (a.submittedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        const tb = (b.submittedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function createHunt(input: {
  title: string;
  description: string;
  cityName: string;
  centerLat: number;
  centerLng: number;
  allowManualCheckIn?: boolean;
  advanceOnPhotoSubmit?: boolean;
  sourceType?: 'manual' | 'moodle_import' | 'sample';
  initialStatus?: HuntStatus;
}): Promise<HuntDoc> {
  const user = auth.currentUser;
  if (!user) throw new Error('Inicia sesión como profesor primero.');

  const huntId = generateId('hunt');
  const joinCode = generateJoinCode();
  const status: HuntStatus = input.initialStatus ?? 'draft';

  const huntData = {
    teacherUid: user.uid,
    teacherName: clampText(user.displayName || user.email || 'Profesor', LIMITS.TEACHER_NAME_MAX),
    title: clampText(input.title, LIMITS.HUNT_TITLE_MAX),
    description: clampText(input.description, LIMITS.HUNT_DESC_MAX),
    cityName: clampText(input.cityName, LIMITS.CITY_NAME_MAX),
    joinCode,
    status,
    centerLat: input.centerLat,
    centerLng: input.centerLng,
    allowManualCheckIn: input.allowManualCheckIn ?? true,
    advanceOnPhotoSubmit: input.advanceOnPhotoSubmit ?? true,
    totalStages: 0,
    sourceType: input.sourceType ?? 'manual',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'hunts', huntId), huntData);
  batch.set(doc(db, 'joinCodes', joinCode), {
    code: joinCode,
    huntId,
    teacherUid: user.uid,
    isActive: status === 'active',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `hunts/${huntId}`);
  }

  return { id: huntId, ...huntData };
}

export async function createHuntWithStages(input: {
  title: string;
  description: string;
  cityName: string;
  centerLat: number;
  centerLng: number;
  allowManualCheckIn?: boolean;
  advanceOnPhotoSubmit?: boolean;
  initialStatus?: HuntStatus;
  stages: Array<{
    title: string;
    clue: string;
    hint: string;
    lat: number;
    lng: number;
    radiusMeters: number;
    points: number;
    taskType: StageDoc['taskType'];
    photoPrompt: string;
    mcqQuestion: string;
    mcqOptions: string[];
    mcqCorrectIndex: number;
    mcqExplanation: string;
  }>;
}): Promise<HuntDoc> {
  const user = auth.currentUser;
  if (!user) throw new Error('Inicia sesión como profesor primero.');
  if (input.stages.length === 0) {
    throw new Error('La caza generada debe contener al menos una etapa.');
  }

  const boundedStages = input.stages.slice(0, 60);
  const huntId = generateId('hunt');
  const joinCode = generateJoinCode();
  const status: HuntStatus = input.initialStatus ?? 'draft';

  const huntData = {
    teacherUid: user.uid,
    teacherName: clampText(user.displayName || user.email || 'Profesor', LIMITS.TEACHER_NAME_MAX),
    title: clampText(input.title, LIMITS.HUNT_TITLE_MAX),
    description: clampText(input.description, LIMITS.HUNT_DESC_MAX),
    cityName: clampText(input.cityName, LIMITS.CITY_NAME_MAX),
    joinCode,
    status,
    centerLat: input.centerLat,
    centerLng: input.centerLng,
    allowManualCheckIn: input.allowManualCheckIn ?? true,
    advanceOnPhotoSubmit: input.advanceOnPhotoSubmit ?? true,
    totalStages: boundedStages.length,
    sourceType: 'manual' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'hunts', huntId), huntData);
  batch.set(doc(db, 'joinCodes', joinCode), {
    code: joinCode,
    huntId,
    teacherUid: user.uid,
    isActive: status === 'active',
    updatedAt: serverTimestamp(),
  });

  boundedStages.forEach((st, idx) => {
    const stageId = generateId('stg');
    batch.set(doc(db, 'hunts', huntId, 'stages', stageId), {
      order: idx,
      title: clampText(st.title || `Etapa ${idx + 1}`, LIMITS.STAGE_TITLE_MAX),
      clue: clampText(st.clue, LIMITS.STAGE_CLUE_MAX),
      hint: clampText(st.hint, LIMITS.STAGE_HINT_MAX),
      lat: st.lat,
      lng: st.lng,
      radiusMeters: Math.max(10, Math.min(1000, Math.round(st.radiusMeters))),
      polygonWkt: '',
      points: Math.max(0, Math.min(1000, Math.round(st.points))),
      taskType: st.taskType,
      photoPrompt: clampText(st.photoPrompt, LIMITS.PHOTO_PROMPT_MAX),
      mcqQuestion: clampText(st.mcqQuestion, LIMITS.MCQ_QUESTION_MAX),
      mcqOptions: st.mcqOptions.map((o) => clampText(o, 180)).slice(0, LIMITS.MCQ_OPTIONS_MAX),
      mcqCorrectIndex: st.mcqCorrectIndex,
      mcqExplanation: clampText(st.mcqExplanation, LIMITS.MCQ_EXPLANATION_MAX),
      clueImageIds: [] as string[],
      clueImageUrls: [] as string[],
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `hunts/${huntId}`);
  }

  return { id: huntId, ...huntData };
}

export async function updateHuntSettings(
  huntId: string,
  joinCode: string,
  updates: Partial<
    Pick<
      HuntDoc,
      'title' | 'description' | 'cityName' | 'status' | 'centerLat' | 'centerLng' | 'allowManualCheckIn' | 'advanceOnPhotoSubmit' | 'totalStages'
    >
  >
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'hunts', huntId), {
    ...updates,
    updatedAt: serverTimestamp(),
  });
  if (updates.status !== undefined) {
    batch.update(doc(db, 'joinCodes', joinCode), {
      isActive: updates.status === 'active',
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `hunts/${huntId}`);
  }
}

export async function deleteHuntAndCode(huntId: string, joinCode: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'hunts', huntId));
  batch.delete(doc(db, 'joinCodes', joinCode));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `hunts/${huntId}`);
  }
}

export async function saveStage(
  huntId: string,
  stage: Omit<StageDoc, 'updatedAt'>,
  newTotalStages?: number
): Promise<void> {
  const safeUrls = (stage.clueImageUrls ?? [])
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//i.test(u))
    .slice(0, LIMITS.STAGE_IMAGES_MAX);
  const safeIds = (stage.clueImageIds ?? [])
    .map((id) => id.trim())
    .filter(Boolean)
    .slice(0, LIMITS.STAGE_IMAGES_MAX);

  const sanitized = {
    order: Math.max(0, Math.min(100, Math.round(stage.order))),
    title: clampText(stage.title || 'Etapa sin título', LIMITS.STAGE_TITLE_MAX),
    clue: clampText(stage.clue, LIMITS.STAGE_CLUE_MAX),
    hint: clampText(stage.hint, LIMITS.STAGE_HINT_MAX),
    lat: stage.lat,
    lng: stage.lng,
    radiusMeters: Math.max(10, Math.min(1000, Math.round(stage.radiusMeters))),
    polygonWkt: clampText(stage.polygonWkt, LIMITS.POLYGON_WKT_MAX),
    points: Math.max(0, Math.min(1000, Math.round(stage.points))),
    taskType: stage.taskType,
    photoPrompt: clampText(stage.photoPrompt, LIMITS.PHOTO_PROMPT_MAX),
    mcqQuestion: clampText(stage.mcqQuestion, LIMITS.MCQ_QUESTION_MAX),
    mcqOptions: stage.mcqOptions.map((o) => clampText(o, 180)).slice(0, LIMITS.MCQ_OPTIONS_MAX),
    mcqCorrectIndex: stage.mcqCorrectIndex,
    mcqExplanation: clampText(stage.mcqExplanation, LIMITS.MCQ_EXPLANATION_MAX),
    clueImageIds: safeIds,
    clueImageUrls: safeUrls,
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'hunts', huntId, 'stages', stage.id), sanitized);
  if (typeof newTotalStages === 'number') {
    batch.update(doc(db, 'hunts', huntId), {
      totalStages: newTotalStages,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `hunts/${huntId}/stages/${stage.id}`);
  }
}

export async function removeStage(huntId: string, stageId: string, remainingStages: StageDoc[]): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'hunts', huntId, 'stages', stageId));
  remainingStages.forEach((s, idx) => {
    if (s.order !== idx) {
      batch.update(doc(db, 'hunts', huntId, 'stages', s.id), {
        order: idx,
        updatedAt: serverTimestamp(),
      });
    }
  });
  batch.update(doc(db, 'hunts', huntId), {
    totalStages: remainingStages.length,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `hunts/${huntId}/stages/${stageId}`);
  }
}

export async function reorderStages(huntId: string, orderedStages: StageDoc[]): Promise<void> {
  const batch = writeBatch(db);
  orderedStages.forEach((s, idx) => {
    batch.update(doc(db, 'hunts', huntId, 'stages', s.id), {
      order: idx,
      updatedAt: serverTimestamp(),
    });
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `hunts/${huntId}/stages`);
  }
}

export async function importMoodleRoadAsHunt(params: {
  title: string;
  description: string;
  cityName: string;
  road: ParsedMoodleRoad;
}): Promise<HuntDoc> {
  const { title, description, cityName, road } = params;
  const user = auth.currentUser;
  if (!user) throw new Error('Inicia sesión primero.');
  if (road.stages.length === 0) throw new Error('El itinerario seleccionado no contiene etapas.');

  const centerLat = road.stages.reduce((acc, s) => acc + s.lat, 0) / road.stages.length;
  const centerLng = road.stages.reduce((acc, s) => acc + s.lng, 0) / road.stages.length;

  const huntId = generateId('hunt');
  const joinCode = generateJoinCode();

  const huntData = {
    teacherUid: user.uid,
    teacherName: clampText(user.displayName || user.email || 'Profesor', LIMITS.TEACHER_NAME_MAX),
    title: clampText(title, LIMITS.HUNT_TITLE_MAX),
    description: clampText(description, LIMITS.HUNT_DESC_MAX),
    cityName: clampText(cityName || 'Valladolid', LIMITS.CITY_NAME_MAX),
    joinCode,
    status: 'draft' as HuntStatus,
    centerLat,
    centerLng,
    allowManualCheckIn: true,
    advanceOnPhotoSubmit: true,
    totalStages: road.stages.length,
    sourceType: 'moodle_import' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'hunts', huntId), huntData);
  batch.set(doc(db, 'joinCodes', joinCode), {
    code: joinCode,
    huntId,
    teacherUid: user.uid,
    isActive: false,
    updatedAt: serverTimestamp(),
  });

  const stageIds: string[] = [];
  road.stages.slice(0, 60).forEach((st, idx) => {
    const stageId = generateId('stg');
    stageIds.push(stageId);
    const safeUrls = (st.imageUrls ?? [])
      .filter((u) => /^https?:\/\//i.test(u))
      .slice(0, LIMITS.STAGE_IMAGES_MAX);
    batch.set(doc(db, 'hunts', huntId, 'stages', stageId), {
      order: idx,
      title: clampText(st.title, LIMITS.STAGE_TITLE_MAX),
      clue: clampText(st.clue, LIMITS.STAGE_CLUE_MAX),
      hint: clampText(st.hint, LIMITS.STAGE_HINT_MAX),
      lat: st.lat,
      lng: st.lng,
      radiusMeters: st.radiusMeters,
      polygonWkt: st.polygonWkt,
      points: st.points,
      taskType: st.taskType,
      photoPrompt: clampText(st.photoPrompt, LIMITS.PHOTO_PROMPT_MAX),
      mcqQuestion: clampText(st.mcqQuestion, LIMITS.MCQ_QUESTION_MAX),
      mcqOptions: st.mcqOptions.slice(0, LIMITS.MCQ_OPTIONS_MAX),
      mcqCorrectIndex: st.mcqCorrectIndex,
      mcqExplanation: clampText(st.mcqExplanation, LIMITS.MCQ_EXPLANATION_MAX),
      clueImageIds: [] as string[],
      clueImageUrls: safeUrls,
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `hunts/${huntId}`);
  }

  // Upload extracted Moodle images after hunt/stages exist so individual batches never exceed Firestore payload limits
  const importedStages = road.stages.slice(0, 60);
  for (let i = 0; i < importedStages.length; i++) {
    const st = importedStages[i];
    const stageId = stageIds[i];
    const imgs = (st.extractedImages ?? []).slice(0, LIMITS.STAGE_IMAGES_MAX);
    if (imgs.length === 0) continue;

    const uploadedIds: string[] = [];
    for (const img of imgs) {
      try {
        const mediaId = await uploadStageMedia({
          huntId,
          stageId,
          dataUrl: img.dataUrl,
          width: img.width,
          height: img.height,
          caption: img.filename,
        });
        uploadedIds.push(mediaId);
      } catch (err) {
        console.warn('No se pudo subir una imagen de etapa importada:', err);
      }
    }

    if (uploadedIds.length > 0) {
      try {
        await updateDoc(doc(db, 'hunts', huntId, 'stages', stageId), {
          clueImageIds: uploadedIds,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('No se pudo vincular las imágenes a la etapa:', err);
      }
    }
  }

  return { id: huntId, ...huntData };
}

export async function loadSampleCityHunt(): Promise<HuntDoc> {
  const user = auth.currentUser;
  if (!user) throw new Error('Inicia sesión primero.');

  const sampleStages = [
    {
      title: '1. Fuente de la Plaça de Catalunya',
      clue: 'Empieza donde el casco antiguo se encuentra con las avenidas modernas. Sitúate junto a las fuentes circulares gemelas en el borde norte de la gran plaza.',
      hint: 'Mira hacia el lado que da a Passeig de Gràcia.',
      lat: 41.387015,
      lng: 2.170047,
      radiusMeters: 45,
      polygonWkt: '',
      points: 100,
      taskType: 'mcq' as const,
      photoPrompt: '',
      mcqQuestion: '¿Qué gran avenida nace en la esquina norte de esta plaza y sube hacia el Eixample?',
      mcqOptions: ['Passeig de Gràcia', 'La Rambla', 'Via Laietana', 'Avinguda del Paral·lel'],
      mcqCorrectIndex: 0,
      mcqExplanation: 'Passeig de Gràcia sube hacia el norte desde Plaça de Catalunya y reúne algunos de los edificios modernistas más emblemáticos.',
    },
    {
      title: '2. Patio del Claustro de la Catedral',
      clue: 'Sigue la estrecha calle empedrada hacia el Barrio Gótico hasta llegar a la imponente fachada neogótica y su animada escalinata.',
      hint: 'Fíjate en los pináculos tallados justo encima de la portada principal.',
      lat: 41.383945,
      lng: 2.176214,
      radiusMeters: 40,
      polygonWkt: '',
      points: 150,
      taskType: 'photo' as const,
      photoPrompt: 'Haz una foto clara con el equipo encuadrando un arco arquitectónico o detalle escultórico del exterior de la Catedral.',
      mcqQuestion: '',
      mcqOptions: [] as string[],
      mcqCorrectIndex: -1,
      mcqExplanation: '',
    },
    {
      title: '3. Arco del Pont del Bisbe',
      clue: 'Pasa por debajo del icónico puente de piedra tallada que cruza el Carrer del Bisbe entre dos edificios históricos.',
      hint: 'Mira directamente hacia arriba en el centro del arco del puente.',
      lat: 41.383333,
      lng: 2.176667,
      radiusMeters: 35,
      polygonWkt: '',
      points: 150,
      taskType: 'mcq_and_photo' as const,
      photoPrompt: 'Fotografía la parte inferior del puente de piedra de estilo gótico desde el nivel de la calle.',
      mcqQuestion: '¿En qué década se construyó realmente el Pont del Bisbe?',
      mcqOptions: ['Años 1420', 'Años 1750', 'Años 1920', 'Años 1970'],
      mcqCorrectIndex: 2,
      mcqExplanation: 'Diseñado por Joan Rubió i Bellver en 1928, evoca la arquitectura medieval para la Exposición Internacional de 1929.',
    },
    {
      title: '4. Soportales de la Plaça Reial',
      clue: 'Termina bajo las palmeras y las galerías porticadas de la animada plaza rectangular situada justo al este de La Rambla.',
      hint: 'Busca las ornamentadas farolas de hierro con cascos alados.',
      lat: 41.380085,
      lng: 2.175215,
      radiusMeters: 50,
      polygonWkt: '',
      points: 100,
      taskType: 'checkin' as const,
      photoPrompt: '',
      mcqQuestion: '',
      mcqOptions: [] as string[],
      mcqCorrectIndex: -1,
      mcqExplanation: '',
    },
  ];

  const huntId = generateId('hunt');
  const joinCode = generateJoinCode();

  const huntData = {
    teacherUid: user.uid,
    teacherName: clampText(user.displayName || user.email || 'Profesor', LIMITS.TEACHER_NAME_MAX),
    title: 'Ruta arquitectónica por el Barrio Gótico',
    description: 'Itinerario de ejemplo con 4 paradas para probar geocercas GPS, preguntas de opción múltiple y retos fotográficos.',
    cityName: 'Barcelona',
    joinCode,
    status: 'active' as HuntStatus,
    centerLat: 41.3836,
    centerLng: 2.1745,
    allowManualCheckIn: true,
    advanceOnPhotoSubmit: true,
    totalStages: sampleStages.length,
    sourceType: 'sample' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'hunts', huntId), huntData);
  batch.set(doc(db, 'joinCodes', joinCode), {
    code: joinCode,
    huntId,
    teacherUid: user.uid,
    isActive: true,
    updatedAt: serverTimestamp(),
  });
  sampleStages.forEach((st, idx) => {
    const stageId = generateId('stg');
    batch.set(doc(db, 'hunts', huntId, 'stages', stageId), {
      order: idx,
      ...st,
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `hunts/${huntId}`);
  }

  return { id: huntId, ...huntData };
}

export async function restoreDefaultValladolidHunt(
  existingHunt?: HuntDoc | null
): Promise<{ hunt: HuntDoc; restored: boolean }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Inicia sesión como profesor primero.');

  const centerLat = Number(
    (CINE_STOPS.reduce((sum, s) => sum + s.lat, 0) / CINE_STOPS.length).toFixed(6)
  );
  const centerLng = Number(
    (CINE_STOPS.reduce((sum, s) => sum + s.lng, 0) / CINE_STOPS.length).toFixed(6)
  );

  const description = clampText(MOVIE_COMMISSION_LETTER.paragraphs[0], LIMITS.HUNT_DESC_MAX);

  const canonicalStages = CINE_STOPS.map((stop, idx) => ({
    id: stop.id,
    data: {
      order: idx,
      title: clampText(`${idx + 1}. ${stop.title}`, LIMITS.STAGE_TITLE_MAX),
      clue: clampText(stop.clue, LIMITS.STAGE_CLUE_MAX),
      hint: clampText(stop.hint, LIMITS.STAGE_HINT_MAX),
      lat: stop.lat,
      lng: stop.lng,
      radiusMeters: Math.max(10, Math.min(1000, Math.round(stop.radiusMeters))),
      polygonWkt: '',
      points: Math.max(0, Math.min(1000, Math.round(stop.points))),
      taskType: stop.taskType,
      photoPrompt: clampText(stop.photoPrompt, LIMITS.PHOTO_PROMPT_MAX),
      mcqQuestion: clampText(stop.mcqQuestion ?? '', LIMITS.MCQ_QUESTION_MAX),
      mcqOptions: (stop.mcqOptions ?? []).map((o) => clampText(o, 180)).slice(0, LIMITS.MCQ_OPTIONS_MAX),
      mcqCorrectIndex: stop.mcqCorrectIndex ?? -1,
      mcqExplanation: clampText(stop.mcqExplanation ?? '', LIMITS.MCQ_EXPLANATION_MAX),
      clueImageIds: [] as string[],
      clueImageUrls: [] as string[],
      updatedAt: serverTimestamp(),
    },
  }));

  if (existingHunt) {
    // Load existing stage IDs so we remove any extra/renamed stages cleanly.
    const existingStagesSnap = await getDocs(
      query(collection(db, 'hunts', existingHunt.id, 'stages'), limit(100))
    );
    const canonicalIds = new Set(canonicalStages.map((s) => s.id));
    const batch = writeBatch(db);

    existingStagesSnap.docs.forEach((docSnap) => {
      if (!canonicalIds.has(docSnap.id)) {
        batch.delete(doc(db, 'hunts', existingHunt.id, 'stages', docSnap.id));
      }
    });

    batch.update(doc(db, 'hunts', existingHunt.id), {
      title: DEFAULT_VALLADOLID_HUNT_TITLE,
      description,
      cityName: 'Valladolid',
      status: 'active' as HuntStatus,
      centerLat,
      centerLng,
      allowManualCheckIn: true,
      advanceOnPhotoSubmit: true,
      totalStages: canonicalStages.length,
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'joinCodes', existingHunt.joinCode), {
      isActive: true,
      updatedAt: serverTimestamp(),
    });

    canonicalStages.forEach((st) => {
      batch.set(doc(db, 'hunts', existingHunt.id, 'stages', st.id), st.data);
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `hunts/${existingHunt.id}`);
    }

    return {
      hunt: {
        ...existingHunt,
        title: DEFAULT_VALLADOLID_HUNT_TITLE,
        description,
        cityName: 'Valladolid',
        status: 'active',
        centerLat,
        centerLng,
        allowManualCheckIn: true,
        advanceOnPhotoSubmit: true,
        totalStages: canonicalStages.length,
      },
      restored: true,
    };
  }

  const huntId = generateId('hunt');
  const joinCode = generateJoinCode();

  const huntData = {
    teacherUid: user.uid,
    teacherName: clampText(user.displayName || user.email || 'Profesor', LIMITS.TEACHER_NAME_MAX),
    title: DEFAULT_VALLADOLID_HUNT_TITLE,
    description,
    cityName: 'Valladolid',
    joinCode,
    status: 'active' as HuntStatus,
    centerLat,
    centerLng,
    allowManualCheckIn: true,
    advanceOnPhotoSubmit: true,
    totalStages: canonicalStages.length,
    sourceType: 'sample' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'hunts', huntId), huntData);
  batch.set(doc(db, 'joinCodes', joinCode), {
    code: joinCode,
    huntId,
    teacherUid: user.uid,
    isActive: true,
    updatedAt: serverTimestamp(),
  });
  canonicalStages.forEach((st) => {
    batch.set(doc(db, 'hunts', huntId, 'stages', st.id), st.data);
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `hunts/${huntId}`);
  }

  return { hunt: { id: huntId, ...huntData }, restored: false };
}

export async function fetchPhotoById(huntId: string, photoId: string): Promise<SubmissionPhotoDoc | null> {
  if (!photoId) return null;
  const path = `hunts/${huntId}/photos/${photoId}`;
  try {
    const snap = await getDoc(doc(db, 'hunts', huntId, 'photos', photoId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<SubmissionPhotoDoc, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function uploadStageMedia(params: {
  huntId: string;
  stageId: string;
  dataUrl: string;
  width: number;
  height: number;
  caption?: string;
}): Promise<string> {
  const mediaId = generateId('med');
  const path = `hunts/${params.huntId}/stageMedia/${mediaId}`;
  try {
    await setDoc(doc(db, 'hunts', params.huntId, 'stageMedia', mediaId), {
      huntId: params.huntId,
      stageId: params.stageId,
      dataUrl: params.dataUrl,
      caption: clampText(params.caption ?? '', 200),
      width: Math.max(1, Math.min(2000, Math.round(params.width))),
      height: Math.max(1, Math.min(2000, Math.round(params.height))),
      createdAt: serverTimestamp(),
    });
    return mediaId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchStageMediaById(
  huntId: string,
  mediaId: string
): Promise<StageMediaDoc | null> {
  if (!mediaId) return null;
  const path = `hunts/${huntId}/stageMedia/${mediaId}`;
  try {
    const snap = await getDoc(doc(db, 'hunts', huntId, 'stageMedia', mediaId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<StageMediaDoc, 'id'>) };
  } catch (err) {
    console.warn('No se pudo cargar la imagen de la etapa:', path, err);
    return null;
  }
}

export async function deleteStageMedia(huntId: string, mediaId: string): Promise<void> {
  if (!mediaId) return;
  try {
    await deleteDoc(doc(db, 'hunts', huntId, 'stageMedia', mediaId));
  } catch (err) {
    console.warn('No se pudo eliminar el archivo de imagen de la etapa:', err);
  }
}

export async function reviewSubmission(params: {
  huntId: string;
  submission: SubmissionDoc;
  team: TeamDoc | undefined;
  decision: ReviewStatus;
  pointsAwarded: number;
  teacherFeedback: string;
}): Promise<void> {
  const { huntId, submission, team, decision, pointsAwarded, teacherFeedback } = params;
  const clampedPoints = Math.max(0, Math.min(submission.maxPoints || 1000, Math.round(pointsAwarded)));
  const pointDelta = clampedPoints - submission.pointsAwarded;
  const wasPending = submission.reviewStatus === 'pending';
  const isNowPending = decision === 'pending';

  const batch = writeBatch(db);
  batch.update(doc(db, 'hunts', huntId, 'submissions', submission.id), {
    reviewStatus: decision,
    pointsAwarded: clampedPoints,
    teacherFeedback: clampText(teacherFeedback, LIMITS.FEEDBACK_MAX),
    reviewedAt: serverTimestamp(),
  });

  if (team) {
    const nextPending = Math.max(
      0,
      team.pendingReviews + (isNowPending ? (wasPending ? 0 : 1) : wasPending ? -1 : 0)
    );
    const nextCompleted =
      decision === 'approved' && !team.completedStageIds.includes(submission.stageId)
        ? [...team.completedStageIds, submission.stageId].slice(0, 100)
        : team.completedStageIds;

    batch.update(doc(db, 'hunts', huntId, 'teams', team.id), {
      score: Math.max(0, team.score + pointDelta),
      pendingReviews: nextPending,
      completedStageIds: nextCompleted,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `hunts/${huntId}/submissions/${submission.id}`);
  }
}

export function exportHuntCsv(
  hunt: HuntDoc,
  stages: StageDoc[],
  teams: TeamDoc[],
  submissions: SubmissionDoc[]
): void {
  const escape = (val: unknown) => {
    const s = String(val ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  const statusLabels: Record<string, string> = {
    playing: 'En curso',
    finished: 'Finalizado',
  };
  const reviewLabels: Record<string, string> = {
    approved: 'Aprobada',
    pending: 'Pendiente',
    retry_requested: 'Repetir',
  };

  const headers = [
    'Equipo',
    'Estado',
    'Etapas completadas',
    'Total de etapas',
    'Puntuación total',
    'Fotos pendientes',
    ...stages.map((s) => `Etapa ${s.order + 1}: ${s.title}`),
  ];

  const rows = teams.map((team) => {
    const stageCols = stages.map((st) => {
      const match = submissions.find((sub) => sub.teamId === team.id && sub.stageId === st.id);
      if (!match) return 'No enviada';
      return `${match.pointsAwarded}/${match.maxPoints} (${reviewLabels[match.reviewStatus] ?? match.reviewStatus})`;
    });
    return [
      team.name,
      statusLabels[team.status] ?? team.status,
      team.completedStageIds.length,
      stages.length,
      team.score,
      team.pendingReviews,
      ...stageCols,
    ];
  });

  const csv = '\uFEFF' + [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${hunt.title.toLowerCase().replace(/[^a-z0-9áéíóúüñ]+/gi, '-')}-calificaciones-moodle.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
