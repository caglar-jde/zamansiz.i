import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import {firebaseAuth as auth} from '../firebase';
import {
  ZAMANSIZ_ARCHIVE_JSON_SUFFIX,
  ZAMANSIZ_DRIVE_ARCHIVE_FOLDER,
  ZAMANSIZ_DRIVE_ROOT_FOLDER,
  buildDriveArchiveAppProperties,
  escapeDriveQueryValue,
  parseDriveArchiveAppProperties,
  parseDriveArchiveRecord,
  type DriveArchiveRecordPayload,
} from '../utils/googleDriveUtils';
import {
  sanitizeSnapshotForCloud,
  slugifyArchiveFilename,
  type ArchivedTopicEntry,
  type ArchivedVideoSnapshot,
} from '../utils/videoArchiveDb';
import {parseApiJsonResponse} from '../utils/safeFetchJson';

export const GOOGLE_DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
] as const;

function createGoogleDriveProvider(options?: {
  loginHint?: string | null;
  forceConsent?: boolean;
}): GoogleAuthProvider {
  const driveProvider = new GoogleAuthProvider();
  for (const scope of GOOGLE_DRIVE_SCOPES) {
    driveProvider.addScope(scope);
  }
  const customParams: Record<string, string> = {};
  if (options?.loginHint) {
    customParams.login_hint = options.loginHint;
  }
  if (options?.forceConsent) {
    customParams.prompt = 'consent';
  } else if (!options?.loginHint) {
    customParams.prompt = 'select_account';
  }
  if (Object.keys(customParams).length > 0) {
    driveProvider.setCustomParameters(customParams);
  }
  return driveProvider;
}

let isSigningIn = false;
// Store access token strictly in memory (never in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

type DriveAuthListener = (state: {
  user: User | null;
  accessToken: string | null;
}) => void;

const authListeners = new Set<DriveAuthListener>();

function notifyDriveAuthListeners(userOverride?: User | null): void {
  const snapshot = {
    user: userOverride !== undefined ? userOverride : auth.currentUser,
    accessToken: cachedAccessToken,
  };
  for (const listener of authListeners) {
    try {
      listener(snapshot);
    } catch {
      // ignore listener errors
    }
  }
}

export const subscribeGoogleDriveAuthChange = (
  listener: DriveAuthListener,
): (() => void) => {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
};

export const getCurrentGoogleDriveUser = (): User | null => auth.currentUser;

export const initGoogleDriveAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void,
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });
};

export const googleDriveSignIn = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const rememberedEmail = auth.currentUser?.email ?? null;
    // Skip forced consent screen when user already granted Drive access;
    // pass login_hint so Google immediately picks the remembered account.
    let result = await signInWithPopup(
      auth,
      createGoogleDriveProvider({
        loginHint: rememberedEmail,
        forceConsent: false,
      }),
    );
    let credential = GoogleAuthProvider.credentialFromResult(result);

    // Fallback once with explicit consent only if Google omitted the Drive token
    if (!credential?.accessToken) {
      result = await signInWithPopup(
        auth,
        createGoogleDriveProvider({
          loginHint: result.user.email ?? rememberedEmail,
          forceConsent: true,
        }),
      );
      credential = GoogleAuthProvider.credentialFromResult(result);
    }

    if (!credential?.accessToken) {
      throw new Error(
        'Google Drive erişim izni alınamadı. Lütfen izin ekranında Drive erişimini onaylayın.',
      );
    }
    cachedAccessToken = credential.accessToken;
    notifyDriveAuthListeners(result.user);
    return {user: result.user, accessToken: cachedAccessToken};
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as {code?: unknown}).code ?? '')
        : '';
    if (code === 'auth/popup-closed-by-user') {
      throw new Error('Google giriş penceresi tamamlanmadan kapatıldı.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'Tarayıcı açılır pencereyi engelledi. Lütfen bu site için açılır pencerelere (pop-up) izin verip tekrar deneyin.',
      );
    }
    if (code === 'auth/unauthorized-domain') {
      const host =
        typeof window !== 'undefined' ? window.location.hostname : '';
      throw new Error(
        `Bu adres (${host}) Google girişi için henüz yetkili değil. Sayfayı yenileyip tekrar deneyin veya Firebase Console > Authentication > Authorized domains listesine ekleyin.`,
      );
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
};

export const getGoogleDriveAccessToken = (): string | null => cachedAccessToken;

export const clearGoogleDriveAccessToken = (): void => {
  cachedAccessToken = null;
  notifyDriveAuthListeners();
};

export const logoutGoogleDrive = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
  notifyDriveAuthListeners(null);
};

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  appProperties?: Record<string, string>;
}

export class DriveUnauthorizedError extends Error {
  constructor(message = 'Google Drive oturumunun süresi dolmuş.') {
    super(message);
    this.name = 'DriveUnauthorizedError';
  }
}

async function driveFetch(
  url: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const resp = await fetch(url, {...init, headers});
  if (resp.status === 401) {
    cachedAccessToken = null;
    notifyDriveAuthListeners();
    throw new DriveUnauthorizedError(
      'Google Drive oturumunun süresi dolmuş. Lütfen yeniden Google ile giriş yapın.',
    );
  }
  return resp;
}

export async function findDriveFolder(
  accessToken: string,
  folderName: string,
  parentId?: string,
): Promise<string | null> {
  const escapedName = escapeDriveQueryValue(folderName);
  const parentClause = parentId
    ? ` and '${escapeDriveQueryValue(parentId)}' in parents`
    : " and 'root' in parents";
  const q = `name = '${escapedName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false${parentClause}`;

  const searchUrl = new URL('https://www.googleapis.com/drive/v3/files');
  searchUrl.searchParams.set('q', q);
  searchUrl.searchParams.set('fields', 'files(id,name)');
  searchUrl.searchParams.set('pageSize', '1');

  const searchResp = await driveFetch(searchUrl.toString(), accessToken);
  const searchData = await parseApiJsonResponse<{
    files?: Array<{id: string; name: string}>;
    error?: {message?: string};
  }>(searchResp, 'Google Drive klasörü sorgulanamadı.');
  if (!searchResp.ok) {
    throw new Error(
      searchData.error?.message || 'Google Drive klasörü sorgulanamadı.',
    );
  }
  return searchData.files?.[0]?.id ?? null;
}

export async function ensureDriveFolder(
  accessToken: string,
  folderName: string,
  parentId?: string,
): Promise<string> {
  const existingId = await findDriveFolder(accessToken, folderName, parentId);
  if (existingId) {
    return existingId;
  }

  const createResp = await driveFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name',
    accessToken,
    {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
        ...(parentId ? {parents: [parentId]} : {}),
      }),
    },
  );
  const created = await parseApiJsonResponse<{
    id?: string;
    error?: {message?: string};
  }>(createResp, 'Google Drive klasörü oluşturulamadı.');
  if (!createResp.ok || !created.id) {
    throw new Error(
      created.error?.message || 'Google Drive klasörü oluşturulamadı.',
    );
  }
  return created.id;
}

export async function ensureDriveArchiveFolder(
  accessToken: string,
): Promise<{rootFolderId: string; archiveFolderId: string}> {
  const rootFolderId = await ensureDriveFolder(
    accessToken,
    ZAMANSIZ_DRIVE_ROOT_FOLDER,
  );
  const archiveFolderId = await ensureDriveFolder(
    accessToken,
    ZAMANSIZ_DRIVE_ARCHIVE_FOLDER,
    rootFolderId,
  );
  return {rootFolderId, archiveFolderId};
}

export async function uploadBlobToDrive(
  accessToken: string,
  options: {
    name: string;
    mimeType: string;
    blob: Blob;
    parentFolderId: string;
    appProperties?: Record<string, string>;
  },
): Promise<DriveFileItem> {
  const metadata: Record<string, unknown> = {
    name: options.name,
    mimeType: options.mimeType,
    parents: [options.parentFolderId],
  };
  if (options.appProperties) {
    metadata.appProperties = options.appProperties;
  }

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], {type: 'application/json'}),
  );
  form.append('file', options.blob, options.name);

  const resp = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink,appProperties',
    accessToken,
    {
      method: 'POST',
      body: form,
    },
  );
  const data = await parseApiJsonResponse<
    DriveFileItem & {
      error?: {message?: string};
    }
  >(resp, `"${options.name}" dosyası Drive'a yüklenemedi.`);
  if (!resp.ok || !data.id) {
    throw new Error(
      data.error?.message || `"${options.name}" dosyası Drive'a yüklenemedi.`,
    );
  }
  return data;
}

export async function listStudioDriveFiles(
  accessToken: string,
): Promise<{rootFolderId: string | null; files: DriveFileItem[]}> {
  const rootQuery = `name = '${escapeDriveQueryValue(ZAMANSIZ_DRIVE_ROOT_FOLDER)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const rootUrl = new URL('https://www.googleapis.com/drive/v3/files');
  rootUrl.searchParams.set('q', rootQuery);
  rootUrl.searchParams.set('fields', 'files(id,name,webViewLink)');
  rootUrl.searchParams.set('pageSize', '1');

  const rootResp = await driveFetch(rootUrl.toString(), accessToken);
  const rootJson = await parseApiJsonResponse<{
    files?: Array<{id: string}>;
    error?: {message?: string};
  }>(rootResp, 'Google Drive klasörleri listelenemedi.');
  if (!rootResp.ok) {
    throw new Error(
      rootJson.error?.message || 'Google Drive klasörleri listelenemedi.',
    );
  }

  const rootId = rootJson.files?.[0]?.id ?? null;

  // Fetch recent project JSONs, folders, videos, and carousel packages created in Zamansız'ı Stüdyo
  const listUrl = new URL('https://www.googleapis.com/drive/v3/files');
  const query = rootId
    ? `('${escapeDriveQueryValue(rootId)}' in parents or name contains '.zamansiz.json' or name contains 'zamansiz') and trashed = false`
    : `trashed = false`;
  listUrl.searchParams.set('q', query);
  listUrl.searchParams.set(
    'fields',
    'files(id,name,mimeType,size,modifiedTime,webViewLink)',
  );
  listUrl.searchParams.set('orderBy', 'modifiedTime desc');
  listUrl.searchParams.set('pageSize', '25');

  const filesResp = await driveFetch(listUrl.toString(), accessToken);
  const filesJson = await parseApiJsonResponse<{
    files?: DriveFileItem[];
    error?: {message?: string};
  }>(filesResp, 'Google Drive dosyaları alınamadı.');
  if (!filesResp.ok) {
    throw new Error(
      filesJson.error?.message || 'Google Drive dosyaları alınamadı.',
    );
  }

  return {
    rootFolderId: rootId,
    files: filesJson.files ?? [],
  };
}

export async function downloadDriveFileText(
  accessToken: string,
  fileId: string,
): Promise<string> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const resp = await driveFetch(url, accessToken);
  if (!resp.ok) {
    throw new Error('Seçilen dosya Google Drive üzerinden indirilemedi.');
  }
  return resp.text();
}

export async function downloadDriveFileBlob(
  accessToken: string,
  fileId: string,
): Promise<Blob> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const resp = await driveFetch(url, accessToken);
  if (!resp.ok) {
    throw new Error('Video dosyası Google Drive üzerinden indirilemedi.');
  }
  return resp.blob();
}

export async function deleteDriveFileById(
  accessToken: string,
  fileId: string,
): Promise<void> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;
  const resp = await driveFetch(url, accessToken, {method: 'DELETE'});
  if (!resp.ok && resp.status !== 204 && resp.status !== 404) {
    const data = (await resp.json().catch(() => ({}))) as {
      error?: {message?: string};
    };
    throw new Error(
      data.error?.message || 'Dosya Google Drive üzerinden silinemedi.',
    );
  }
}

/**
 * Saves an archived video (MP4 blob + full studio snapshot JSON) into the user's
 * Google Drive under `Zamansız'ı Stüdyo / Arşiv`. Uses unique entry-id file names
 * so existing Drive files are never silently overwritten.
 */
export async function saveArchiveEntryToDrive(
  accessToken: string,
  params: {
    entry: ArchivedTopicEntry;
    snapshot?: ArchivedVideoSnapshot;
    videoBlob?: Blob;
  },
): Promise<ArchivedTopicEntry> {
  const {archiveFolderId} = await ensureDriveArchiveFolder(accessToken);
  const slug = slugifyArchiveFilename(params.entry.videoTitle || params.entry.topic);
  const safeId = params.entry.id.replace(/[^a-zA-Z0-9_-]/g, '') || `${Date.now()}`;

  let driveVideoFileId = params.entry.driveVideoFileId;
  let driveVideoWebViewLink = params.entry.driveVideoWebViewLink;
  let videoSizeBytes = params.entry.videoSizeBytes;

  if (params.videoBlob && params.videoBlob.size > 0) {
    const isWebm = params.videoBlob.type.toLowerCase().includes('webm');
    const ext = isWebm ? 'webm' : 'mp4';
    const mimeType = isWebm ? 'video/webm' : 'video/mp4';
    const uploadedVideo = await uploadBlobToDrive(accessToken, {
      name: `${slug}-${safeId}.${ext}`,
      mimeType,
      blob: params.videoBlob,
      parentFolderId: archiveFolderId,
    });
    driveVideoFileId = uploadedVideo.id;
    driveVideoWebViewLink =
      uploadedVideo.webViewLink ||
      `https://drive.google.com/file/d/${uploadedVideo.id}/view`;
    videoSizeBytes = params.videoBlob.size;
  }

  const syncedEntry: ArchivedTopicEntry = {
    ...params.entry,
    hasSnapshot: Boolean(params.snapshot || params.entry.hasSnapshot),
    videoSizeBytes,
    syncedToDrive: true,
    driveFolderId: archiveFolderId,
    driveVideoFileId,
    driveVideoWebViewLink,
  };

  const payload: DriveArchiveRecordPayload = {
    version: 1,
    entry: syncedEntry,
    snapshot: params.snapshot
      ? sanitizeSnapshotForCloud(params.snapshot)
      : undefined,
  };

  const jsonBlob = new Blob([JSON.stringify(payload)], {
    type: 'application/json',
  });
  const uploadedSnapshot = await uploadBlobToDrive(accessToken, {
    name: `${slug}-${safeId}${ZAMANSIZ_ARCHIVE_JSON_SUFFIX}`,
    mimeType: 'application/json',
    blob: jsonBlob,
    parentFolderId: archiveFolderId,
    appProperties: buildDriveArchiveAppProperties(syncedEntry),
  });

  return {
    ...syncedEntry,
    driveSnapshotFileId: uploadedSnapshot.id,
  };
}

/**
 * Lists archived videos saved inside `Zamansız'ı Stüdyo / Arşiv` in a single
 * Drive query using `appProperties` metadata (with JSON fallback if needed).
 */
export async function listDriveArchiveEntries(
  accessToken: string,
): Promise<{archiveFolderId: string | null; entries: ArchivedTopicEntry[]}> {
  const rootFolderId = await findDriveFolder(
    accessToken,
    ZAMANSIZ_DRIVE_ROOT_FOLDER,
  );
  if (!rootFolderId) {
    return {archiveFolderId: null, entries: []};
  }
  const archiveFolderId = await findDriveFolder(
    accessToken,
    ZAMANSIZ_DRIVE_ARCHIVE_FOLDER,
    rootFolderId,
  );
  if (!archiveFolderId) {
    return {archiveFolderId: null, entries: []};
  }

  const listUrl = new URL('https://www.googleapis.com/drive/v3/files');
  const q = `'${escapeDriveQueryValue(archiveFolderId)}' in parents and name contains '${escapeDriveQueryValue(ZAMANSIZ_ARCHIVE_JSON_SUFFIX)}' and trashed = false`;
  listUrl.searchParams.set('q', q);
  listUrl.searchParams.set(
    'fields',
    'files(id,name,mimeType,size,modifiedTime,webViewLink,appProperties)',
  );
  listUrl.searchParams.set('orderBy', 'modifiedTime desc');
  listUrl.searchParams.set('pageSize', '100');

  const resp = await driveFetch(listUrl.toString(), accessToken);
  const data = await parseApiJsonResponse<{
    files?: DriveFileItem[];
    error?: {message?: string};
  }>(resp, 'Google Drive arşiv listesi alınamadı.');
  if (!resp.ok) {
    throw new Error(
      data.error?.message || 'Google Drive arşiv listesi alınamadı.',
    );
  }

  const files = data.files ?? [];
  const entries: ArchivedTopicEntry[] = [];
  const fallbackFiles: DriveFileItem[] = [];

  for (const file of files) {
    const parsed = parseDriveArchiveAppProperties(file, archiveFolderId);
    if (parsed) {
      entries.push(parsed);
    } else {
      fallbackFiles.push(file);
    }
  }

  // Fallback for any `.archive.json` uploaded without appProperties
  for (const file of fallbackFiles.slice(0, 15)) {
    try {
      const text = await downloadDriveFileText(accessToken, file.id);
      const record = parseDriveArchiveRecord(JSON.parse(text));
      if (record) {
        entries.push({
          ...record.entry,
          syncedToDrive: true,
          driveFolderId: archiveFolderId,
          driveSnapshotFileId: file.id,
        });
      }
    } catch {
      // skip unreadable archive file
    }
  }

  return {archiveFolderId, entries};
}

export async function loadDriveArchiveSnapshot(
  accessToken: string,
  snapshotFileId: string,
): Promise<DriveArchiveRecordPayload | null> {
  const text = await downloadDriveFileText(accessToken, snapshotFileId);
  return parseDriveArchiveRecord(JSON.parse(text));
}

/**
 * Permanently deletes an archived video's snapshot and MP4 files from Google Drive.
 * Must ONLY be called after explicit user confirmation.
 */
export async function deleteDriveArchiveEntry(
  accessToken: string,
  entry: ArchivedTopicEntry,
): Promise<void> {
  const ids = [entry.driveSnapshotFileId, entry.driveVideoFileId].filter(
    (id): id is string => Boolean(id && id.trim()),
  );
  for (const fileId of ids) {
    await deleteDriveFileById(accessToken, fileId);
  }
}
