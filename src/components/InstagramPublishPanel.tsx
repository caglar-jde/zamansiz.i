import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Film,
  Instagram,
  Layers,
  Loader2,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import {isTrustedOAuthOrigin} from '../utils/instagramPublisher';
import {parseApiJsonResponse} from '../utils/safeFetchJson';

interface InstagramAccount {
  igUserId: string;
  username: string;
  name: string;
  profilePictureUrl?: string;
  pageId: string;
  pageName: string;
}

interface AuthStatusResponse {
  configured: boolean;
  connected: boolean;
  accounts: InstagramAccount[];
  selectedAccountId: string | null;
  callbackUrl: string;
  appUrl: string;
}

interface InstagramPublishPanelProps {
  reelsCaption: string;
  carouselCaption: string;
  hashtagsLine: string;
  carouselSlideDataUrls: string[];
  onRenderReelsBlob: (onProgress: (pct: number) => void) => Promise<Blob>;
  copiedId: string | null;
  onCopy: (text: string, id: string) => void;
}

async function convertDataUrlToJpeg(dataUrl: string): Promise<string> {
  if (/^data:image\/jpe?g;base64,/i.test(dataUrl)) {
    return dataUrl;
  }
  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1080;
      canvas.height = img.naturalHeight || 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Görsel JPEG formatına dönüştürülemedi.'));
        return;
      }
      ctx.fillStyle = '#F5F0E6';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.92));
    };
    img.onerror = () => reject(new Error('Slayt görseli okunamadı.'));
    img.src = dataUrl;
  });
}

export function InstagramPublishPanel({
  reelsCaption,
  carouselCaption,
  hashtagsLine,
  carouselSlideDataUrls,
  onRenderReelsBlob,
  copiedId,
  onCopy,
}: InstagramPublishPanelProps) {
  const [status, setStatus] = useState<AuthStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [shareReelsToFeed, setShareReelsToFeed] = useState(true);

  const [publishingMode, setPublishingMode] = useState<
    'idle' | 'reels' | 'carousel'
  >('idle');
  const [publishStageText, setPublishStageText] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [publishedResult, setPublishedResult] = useState<{
    kind: 'reels' | 'carousel';
    id: string;
    permalink?: string;
  } | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPopupPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/auth/status', {credentials: 'include'});
      if (!resp.ok) return;
      const data = await parseApiJsonResponse<AuthStatusResponse>(
        resp,
        'Instagram bağlantı durumu okunamadı.',
      );
      setStatus(data);
      if (!data.configured) {
        setShowSetupGuide(true);
      }
    } catch {
      // ignore initial offline/transient status error
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin, window.location.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPopupPolling();
        popupRef.current = null;
        setConnecting(false);
        setErrorMsg(null);
        void refreshStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPopupPolling();
        popupRef.current = null;
        setConnecting(false);
        setErrorMsg(
          typeof event.data?.error === 'string'
            ? event.data.error
            : 'Instagram bağlantısı tamamlanamadı.',
        );
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPopupPolling();
    };
  }, [refreshStatus, stopPopupPolling]);

  const handleConnect = async () => {
    setErrorMsg(null);
    setPublishedResult(null);
    setConnecting(true);

    try {
      const resp = await fetch('/api/auth/url', {credentials: 'include'});
      const data = await parseApiJsonResponse<{url?: string; error?: string}>(
        resp,
        'Instagram bağlantı URL bilgisi okunamadı.',
      );
      if (!resp.ok || !data.url) {
        setConnecting(false);
        setShowSetupGuide(true);
        setErrorMsg(
          data.error ||
            'Meta uygulama anahtarları (META_APP_ID / META_APP_SECRET) henüz eklenmemiş.',
        );
        return;
      }

      const popup = window.open(
        data.url,
        'instagram_oauth_popup',
        'width=620,height=720',
      );
      if (!popup) {
        setConnecting(false);
        setErrorMsg(
          'Tarayıcınız açılır pencereyi engelledi. Lütfen bu site için pop-up izni verip tekrar deneyin.',
        );
        return;
      }

      popupRef.current = popup;
      stopPopupPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPopupPolling();
        popupRef.current = null;
        setConnecting(false);
        await refreshStatus();
      }, 500);
    } catch (err) {
      setConnecting(false);
      setErrorMsg(
        err instanceof Error ? err.message : 'Instagram bağlantısı başlatılamadı.',
      );
    }
  };

  const handleSelectAccount = async (igUserId: string) => {
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/auth/select-account', {
        method: 'POST',
        credentials: 'include',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({igUserId}),
      });
      if (!resp.ok) {
        const data = await parseApiJsonResponse<{error?: string}>(
          resp,
          'Hesap değiştirilemedi.',
        ).catch(() => ({} as {error?: string}));
        throw new Error(data.error || 'Hesap değiştirilemedi.');
      }
      setStatus((prev) =>
        prev ? {...prev, selectedAccountId: igUserId} : prev,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Hesap seçilemedi.');
    }
  };

  const handleDisconnect = async () => {
    setErrorMsg(null);
    setPublishedResult(null);
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
      await refreshStatus();
    } catch {
      setErrorMsg('Oturum kapatılırken bir hata oluştu.');
    }
  };

  const handlePublishReels = async () => {
    if (!status?.connected || publishingMode !== 'idle') return;
    setErrorMsg(null);
    setPublishedResult(null);
    setPublishingMode('reels');
    setPublishStageText('Reels videosu ses ve müzikle işleniyor (%0)...');

    try {
      const videoBlob = await onRenderReelsBlob((pct) => {
        setPublishStageText(
          `Reels videosu ses ve müzikle işleniyor (%${Math.round(pct)})...`,
        );
      });

      setPublishStageText('Video Instagram MP4 (H.264/AAC) formatına dönüştürülüyor...');
      const stageResp = await fetch('/api/instagram/stage-video', {
        method: 'POST',
        credentials: 'include',
        headers: {'Content-Type': videoBlob.type || 'video/webm'},
        body: videoBlob,
      });
      const stageData = await parseApiJsonResponse<{
        mediaId?: string;
        error?: string;
      }>(stageResp, 'Video Instagram formatına dönüştürülemedi.');
      if (!stageResp.ok || !stageData.mediaId) {
        throw new Error(
          stageData.error || 'Video Instagram formatına dönüştürülemedi.',
        );
      }

      setPublishStageText("Reels Instagram'a gönderiliyor ve işlenmesi bekleniyor...");
      const pubResp = await fetch('/api/instagram/publish-reels', {
        method: 'POST',
        credentials: 'include',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          mediaId: stageData.mediaId,
          caption: reelsCaption,
          hashtags: hashtagsLine,
          shareToFeed: shareReelsToFeed,
        }),
      });
      const pubData = await parseApiJsonResponse<{
        ok?: boolean;
        id?: string;
        permalink?: string;
        error?: string;
      }>(pubResp, "Reels Instagram'da yayınlanamadı.");
      if (!pubResp.ok || !pubData.ok) {
        throw new Error(pubData.error || "Reels Instagram'da yayınlanamadı.");
      }

      setPublishedResult({
        kind: 'reels',
        id: pubData.id || '',
        permalink: pubData.permalink,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Reels Instagram'da yayınlanamadı.",
      );
    } finally {
      setPublishingMode('idle');
      setPublishStageText('');
    }
  };

  const handlePublishCarousel = async () => {
    if (!status?.connected || publishingMode !== 'idle') return;
    if (carouselSlideDataUrls.length < 2) {
      setErrorMsg('Kaydırmalı post paylaşımı için en az 2 slayt hazır olmalıdır.');
      return;
    }

    setErrorMsg(null);
    setPublishedResult(null);
    setPublishingMode('carousel');
    setPublishStageText(
      `${carouselSlideDataUrls.length} slayt Instagram JPEG formatına hazırlanıyor...`,
    );

    try {
      const jpegSlides = await Promise.all(
        carouselSlideDataUrls.slice(0, 10).map((url) => convertDataUrlToJpeg(url)),
      );

      setPublishStageText("Kaydırmalı post Instagram'a yükleniyor ve yayınlanıyor...");
      const resp = await fetch('/api/instagram/publish-carousel', {
        method: 'POST',
        credentials: 'include',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          slides: jpegSlides,
          caption: carouselCaption,
          hashtags: hashtagsLine,
        }),
      });
      const data = await parseApiJsonResponse<{
        ok?: boolean;
        id?: string;
        permalink?: string;
        error?: string;
      }>(resp, "Kaydırmalı post Instagram'da yayınlanamadı.");
      if (!resp.ok || !data.ok) {
        throw new Error(
          data.error || "Kaydırmalı post Instagram'da yayınlanamadı.",
        );
      }

      setPublishedResult({
        kind: 'carousel',
        id: data.id || '',
        permalink: data.permalink,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Kaydırmalı post Instagram'da yayınlanamadı.",
      );
    } finally {
      setPublishingMode('idle');
      setPublishStageText('');
    }
  };

  const clientCallbackUrl =
    status?.callbackUrl && status.callbackUrl.startsWith('https://')
      ? status.callbackUrl
      : typeof window !== 'undefined'
        ? `${window.location.origin}/auth/callback`
        : status?.callbackUrl || '/auth/callback';

  const activeAccount = status?.accounts.find(
    (a) => a.igUserId === status.selectedAccountId,
  );

  return (
    <div
      id="instagram-yayinla"
      className="mt-8 rounded-2xl border border-[#221F1C]/15 bg-white p-6"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#B8893A]">
            <Instagram className="h-3.5 w-3.5" />
            <span>Resmi Meta Instagram Graph API · Ücretsiz Doğrudan Yayınlama</span>
          </div>
          <h3 className="mt-1 font-display text-2xl font-semibold tracking-tight text-[#221F1C]">
            Instagram&apos;da Tek Tıkla Yayınla
          </h3>
          <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[#3D3832]">
            Profesyonel Instagram hesabınızı bağlayın; hazırlanan Reels videosunu
            otomatik MP4 dönüşümüyle veya {carouselSlideDataUrls.length} slaytlık
            kaydırmalı postu yukarıdaki açıklama ve hashtaglerle doğrudan yayınlayın.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowSetupGuide((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#221F1C]/20 bg-[#F5F0E6] px-3 py-2 text-xs font-medium text-[#221F1C] hover:bg-[#EBE4D6] transition-colors cursor-pointer"
          >
            <span>API Kurulum Adımları</span>
            {showSetupGuide ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {status?.connected ? (
            <button
              type="button"
              onClick={handleDisconnect}
              disabled={publishingMode !== 'idle'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#221F1C]/20 bg-white px-3.5 py-2 text-xs font-medium text-[#3D3832] hover:bg-[#F5F0E6] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Bağlantıyı Kes</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConnect}
              disabled={connecting || loadingStatus}
              className="inline-flex items-center gap-2 rounded-lg bg-[#221F1C] px-4 py-2 text-xs font-medium text-[#F5F0E6] hover:bg-[#3D3832] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {connecting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B8893A]" />
                  <span>Bağlanıyor...</span>
                </>
              ) : (
                <>
                  <Instagram className="h-3.5 w-3.5 text-[#B8893A]" />
                  <span>Instagram Hesabını Bağla</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Connected Account Bar + Publish Controls */}
      {status?.connected && activeAccount && (
        <div className="mt-5 rounded-xl border border-[#221F1C]/12 bg-[#F5F0E6] p-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#221F1C]/20 bg-white text-[#221F1C] overflow-hidden shrink-0">
                {activeAccount.profilePictureUrl ? (
                  <img
                    src={activeAccount.profilePictureUrl}
                    alt={activeAccount.username}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Instagram className="h-5 w-5 text-[#B8893A]" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-[#221F1C]">
                    @{activeAccount.username}
                  </span>
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                </div>
                <p className="text-[11px] text-[#3D3832]">
                  Bağlı Facebook Sayfası: {activeAccount.pageName}
                </p>
              </div>
            </div>

            {status.accounts.length > 1 && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="instagram-account-select"
                  className="text-[11px] font-medium text-[#3D3832]"
                >
                  Hesap:
                </label>
                <select
                  id="instagram-account-select"
                  value={status.selectedAccountId || ''}
                  onChange={(e) => void handleSelectAccount(e.target.value)}
                  className="rounded-lg border border-[#221F1C]/20 bg-white px-2.5 py-1.5 text-xs text-[#221F1C] focus:border-[#B8893A] focus:outline-none"
                >
                  {status.accounts.map((acc) => (
                    <option key={acc.igUserId} value={acc.igUserId}>
                      @{acc.username} ({acc.pageName})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#221F1C]/12 pt-4 sm:grid-cols-2">
            <div className="flex flex-col justify-between rounded-xl border border-[#221F1C]/12 bg-white p-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#221F1C]">
                  <Film className="h-3.5 w-3.5 text-[#B8893A]" />
                  <span>Reels Video Yayını</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#3D3832]">
                  Videoyu seçili anlatıcı sesi ve müzikle üretir, sunucuda ücretsiz
                  olarak Instagram MP4 (H.264/AAC) formatına çevirir ve Reels
                  açıklaması + hashtaglerle paylaşır.
                </p>
                <label className="mt-2.5 flex items-center gap-2 text-[11px] text-[#3D3832] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareReelsToFeed}
                    onChange={(e) => setShareReelsToFeed(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-[#221F1C]/30 accent-[#B8893A]"
                  />
                  <span>Reels&apos;i profil ana akışında (Feed) da göster</span>
                </label>
              </div>
              <button
                type="button"
                onClick={handlePublishReels}
                disabled={publishingMode !== 'idle'}
                className="mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#221F1C] px-4 py-2.5 text-xs font-medium text-[#F5F0E6] hover:bg-[#3D3832] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {publishingMode === 'reels' ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B8893A]" />
                    <span>Reels Yayınlanıyor...</span>
                  </>
                ) : (
                  <>
                    <Film className="h-3.5 w-3.5 text-[#B8893A]" />
                    <span>Reels Olarak Yayınla</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#221F1C]/12 bg-white p-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#221F1C]">
                  <Layers className="h-3.5 w-3.5 text-[#B8893A]" />
                  <span>Kaydırmalı Post (Carousel) Yayını</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#3D3832]">
                  Hazır olan {carouselSlideDataUrls.length} slaytı otomatik JPEG
                  formatına çevirerek Kaydırmalı Post açıklaması ve hashtaglerle tek
                  seferde Instagram&apos;da yayınlar.
                </p>
              </div>
              <button
                type="button"
                onClick={handlePublishCarousel}
                disabled={
                  publishingMode !== 'idle' || carouselSlideDataUrls.length < 2
                }
                className="mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#221F1C] bg-white px-4 py-2.5 text-xs font-medium text-[#221F1C] hover:bg-[#221F1C] hover:text-[#F5F0E6] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {publishingMode === 'carousel' ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#B8893A]" />
                    <span>Kaydırmalı Post Yayınlanıyor...</span>
                  </>
                ) : (
                  <>
                    <Layers className="h-3.5 w-3.5 text-[#B8893A]" />
                    <span>
                      Kaydırmalı Post Yayınla ({carouselSlideDataUrls.length} Slayt)
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Progress */}
      {publishingMode !== 'idle' && publishStageText && (
        <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
          <Loader2 className="h-4 w-4 animate-spin shrink-0 text-amber-800" />
          <span>{publishStageText}</span>
        </div>
      )}

      {/* Error Message */}
      {errorMsg && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50/80 px-4 py-3 text-xs leading-relaxed text-red-900"
        >
          {errorMsg}
        </div>
      )}

      {/* Published Confirmation */}
      {publishedResult && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-950">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>
              {publishedResult.kind === 'reels'
                ? "Reels videosu Instagram'da başarıyla yayınlandı."
                : "Kaydırmalı post Instagram'da başarıyla yayınlandı."}
            </span>
          </div>
          {publishedResult.permalink && (
            <a
              href={publishedResult.permalink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-emerald-900 underline underline-offset-2 hover:text-emerald-700"
            >
              <span>Instagram&apos;da Görüntüle</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      {/* Free Meta API Setup Guide */}
      {showSetupGuide && (
        <div className="mt-5 rounded-xl border border-[#221F1C]/12 bg-[#F5F0E6] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#221F1C]">
              Ücretsiz Meta Instagram Graph API Kurulumu (Tek Seferlik)
            </p>
            <span className="font-mono text-[11px] text-[#B8893A]">
              {status?.configured
                ? 'Anahtarlar Tanımlı'
                : 'Settings > Secrets Bekleniyor'}
            </span>
          </div>

          <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-stone-700 list-decimal pl-4">
            <li>
              Instagram hesabınızı ücretsiz olarak{' '}
              <strong className="font-semibold text-stone-900">
                Profesyonel (İşletme veya İçerik Üretici)
              </strong>{' '}
              hesaba geçirip bir Facebook Sayfasına bağlayın.
            </li>
            <li>
              <a
                href="https://developers.facebook.com/apps/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-amber-900 underline underline-offset-2 hover:text-amber-700"
              >
                Meta for Developers
              </a>{' '}
              panelinde ücretsiz bir uygulama oluşturun,{' '}
              <strong className="font-semibold text-stone-900">
                Facebook Login for Business / Instagram Graph API
              </strong>{' '}
              ürününü ekleyin ve{' '}
              <strong className="font-semibold text-stone-900">
                Valid OAuth Redirect URIs
              </strong>{' '}
              alanına aşağıdaki Callback URL&apos;sini yapıştırın:
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <code className="rounded-md border border-stone-200 bg-white px-2.5 py-1 font-mono text-[11px] text-stone-800 break-all">
                  {clientCallbackUrl}
                </code>
                <button
                  type="button"
                  onClick={() =>
                    onCopy(clientCallbackUrl, 'copy-ig-callback-url')
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
                >
                  {copiedId === 'copy-ig-callback-url' ? (
                    <>
                      <Check className="h-3 w-3 text-amber-700" />
                      <span>Kopyalandı</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>URL Kopyala</span>
                    </>
                  )}
                </button>
              </div>
            </li>
            <li>
              Meta uygulamanızın{' '}
              <code className="font-mono text-[11px]">App ID</code> ve{' '}
              <code className="font-mono text-[11px]">App Secret</code> değerlerini
              AI Studio{' '}
              <strong className="font-semibold text-stone-900">
                Settings &gt; Secrets
              </strong>{' '}
              alanına <code className="font-mono text-[11px]">META_APP_ID</code> ve{' '}
              <code className="font-mono text-[11px]">META_APP_SECRET</code> olarak
              ekleyin, ardından yukarıdaki{' '}
              <strong className="font-semibold text-stone-900">
                Instagram Hesabını Bağla
              </strong>{' '}
              düğmesine tıklayın.
            </li>
          </ol>
        </div>
      )}
    </div>
  );
}
