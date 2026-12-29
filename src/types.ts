export type HuntStatus = 'draft' | 'active' | 'closed';
export type HuntSourceType = 'manual' | 'moodle_import' | 'sample';
export type StageTaskType = 'checkin' | 'mcq' | 'photo' | 'mcq_and_photo';
export type TeamStatus = 'playing' | 'finished';
export type CheckInMethod = 'gps' | 'manual';
export type ReviewStatus = 'pending' | 'approved' | 'retry_requested';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface HuntDoc {
  id: string;
  teacherUid: string;
  teacherName: string;
  title: string;
  description: string;
  cityName: string;
  joinCode: string;
  status: HuntStatus;
  centerLat: number;
  centerLng: number;
  allowManualCheckIn: boolean;
  advanceOnPhotoSubmit: boolean;
  totalStages: number;
  sourceType: HuntSourceType;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StageDoc {
  id: string;
  order: number;
  title: string;
  clue: string;
  hint: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  polygonWkt: string;
  points: number;
  taskType: StageTaskType;
  photoPrompt: string;
  mcqQuestion: string;
  mcqOptions: string[];
  mcqCorrectIndex: number;
  mcqExplanation: string;
  clueImageIds?: string[];
  clueImageUrls?: string[];
  updatedAt?: unknown;
}

export interface StageMediaDoc {
  id: string;
  huntId: string;
  stageId: string;
  dataUrl: string;
  caption: string;
  width: number;
  height: number;
  createdAt?: unknown;
}

export interface TeamDoc {
  id: string;
  huntId: string;
  name: string;
  sessionToken: string;
  currentStageIndex: number;
  completedStageIds: string[];
  score: number;
  pendingReviews: number;
  lastKnownDistanceM: number;
  lastLat: number;
  lastLng: number;
  status: TeamStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SubmissionDoc {
  id: string;
  huntId: string;
  teamId: string;
  teamName: string;
  stageId: string;
  stageTitle: string;
  stageOrder: number;
  type: StageTaskType;
  checkInMethod: CheckInMethod;
  distanceMeters: number;
  selectedOptionIndex: number;
  isCorrect: boolean;
  hasPhoto: boolean;
  photoId: string;
  photoCaption: string;
  pointsAwarded: number;
  maxPoints: number;
  reviewStatus: ReviewStatus;
  teacherFeedback: string;
  submittedAt?: unknown;
  reviewedAt?: unknown;
}

export interface SubmissionPhotoDoc {
  id: string;
  huntId: string;
  teamId: string;
  stageId: string;
  dataUrl: string;
  width: number;
  height: number;
  createdAt?: unknown;
}

export interface StudentSession {
  huntId: string;
  huntCode: string;
  teamId: string;
  teamName: string;
  sessionToken: string;
  isGuest?: boolean;
}

export interface DefaultHuntConfig {
  huntId: string;
  huntTitle: string;
  joinCode: string;
  teacherUid: string;
  updatedAt?: unknown;
}

export const APP_ADMIN_EMAIL = 'diegomiguelrevilla@gmail.com';

export interface ParsedMoodleStage {
  tempId: string;
  order: number;
  title: string;
  clue: string;
  hint: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  polygonWkt: string;
  points: number;
  taskType: StageTaskType;
  photoPrompt: string;
  mcqQuestion: string;
  mcqOptions: string[];
  mcqCorrectIndex: number;
  mcqExplanation: string;
  hasEmbeddedMediaWarning: boolean;
  extractedImages?: Array<{
    filename: string;
    dataUrl: string;
    width: number;
    height: number;
  }>;
  imageUrls?: string[];
}

export interface ParsedMoodleRoad {
  id: string;
  name: string;
  stages: ParsedMoodleStage[];
}

export interface ParsedMoodleHunt {
  title: string;
  description: string;
  sourceFormat: 'mbz' | 'xml' | 'geojson';
  roads: ParsedMoodleRoad[];
  warnings: string[];
}

// Validation constants mirrored verbatim from firebase-blueprint.json
export const LIMITS = {
  TEACHER_NAME_MAX: 100,
  HUNT_TITLE_MAX: 120,
  HUNT_DESC_MAX: 1000,
  CITY_NAME_MAX: 80,
  STAGE_TITLE_MAX: 120,
  STAGE_CLUE_MAX: 2000,
  STAGE_HINT_MAX: 600,
  POLYGON_WKT_MAX: 6000,
  PHOTO_PROMPT_MAX: 500,
  MCQ_QUESTION_MAX: 800,
  MCQ_EXPLANATION_MAX: 600,
  MCQ_OPTIONS_MAX: 8,
  TEAM_NAME_MAX: 60,
  PHOTO_CAPTION_MAX: 300,
  FEEDBACK_MAX: 500,
  PHOTO_DATA_URL_MAX: 350000,
  STAGE_IMAGES_MAX: 6,
} as const;
