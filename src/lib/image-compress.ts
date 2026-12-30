// src/lib/image-compress.ts

export interface CompressImageOptions {
  maxDimension?: number;
  quality?: number;
  skipBelowBytes?: number;
  targetMaxBytes?: number;
}

const DEFAULT_MAX_DIMENSION = 1600;
const DEFAULT_QUALITY = 0.82;
const DEFAULT_SKIP_BELOW_BYTES = 400 * 1024;
const DEFAULT_TARGET_MAX_BYTES = 1.2 * 1024 * 1024;

interface DecodedImage {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}

async function decodeImageFile(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  return new Promise<DecodedImage>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Failed to decode image"));
    };
    img.src = objectUrl;
  });
}

function encodeCanvasToJpeg(
  decoded: DecodedImage,
  maxDim: number,
  quality: number
): Promise<Blob | null> {
  let targetW = decoded.width;
  let targetH = decoded.height;

  const maxSide = Math.max(targetW, targetH);
  if (maxSide > maxDim && maxSide > 0) {
    const ratio = maxDim / maxSide;
    targetW = Math.max(1, Math.round(targetW * ratio));
    targetH = Math.max(1, Math.round(targetH * ratio));
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);

  // Fill white background so transparent PNGs convert cleanly to JPEG
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, targetW, targetH);
  decoded.draw(ctx, targetW, targetH);

  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
  });
}

function toJpegFilename(originalName: string): string {
  const trimmed = originalName.trim() || "image";
  const withoutExt = trimmed.replace(/\.[^.]+$/, "");
  return `${withoutExt}.jpg`;
}

export async function compressImageFile(
  file: File,
  options: CompressImageOptions = {}
): Promise<File> {
  if (
    typeof window === "undefined" ||
    !file.type.startsWith("image/") ||
    file.type === "image/gif" ||
    file.type === "image/svg+xml"
  ) {
    return file;
  }

  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const quality = options.quality ?? DEFAULT_QUALITY;
  const skipBelowBytes = options.skipBelowBytes ?? DEFAULT_SKIP_BELOW_BYTES;
  const targetMaxBytes = options.targetMaxBytes ?? DEFAULT_TARGET_MAX_BYTES;

  let decoded: DecodedImage | null = null;
  try {
    decoded = await decodeImageFile(file);

    if (
      file.size <= skipBelowBytes &&
      decoded.width <= maxDimension &&
      decoded.height <= maxDimension
    ) {
      return file;
    }

    let blob = await encodeCanvasToJpeg(decoded, maxDimension, quality);
    if (!blob) return file;

    if (blob.size > targetMaxBytes) {
      const retryBlob = await encodeCanvasToJpeg(
        decoded,
        Math.min(maxDimension, 1280),
        Math.min(quality, 0.68)
      );
      if (retryBlob && retryBlob.size < blob.size) {
        blob = retryBlob;
      }
    }

    if (blob.size >= file.size) {
      return file;
    }

    return new File([blob], toJpegFilename(file.name), {
      type: "image/jpeg",
      lastModified: file.lastModified || Date.now(),
    });
  } catch {
    return file;
  } finally {
    decoded?.cleanup();
  }
}
