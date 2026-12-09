export function isDataImageUrl(value: string): boolean {
  return value.trim().startsWith('data:image/');
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      if (result) {
        resolve(result);
      } else {
        reject(new Error('Failed to read image file'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        reject(new Error('Invalid image dimensions'));
      }
    };
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = src;
  });
}

function hasTransparentPixels(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  const { data } = ctx.getImageData(0, 0, width, height);
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 250) {
      return true;
    }
  }
  return false;
}

export async function readImageFileAsDataUrl(
  file: File,
  options?: { maxDimension?: number; quality?: number }
): Promise<string> {
  const maxDimension = options?.maxDimension ?? 160;
  const quality = options?.quality ?? 0.85;

  if (file.type === 'image/svg+xml') {
    return readFileAsDataUrl(file);
  }

  let objectUrl: string | null = null;
  try {
    objectUrl = URL.createObjectURL(file);
    const img = await loadImageElement(objectUrl);

    const maxNatural = Math.max(img.naturalWidth, img.naturalHeight);
    const scale = maxNatural > 0 ? Math.min(1, maxDimension / maxNatural) : 1;
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return await readFileAsDataUrl(file);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const isTransparent = hasTransparentPixels(ctx, targetW, targetH);
    const webpUrl = canvas.toDataURL('image/webp', quality);

    let encodedUrl: string;
    if (isTransparent) {
      const pngUrl = canvas.toDataURL('image/png');
      encodedUrl =
        webpUrl.startsWith('data:image/webp') && webpUrl.length < pngUrl.length ? webpUrl : pngUrl;
    } else {
      const jpegUrl = canvas.toDataURL('image/jpeg', quality);
      encodedUrl =
        webpUrl.startsWith('data:image/webp') && webpUrl.length < jpegUrl.length
          ? webpUrl
          : jpegUrl;
    }

    if (scale === 1) {
      const originalUrl = await readFileAsDataUrl(file);
      return originalUrl.length <= encodedUrl.length ? originalUrl : encodedUrl;
    }

    return encodedUrl;
  } catch {
    return readFileAsDataUrl(file);
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
