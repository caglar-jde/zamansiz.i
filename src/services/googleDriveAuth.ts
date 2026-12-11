import {getApp, getApps, initializeApp} from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ZAMANSIZ_DRIVE_ROOT_FOLDER,
  escapeDriveQueryValue,
} from '../utils/googleDriveUtils';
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

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of GOOGLE_DRIVE_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({prompt: 'consent'});

let isSigningIn = false;
// Store access token strictly in memory (never in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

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
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google Drive erişim izni alınamadı. Lütfen izin ekranında Drive erişimini onaylayın.',
      );
    }
    cachedAccessToken = credential.accessToken;
    return {user: result.user, accessToken: cachedAccessToken};
  } finally {
    isSigningIn = false;
  }
};

export const getGoogleDriveAccessToken = (): string | null => cachedAccessToken;

export const clearGoogleDriveAccessToken = (): void => {
  cachedAccessToken = null;
};

export const logoutGoogleDrive = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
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
    throw new DriveUnauthorizedError(
      'Google Drive oturumunun süresi dolmuş. Lütfen yeniden Google ile giriş yapın.',
    );
  }
  return resp;
}

export async function ensureDriveFolder(
  accessToken: string,
  folderName: string,
  parentId?: string,
): Promise<string> {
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
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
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

export async function uploadBlobToDrive(
  accessToken: string,
  options: {
    name: string;
    mimeType: string;
    blob: Blob;
    parentFolderId: string;
  },
): Promise<DriveFileItem> {
  const metadata = {
    name: options.name,
    mimeType: options.mimeType,
    parents: [options.parentFolderId],
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], {type: 'application/json'}),
  );
  form.append('file', options.blob, options.name);

  const resp = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink',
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

export async function deleteDriveFileById(
  accessToken: string,
  fileId: string,
): Promise<void> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;
  const resp = await driveFetch(url, accessToken, {method: 'DELETE'});
  if (!resp.ok && resp.status !== 204) {
    const data = (await resp.json().catch(() => ({}))) as {
      error?: {message?: string};
    };
    throw new Error(
      data.error?.message || 'Dosya Google Drive üzerinden silinemedi.',
    );
  }
}
