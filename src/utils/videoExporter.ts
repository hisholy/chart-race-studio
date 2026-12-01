import type { ExportFormat } from '../types';

export interface SupportedVideoFormat {
  format: ExportFormat;
  mimeType: string;
  extension: string;
}

const MIME_CANDIDATES: Record<ExportFormat, { mimeType: string; extension: string }[]> = {
  mp4: [
    { mimeType: 'video/mp4;codecs=avc1.42E01E', extension: 'mp4' },
    { mimeType: 'video/mp4;codecs=h264', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
  ],
  webm: [
    { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ],
};

export function resolveSupportedMimeType(preferred: ExportFormat): SupportedVideoFormat | null {
  if (typeof MediaRecorder === 'undefined') return null;

  const primaryList = MIME_CANDIDATES[preferred];
  for (const cand of primaryList) {
    if (MediaRecorder.isTypeSupported(cand.mimeType)) {
      return { format: preferred, ...cand };
    }
  }

  // 指定フォーマットがブラウザ未対応ならWebMまたはMP4へフォールバック
  const fallbackFormat: ExportFormat = preferred === 'mp4' ? 'webm' : 'mp4';
  for (const cand of MIME_CANDIDATES[fallbackFormat]) {
    if (MediaRecorder.isTypeSupported(cand.mimeType)) {
      return { format: fallbackFormat, ...cand };
    }
  }

  return null;
}

export function isFormatSupported(format: ExportFormat): boolean {
  if (typeof MediaRecorder === 'undefined') return false;
  return MIME_CANDIDATES[format].some((c) => MediaRecorder.isTypeSupported(c.mimeType));
}

export class CanvasVideoExporter {
  private recorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private stream: MediaStream | null = null;
  private resolvedFormat: SupportedVideoFormat | null = null;

  public start(
    canvas: HTMLCanvasElement,
    preferredFormat: ExportFormat,
    fps = 60
  ): SupportedVideoFormat {
    if (typeof canvas.captureStream !== 'function') {
      throw new Error('お使いのブラウザは Canvas の録画 (captureStream) に対応していません。');
    }

    const formatInfo = resolveSupportedMimeType(preferredFormat);
    if (!formatInfo) {
      throw new Error('お使いのブラウザは MediaRecorder による動画録画に対応していません。');
    }

    this.chunks = [];
    this.resolvedFormat = formatInfo;
    this.stream = canvas.captureStream(fps);

    this.recorder = new MediaRecorder(this.stream, {
      mimeType: formatInfo.mimeType,
      videoBitsPerSecond: 8_000_000,
    });

    this.recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.recorder.start(100);
    return formatInfo;
  }

  public stop(): Promise<{ blob: Blob; extension: string; mimeType: string }> {
    return new Promise((resolve, reject) => {
      const recorder = this.recorder;
      const formatInfo = this.resolvedFormat;

      if (!recorder || !formatInfo) {
        reject(new Error('録画が開始されていません。'));
        return;
      }

      if (recorder.state === 'inactive') {
        const blob = new Blob(this.chunks, { type: formatInfo.mimeType });
        this.cleanup();
        resolve({ blob, extension: formatInfo.extension, mimeType: formatInfo.mimeType });
        return;
      }

      recorder.onstop = () => {
        const blob = new Blob(this.chunks, { type: formatInfo.mimeType });
        this.cleanup();
        resolve({ blob, extension: formatInfo.extension, mimeType: formatInfo.mimeType });
      };

      recorder.onerror = () => {
        this.cleanup();
        reject(new Error('動画の録画中にエラーが発生しました。'));
      };

      recorder.stop();
    });
  }

  public abort(): void {
    try {
      if (this.recorder && this.recorder.state !== 'inactive') {
        this.recorder.stop();
      }
    } catch {
      // ignore
    }
    this.cleanup();
  }

  private cleanup(): void {
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
    }
    this.stream = null;
    this.recorder = null;
    this.chunks = [];
  }
}

export function triggerVideoDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
