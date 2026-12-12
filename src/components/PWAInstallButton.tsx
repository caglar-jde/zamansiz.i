import {useState} from 'react';
import {Download, Share, Smartphone, WifiOff, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export function PWAInstallButton() {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 rounded-lg bg-[#221F1C] px-2.5 py-1.5 text-xs font-medium text-[#F5F0E6] shadow-xs transition-colors hover:bg-[#3D3832] whitespace-nowrap cursor-pointer"
        title="Telefonuna veya bilgisayarına uygulama olarak yükle"
      >
        <Download className="h-3.5 w-3.5 text-[#B8893A]" />
        <span className="hidden sm:inline">Uygulamayı Yükle</span>
        <span className="sm:hidden">Yükle</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#221F1C]/20 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-[#221F1C] transition-colors hover:bg-white whitespace-nowrap cursor-pointer"
          title="iPhone veya iPad ana ekranına ekle"
        >
          <Smartphone className="h-3.5 w-3.5 text-[#B8893A]" />
          <span className="hidden sm:inline">Ana Ekrana Ekle</span>
          <span className="sm:hidden">Yükle</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-guide-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#221F1C]/55 p-4 backdrop-blur-xs"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-[#221F1C]/15 bg-[#F5F0E6] p-6 shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium tracking-wide text-[#B8893A]">
                    Zamansız&apos;ı Uygulama Kurulumu
                  </p>
                  <h3
                    id="ios-install-guide-title"
                    className="mt-1 font-display text-lg font-semibold text-[#221F1C]"
                  >
                    iPhone / iPad Ana Ekranına Ekle
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Kapat"
                  onClick={() => setShowIOSGuide(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#221F1C]/15 bg-white/75 text-[#221F1C] hover:bg-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[#3D3832]">
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#221F1C] text-xs font-semibold text-[#F5F0E6]">
                    1
                  </span>
                  <span>
                    Safari alt çubuğundaki{' '}
                    <strong className="inline-flex items-center gap-1 font-semibold text-[#221F1C]">
                      <Share className="inline h-3.5 w-3.5 text-[#B8893A]" />
                      Paylaş
                    </strong>{' '}
                    simgesine dokun.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#221F1C] text-xs font-semibold text-[#F5F0E6]">
                    2
                  </span>
                  <span>
                    Aşağı kaydırıp{' '}
                    <strong className="font-semibold text-[#221F1C]">
                      Ana Ekrana Ekle
                    </strong>{' '}
                    seçeneğine dokun.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#221F1C] text-xs font-semibold text-[#F5F0E6]">
                    3
                  </span>
                  <span>
                    Sağ üstten{' '}
                    <strong className="font-semibold text-[#221F1C]">
                      Ekle
                    </strong>{' '}
                    de; artık tam ekran uygulama gibi açılır.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[#221F1C] py-2.5 text-sm font-medium text-[#F5F0E6] transition-colors hover:bg-[#3D3832] cursor-pointer"
              >
                Anladım
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-700/30 bg-[#221F1C] px-3.5 py-2 text-xs font-medium text-[#F5F0E6] shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#B8893A]" />
      <span>Çevrimdışı mod — İnternet bağlantısı bekleniyor.</span>
    </div>
  );
}
