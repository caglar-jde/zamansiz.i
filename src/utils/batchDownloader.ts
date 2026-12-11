import JSZip from 'jszip';
import {toEnglishAsciiSlug} from './filenameUtils';

export async function sourceToBlob(source: string | Blob): Promise<Blob> {
  if (source instanceof Blob) {
    return source;
  }
  const resp = await fetch(source);
  if (!resp.ok) {
    throw new Error('Dosya indirilemedi.');
  }
  return resp.blob();
}

export async function triggerSingleBlobDownload(
  source: string | Blob,
  filename: string,
): Promise<void> {
  const blob = await sourceToBlob(source);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 6000);
}

export interface BatchDownloadAsset {
  filename: string;
  source: string | Blob;
}

export async function createAssetsZipBlob(
  assets: BatchDownloadAsset[],
): Promise<Blob> {
  const zip = new JSZip();
  for (let i = 0; i < assets.length; i += 1) {
    const asset = assets[i];
    const blob = await sourceToBlob(asset.source);
    zip.file(asset.filename, blob);
  }

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: {level: 6},
  });
}

/**
 * Packages multiple slides or scene images into a single clean .zip archive.
 * Solves mobile browser restrictions that drop or overwrite multi-file sequential downloads.
 */
export async function downloadAssetsAsZip(options: {
  assets: BatchDownloadAsset[];
  zipFilename: string;
}): Promise<void> {
  const {assets, zipFilename} = options;
  if (assets.length === 0) return;

  const zipBlob = await createAssetsZipBlob(assets);
  await triggerSingleBlobDownload(zipBlob, zipFilename);
}

export function canUseNativeFileShare(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  );
}

/**
 * Shares multiple PNG/JPG files via iOS/Android native share sheet so mobile users
 * can tap "Save Images" / "Save to Files" / "Google Drive" in one atomic action.
 * Returns true if shared natively, false if unsupported (caller should fall back to ZIP).
 */
export async function tryShareBatchFiles(options: {
  assets: BatchDownloadAsset[];
  title: string;
}): Promise<boolean> {
  if (!canUseNativeFileShare() || options.assets.length === 0) {
    return false;
  }

  try {
    const files: File[] = [];
    for (const asset of options.assets) {
      const blob = await sourceToBlob(asset.source);
      const mimeType =
        blob.type ||
        (asset.filename.endsWith('.png')
          ? 'image/png'
          : asset.filename.endsWith('.mp4')
            ? 'video/mp4'
            : 'image/jpeg');
      files.push(new File([blob], asset.filename, {type: mimeType}));
    }

    if (!navigator.canShare({files})) {
      return false;
    }

    await navigator.share({
      title: options.title,
      files,
    });
    return true;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return true;
    }
    return false;
  }
}

export function buildCarouselZipFilename(asciiSlug: string): string {
  const safeSlug = toEnglishAsciiSlug(asciiSlug, 'zamansiz-carousel');
  return `${safeSlug}-carousel-slides.zip`;
}

export function buildScenesZipFilename(asciiSlug: string): string {
  const safeSlug = toEnglishAsciiSlug(asciiSlug, 'zamansiz-scenes');
  return `${safeSlug}-scenes.zip`;
}
