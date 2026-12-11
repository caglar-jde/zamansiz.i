import {useEffect, useState} from 'react';
import {
  Archive,
  Download,
  Film,
  Loader2,
  PenLine,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import {THEME_PALETTES} from '../utils/sketchRenderer';
import {
  formatArchiveVideoSize,
  type ArchivedTopicEntry,
} from '../utils/videoArchiveDb';

interface VideoArchiveSectionProps {
  entries: ArchivedTopicEntry[];
  busyEntryId: string | null;
  busyAction: 'edit' | 'download' | 'preview' | null;
  statusNote: string | null;
  previewVideo: {entry: ArchivedTopicEntry; url: string} | null;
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
  onClosePreview,
  onPreviewVideo,
  onEditEntry,
  onDownloadEntry,
  onRemoveEntry,
}: VideoArchiveSectionProps) {
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  useEffect(() => {
    if (confirmRemoveId && !entries.some((e) => e.id === confirmRemoveId)) {
      setConfirmRemoveId(null);
    }
  }, [entries, confirmRemoveId]);

  return (
    <section
      id="arsiv"
      className="scroll-mt-20 border-b border-[#221F1C]/12 bg-[#F5F0E6] py-12"
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-medium text-[#B8893A]">
              Bölüm 05 · Üretilen Video Arşivi &amp; Geçmiş Projeler
            </p>
            <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#221F1C]">
              Arşiv · Çıktısı Alınan Videolar
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-[#3D3832]">
              Daha önce dışa aktardığınız tüm videolar burada saklanır. İstediğiniz
              videoyu stüdyoya geri çağırıp düzenleyebilir, doğrudan{' '}
              <span className="font-mono text-xs text-[#221F1C]">.mp4</span>{' '}
              (1080×1920) olarak yeniden indirebilir veya arşivden çıkarabilirsiniz.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 rounded-lg border border-[#221F1C]/15 bg-white/90 px-3.5 py-2 text-xs font-medium text-[#221F1C] shrink-0">
            <Archive className="h-3.5 w-3.5 text-[#B8893A]" />
            <span className="font-mono tabular-nums">{entries.length}</span>
            <span>kayıtlı video</span>
          </div>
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
              Henüz arşive alınmış bir video bulunmuyor
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#3D3832]">
              Bir videoyu{' '}
              <span className="font-semibold text-[#221F1C]">.mp4</span>{' '}
              olarak dışa aktardığınızda hem konusu hem de tüm sahne kurgusuyla
              burada listelenir.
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
              const isConfirmingRemove = confirmRemoveId === entry.id;
              const displayTitle = entry.videoTitle || entry.topic;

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

                    <p className="mt-2 text-[11px] text-[#3D3832]/85">
                      {entry.hasVideoBlob
                        ? 'Hazır video dosyası ve tüm sahne kurgusu kayıtlı'
                        : entry.hasSnapshot
                          ? 'Tüm sahne kurgusu kayıtlı · tek tıkla yeniden indirilebilir'
                          : 'Konu kaydı · düzenleyip yeniden dışa aktarabilirsiniz'}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#221F1C]/10 pt-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {entry.hasVideoBlob && (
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
                    </div>

                    {isConfirmingRemove ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmRemoveId(null);
                            onRemoveEntry(entry);
                          }}
                          className="rounded-lg bg-red-700 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-red-800 cursor-pointer"
                        >
                          Onayla
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(null)}
                          className="rounded-lg border border-[#221F1C]/20 bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#3D3832] hover:bg-[#F5F0E6] cursor-pointer"
                        >
                          Vazgeç
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(entry.id)}
                        disabled={busyEntryId !== null}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#221F1C]/15 bg-white px-2.5 py-1.5 text-xs font-medium text-[#3D3832] hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Arşivden Çıkar</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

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
