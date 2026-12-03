type CacheEntry =
  | { status: 'loading' }
  | { status: 'loaded'; image: HTMLImageElement; tainted: boolean; objectUrl?: string }
  | { status: 'error' };

export interface ImageGetOptions {
  cleanOnly?: boolean;
}

function isPublicExternalImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      host === 'wsrv.nl' ||
      host === 'images.weserv.nl'
    ) {
      return false;
    }
    if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
      return false;
    }
    const m172 = /^172\.(\d+)\./.exec(host);
    if (m172) {
      const second = Number(m172[1]);
      if (second >= 16 && second <= 31) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * アイコン・背景画像の非同期読み込みとキャッシュを管理する
 * 1. fetch(mode:'cors', cache:'no-store') → Blob URL（テーブル<img>とのHTTPキャッシュ衝突を回避）
 * 2. Image(crossOrigin='anonymous')
 * 3. (開発/プレビュー環境) /__image_proxy 経由の fetch → Blob URL
 * 4. (公開環境) wsrv.nl CORS 画像プロキシ経由の fetch → Blob URL
 * 5. プレビュー専用フォールバック (tainted: true)
 */
export class ImageCache {
  private cache = new Map<string, CacheEntry>();
  private onLoadCallbacks = new Set<() => void>();

  public subscribe(callback: () => void): () => void {
    this.onLoadCallbacks.add(callback);
    return () => {
      this.onLoadCallbacks.delete(callback);
    };
  }

  public get(url: string, options?: ImageGetOptions): HTMLImageElement | null {
    const trimmed = url.trim();
    if (!trimmed) return null;

    const existing = this.cache.get(trimmed);
    if (existing) {
      if (existing.status !== 'loaded') return null;
      if (options?.cleanOnly && existing.tainted) return null;
      return existing.image;
    }

    this.cache.set(trimmed, { status: 'loading' });
    const isHttp = /^https?:\/\//i.test(trimmed);

    if (isHttp) {
      void this.loadExternalChain(trimmed);
    } else {
      this.loadDirectImage(trimmed, false, false);
    }

    return null;
  }

  public hasTainted(urls: string[]): boolean {
    for (const raw of urls) {
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const entry = this.cache.get(trimmed);
      if (entry?.status === 'loaded' && entry.tainted) {
        return true;
      }
    }
    return false;
  }

  private notifyLoaded(): void {
    this.onLoadCallbacks.forEach((cb) => cb());
  }

  private async fetchAsBlobImage(
    cacheKey: string,
    fetchUrl: string,
    useCache = false
  ): Promise<boolean> {
    try {
      const res = await fetch(fetchUrl, {
        mode: 'cors',
        credentials: 'omit',
        cache: useCache ? 'default' : 'no-store',
        referrerPolicy: 'no-referrer',
      });
      if (!res.ok) return false;
      const blob = await res.blob();
      if (blob.size === 0) return false;

      const objectUrl = URL.createObjectURL(blob);
      const img = await new Promise<HTMLImageElement | null>((resolve) => {
        const el = new Image();
        el.onload = () => {
          if (el.naturalWidth > 0 && el.naturalHeight > 0) resolve(el);
          else resolve(null);
        };
        el.onerror = () => resolve(null);
        el.src = objectUrl;
      });

      if (!img) {
        URL.revokeObjectURL(objectUrl);
        return false;
      }

      this.cache.set(cacheKey, {
        status: 'loaded',
        image: img,
        tainted: false,
        objectUrl,
      });
      this.notifyLoaded();
      return true;
    } catch {
      return false;
    }
  }

  private async loadExternalChain(url: string): Promise<void> {
    // 1. 直接 CORS fetch → Blob URL
    if (await this.fetchAsBlobImage(url, url)) return;

    // 2. crossOrigin='anonymous' Image で再試行
    const corsImgOk = await this.loadDirectImageAsync(url, true);
    if (corsImgOk) return;

    // 3. 開発環境では Vite プロキシ経由で取得（CORS 非対応サーバー対策）
    if (import.meta.env.DEV) {
      const proxyUrl = `/__image_proxy?url=${encodeURIComponent(url)}`;
      if (await this.fetchAsBlobImage(url, proxyUrl, true)) return;
    }

    // 4. 公開環境（GitHub Pages 等の静的ホスティング）では CORS 対応画像プロキシ経由で取得
    if (isPublicExternalImageUrl(url)) {
      const wsrvUrl = `https://wsrv.nl/?url=${encodeURIComponent(url)}`;
      if (await this.fetchAsBlobImage(url, wsrvUrl, true)) return;
    }

    // 5. プレビュー表示用フォールバック（tainted: true、録画時は自動でスキップされる）
    this.loadDirectImage(url, false, true);
  }

  private loadDirectImageAsync(url: string, useCors: boolean): Promise<boolean> {
    return new Promise((resolve) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      if (useCors) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          this.cache.set(url, {
            status: 'loaded',
            image: img,
            tainted: /^https?:\/\//i.test(url) && !useCors,
          });
          this.notifyLoaded();
          resolve(true);
        } else {
          resolve(false);
        }
      };
      img.onerror = () => resolve(false);
      img.src = url;
    });
  }

  private loadDirectImage(url: string, useCors: boolean, markTainted: boolean): void {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    if (useCors) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        this.cache.set(url, {
          status: 'loaded',
          image: img,
          tainted: markTainted,
        });
        this.notifyLoaded();
      } else {
        this.cache.set(url, { status: 'error' });
      }
    };
    img.onerror = () => {
      this.cache.set(url, { status: 'error' });
    };
    img.src = url;
  }
}

export const sharedImageCache = new ImageCache();
