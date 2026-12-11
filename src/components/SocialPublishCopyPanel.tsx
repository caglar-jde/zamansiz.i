import {useMemo, useState} from 'react';
import {ArrowLeftRight, Check, Copy, Hash, RotateCcw, Sparkles} from 'lucide-react';
import {
  analyzeHashtagList,
  convertHashtagsByOrthography,
  normalizeHashtag,
  toAsciiTurkishHashtag,
  type GeneratedSocialCopy,
  type HashtagOrthographyMode,
} from '../utils/socialCopyGenerator';

interface SocialPublishCopyPanelProps {
  videoTitle: string;
  generatedCopy: GeneratedSocialCopy;
  customReelsCaption: string;
  customCarouselCaption: string;
  customHashtagsText: string;
  onChangeReelsCaption: (value: string) => void;
  onChangeCarouselCaption: (value: string) => void;
  onChangeHashtagsText: (value: string) => void;
  onResetAll: () => void;
  copiedId: string | null;
  onCopy: (text: string, id: string) => void;
}

export function SocialPublishCopyPanel({
  videoTitle,
  generatedCopy,
  customReelsCaption,
  customCarouselCaption,
  customHashtagsText,
  onChangeReelsCaption,
  onChangeCarouselCaption,
  onChangeHashtagsText,
  onResetAll,
  copiedId,
  onCopy,
}: SocialPublishCopyPanelProps) {
  const [activeTab, setActiveTab] = useState<'reels' | 'carousel'>('reels');
  const [showAnalyzer, setShowAnalyzer] = useState<boolean>(true);

  const effectiveReelsCaption =
    customReelsCaption.trim() !== ''
      ? customReelsCaption
      : generatedCopy.reelsCaption;
  const effectiveCarouselCaption =
    customCarouselCaption.trim() !== ''
      ? customCarouselCaption
      : generatedCopy.carouselCaption;
  const effectiveHashtagLine =
    customHashtagsText.trim() !== ''
      ? customHashtagsText.trim()
      : generatedCopy.hashtagLine;

  const activeCaption =
    activeTab === 'reels' ? effectiveReelsCaption : effectiveCarouselCaption;

  const parsedHashtags = useMemo(() => {
    const rawTokens = effectiveHashtagLine
      .split(/[\s,]+/)
      .map((t) => normalizeHashtag(t))
      .filter((t): t is string => Boolean(t));
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const tok of rawTokens) {
      if (!seen.has(tok)) {
        seen.add(tok);
        unique.push(tok);
      }
    }
    return unique;
  }, [effectiveHashtagLine]);

  const orthographyAnalyses = useMemo(
    () => analyzeHashtagList(parsedHashtags),
    [parsedHashtags],
  );

  const duplicateRootPairs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tag of parsedHashtags) {
      const ascii = toAsciiTurkishHashtag(tag);
      counts.set(ascii, (counts.get(ascii) ?? 0) + 1);
    }
    return Array.from(counts.values()).some((c) => c > 1);
  }, [parsedHashtags]);

  const applyOrthographyMode = (mode: HashtagOrthographyMode) => {
    const converted = convertHashtagsByOrthography(parsedHashtags, mode);
    if (converted.length > 0) {
      onChangeHashtagsText(converted.join(' '));
    }
  };

  const toggleSingleTagVariant = (currentTag: string, nextTag: string) => {
    const nextList = parsedHashtags.map((t) =>
      t === currentTag ? nextTag : t,
    );
    const deduped: string[] = [];
    const seen = new Set<string>();
    for (const t of nextList) {
      if (!seen.has(t)) {
        seen.add(t);
        deduped.push(t);
      }
    }
    onChangeHashtagsText(deduped.join(' '));
  };

  const fullPublishText = `${activeCaption.trim()}\n\n${effectiveHashtagLine}`.trim();
  const hasCustomEdits =
    customReelsCaption.trim() !== '' ||
    customCarouselCaption.trim() !== '' ||
    customHashtagsText.trim() !== '';

  return (
    <div
      id="paylasim-metni"
      className="mt-10 rounded-2xl border border-stone-200 bg-[#FAF7F0] p-6"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-amber-800">
            Paylaşım Paketi · {videoTitle}
          </p>
          <h3 className="mt-1 font-display text-2xl font-semibold tracking-tight text-stone-950">
            Paylaşım Açıklaması &amp; Hashtagler
          </h3>
          <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-stone-600">
            Reels ve Kaydırmalı Post için konuyla uyumlu ayrı paylaşım açıklamaları
            ve etiketler hazır. Dilediğiniz satırı düzenleyip tek tıkla
            kopyalayabilirsiniz.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasCustomEdits && (
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Önerilene Dön</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onCopy(fullPublishText, `copy-social-full-${activeTab}`)
            }
            className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedId === `copy-social-full-${activeTab}` ? (
              <>
                <Check className="h-3.5 w-3.5 text-amber-400" />
                <span>Açıklama + Hashtag Kopyalandı</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-amber-400" />
                <span>Açıklama + Hashtag Kopyala</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Format Tabs: Reels vs Carousel */}
      <div
        role="tablist"
        aria-label="Paylaşım açıklaması formatı"
        className="mt-5 inline-flex rounded-xl border border-stone-200 bg-white p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'reels'}
          onClick={() => setActiveTab('reels')}
          className={`rounded-lg px-4 py-2 text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'reels'
              ? 'bg-stone-900 text-white'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          Reels Açıklaması
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'carousel'}
          onClick={() => setActiveTab('carousel')}
          className={`rounded-lg px-4 py-2 text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'carousel'
              ? 'bg-stone-900 text-white'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          Kaydırmalı Post Açıklaması
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Editable Caption Area */}
        <div className="lg:col-span-7">
          <div className="flex items-center justify-between">
            <label
              htmlFor="social-publish-caption"
              className="text-xs font-semibold text-stone-900"
            >
              {activeTab === 'reels'
                ? 'Reels Video Açıklaması'
                : 'Kaydırmalı Post (Carousel) Açıklaması'}
            </label>
            <span className="font-mono text-[11px] text-stone-500 tabular-nums">
              {activeCaption.trim().length} karakter
            </span>
          </div>

          <textarea
            id="social-publish-caption"
            rows={7}
            value={activeCaption}
            onChange={(e) => {
              if (activeTab === 'reels') {
                onChangeReelsCaption(e.target.value);
              } else {
                onChangeCarouselCaption(e.target.value);
              }
            }}
            className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-3 text-xs leading-relaxed text-stone-800 focus:border-amber-700 focus:outline-none"
          />

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-stone-500">
              {activeTab === 'reels'
                ? 'İzleyicinin videoyu kaydetmesini ve yorum bırakmasını teşvik eder.'
                : 'Kaydırmalı kartlardaki özet başlıkları öne çıkararak sona kadar kaydırmayı destekler.'}
            </p>
            <button
              type="button"
              onClick={() =>
                onCopy(activeCaption.trim(), `copy-social-caption-${activeTab}`)
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50 transition-colors cursor-pointer"
            >
              {copiedId === `copy-social-caption-${activeTab}` ? (
                <>
                  <Check className="h-3.5 w-3.5 text-amber-700" />
                  <span>Açıklama Kopyalandı</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Sadece Açıklamayı Kopyala</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Curated Topic Hashtags */}
        <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Hash className="h-3.5 w-3.5 text-[#B8893A]" />
                <label
                  htmlFor="social-publish-hashtags"
                  className="text-xs font-semibold text-[#221F1C]"
                >
                  Konuya Özel Hashtagler
                </label>
              </div>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  parsedHashtags.length > 5
                    ? 'font-semibold text-red-700'
                    : 'text-[#3D3832]'
                }`}
              >
                {parsedHashtags.length} / 5 etiket
              </span>
            </div>

            {parsedHashtags.length > 5 && (
              <p className="mt-1.5 text-[11px] text-red-700">
                Instagram tek gönderide en fazla 5 hashtag kabul eder.
              </p>
            )}

            {duplicateRootPairs && (
              <p className="mt-1.5 text-[11px] text-amber-800">
                Aynı kelimenin hem Türkçe hem ASCII hali birlikte yazılmış. 5
                etiket hakkından tasarruf etmek için alttaki modlardan birini seçin.
              </p>
            )}

            <div className="mt-3 flex flex-wrap gap-1.5">
              {parsedHashtags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onCopy(tag, `copy-tag-${tag}`)}
                  title="Etiketi kopyala"
                  className="inline-flex items-center rounded-md border border-stone-200 bg-[#F5F0E6] px-2 py-1 font-mono text-[11px] text-[#221F1C] hover:border-[#B8893A] hover:text-[#B8893A] transition-colors cursor-pointer"
                >
                  {copiedId === `copy-tag-${tag}` ? '✓ ' : ''}
                  {tag}
                </button>
              ))}
            </div>

            {/* Yazım Stratejisi Modları */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyOrthographyMode('balanced')}
                className="inline-flex items-center gap-1 rounded-md border border-[#B8893A]/50 bg-[#F5F0E6] px-2.5 py-1 text-[11px] font-medium text-[#221F1C] hover:border-[#B8893A] hover:bg-[#B8893A]/15 transition-colors cursor-pointer"
              >
                <Sparkles className="h-3 w-3 text-[#B8893A]" />
                <span>Önerilen Denge</span>
              </button>
              <button
                type="button"
                onClick={() => applyOrthographyMode('tr')}
                className="rounded-md border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#3D3832] hover:border-[#221F1C] hover:text-[#221F1C] transition-colors cursor-pointer"
              >
                Türkçe (ç,ğ,ı,ö,ş,ü)
              </button>
              <button
                type="button"
                onClick={() => applyOrthographyMode('ascii')}
                className="rounded-md border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#3D3832] hover:border-[#221F1C] hover:text-[#221F1C] transition-colors cursor-pointer"
              >
                ASCII (c,g,i,o,s,u)
              </button>
            </div>

            <textarea
              id="social-publish-hashtags"
              rows={3}
              value={effectiveHashtagLine}
              onChange={(e) => onChangeHashtagsText(e.target.value)}
              aria-label="Hashtag metni"
              className="mt-3 w-full rounded-lg border border-stone-200 bg-[#F5F0E6]/60 px-3 py-2 font-mono text-[11px] leading-relaxed text-[#221F1C] focus:border-[#B8893A] focus:outline-none"
            />
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowAnalyzer((prev) => !prev)}
              className="text-[11px] font-medium text-[#B8893A] hover:underline cursor-pointer"
            >
              {showAnalyzer
                ? 'Türkçe / ASCII Analizini Gizle'
                : 'Türkçe vs ASCII Analizini Göster'}
            </button>

            <button
              type="button"
              onClick={() =>
                onCopy(effectiveHashtagLine, 'copy-social-hashtags-only')
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50 transition-colors cursor-pointer"
            >
              {copiedId === 'copy-social-hashtags-only' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-amber-700" />
                  <span>Hashtagler Kopyalandı</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Sadece Hashtagleri Kopyala</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Turkish vs ASCII Hashtag Analyzer */}
      {showAnalyzer && orthographyAnalyses.length > 0 && (
        <div
          data-testid="hashtag-orthography-analyzer"
          className="mt-5 rounded-xl border border-[#B8893A]/30 bg-white p-4"
        >
          <div className="flex flex-col justify-between gap-2 border-b border-stone-100 pb-3 sm:flex-row sm:items-center">
            <div>
              <h4 className="text-xs font-semibold text-[#221F1C]">
                Türkçe vs ASCII Karakter Analizi (#gölge vs #golge)
              </h4>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#3D3832]">
                Instagram Türkçe karakterli ve ASCII etiketleri iki ayrı arama sayfası olarak işler.
                Çakışma riski olan veya niş kalitesi yüksek kelimelerde (<span className="font-mono font-medium">#gölge, #ölüm, #aşk</span>) Türkçe yazım önerilir; ikisini birden koyup 5 hakkı harcamayın.
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {orthographyAnalyses.map((item) => {
              const isUsingRecommended = item.inputTag === item.recommendedForm;
              const swapTarget =
                item.inputTag === item.trForm ? item.asciiForm : item.trForm;

              return (
                <div
                  key={item.inputTag}
                  className="flex flex-col justify-between rounded-lg border border-stone-200 bg-[#FAF7F0]/75 p-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-semibold text-[#221F1C]">
                          {item.inputTag}
                        </span>
                        {item.hasDifference && (
                          <span className="font-mono text-[10px] text-stone-500">
                            ⇄ {swapTarget}
                          </span>
                        )}
                      </div>

                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          isUsingRecommended
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-50 text-amber-900 border border-amber-200'
                        }`}
                      >
                        {isUsingRecommended
                          ? 'Önerilen Seçili'
                          : `Öneri: ${item.recommendedForm}`}
                      </span>
                    </div>

                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#3D3832]">
                      {item.reason}
                    </p>
                  </div>

                  {item.hasDifference && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-stone-200/70 pt-2">
                      <span className="text-[10px] text-stone-500">
                        {item.collisionRisk === 'high'
                          ? 'Yüksek çakışma riski — Türkçe önerilir'
                          : item.recommendedStyle === 'ascii'
                            ? 'Yüksek mobil arama hacmi (ASCII)'
                            : 'Yüksek niş kaydetme kalitesi (TR)'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          toggleSingleTagVariant(item.inputTag, swapTarget)
                        }
                        className="inline-flex items-center gap-1 rounded border border-[#B8893A]/50 bg-white px-2 py-0.5 font-mono text-[10px] font-medium text-[#221F1C] hover:border-[#B8893A] hover:text-[#B8893A] transition-colors cursor-pointer shrink-0"
                      >
                        <ArrowLeftRight className="h-2.5 w-2.5" />
                        <span>{swapTarget} yap</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
