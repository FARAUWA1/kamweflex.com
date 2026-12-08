import type { CloudStorageObjectEntry } from '../../services/storageMigrationService';

export type StorageControlSubTab =
  | 'overview'
  | 'firestore'
  | 'browser'
  | 'uploads'
  | 'health'
  | 'cleanup'
  | 'recovery'
  | 'config'
  | 'access'
  | 'reports';

export type StorageRoleLevel = 'super_admin' | 'storage_manager' | 'read_only_admin';

export interface BackendStorageDiagnostics {
  checkedAt: string;
  caller: {
    uid: string;
    email: string;
    role: StorageRoleLevel;
    soleSuperAdminEmail: string;
  };
  config: {
    projectId: string;
    firestoreDatabaseId: string;
    storageBucket: string;
    legacyAppspotBucket: string | null;
    bucketAlignedWithProject: boolean;
  };
  probes: {
    firebaseStorageApi: { endpoint: string; ok: boolean; status: number | null; detail: string };
    gcsJsonApi: { endpoint: string; ok: boolean; status: number | null; detail: string };
    legacyAppspotBucket: { endpoint: string; ok: boolean; status: number | null; detail: string } | null;
  };
  bucketProvisioned: boolean;
  corsConfigured: boolean | null;
  bucketMetadata: {
    name: string;
    location: string | null;
    storageClass: string | null;
    timeCreated: string | null;
    versioningEnabled: boolean | null;
    uniformBucketLevelAccess: boolean | null;
    publicAccessPrevention: string | null;
    corsConfigured: boolean;
    corsRules: unknown[];
    lifecycleRuleCount: number;
    lifecycleRules: unknown[];
  } | null;
  bucketMetadataUnavailableReason: string | null;
  signedUrlCapability: {
    available: boolean;
    reason: string;
  };
}

export interface StorageHealthCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail' | 'unavailable';
  summary: string;
  remediation?: string;
}

export interface StorageFolderStat {
  folder: string;
  label: string;
  fileCount: number;
  bytes: number;
}

export interface LinkedDbRecord {
  collectionName: 'tracks' | 'users' | 'docArticles' | 'mediaRepairRequests' | 'mediaFiles';
  docId: string;
  titleOrName: string;
  fieldPath: string;
  storagePathField?: string;
  currentUrl: string;
  role: 'audio' | 'video' | 'cover' | 'avatar' | 'doc' | 'vault';
  arrayIndex?: number;
}

export interface BrokenMediaReference {
  id: string;
  collectionName: 'tracks' | 'users' | 'docArticles' | 'mediaRepairRequests';
  docId: string;
  label: string;
  fieldPath: string;
  storagePathField?: string;
  brokenRef: string;
  reason: string;
  role: 'audio' | 'video' | 'cover' | 'avatar' | 'doc';
}

export interface DuplicateFileGroup {
  md5Hash: string;
  sizeBytes: number;
  wastedBytes: number;
  files: CloudStorageObjectEntry[];
}

export interface MediaReferenceAndCleanupAnalysis {
  analyzedAt: string;
  linkedDocsByPath: Record<string, LinkedDbRecord[]>;
  orphanedBucketFiles: CloudStorageObjectEntry[];
  duplicateGroups: DuplicateFileGroup[];
  tempOrIncompleteFiles: CloudStorageObjectEntry[];
  brokenDbReferences: BrokenMediaReference[];
  potentialReclaimableBytes: number;
}

export interface ManagedUploadQueueItem {
  id: string;
  file: File;
  targetFolder: string;
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  status: 'queued' | 'uploading' | 'paused' | 'completed' | 'failed' | 'canceled';
  bytesTransferred: number;
  percent: number;
  speedBytesPerSec: number;
  etaSeconds: number | null;
  statusText: string;
  objectPath?: string;
  downloadUrl?: string;
  errorMessage?: string;
  createdAtIso: string;
  completedAtIso?: string;
  abortController?: AbortController;
}

export interface StorageDeletionLogRecord {
  id: string;
  objectPath: string;
  fileName: string;
  bucket: string;
  contentType: string;
  sizeBytes: number;
  md5Hash?: string;
  deletionSource: 'bucket_manager' | 'cleanup_assistant' | 'migration_cleanup' | 'track_delete';
  actorUid: string;
  actorEmail: string;
  linkedDocsSummary?: string;
  versioningActive: boolean;
  deletedAtIso: string;
}

export interface StorageRbacAssignment {
  uid: string;
  email: string;
  displayName: string;
  storageRole: StorageRoleLevel;
  assignedByUid: string;
  updatedAtIso: string;
}

export interface StorageQuotaAlert {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  actionTab?: StorageControlSubTab;
}
