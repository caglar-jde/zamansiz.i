import {useCallback, useEffect, useState} from 'react';
import type {User} from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  HardDrive,
  Layers,
  Loader2,
  LogOut,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  DriveUnauthorizedError,
  clearGoogleDriveAccessToken,
  deleteDriveFileById,
  downloadDriveFileText,
  ensureDriveFolder,
  getGoogleDriveAccessToken,
  googleDriveSignIn,
  initGoogleDriveAuth,
  listStudioDriveFiles,
  logoutGoogleDrive,
  subscribeGoogleDriveAuthChange,
  uploadBlobToDrive,
  type DriveFileItem,
} from '../services/googleDriveAuth';
import {
  ZAMANSIZ_DRIVE_ROOT_FOLDER,
  formatDriveFileSize,
  parseSavedDriveProject,
  sanitizeDriveEntryName,
  type SavedDriveProjectPayload,
} from '../utils/googleDriveUtils';
import {toEnglishAsciiSlug} from '../utils/filenameUtils';
import {
  buildCarouselZipFilename,
  createAssetsZipBlob,
} from '../utils/batchDownloader';

interface GoogleDrivePanelProps {
  videoTitle: string;
  videoSubtitle: string;
  topicInput: string;
  topicFilenameSlug: string;
  category: string;
  scenes: Array<{
    id: number;
    title: string;
    caption: string;
    captionSecondary?: string;
    voiceover: string;
    durationSec: number;
    carouselHeadline?: string;
    carouselSummary?: string;
  }>;
  carouselSlides: Array<{id: string; dataUrl: string}>;
  reelsCaption: string;
  carouselCaption: string;
  hashtagsLine: string;
  reflectionQuestion: string;
  onRenderReelsBlob: (onProgress: (pct: number) => void) => Promise<Blob>;
  onLoadProjectFromDrive: (project: SavedDriveProjectPayload) => void;
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const resp = await fetch(dataUrl);
  return resp.blob();
}

export function GoogleDrivePanel({
  videoTitle,
  videoSubtitle,
  topicInput,
  topicFilenameSlug,
  category,
  scenes,
  carouselSlides,
  reelsCaption,
  carouselCaption,
  hashtagsLine,
  reflectionQuestion,
  onRenderReelsBlob,
  onLoadProjectFromDrive,
}: GoogleDrivePanelProps) {
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [uploadMode, setUploadMode] = useState<
    'idle' | 'pack' | 'reels' | 'load' | 'delete'
  >('idle');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    message: string;
    folderLink?: string;
  } | null>(null);

  // Explicit confirmation modal state before any destructive Drive delete
  const [pendingDeleteFile, setPendingDeleteFile] =
    useState<DriveFileItem | null>(null);

  const loadFiles = useCallback(async (explicitToken?: string | null) => {
    const token = explicitToken ?? getGoogleDriveAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }

    setIsLoadingFiles(true);
    try {
      const {files} = await listStudioDriveFiles(token);
      setDriveFiles(files);
      setNeedsAuth(false);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        clearGoogleDriveAccessToken();
        setNeedsAuth(true);
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Google Drive dosyaları yüklenemedi.',
      );
    } finally {
      setIsLoadingFiles(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribeAuth = initGoogleDriveAuth(
      (authedUser, token) => {
        setUser(authedUser);
        setNeedsAuth(false);
        void loadFiles(token);
      },
      (maybeUser) => {
        setUser(maybeUser);
        setNeedsAuth(true);
      },
    );
    const unsubscribeShared = subscribeGoogleDriveAuthChange(
      ({user: nextUser, accessToken}) => {
        setUser(nextUser);
        if (nextUser && accessToken) {
          setNeedsAuth(false);
          void loadFiles(accessToken);
        } else {
          setNeedsAuth(true);
          setDriveFiles([]);
        }
      },
    );
    return () => {
      unsubscribeAuth();
      unsubscribeShared();
    };
  }, [loadFiles]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setErrorMsg(null);
    setSuccessInfo(null);
    try {
      const result = await googleDriveSignIn();
      setUser(result.user);
      setNeedsAuth(false);
      await loadFiles(result.accessToken);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Google ile giriş tamamlanamadı.',
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    setErrorMsg(null);
    setSuccessInfo(null);
    await logoutGoogleDrive();
    setUser(null);
    setDriveFiles([]);
    setNeedsAuth(true);
  };

  const asciiTopicSlug = toEnglishAsciiSlug(
    topicFilenameSlug || videoTitle || topicInput,
    'zamansiz-icerik',
  );

  const ensureTopicSubfolder = async (token: string): Promise<string> => {
    const rootId = await ensureDriveFolder(token, ZAMANSIZ_DRIVE_ROOT_FOLDER);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const folderTitle = sanitizeDriveEntryName(
      `${asciiTopicSlug}-${dateStamp}`,
      `zamansiz-${dateStamp}`,
    );
    return ensureDriveFolder(token, folderTitle, rootId);
  };

  const handleSavePackToDrive = async () => {
    const token = getGoogleDriveAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }

    setErrorMsg(null);
    setSuccessInfo(null);
    setUploadMode('pack');
    setStatusMessage("Google Drive'da klasör hazırlanıyor...");

    try {
      const folderId = await ensureTopicSubfolder(token);

      // 1. Save editable Zamansız'ı project snapshot JSON (English ASCII name)
      setStatusMessage('Proje senaryo dosyası Drive’a yükleniyor...');
      const projectPayload: SavedDriveProjectPayload = {
        version: 1,
        savedAt: new Date().toISOString(),
        videoTitle,
        videoSubtitle,
        topicInput,
        category,
        scenes,
        reelsCaption,
        carouselCaption,
        hashtagsLine,
        reflectionQuestion,
      };
      await uploadBlobToDrive(token, {
        name: `${asciiTopicSlug}.zamansiz.json`,
        mimeType: 'application/json',
        blob: new Blob([JSON.stringify(projectPayload, null, 2)], {
          type: 'application/json',
        }),
        parentFolderId: folderId,
      });

      // 2. Save Social Captions & Hashtags TXT (English ASCII name)
      setStatusMessage('Paylaşım açıklamaları ve hashtagler yükleniyor...');
      const copyDocument = [
        `KONU: ${videoTitle}`,
        '',
        '=== REELS AÇIKLAMASI ===',
        reelsCaption.trim(),
        '',
        '=== KAYDIRMALI POST (CAROUSEL) AÇIKLAMASI ===',
        carouselCaption.trim(),
        '',
        '=== HASHTAGLER ===',
        hashtagsLine.trim(),
      ].join('\n');

      await uploadBlobToDrive(token, {
        name: `${asciiTopicSlug}-captions.txt`,
        mimeType: 'text/plain',
        blob: new Blob([copyDocument], {type: 'text/plain;charset=utf-8'}),
        parentFolderId: folderId,
      });

      // 3. Upload numbered Carousel PNG slides sequentially (English ASCII names)
      const slideAssets: Array<{filename: string; source: Blob}> = [];
      for (let i = 0; i < carouselSlides.length; i += 1) {
        const slide = carouselSlides[i];
        setStatusMessage(
          `Kaydırmalı post slaytları yükleniyor (${i + 1}/${carouselSlides.length})...`,
        );
        const slideBlob = await dataUrlToBlob(slide.dataUrl);
        const slideFilename = `${asciiTopicSlug}-${String(i + 1).padStart(2, '0')}-${toEnglishAsciiSlug(String(slide.id), `slide-${i + 1}`)}.png`;
        slideAssets.push({filename: slideFilename, source: slideBlob});
        await uploadBlobToDrive(token, {
          name: slideFilename,
          mimeType: 'image/png',
          blob: slideBlob,
          parentFolderId: folderId,
        });
      }

      // 4. Upload a single ready-to-download .zip bundle so mobile Drive users can grab all slides at once
      if (slideAssets.length > 0) {
        setStatusMessage('Mobil tek tıkla indirme için slayt paketi (.zip) Drive’a yükleniyor...');
        const zipBlob = await createAssetsZipBlob(slideAssets);
        await uploadBlobToDrive(token, {
          name: buildCarouselZipFilename(asciiTopicSlug),
          mimeType: 'application/zip',
          blob: zipBlob,
          parentFolderId: folderId,
        });
      }

      setSuccessInfo({
        message: `Senaryo dosyası, paylaşım metinleri, ${carouselSlides.length} ayrı PNG slayt ve toplu ZIP paketi Google Drive ("${ZAMANSIZ_DRIVE_ROOT_FOLDER}") klasörüne kaydedildi.`,
        folderLink: `https://drive.google.com/drive/folders/${folderId}`,
      });
      await loadFiles(token);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        setNeedsAuth(true);
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Paket Google Drive’a kaydedilemedi.',
      );
    } finally {
      setUploadMode('idle');
      setStatusMessage('');
    }
  };

  const handleSaveReelsToDrive = async () => {
    const token = getGoogleDriveAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }

    setErrorMsg(null);
    setSuccessInfo(null);
    setUploadMode('reels');
    setStatusMessage('Reels videosu ses ve müzikle dışa aktarılıyor (%0)...');

    try {
      const videoBlob = await onRenderReelsBlob((pct) => {
        setStatusMessage(
          `Reels videosu ses ve müzikle hazırlanıyor (%${Math.round(pct)})...`,
        );
      });

      setStatusMessage("Reels videosu (.mp4) Google Drive'a yükleniyor...");
      const folderId = await ensureTopicSubfolder(token);
      const uploaded = await uploadBlobToDrive(token, {
        name: `${asciiTopicSlug}.mp4`,
        mimeType: videoBlob.type || 'video/mp4',
        blob: videoBlob,
        parentFolderId: folderId,
      });

      setSuccessInfo({
        message: `"${uploaded.name}" videosu Google Drive klasörüne başarıyla yedeklendi.`,
        folderLink:
          uploaded.webViewLink ||
          `https://drive.google.com/drive/folders/${folderId}`,
      });
      await loadFiles(token);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        setNeedsAuth(true);
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Reels videosu Google Drive’a yüklenemedi.',
      );
    } finally {
      setUploadMode('idle');
      setStatusMessage('');
    }
  };

  const handleLoadProjectFile = async (file: DriveFileItem) => {
    const token = getGoogleDriveAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }

    setErrorMsg(null);
    setSuccessInfo(null);
    setUploadMode('load');
    setStatusMessage(`"${file.name}" Google Drive'dan okunuyor...`);

    try {
      const rawText = await downloadDriveFileText(token, file.id);
      const parsedJson = JSON.parse(rawText) as unknown;
      const project = parseSavedDriveProject(parsedJson);
      if (!project) {
        throw new Error(
          'Seçilen dosya geçerli bir Zamansız’ı proje dosyası formatında değil.',
        );
      }
      onLoadProjectFromDrive(project);
      setSuccessInfo({
        message: `"${project.videoTitle}" projesi Google Drive'dan stüdyoya yüklendi.`,
      });
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        setNeedsAuth(true);
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Proje Google Drive’dan yüklenemedi.',
      );
    } finally {
      setUploadMode('idle');
      setStatusMessage('');
    }
  };

  const handleConfirmDeleteFile = async () => {
    if (!pendingDeleteFile) return;
    const token = getGoogleDriveAccessToken();
    if (!token) {
      setPendingDeleteFile(null);
      setNeedsAuth(true);
      return;
    }

    const target = pendingDeleteFile;
    setErrorMsg(null);
    setSuccessInfo(null);
    setUploadMode('delete');
    setStatusMessage(`"${target.name}" Google Drive'dan siliniyor...`);

    try {
      await deleteDriveFileById(token, target.id);
      setPendingDeleteFile(null);
      setSuccessInfo({
        message: `"${target.name}" Google Drive hesabınızdan silindi.`,
      });
      await loadFiles(token);
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        setNeedsAuth(true);
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Dosya Google Drive’dan silinemedi.',
      );
      setPendingDeleteFile(null);
    } finally {
      setUploadMode('idle');
      setStatusMessage('');
    }
  };

  return (
    <div
      id="google-drive-arsiv"
      className="mt-8 rounded-2xl border border-[#221F1C]/15 bg-white p-6"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#B8893A]">
            <HardDrive className="h-3.5 w-3.5" />
            <span>Google Drive Bulut Yedekleme &amp; Senaryo Arşivi</span>
          </div>
          <h3 className="mt-1 font-display text-2xl font-semibold tracking-tight text-[#221F1C]">
            Google Drive ile İçerikleri Kaydet ve Yönet
          </h3>
          <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[#3D3832]">
            Hazırladığınız Reels videosunu, {carouselSlides.length} slaytlık
            kaydırmalı postu, açıklamaları ve senaryoyu doğrudan{' '}
            <strong className="font-medium text-[#221F1C]">
              {ZAMANSIZ_DRIVE_ROOT_FOLDER}
            </strong>{' '}
            klasörünüze yedekleyin veya kayıtlı projelerinizi stüdyoya geri çağırın.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {needsAuth ? (
            <button
              type="button"
              onClick={handleLogin}
              disabled={isLoggingIn}
              className="gsi-material-button inline-flex items-center gap-2.5 rounded-lg border border-[#221F1C]/20 bg-white px-4 py-2 text-xs font-medium text-[#221F1C] shadow-xs hover:bg-[#F5F0E6] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <span className="gsi-material-button-icon flex h-4 w-4 items-center justify-center shrink-0">
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  style={{display: 'block'}}
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                  <path fill="none" d="M0 0h48v48H0z" />
                </svg>
              </span>
              <span className="gsi-material-button-contents">
                {isLoggingIn ? 'Bağlanıyor...' : 'Sign in with Google'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLogout}
              disabled={uploadMode !== 'idle'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#221F1C]/20 bg-white px-3.5 py-2 text-xs font-medium text-[#3D3832] hover:bg-[#F5F0E6] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Google Oturumunu Kapat</span>
            </button>
          )}
        </div>
      </div>

      {!needsAuth && user && (
        <div className="mt-5 space-y-5">
          {/* Connected Account & Upload Actions */}
          <div className="rounded-xl border border-[#221F1C]/12 bg-[#F5F0E6] p-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || user.email || 'Google'}
                    className="h-9 w-9 rounded-full border border-[#221F1C]/20 object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#221F1C]/20 bg-white text-xs font-semibold text-[#221F1C]">
                    {(user.displayName || user.email || 'G').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="text-xs font-semibold text-[#221F1C]">
                    {user.displayName || 'Google Drive Hesabı'}
                  </p>
                  <p className="text-[11px] text-[#3D3832]">{user.email}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void loadFiles()}
                disabled={isLoadingFiles || uploadMode !== 'idle'}
                className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#221F1C]/20 bg-white px-3 py-1.5 text-xs font-medium text-[#221F1C] hover:bg-[#EBE4D6] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoadingFiles ? 'animate-spin' : ''}`}
                />
                <span>Drive Listesini Yenile</span>
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#221F1C]/12 pt-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleSavePackToDrive}
                disabled={uploadMode !== 'idle'}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#221F1C] bg-[#221F1C] px-4 py-3 text-left text-[#F5F0E6] hover:bg-[#3D3832] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Layers className="h-3.5 w-3.5 text-[#B8893A]" />
                    <span>Kaydırmalı Post + Senaryoyu Drive&apos;a Kaydet</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#F5F0E6]/75">
                    {carouselSlides.length} PNG slayt + toplu ZIP paketi + yeniden
                    açılabilir proje dosyası
                  </p>
                </div>
                {uploadMode === 'pack' && (
                  <Loader2 className="h-4 w-4 animate-spin text-[#B8893A] shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={handleSaveReelsToDrive}
                disabled={uploadMode !== 'idle'}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#221F1C]/20 bg-white px-4 py-3 text-left text-[#221F1C] hover:border-[#B8893A] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Film className="h-3.5 w-3.5 text-[#B8893A]" />
                    <span>Reels Videosunu (.mp4) Drive&apos;a Yedekle</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#3D3832]">
                    Videoyu seçili anlatıcı sesi &amp; müzikle üretip doğrudan
                    klasöre yükler
                  </p>
                </div>
                {uploadMode === 'reels' && (
                  <Loader2 className="h-4 w-4 animate-spin text-[#B8893A] shrink-0" />
                )}
              </button>
            </div>
          </div>

          {/* Drive Archive List */}
          <div className="rounded-xl border border-[#221F1C]/15 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <FolderOpen className="h-4 w-4 text-[#B8893A]" />
                <h4 className="text-xs font-semibold text-[#221F1C]">
                  Google Drive Dosyalarım
                </h4>
              </div>
              <span className="font-mono text-[11px] text-[#3D3832]">
                {driveFiles.length} öğe
              </span>
            </div>

            {isLoadingFiles ? (
              <div className="mt-4 flex items-center gap-2 text-xs text-[#3D3832]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B8893A]" />
                <span>Google Drive dosyaları okunuyor...</span>
              </div>
            ) : driveFiles.length === 0 ? (
              <p className="mt-3 text-xs text-[#3D3832]">
                Henüz Drive hesabınızda kayıtlı içerik paketi yok. Yukarıdaki
                düğmelerle mevcut projenizi kaydedebilirsiniz.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[#221F1C]/10">
                {driveFiles.slice(0, 12).map((file) => {
                  const isFolder =
                    file.mimeType === 'application/vnd.google-apps.folder';
                  const isZamansizProject = file.name.endsWith('.zamansiz.json');

                  return (
                    <div
                      key={file.id}
                      className="flex flex-col justify-between gap-2 py-2.5 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-stone-900">
                          {file.name}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-stone-500">
                          {isFolder
                            ? 'Klasör'
                            : formatDriveFileSize(file.size)}{' '}
                          {file.modifiedTime
                            ? `· ${new Date(file.modifiedTime).toLocaleDateString('tr-TR')}`
                            : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {isZamansizProject && (
                          <button
                            type="button"
                            onClick={() => void handleLoadProjectFile(file)}
                            disabled={uploadMode !== 'idle'}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-700 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-950 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                          >
                            <Download className="h-3 w-3" />
                            <span>Stüdyoya Yükle</span>
                          </button>
                        )}
                        {file.webViewLink && (
                          <a
                            href={file.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-[#FAF7F0] px-2.5 py-1 text-[11px] font-medium text-stone-800 hover:bg-stone-100"
                          >
                            <span>Aç</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        {!isFolder && (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteFile(file)}
                            disabled={uploadMode !== 'idle'}
                            title="Google Drive'dan Sil"
                            className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-red-700 hover:border-red-300 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Sil</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Progress / Error / Confirmation Banners */}
      {uploadMode !== 'idle' && statusMessage && (
        <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
          <Loader2 className="h-4 w-4 animate-spin shrink-0 text-amber-800" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50/80 px-4 py-3 text-xs leading-relaxed text-red-900"
        >
          {errorMsg}
        </div>
      )}

      {successInfo && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-950">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>{successInfo.message}</span>
          </div>
          {successInfo.folderLink && (
            <a
              href={successInfo.folderLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-emerald-900 underline underline-offset-2 hover:text-emerald-700"
            >
              <span>Drive&apos;da Aç</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      {/* Explicit Confirmation Modal Before Deleting Any File From User's Drive */}
      {pendingDeleteFile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="drive-delete-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-red-50 text-red-700 shrink-0">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div>
                <h4
                  id="drive-delete-title"
                  className="font-display text-lg font-semibold text-stone-950"
                >
                  Google Drive Dosyasını Sil
                </h4>
                <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
                  <strong className="font-semibold text-stone-900">
                    {pendingDeleteFile.name}
                  </strong>{' '}
                  dosyasını Google Drive hesabınızdan kalıcı olarak silmek
                  istediğinize emin misiniz? Bu işlem geri alınamaz.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteFile(null)}
                disabled={uploadMode === 'delete'}
                className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                İptal
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteFile()}
                disabled={uploadMode === 'delete'}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60 cursor-pointer"
              >
                {uploadMode === 'delete' && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Evet, Sil</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
