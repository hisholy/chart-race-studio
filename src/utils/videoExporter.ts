import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { ExportFormat } from '../types';

export interface SupportedVideoFormat {
  format: ExportFormat;
  mimeType: string;
  extension: string;
}

type AvcVideoEncoderConfig = VideoEncoderConfig & {
  avc?: { format?: 'avc' | 'annexb' };
};

export interface WebCodecsMp4ProbeResult {
  videoConfig: AvcVideoEncoderConfig;
  audioConfig: AudioEncoderConfig | null;
}

const MIME_CANDIDATES: Record<ExportFormat, { mimeType: string; extension: string }[]> = {
  mp4: [
    { mimeType: 'video/mp4;codecs=avc1.4D0028', extension: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1.640028', extension: 'mp4' },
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
  if (
    format === 'mp4' &&
    typeof VideoEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined'
  ) {
    return true;
  }
  if (typeof MediaRecorder === 'undefined') return false;
  return MIME_CANDIDATES[format].some((c) => MediaRecorder.isTypeSupported(c.mimeType));
}

export class WebCodecsMp4Exporter {
  private muxer: Muxer<ArrayBufferTarget> | null = null;
  private videoEncoder: VideoEncoder | null = null;
  private audioEncoder: AudioEncoder | null = null;
  private audioConfig: AudioEncoderConfig | null = null;
  private videoCodec = '';
  private fps = 30;
  private frameCount = 0;
  private audioSampleOffset = 0;
  private fatalError: Error | null = null;

  public static async probeConfig(
    width: number,
    height: number,
    fps = 30,
    bitrate = 6_000_000
  ): Promise<WebCodecsMp4ProbeResult | null> {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
      return null;
    }

    const codecCandidates = [
      'avc1.4d0028',
      'avc1.42e028',
      'avc1.640028',
      'avc1.4d002a',
      'avc1.64002a',
      'avc1.420028',
    ];

    let videoConfig: AvcVideoEncoderConfig | null = null;

    for (const codec of codecCandidates) {
      const configsToTry: AvcVideoEncoderConfig[] = [
        {
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
          latencyMode: 'realtime',
          avc: { format: 'avc' },
        },
        {
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
          latencyMode: 'realtime',
        },
        {
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
          avc: { format: 'avc' },
        },
        {
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
        },
      ];

      for (const cfg of configsToTry) {
        try {
          const support = await VideoEncoder.isConfigSupported(cfg);
          if (support.supported) {
            videoConfig = (support.config as AvcVideoEncoderConfig | undefined) ?? cfg;
            break;
          }
        } catch {
          // ignore unsupported candidate
        }
      }

      if (videoConfig) break;
    }

    if (!videoConfig) return null;

    let audioConfig: AudioEncoderConfig | null = null;
    if (typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
      for (const sampleRate of [44100, 48000]) {
        const candidate: AudioEncoderConfig = {
          codec: 'mp4a.40.2',
          sampleRate,
          numberOfChannels: 2,
          bitrate: 64_000,
        };
        try {
          const support = await AudioEncoder.isConfigSupported(candidate);
          if (support.supported) {
            audioConfig = support.config ?? candidate;
            break;
          }
        } catch {
          // ignore unsupported audio candidate
        }
      }
    }

    return { videoConfig, audioConfig };
  }

  public start(
    width: number,
    height: number,
    fps: number,
    videoConfig: AvcVideoEncoderConfig,
    audioConfig: AudioEncoderConfig | null
  ): void {
    this.abort();

    this.fps = Math.max(1, Math.round(fps));
    this.frameCount = 0;
    this.audioSampleOffset = 0;
    this.fatalError = null;
    this.audioConfig = audioConfig;
    this.videoCodec = videoConfig.codec;

    const muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: {
        codec: 'avc',
        width,
        height,
        frameRate: this.fps,
      },
      ...(audioConfig
        ? {
            audio: {
              codec: 'aac',
              numberOfChannels: audioConfig.numberOfChannels,
              sampleRate: audioConfig.sampleRate,
            },
          }
        : {}),
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });

    const defaultVideoDurationUs = Math.round(1_000_000 / this.fps);
    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        try {
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          const sanitizedMeta: EncodedVideoChunkMetadata | undefined = meta
            ? {
                ...meta,
                ...(meta.decoderConfig
                  ? {
                      decoderConfig: {
                        ...meta.decoderConfig,
                        colorSpace: {
                          primaries: 'bt709',
                          transfer: 'bt709',
                          matrix: 'bt709',
                          fullRange: false,
                        },
                      },
                    }
                  : {}),
              }
            : undefined;
          muxer.addVideoChunkRaw(
            data,
            chunk.type,
            chunk.timestamp,
            chunk.duration ?? defaultVideoDurationUs,
            sanitizedMeta
          );
        } catch (err) {
          this.fatalError =
            err instanceof Error ? err : new Error('MP4 映像データの書き込みに失敗しました');
        }
      },
      error: (err) => {
        this.fatalError =
          err instanceof Error ? err : new Error('MP4 映像エンコード中にエラーが発生しました');
      },
    });

    videoEncoder.configure(videoConfig);

    let audioEncoder: AudioEncoder | null = null;
    if (audioConfig) {
      const defaultAudioDurationUs = Math.round((1024 * 1_000_000) / audioConfig.sampleRate);
      audioEncoder = new AudioEncoder({
        output: (chunk) => {
          try {
            const data = new Uint8Array(chunk.byteLength);
            chunk.copyTo(data);
            // Safari は AudioEncoder の meta.description に esds 全体を入れて二重ラップを起こすため、
            // meta を渡さず mp4-muxer が生成する正規 2-byte AudioSpecificConfig を使用する
            muxer.addAudioChunkRaw(
              data,
              chunk.type,
              chunk.timestamp,
              chunk.duration ?? defaultAudioDurationUs
            );
          } catch (err) {
            this.fatalError =
              err instanceof Error ? err : new Error('MP4 音声データの書き込みに失敗しました');
          }
        },
        error: (err) => {
          this.fatalError =
            err instanceof Error ? err : new Error('MP4 音声エンコード中にエラーが発生しました');
        },
      });
      audioEncoder.configure(audioConfig);
    }

    this.muxer = muxer;
    this.videoEncoder = videoEncoder;
    this.audioEncoder = audioEncoder;
  }

  public async addCanvasFrame(canvas: HTMLCanvasElement, frameIndex: number): Promise<void> {
    if (this.fatalError) {
      throw this.fatalError;
    }
    const videoEncoder = this.videoEncoder;
    if (!videoEncoder || videoEncoder.state !== 'configured') {
      throw new Error('MP4 エンコーダが初期化されていません。');
    }

    while (
      videoEncoder.encodeQueueSize > 8 &&
      !this.fatalError &&
      videoEncoder.state === 'configured'
    ) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 8));
    }

    if (this.fatalError) {
      throw this.fatalError;
    }

    const timestamp = Math.round((frameIndex * 1_000_000) / this.fps);
    const duration = Math.round(1_000_000 / this.fps);
    const frame = new VideoFrame(canvas, { timestamp, duration });

    try {
      videoEncoder.encode(frame, { keyFrame: frameIndex % this.fps === 0 });
    } finally {
      frame.close();
    }

    this.frameCount++;

    if (this.audioEncoder && this.audioConfig) {
      await this.encodeSilentAudioUpTo(frameIndex + 1);
    }
  }

  private async encodeSilentAudioUpTo(frameCount: number): Promise<void> {
    const audioEncoder = this.audioEncoder;
    const audioConfig = this.audioConfig;
    if (!audioEncoder || !audioConfig || audioEncoder.state !== 'configured') return;

    const sampleRate = audioConfig.sampleRate;
    const numberOfChannels = audioConfig.numberOfChannels;
    const targetSamples = Math.ceil((frameCount / this.fps) * sampleRate);
    const chunkFrames = 1024;

    while (
      this.audioSampleOffset < targetSamples &&
      !this.fatalError &&
      audioEncoder.state === 'configured'
    ) {
      while (
        audioEncoder.encodeQueueSize > 16 &&
        !this.fatalError &&
        audioEncoder.state === 'configured'
      ) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 4));
      }
      if (this.fatalError || audioEncoder.state !== 'configured') break;

      const silence = new Float32Array(chunkFrames * numberOfChannels);
      const timestamp = Math.round((this.audioSampleOffset * 1_000_000) / sampleRate);
      const audioData = new AudioData({
        format: 'f32',
        sampleRate,
        numberOfFrames: chunkFrames,
        numberOfChannels,
        timestamp,
        data: silence,
      });

      try {
        audioEncoder.encode(audioData);
      } finally {
        audioData.close();
      }

      this.audioSampleOffset += chunkFrames;
    }
  }

  public async finish(): Promise<{ blob: Blob; extension: string; mimeType: string }> {
    const muxer = this.muxer;
    const videoEncoder = this.videoEncoder;
    const audioEncoder = this.audioEncoder;
    const frameCount = this.frameCount;
    const videoCodec = this.videoCodec;
    const fps = this.fps;

    if (!muxer || !videoEncoder) {
      throw new Error('MP4 録画が開始されていません。');
    }

    try {
      if (videoEncoder.state === 'configured') {
        await videoEncoder.flush();
      }
      if (videoEncoder.state !== 'closed') {
        videoEncoder.close();
      }
      this.videoEncoder = null;

      if (audioEncoder) {
        if (audioEncoder.state === 'configured') {
          await audioEncoder.flush();
        }
        if (audioEncoder.state !== 'closed') {
          audioEncoder.close();
        }
        this.audioEncoder = null;
      }

      if (this.fatalError) {
        throw this.fatalError;
      }

      muxer.finalize();
      const buffer = muxer.target.buffer;
      console.info('[ChartRaceStudio MP4]', {
        codec: videoCodec,
        fps,
        frames: frameCount,
        hasAudio: Boolean(audioEncoder),
        bytes: buffer.byteLength,
      });
      const blob = new Blob([buffer], { type: 'video/mp4' });
      return { blob, extension: 'mp4', mimeType: 'video/mp4' };
    } finally {
      this.cleanup();
    }
  }

  public abort(): void {
    try {
      if (this.videoEncoder && this.videoEncoder.state !== 'closed') {
        this.videoEncoder.close();
      }
    } catch {
      // ignore
    }
    try {
      if (this.audioEncoder && this.audioEncoder.state !== 'closed') {
        this.audioEncoder.close();
      }
    } catch {
      // ignore
    }
    this.cleanup();
  }

  private cleanup(): void {
    this.videoEncoder = null;
    this.audioEncoder = null;
    this.muxer = null;
    this.audioConfig = null;
    this.videoCodec = '';
    this.frameCount = 0;
    this.audioSampleOffset = 0;
    this.fatalError = null;
  }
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
