import {useEffect, useState} from 'react';
import type {User} from 'firebase/auth';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Download,
  ExternalLink,
  Film,
  HardDrive,
  Loader2,
  LogOut,
  PenLine,
  Play,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  ZAMANSIZ_DRIVE_ARCHIVE_FOLDER,
  ZAMANSIZ_DRIVE_ROOT_FOLDER,
} from '../utils/googleDriveUtils';
import {THEME_PALETTES} from '../utils/sketchRenderer';
import {
  formatArchiveVideoSize,
  type ArchivedTopicEntry,
} from '../utils/videoArchiveDb';

export type ArchiveBusyAction =
  | 'edit'
  | 'download'
  | 'preview'
  | 'upload'
  | 'delete'
  | null;

interface VideoArchiveSectionProps {
  entries: ArchivedTopicEntry[];
  busyEntryId: string | null;
  busyAction: ArchiveBusyAction;
  statusNote: string | null;
  previewVideo: {entry: ArchivedTopicEntry; url: string} | null;
  driveUser: User | null;
  driveConnected: boolean;
  driveArchiveFolderId: string | null;
  isDriveLoggingIn: boolean;
  isDriveSyncing: boolean;
  isUploadingAllToDrive: boolean;
  driveError: string | null;
  onDriveSignIn: () => void;
  onDriveSignOut: () => void;
  onDriveRefresh: () => void;
  onUploadEntryToDrive: (entry: ArchivedTopicEntry) => void;
  onUploadAllLocalToDrive: () => void;
  onClosePreview: () => void;
  onPreviewVideo: (entry: ArchivedTopicEntry) => void;
  onEditEntry: (entry: ArchivedTopicEntry) => void;
  onDownloadEntry: (entry: ArchivedTopicEntry) => void;
  onRemoveEntry: (entry: ArchivedTopicEntry) => void;
}

export function VideoArchiveSection({
  entries,
  busyEntryId,
  busyAction,
  statusNote,
  previewVideo,
  driveUser,
  driveConnected,
  driveArchiveFolderId,
  isDriveLoggingIn,
  isDriveSyncing,
  isUploadingAllToDrive,
  driveError,
  onDriveSignIn,
  onDriveSignOut,
  onDriveRefresh,
  onUploadEntryToDrive,
  onUploadAllLocalToDrive,
  onClosePreview,
  onPreviewVideo,
  onEditEntry,
  onDownloadEntry,
  onRemoveEntry,
}: VideoArchiveSectionProps) {
  const [confirmRemoveEntry, setConfirmRemoveEntry] =
    useState<ArchivedTopicEntry | null>(null);

  useEffect(() => {
    if (
      confirmRemoveEntry &&
      !entries.some((e) => e.id === confirmRemoveEntry.id)
    ) {
      setConfirmRemoveEntry(null);
    }
  }, [entries, confirmRemoveEntry]);

  const hasCloudSession = Boolean(driveUser);
  const notInDriveCount = entries.filter((e) => !e.syncedToDrive).length;
  const cloudSyncedCount = entries.filter((e) => e.syncedToCloud).length;
  const driveSyncedCount = entries.filter((e) => e.syncedToDrive).length;
  const isAnyBusy =
    busyEntryId !== null || isDriveSyncing || isUploadingAllToDrive;

  return (
    <section
      id="arsiv"
      className="scroll-mt-20 border-b border-[#221F1C]/12 bg-[#F5F0E6] py-12"
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium text-[#B8893A]">
              Bölüm 05 · Kalıcı Bulut Arşivi &amp; Google Drive Yedekleme
            </p>
            <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#221F1C]">
              Arşiv · Çıktısı Alınan Videolar
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-[#3D3832]">
              Bir kez giriş yaptığında oturumun otomatik olarak hatırlanır; tüm
              arşiv kayıtların ve sahne kurguların kalıcı bulut arşivinde
              saklanır. İstersen{' '}
              <span className="font-mono text-xs text-[#221F1C]">.mp4</span>{' '}
              videolarını{' '}
              <strong className="font-medium text-[#221F1C]">
                {ZAMANSIZ_DRIVE_ROOT_FOLDER} / {ZAMANSIZ_DRIVE_ARCHIVE_FOLDER}
              </strong>{' '}
              klasörüne de yedekleyebilirsin.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 rounded-lg border border-[#221F1C]/15 bg-white/90 px-3.5 py-2 text-xs font-medium text-[#221F1C] shrink-0">
            <Archive className="h-3.5 w-3.5 text-[#B8893A]" />
            <span className="font-mono tabular-nums">{entries.length}</span>
            <span>kayıtlı video</span>
          </div>
        </div>

        {/* Cloud Archive + Google Drive Sync Banner */}
        <div className="mt-6 rounded-2xl border border-[#221F1C]/15 bg-white/90 p-5">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F0E6] text-[#B8893A] shrink-0">
                {hasCloudSession ? (
                  <Cloud className="h-4 w-4 text-emerald-700" />
                ) : (
                  <HardDrive className="h-4 w-4" />
                )}
              </div>
              <div>
                <p className="text-sm font-semibold text-[#221F1C]">
                  {hasCloudSession && driveConnected
                    ? 'Kalıcı Bulut Arşivi & Google Drive Aktif'
                    : hasCloudSession
                      ? 'Kalıcı Bulut Arşivi Aktif · Oturumun Hatırlanıyor'
                      : 'Kalıcı Bulut Arşivini ve Google Drive Yedeğini Aç'}
                </p>
                {hasCloudSession && driveUser ? (
                  <p className="mt-0.5 text-xs leading-relaxed text-[#3D3832]">
                    Bağlı hesap:{' '}
                    <span className="font-medium text-[#221F1C]">
                      {driveUser.email || driveUser.displayName}
                    </span>{' '}
                    ·{' '}
                    <span className="font-mono text-[11px]">
                      {cloudSyncedCount}
                    </span>{' '}
                    kayıt bulutta
                    {driveSyncedCount > 0 ? (
                      <>
                        ,{' '}
                        <span className="font-mono text-[11px]">
                          {driveSyncedCount}
                        </span>{' '}
                        video Drive&apos;da
                      </>
                    ) : null}
                    .{' '}
                    {driveConnected
                      ? "Yeni videolar hem buluta hem Google Drive'a otomatik kaydedilir."
                      : "Yeniden giriş yapmana gerek yok; tüm projelerin otomatik yüklenir. Ham .mp4 yedeği için istersen tek tıkla Drive'ı bağlayabilirsin."}
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs leading-relaxed text-[#3D3832]">
                    Google hesabınla bir kez giriş yaptığında oturumun kalıcı
                    olarak hatırlanır; uygulamayı kapatıp açtığında veya başka
                    cihazdan girdiğinde tekrar giriş sormadan tüm arşivin karşına
                    gelir.
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!hasCloudSession ? (
                <button
                  type="button"
                  onClick={onDriveSignIn}
                  disabled={isDriveLoggingIn}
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
                    {isDriveLoggingIn ? 'Bağlanıyor...' : 'Sign in with Google'}
                  </span>
                </button>
              ) : (
                <>
                  {!driveConnected && (
                    <button
                      type="button"
                      onClick={onDriveSignIn}
                      disabled={isDriveLoggingIn || isAnyBusy}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#221F1C] px-3 py-2 text-xs font-medium text-[#F5F0E6] hover:bg-[#3D3832] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {isDriveLoggingIn ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B8893A]" />
                      ) : (
                        <HardDrive className="h-3.5 w-3.5 text-[#B8893A]" />
                      )}
                      <span>
                        {isDriveLoggingIn
                          ? 'Bağlanıyor...'
                          : "Drive'ı Tek Tıkla Bağla"}
                      </span>
                    </button>
                  )}

                  {driveConnected && notInDriveCount > 0 && (
                    <button
                      type="button"
                      onClick={onUploadAllLocalToDrive}
                      disabled={isAnyBusy}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#221F1C] px-3 py-2 text-xs font-medium text-[#F5F0E6] hover:bg-[#3D3832] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {isUploadingAllToDrive ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B8893A]" />
                      ) : (
                        <CloudUpload className="h-3.5 w-3.5 text-[#B8893A]" />
                      )}
                      <span>
                        {isUploadingAllToDrive
                          ? "Drive'a Yedekleniyor..."
                          : `Drive'a Yedekle (${notInDriveCount})`}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onDriveRefresh}
                    disabled={isAnyBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#221F1C]/20 bg-[#F5F0E6] px-3 py-2 text-xs font-medium text-[#221F1C] hover:border-[#B8893A] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 text-[#B8893A] ${isDriveSyncing ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {isDriveSyncing ? 'Yenileniyor...' : 'Arşivi Yenile'}
                    </span>
                  </button>

                  {driveArchiveFolderId && (
                    <a
                      href={`https://drive.google.com/drive/folders/${driveArchiveFolderId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#221F1C]/20 bg-white px-3 py-2 text-xs font-medium text-[#221F1C] hover:border-[#B8893A] transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#B8893A]" />
                      <span>Drive Klasörü</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={onDriveSignOut}
                    disabled={isAnyBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#221F1C]/15 bg-white px-3 py-2 text-xs font-medium text-[#3D3832] hover:bg-[#F5F0E6] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Çıkış</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {driveError && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{driveError}</span>
            </div>
          )}
        </div>

        {statusNote && (
          <div className="mt-4 rounded-xl border border-[#B8893A]/40 bg-[#B8893A]/10 px-4 py-3 text-xs leading-relaxed text-[#221F1C]">
            {statusNote}
          </div>
        )}

        {entries.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-[#221F1C]/20 bg-white/60 p-8 text-center">
            <Film className="mx-auto h-7 w-7 text-[#B8893A]" />
            <p className="mt-2.5 text-sm font-medium text-[#221F1C]">
              {isDriveSyncing
                ? 'Bulut arşivi yükleniyor...'
                : 'Henüz arşive alınmış bir video bulunmuyor'}
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#3D3832]">
              Bir videoyu{' '}
              <span className="font-semibold text-[#221F1C]">.mp4</span>{' '}
              olarak dışa aktardığınızda hem konusu hem de tüm sahne kurgusuyla
              burada listelenir
              {hasCloudSession
                ? ' ve kalıcı bulut arşivine otomatik kaydedilir.'
                : '; Google hesabınla bağlanırsan tüm cihazlarda kalıcı olarak saklanır.'}
            </p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            {entries.map((entry) => {
              const pal =
                THEME_PALETTES[entry.category] ?? THEME_PALETTES.hayat_dersi;
              const dateLabel = new Date(entry.exportedAt).toLocaleDateString(
                'tr-TR',
                {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                },
              );
              const sizeLabel = formatArchiveVideoSize(entry.videoSizeBytes);
              const isBusy = busyEntryId === entry.id;
              const displayTitle = entry.videoTitle || entry.topic;
              const canWatch =
                Boolean(entry.hasVideoBlob) || Boolean(entry.driveVideoFileId);

              return (
                <article
                  key={entry.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#221F1C]/15 bg-white/85 p-5 transition-colors hover:border-[#B8893A]/60"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#3D3832]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#221F1C]">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{backgroundColor: pal.accentHex}}
                        />
                        {pal.label}
                      </span>
                      <span className="font-mono text-[10px]">
                        {dateLabel}
                        {sizeLabel ? ` · ${sizeLabel}` : ''}
                      </span>
                    </div>

                    <h3 className="mt-2 font-display text-lg font-semibold leading-snug text-[#221F1C]">
                      {displayTitle}
                    </h3>

                    {entry.videoTitle &&
                      entry.topic &&
                      entry.videoTitle.trim() !== entry.topic.trim() && (
                        <p className="mt-0.5 truncate text-xs text-[#3D3832]">
                          Konu: {entry.topic}
                        </p>
                      )}

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      {entry.syncedToCloud || entry.syncedToDrive ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                          <span>
                            {entry.syncedToCloud && entry.syncedToDrive
                              ? "Bulut arşivinde ve Google Drive'da kayıtlı"
                              : entry.syncedToCloud
                                ? 'Bulut arşivinde kalıcı olarak kayıtlı'
                                : "Google Drive'da kalıcı olarak kayıtlı"}
                          </span>
                        </span>
                      ) : (
                        <span className="text-[#3D3832]/85">
                          {entry.hasVideoBlob
                            ? 'Sadece bu tarayıcıda kayıtlı · bulut yedeği yok'
                            : entry.hasSnapshot
                              ? 'Sahne kurgusu bu tarayıcıda kayıtlı'
                              : 'Konu kaydı · düzenleyip yeniden dışa aktarabilirsiniz'}
                        </span>
                      )}

                      {entry.syncedToDrive && entry.driveVideoWebViewLink && (
                        <a
                          href={entry.driveVideoWebViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#B8893A] hover:underline"
                        >
                          <span>Drive&apos;da Aç</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#221F1C]/10 pt-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {canWatch && (
                        <button
                          type="button"
                          onClick={() => onPreviewVideo(entry)}
                          disabled={busyEntryId !== null}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#221F1C]/20 bg-[#F5F0E6] px-3 py-1.5 text-xs font-medium text-[#221F1C] hover:border-[#B8893A] disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {isBusy && busyAction === 'preview' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B8893A]" />
                          ) : (
                            <Play className="h-3.5 w-3.5 text-[#B8893A]" />
                          )}
                          <span>İzle</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onEditEntry(entry)}
                        disabled={busyEntryId !== null}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#221F1C] px-3 py-1.5 text-xs font-medium text-[#F5F0E6] hover:bg-[#3D3832] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {isBusy && busyAction === 'edit' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B8893A]" />
                        ) : (
                          <PenLine className="h-3.5 w-3.5 text-[#B8893A]" />
                        )}
                        <span>Düzenle</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDownloadEntry(entry)}
                        disabled={busyEntryId !== null}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#221F1C]/20 bg-white px-3 py-1.5 text-xs font-medium text-[#221F1C] hover:border-[#B8893A] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {isBusy && busyAction === 'download' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B8893A]" />
                        ) : (
                          <Download className="h-3.5 w-3.5 text-[#B8893A]" />
                        )}
                        <span>İndir</span>
                      </button>

                      {!entry.syncedToDrive && (
                        <button
                          type="button"
                          onClick={() => onUploadEntryToDrive(entry)}
                          disabled={busyEntryId !== null}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#B8893A]/50 bg-[#B8893A]/10 px-3 py-1.5 text-xs font-medium text-[#221F1C] hover:bg-[#B8893A]/20 disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {isBusy && busyAction === 'upload' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B8893A]" />
                          ) : (
                            <CloudUpload className="h-3.5 w-3.5 text-[#B8893A]" />
                          )}
                          <span>Drive&apos;a Yedekle</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setConfirmRemoveEntry(entry)}
                      disabled={busyEntryId !== null}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#221F1C]/15 bg-white px-2.5 py-1.5 text-xs font-medium text-[#3D3832] hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {isBusy && busyAction === 'delete' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      <span>Arşivden Çıkar</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Explicit Confirmation Dialog before Removing / Deleting from Cloud & Google Drive */}
      {confirmRemoveEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Arşivden silme onayı"
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 p-4"
          onClick={() => setConfirmRemoveEntry(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#221F1C]/15 bg-[#F5F0E6] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-100 text-red-700 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-semibold text-[#221F1C]">
                  Videoyu arşivden silmek istediğine emin misin?
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#3D3832]">
                  <strong className="text-[#221F1C]">
                    {confirmRemoveEntry.videoTitle || confirmRemoveEntry.topic}
                  </strong>{' '}
                  {confirmRemoveEntry.syncedToDrive
                    ? `hem bulut arşivinden hem de Google Drive hesabındaki "${ZAMANSIZ_DRIVE_ROOT_FOLDER} / ${ZAMANSIZ_DRIVE_ARCHIVE_FOLDER}" klasöründen kalıcı olarak silinecek. Bu işlem geri alınamaz.`
                    : confirmRemoveEntry.syncedToCloud
                      ? 'bulut arşivinden ve bu cihazdaki listeden kalıcı olarak silinecek. Bu işlem geri alınamaz.'
                      : 'bu cihazdaki arşiv listesinden ve yerel önbellekten kalıcı olarak kaldırılacak.'}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRemoveEntry(null)}
                className="rounded-lg border border-[#221F1C]/20 bg-white px-4 py-2 text-xs font-medium text-[#3D3832] hover:bg-[#EFE7DA] transition-colors cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmRemoveEntry;
                  setConfirmRemoveEntry(null);
                  onRemoveEntry(target);
                }}
                className="rounded-lg bg-red-700 px-4 py-2 text-xs font-medium text-white hover:bg-red-800 transition-colors cursor-pointer"
              >
                {confirmRemoveEntry.syncedToDrive
                  ? "Evet, Drive'dan da Sil"
                  : 'Evet, Kalıcı Olarak Sil'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline Video Player Modal for Archived Videos */}
      {previewVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${previewVideo.entry.videoTitle || previewVideo.entry.topic} video önizleme`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/85 p-4"
          onClick={onClosePreview}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-stone-700 bg-stone-900 p-4 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3">
              <p className="truncate text-sm font-semibold">
                {previewVideo.entry.videoTitle || previewVideo.entry.topic}
              </p>
              <button
                type="button"
                onClick={onClosePreview}
                aria-label="Kapat"
                className="rounded-lg p-1 text-stone-300 hover:bg-stone-800 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <video
              src={previewVideo.url}
              controls
              autoPlay
              playsInline
              className="mx-auto max-h-[70vh] w-full rounded-xl bg-black"
            />
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  onClosePreview();
                  onEditEntry(previewVideo.entry);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-600 px-3 py-1.5 text-xs font-medium text-stone-100 hover:bg-stone-800 cursor-pointer"
              >
                <PenLine className="h-3.5 w-3.5 text-amber-400" />
                <span>Stüdyoda Düzenle</span>
              </button>
              <button
                type="button"
                onClick={() => onDownloadEntry(previewVideo.entry)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#B8893A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#9E732C] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>İndir (.mp4)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
