import { createFile, MP4BoxBuffer, type ISOFile, type Movie } from 'mp4box';

export interface DriveMseCallbacks {
  onLog?: (msg: string) => void;
  onFatalError?: (errMsg: string) => void;
}

export interface DriveMseController {
  destroy: () => void;
}

const PROBE_CHUNK_BYTES = 64 * 1024; // 64 KiB initial box header probe
const MOOV_CHUNK_BYTES = 3 * 1024 * 1024; // 3 MiB chunks for locating/fetching moov
const STREAM_CHUNK_BYTES = 1.5 * 1024 * 1024; // 1.5 MiB chunks for streaming mdat
const MAX_BUFFERED_AHEAD_SECONDS = 25;

interface TrackBufferState {
  id: number;
  sb: SourceBuffer;
  queue: ArrayBuffer[];
  ended: boolean;
}

function parseTotalFromContentRange(header: string | null): number {
  if (!header) return 0;
  const parts = header.split('/');
  if (parts.length !== 2) return 0;
  const total = Number(parts[1]);
  return Number.isFinite(total) && total > 0 ? total : 0;
}

export function attachDriveMsePlayer(
  videoEl: HTMLVideoElement,
  streamUrl: string,
  callbacks: DriveMseCallbacks = {}
): DriveMseController {
  let destroyed = false;
  let generation = 0;
  let activeFetchAbort: AbortController | null = null;
  let wakeSleep: (() => void) | null = null;
  let objectUrl: string | null = null;
  let mediaSource: MediaSource | null = null;
  let mp4boxfile: ISOFile | null = null;
  let totalSize = 0;

  const trackStates = new Map<number, TrackBufferState>();

  const log = (msg: string) => {
    callbacks.onLog?.(msg);
  };

  const sleepInterruptible = (ms: number) =>
    new Promise<void>((resolve) => {
      if (destroyed) {
        resolve();
        return;
      }
      let timer: ReturnType<typeof setTimeout> | null = null;
      const done = () => {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        if (wakeSleep === done) {
          wakeSleep = null;
        }
        resolve();
      };
      wakeSleep = done;
      timer = setTimeout(done, ms);
    });

  const wakeWaiters = () => {
    if (wakeSleep) {
      const fn = wakeSleep;
      wakeSleep = null;
      fn();
    }
  };

  const fetchRange = async (
    start: number,
    end: number,
    signal: AbortSignal
  ): Promise<{ buffer: ArrayBuffer; total: number; contentType: string }> => {
    const resp = await fetch(streamUrl, {
      method: 'GET',
      credentials: 'same-origin',
      headers: {
        Range: `bytes=${start}-${end}`,
      },
      signal,
    });

    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (!resp.ok && resp.status !== 206) {
      throw new Error(`HTTP ${resp.status} ao carregar trecho do vídeo`);
    }
    if (ct.includes('text/html') || ct.includes('pdf') || ct.includes('image')) {
      throw new Error(`Tipo de conteúdo inválido recebido do servidor (${ct})`);
    }

    const total = parseTotalFromContentRange(resp.headers.get('content-range'));
    const buffer = await resp.arrayBuffer();
    return { buffer, total, contentType: ct };
  };

  const flushTrackQueue = (trackId: number) => {
    if (destroyed || !mediaSource || mediaSource.readyState !== 'open') return;
    const state = trackStates.get(trackId);
    if (!state || state.sb.updating) return;

    if (state.queue.length === 0) {
      maybeEndStream();
      return;
    }

    const nextBuf = state.queue[0];
    try {
      state.queue.shift();
      state.sb.appendBuffer(nextBuf);
    } catch (err: any) {
      if (err?.name === 'QuotaExceededError') {
        state.queue.unshift(nextBuf);
        const removeEnd = Math.max(0, videoEl.currentTime - 25);
        if (removeEnd > 0.5 && !state.sb.updating) {
          try {
            state.sb.remove(0, removeEnd);
            return;
          } catch {
            // ignore remove failures
          }
        }
      }
      log(`Aviso MSE ao anexar segmento na trilha ${trackId}: ${err?.message || err}`);
    }
  };

  const maybeEndStream = () => {
    if (destroyed || !mediaSource || mediaSource.readyState !== 'open') return;
    if (trackStates.size === 0) return;
    for (const state of trackStates.values()) {
      if (!state.ended || state.queue.length > 0 || state.sb.updating) {
        return;
      }
    }
    try {
      mediaSource.endOfStream();
    } catch {
      // ignore if state changed
    }
  };

  const isTimeBuffered = (t: number): boolean => {
    if (trackStates.size === 0) return false;
    for (const state of trackStates.values()) {
      let found = false;
      try {
        const b = state.sb.buffered;
        for (let i = 0; i < b.length; i++) {
          if (t >= b.start(i) - 0.25 && t <= b.end(i) + 0.25) {
            found = true;
            break;
          }
        }
      } catch {
        return false;
      }
      if (!found) return false;
    }
    return true;
  };

  const getMinBufferedAhead = (): number => {
    if (trackStates.size === 0) return 0;
    const now = videoEl.currentTime || 0;
    let minAhead = Infinity;
    for (const state of trackStates.values()) {
      let trackEnd = now;
      try {
        const b = state.sb.buffered;
        for (let i = 0; i < b.length; i++) {
          if (now >= b.start(i) - 1 && b.end(i) > trackEnd) {
            trackEnd = b.end(i);
          }
        }
      } catch {
        return 0;
      }
      minAhead = Math.min(minAhead, Math.max(0, trackEnd - now));
    }
    return Number.isFinite(minAhead) ? minAhead : 0;
  };

  const totalQueuedSegments = (): number => {
    let count = 0;
    for (const state of trackStates.values()) {
      count += state.queue.length;
    }
    return count;
  };

  const streamFromTime = async (targetTime: number) => {
    if (destroyed || !mp4boxfile || totalSize <= 0) return;

    const myGen = ++generation;
    if (activeFetchAbort) {
      activeFetchAbort.abort();
      activeFetchAbort = null;
    }
    wakeWaiters();

    const controller = new AbortController();
    activeFetchAbort = controller;

    for (const state of trackStates.values()) {
      state.queue = [];
      state.ended = false;
    }

    const seekInfo = mp4boxfile.seek(Math.max(0, targetTime), true);
    let cursor = Number.isFinite(seekInfo?.offset) && seekInfo.offset >= 0 ? seekInfo.offset : 0;
    log(`Iniciando streaming MSE a partir de ${Math.round(seekInfo?.time || 0)}s (byte ${cursor}).`);

    try {
      while (!destroyed && myGen === generation && cursor < totalSize) {
        while (
          !destroyed &&
          myGen === generation &&
          (getMinBufferedAhead() > MAX_BUFFERED_AHEAD_SECONDS || totalQueuedSegments() > 10)
        ) {
          await sleepInterruptible(350);
        }
        if (destroyed || myGen !== generation) return;

        const end = Math.min(totalSize - 1, cursor + STREAM_CHUNK_BYTES - 1);
        const { buffer } = await fetchRange(cursor, end, controller.signal);
        if (destroyed || myGen !== generation) return;

        const mp4Buf = MP4BoxBuffer.fromArrayBuffer(buffer, cursor);
        mp4boxfile.appendBuffer(mp4Buf, end >= totalSize - 1);
        cursor = end + 1;

        if (cursor >= totalSize) {
          mp4boxfile.flush();
          for (const state of trackStates.values()) {
            state.ended = true;
            flushTrackQueue(state.id);
          }
        }
      }
    } catch (err: any) {
      if (destroyed || myGen !== generation || err?.name === 'AbortError') {
        return;
      }
      log(`Erro no streaming MSE: ${err?.message || err}`);
      callbacks.onFatalError?.(err?.message || 'Falha no streaming progressivo do vídeo.');
    }
  };

  const onSeeking = () => {
    if (destroyed || !mp4boxfile) return;
    if (!isTimeBuffered(videoEl.currentTime)) {
      streamFromTime(videoEl.currentTime);
    } else {
      wakeWaiters();
    }
  };

  const onTimeUpdate = () => {
    if (!destroyed && getMinBufferedAhead() < MAX_BUFFERED_AHEAD_SECONDS / 2) {
      wakeWaiters();
    }
  };

  const init = async () => {
    if (typeof window === 'undefined' || !('MediaSource' in window)) {
      callbacks.onFatalError?.('Navegador sem suporte a MediaSource Extensions.');
      return;
    }

    const controller = new AbortController();
    activeFetchAbort = controller;

    try {
      mediaSource = new MediaSource();
      objectUrl = URL.createObjectURL(mediaSource);

      const sourceOpenPromise = new Promise<void>((resolve, reject) => {
        if (!mediaSource) return reject(new Error('MediaSource indisponível'));
        const onOpen = () => {
          mediaSource?.removeEventListener('sourceopen', onOpen);
          resolve();
        };
        mediaSource.addEventListener('sourceopen', onOpen);
      });

      videoEl.src = objectUrl;
      videoEl.addEventListener('seeking', onSeeking);
      videoEl.addEventListener('timeupdate', onTimeUpdate);

      mp4boxfile = createFile();
      let readyMovieInfo: Movie | null = null;

      mp4boxfile.onError = (mod: string, msg: string) => {
        log(`MP4Box (${mod}): ${msg}`);
      };

      mp4boxfile.onReady = (info: Movie) => {
        readyMovieInfo = info;
      };

      // 1. Fetch initial 64 KiB (ftyp + mdat box header)
      const head = await fetchRange(0, PROBE_CHUNK_BYTES - 1, controller.signal);
      if (destroyed) return;
      totalSize = head.total || head.buffer.byteLength;

      let cursor = mp4boxfile.appendBuffer(MP4BoxBuffer.fromArrayBuffer(head.buffer, 0));

      // 2. Follow next box offset directly to moov (even when moov is at the end of a 1.5GB file)
      while (!destroyed && !readyMovieInfo && Number.isFinite(cursor) && cursor >= 0 && cursor < totalSize) {
        const end = Math.min(totalSize - 1, cursor + MOOV_CHUNK_BYTES - 1);
        const chunk = await fetchRange(cursor, end, controller.signal);
        if (destroyed) return;
        const next = mp4boxfile.appendBuffer(MP4BoxBuffer.fromArrayBuffer(chunk.buffer, cursor));
        if (!Number.isFinite(next) || next === cursor) break;
        cursor = next;
      }

      if (destroyed) return;
      if (!readyMovieInfo) {
        throw new Error('Não foi possível localizar os metadados MP4 (moov) deste arquivo.');
      }

      const info = readyMovieInfo as Movie;
      await sourceOpenPromise;
      if (destroyed || !mediaSource || mediaSource.readyState !== 'open') return;

      if (Number.isFinite(info.duration) && info.timescale > 0) {
        const durSec = info.duration / info.timescale;
        if (durSec > 0) {
          try {
            mediaSource.duration = durSec;
          } catch {
            // ignore duration set error if closing
          }
        }
      }

      const selectedTracks = [
        info.videoTracks?.[0],
        info.audioTracks?.[0],
      ].filter((t): t is NonNullable<typeof t> => Boolean(t));

      if (selectedTracks.length === 0) {
        throw new Error('Nenhuma trilha de áudio ou vídeo compatível encontrada no arquivo.');
      }

      for (const track of selectedTracks) {
        const prefix = track.type === 'audio' ? 'audio/mp4' : 'video/mp4';
        const mime = `${prefix}; codecs="${track.codec}"`;
        if (!MediaSource.isTypeSupported(mime)) {
          log(`Codec não suportado no MediaSource: ${mime}`);
          continue;
        }
        const sb = mediaSource.addSourceBuffer(mime);
        const state: TrackBufferState = {
          id: track.id,
          sb,
          queue: [],
          ended: false,
        };
        trackStates.set(track.id, state);
        sb.addEventListener('updateend', () => flushTrackQueue(track.id));
        mp4boxfile.setSegmentOptions(track.id, track.id, {
          nbSamples: track.type === 'audio' ? 60 : 30,
        });
      }

      if (trackStates.size === 0) {
        throw new Error('Os codecs deste vídeo não são suportados pelo reprodutor MSE.');
      }

      mp4boxfile.onSegment = (trackId: number, _user: any, buffer: ArrayBuffer, nextSample: number, last: boolean) => {
        if (destroyed) return;
        const state = trackStates.get(trackId);
        if (!state) return;
        state.queue.push(buffer.slice(0));
        if (last) {
          state.ended = true;
        }
        flushTrackQueue(trackId);
        try {
          mp4boxfile?.releaseUsedSamples(trackId, nextSample);
        } catch {
          // ignore
        }
      };

      const initSegs = mp4boxfile.initializeSegmentation('per-track');
      for (const initSeg of initSegs) {
        const state = trackStates.get(initSeg.id);
        if (state && initSeg.buffer) {
          state.queue.push(initSeg.buffer.slice(0));
          flushTrackQueue(initSeg.id);
        }
      }

      mp4boxfile.start();
      log(`MSE inicializado com sucesso (${selectedTracks.map((t) => t.codec).join(' + ')}).`);

      // Start streaming from initial video position (or 0)
      await streamFromTime(videoEl.currentTime || 0);
    } catch (err: any) {
      if (destroyed || err?.name === 'AbortError') return;
      log(`Falha ao inicializar MSE: ${err?.message || err}`);
      callbacks.onFatalError?.(err?.message || 'Não foi possível reproduzir o vídeo via stream integrado.');
    }
  };

  init();

  return {
    destroy: () => {
      if (destroyed) return;
      destroyed = true;
      generation++;
      wakeWaiters();
      if (activeFetchAbort) {
        activeFetchAbort.abort();
        activeFetchAbort = null;
      }
      videoEl.removeEventListener('seeking', onSeeking);
      videoEl.removeEventListener('timeupdate', onTimeUpdate);
      for (const state of trackStates.values()) {
        state.queue = [];
      }
      trackStates.clear();
      if (mediaSource && mediaSource.readyState === 'open') {
        try {
          mediaSource.endOfStream();
        } catch {
          // ignore
        }
      }
      if (objectUrl) {
        try {
          if (videoEl.src === objectUrl) {
            videoEl.removeAttribute('src');
            videoEl.load();
          }
          URL.revokeObjectURL(objectUrl);
        } catch {
          // ignore
        }
        objectUrl = null;
      }
      mp4boxfile = null;
      mediaSource = null;
    },
  };
}
