import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  ExternalLink,
  FileText,
  Keyboard,
  ListChecks,
  Loader2,
  Maximize,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Search,
  Video,
  VideoOff,
  Volume1,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Course } from '../types';
import { getLocalFile } from '../lib/indexedDB';
import {
  downloadFile,
  getDirectStreamOrEmbedUrl,
  getPdfEmbedUrl,
  isDirectVideo,
  normalizeSearchText,
} from '../lib/mediaUtils';

export interface ToggleCompleteResult {
  ok: boolean;
  completed?: boolean;
  error?: string;
}

export interface MediaModalProps {
  isOpen: boolean;
  type: 'video' | 'pdf' | null;
  course: Course | null;
  courses?: Course[];
  completedCourses?: string[];
  onSelectCourse?: (course: Course) => void;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  isCompleted?: boolean;
  isSavingProgress?: boolean;
  onToggleComplete?: (id: string) => Promise<ToggleCompleteResult | void> | void;
  initialSeekTime?: number;
  onTimeUpdateProgress?: (courseId: string, currentTime: number, duration: number) => void;
}

const formatTime = (time: number): string => {
  if (!Number.isFinite(time) || time < 0) return '0:00';
  const minutes = Math.floor(time / 60);
  const seconds = Math.floor(time % 60);
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

export const MediaModal: React.FC<MediaModalProps> = ({
  isOpen,
  type,
  course,
  courses = [],
  completedCourses = [],
  onSelectCourse,
  onClose,
  onPrev,
  onNext,
  isCompleted = false,
  isSavingProgress = false,
  onToggleComplete,
  initialSeekTime,
  onTimeUpdateProgress,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const trailSectionRef = useRef<HTMLDivElement>(null);

  const userPausedRef = useRef(false);
  const savedVideoTimeRef = useRef<number>(0);

  const [currentTab, setCurrentTab] = useState<'video' | 'pdf'>('video');
  const [playbackRate, setPlaybackRate] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [videoState, setVideoState] = useState<'loading' | 'playing' | 'paused' | 'error'>('loading');
  const [resolvedVideoUrl, setResolvedVideoUrl] = useState<string>('');
  const [resolvedPdfUrl, setResolvedPdfUrl] = useState<string>('');
  const [hudMessage, setHudMessage] = useState<string | null>(null);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [hasAppliedInitialSeek, setHasAppliedInitialSeek] = useState(false);

  // Trail sidebar & mobile expansion
  const [trailSearch, setTrailSearch] = useState('');
  const [isMobileTrailOpen, setIsMobileTrailOpen] = useState(false);

  // Local duplicate-save guard + feedback state
  const [localSaving, setLocalSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const isSaving = isSavingProgress || localSaving;

  const triggerHud = (msg: string) => {
    setHudMessage(msg);
  };

  useEffect(() => {
    if (hudMessage) {
      const timer = setTimeout(() => setHudMessage(null), 1200);
      return () => clearTimeout(timer);
    }
  }, [hudMessage]);

  // Focus capture when opening and focus restoration when closing
  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      const raf = requestAnimationFrame(() => {
        closeBtnRef.current?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(raf);
    } else if (previousFocusRef.current) {
      const targetToFocus = previousFocusRef.current;
      previousFocusRef.current = null;
      const raf = requestAnimationFrame(() => {
        if (targetToFocus && typeof targetToFocus.focus === 'function') {
          targetToFocus.focus();
        }
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [isOpen]);

  // Escape closes modal (unless fullscreen or shortcuts popover is open)
  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showShortcutsModal) {
          e.stopPropagation();
          setShowShortcutsModal(false);
          return;
        }
        if (!document.fullscreenElement) {
          e.preventDefault();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, showShortcutsModal, onClose]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  // Resolve local IndexedDB blobs and remote URLs
  useEffect(() => {
    if (!isOpen || !course) {
      setResolvedVideoUrl('');
      setResolvedPdfUrl('');
      return;
    }

    let active = true;
    let localVideoUrlBlob = '';
    let localPdfUrlBlob = '';

    const rawVideo = course.videoUrl?.trim() || '';
    if (!rawVideo || rawVideo.toLowerCase().endsWith('.pdf') || rawVideo.startsWith('local-file-')) {
      setResolvedVideoUrl('');
    } else {
      setResolvedVideoUrl(rawVideo);
    }

    const rawPdf = course.pdfUrl?.trim() || '';
    if (!rawPdf || rawPdf.startsWith('local-file-')) {
      setResolvedPdfUrl(rawVideo.toLowerCase().endsWith('.pdf') && !rawPdf ? rawVideo : '');
    } else {
      setResolvedPdfUrl(rawPdf);
    }

    const resolveLocalResources = async () => {
      if (rawVideo) {
        if (rawVideo.toLowerCase().endsWith('.pdf')) {
          setResolvedVideoUrl('');
          if (!rawPdf) setResolvedPdfUrl(rawVideo);
          if (!type) setCurrentTab('pdf');
        } else if (rawVideo.startsWith('local-file-')) {
          try {
            const blob = await getLocalFile(rawVideo);
            if (blob && active) {
              const bUrl = URL.createObjectURL(blob);
              localVideoUrlBlob = bUrl;
              setResolvedVideoUrl(bUrl);
            }
          } catch (err) {
            console.error('Erro ao resolver vídeo local:', err);
          }
        }
      } else if (rawPdf && !type) {
        setCurrentTab('pdf');
      }

      if (rawPdf && rawPdf.startsWith('local-file-')) {
        try {
          const blob = await getLocalFile(rawPdf);
          if (blob && active) {
            const bUrl = URL.createObjectURL(blob);
            localPdfUrlBlob = bUrl;
            setResolvedPdfUrl(bUrl);
          }
        } catch (err) {
          console.error('Erro ao resolver PDF local:', err);
        }
      }
    };

    resolveLocalResources();

    return () => {
      active = false;
      if (localVideoUrlBlob && localVideoUrlBlob.startsWith('blob:')) {
        URL.revokeObjectURL(localVideoUrlBlob);
      }
      if (localPdfUrlBlob && localPdfUrlBlob.startsWith('blob:')) {
        URL.revokeObjectURL(localPdfUrlBlob);
      }
    };
  }, [isOpen, course, type]);

  // Reset per-lesson playback & feedback states when changing lesson
  useEffect(() => {
    if (isOpen && course) {
      userPausedRef.current = false;
      setVideoState('loading');
      setIsPlaying(false);
      setHasAppliedInitialSeek(false);
      const startT = initialSeekTime && initialSeekTime > 0 ? initialSeekTime : 0;
      savedVideoTimeRef.current = startT;
      setCurrentTime(startT);
      setDuration(0);
      setSaveFeedback(null);
      if (type) {
        setCurrentTab(type);
      } else if (course.videoUrl?.trim()) {
        setCurrentTab('video');
      } else if (course.pdfUrl?.trim()) {
        setCurrentTab('pdf');
      }
    }
  }, [isOpen, course?.id, type]);

  // Expose tab setter & video reference for AI assistant automation
  useEffect(() => {
    if (isOpen) {
      (window as any).__mediaModalSetTab = setCurrentTab;
    } else {
      (window as any).__mediaModalSetTab = null;
    }
    return () => {
      (window as any).__mediaModalSetTab = null;
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && videoRef.current) {
      (window as any).__videoPlayer = videoRef.current;
    } else {
      (window as any).__videoPlayer = null;
    }
    return () => {
      (window as any).__videoPlayer = null;
    };
  }, [isOpen, currentTab, course, resolvedVideoUrl]);

  // Listen to YouTube / Vimeo postMessage playback events to keep track of position
  useEffect(() => {
    if (!isOpen) return;
    const handleMessage = (event: MessageEvent) => {
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (!data || typeof data !== 'object') return;
        // YouTube iframe API infoDelivery
        if (data.event === 'infoDelivery' && data.info) {
          if (typeof data.info.currentTime === 'number' && data.info.currentTime >= 0) {
            savedVideoTimeRef.current = data.info.currentTime;
            setCurrentTime(data.info.currentTime);
          }
          if (typeof data.info.duration === 'number' && data.info.duration > 0) {
            setDuration(data.info.duration);
          }
        }
        // Vimeo player API timeupdate
        if ((data.event === 'timeupdate' || data.event === 'playProgress') && data.data && typeof data.data.seconds === 'number') {
          savedVideoTimeRef.current = data.data.seconds;
          setCurrentTime(data.data.seconds);
        }
      } catch {
        // Ignore non-JSON postMessage frames
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isOpen]);

  const effectiveVideoUrl =
    resolvedVideoUrl && resolvedVideoUrl !== '' && !resolvedVideoUrl.startsWith('file://')
      ? getDirectStreamOrEmbedUrl(resolvedVideoUrl)
      : null;

  const videoSrc = effectiveVideoUrl || null;
  const hasDirectVideoPlayer = Boolean(videoSrc && isDirectVideo(videoSrc));
  const isYouTubeEmbed = Boolean(videoSrc && (videoSrc.includes('youtube-nocookie.com') || videoSrc.includes('youtube.com')));
  const isVimeoEmbed = Boolean(videoSrc && videoSrc.includes('player.vimeo.com'));
  const hasApiControllableIframe = isYouTubeEmbed || isVimeoEmbed;

  const pdfSrc = resolvedPdfUrl && !resolvedPdfUrl.startsWith('file://') ? resolvedPdfUrl : null;
  const pdfEmbedSrc = pdfSrc ? getPdfEmbedUrl(pdfSrc) : null;

  // Safety timeout so embedded players never stay stuck on loading spinner
  useEffect(() => {
    if (!isOpen || currentTab !== 'video' || !videoSrc || hasDirectVideoPlayer) return;
    const timer = setTimeout(() => {
      setVideoState((prev) => (prev === 'loading' ? 'playing' : prev));
    }, 1400);
    return () => clearTimeout(timer);
  }, [isOpen, currentTab, videoSrc, hasDirectVideoPlayer, course?.id]);

  // Keyboard shortcuts for direct HTML5 player & fullscreen
  useEffect(() => {
    if (!isOpen || currentTab !== 'video') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleFullscreen();
        return;
      }

      if (!videoRef.current) return;

      if (e.code === 'Space' || e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        handlePlayPause();
      } else if (e.code === 'ArrowLeft' || e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        handleSeek(-10);
      } else if (e.code === 'ArrowRight' || e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        handleSeek(10);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleMuteToggle();
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        setVolume((v) => {
          const nv = Math.min(1, Math.round((v + 0.1) * 10) / 10);
          if (videoRef.current) {
            videoRef.current.volume = nv;
            videoRef.current.muted = false;
          }
          setIsMuted(false);
          triggerHud(`Volume: ${Math.round(nv * 100)}%`);
          return nv;
        });
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        setVolume((v) => {
          const nv = Math.max(0, Math.round((v - 0.1) * 10) / 10);
          if (videoRef.current) {
            videoRef.current.volume = nv;
            videoRef.current.muted = nv === 0;
          }
          setIsMuted(nv === 0);
          triggerHud(`Volume: ${Math.round(nv * 100)}%`);
          return nv;
        });
      } else if (e.key === '1') {
        e.preventDefault();
        handleRateChange(0.75);
      } else if (e.key === '2') {
        e.preventDefault();
        handleRateChange(1);
      } else if (e.key === '3') {
        e.preventDefault();
        handleRateChange(1.25);
      } else if (e.key === '4') {
        e.preventDefault();
        handleRateChange(1.5);
      } else if (e.key === '5') {
        e.preventDefault();
        handleRateChange(2);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, currentTab, isPlaying, isMuted, isFullscreen, currentTime, duration, videoSrc]);

  // Complete trail list in registered order (independent of sidebar search)
  const trailCourses = useMemo(() => {
    if (!course) return [];
    const sameSystem = courses.filter((c) => c.system === course.system);
    return sameSystem.length > 0 ? sameSystem : courses;
  }, [courses, course?.system]);

  const currentTrailIndex = useMemo(() => {
    if (!course) return -1;
    return trailCourses.findIndex((c) => c.id === course.id);
  }, [trailCourses, course?.id]);

  const prevTrailCourse = currentTrailIndex > 0 ? trailCourses[currentTrailIndex - 1] : null;
  const nextTrailCourse =
    currentTrailIndex !== -1 && currentTrailIndex < trailCourses.length - 1
      ? trailCourses[currentTrailIndex + 1]
      : null;

  const canGoPrev = Boolean(prevTrailCourse || onPrev);
  const canGoNext = Boolean(nextTrailCourse || onNext);

  const handleGoPrev = () => {
    if (prevTrailCourse && onSelectCourse) {
      onSelectCourse(prevTrailCourse);
    } else if (onPrev) {
      onPrev();
    }
  };

  const handleGoNext = () => {
    if (nextTrailCourse && onSelectCourse) {
      onSelectCourse(nextTrailCourse);
    } else if (onNext) {
      onNext();
    }
  };

  // Trail progress stats
  const completedInTrailCount = useMemo(() => {
    const completedSet = new Set(completedCourses);
    if (course && isCompleted) completedSet.add(course.id);
    return trailCourses.filter((c) => completedSet.has(c.id)).length;
  }, [trailCourses, completedCourses, course, isCompleted]);

  const trailProgressPct =
    trailCourses.length > 0 ? Math.round((completedInTrailCount / trailCourses.length) * 100) : 0;

  // Filtered sidebar items (case-insensitive & accent-insensitive, keeping original registered index)
  const filteredTrailItems = useMemo(() => {
    const normQuery = normalizeSearchText(trailSearch);
    return trailCourses
      .map((item, idx) => ({ item, orderNumber: idx + 1 }))
      .filter(({ item }) => {
        if (!normQuery) return true;
        return normalizeSearchText(item.title).includes(normQuery);
      });
  }, [trailCourses, trailSearch]);

  if (!course) return null;

  const handleTabSwitch = (nextTab: 'video' | 'pdf') => {
    if (nextTab === currentTab) return;

    if (currentTab === 'video' && nextTab === 'pdf') {
      // Pause playback and preserve current video position
      if (videoRef.current) {
        const currentPos = videoRef.current.currentTime;
        if (Number.isFinite(currentPos) && currentPos > 0) {
          savedVideoTimeRef.current = currentPos;
          setCurrentTime(currentPos);
          onTimeUpdateProgress?.(course.id, currentPos, duration);
        }
        userPausedRef.current = true;
        videoRef.current.pause();
        setIsPlaying(false);
        setVideoState('paused');
      } else if (iframeRef.current && hasApiControllableIframe) {
        if (isYouTubeEmbed) {
          iframeRef.current.contentWindow?.postMessage(
            JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }),
            '*'
          );
        } else if (isVimeoEmbed) {
          iframeRef.current.contentWindow?.postMessage(
            JSON.stringify({ method: 'pause' }),
            '*'
          );
        }
        setIsPlaying(false);
        setVideoState('paused');
      }
    } else if (currentTab === 'pdf' && nextTab === 'video') {
      // Keep paused at saved position so user resumes from exact spot when clicking play
      userPausedRef.current = true;
      if (videoRef.current && savedVideoTimeRef.current > 0) {
        const vid = videoRef.current;
        const maxDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : Infinity;
        const targetPos = Math.min(maxDur, savedVideoTimeRef.current);
        vid.currentTime = targetPos;
        setCurrentTime(targetPos);
        setVideoState('paused');
        setIsPlaying(false);
      }
    }

    setCurrentTab(nextTab);
  };

  const syncDurationFromVideo = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const dur = vid.duration;
    if (Number.isFinite(dur) && dur > 0) {
      setDuration(dur);
    }
  };

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const time = vid.currentTime;
    const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration;
    if (Number.isFinite(vid.duration) && vid.duration > 0 && vid.duration !== duration) {
      setDuration(vid.duration);
    }
    setCurrentTime(time);
    savedVideoTimeRef.current = time;
    if (time > 0) {
      onTimeUpdateProgress?.(course.id, time, dur);
    }
  };

  const handleLoadedMetadata = () => {
    const vid = videoRef.current;
    if (!vid) return;

    const dur = vid.duration;
    if (Number.isFinite(dur) && dur > 0) {
      setDuration(dur);
    }

    vid.playbackRate = playbackRate;
    vid.volume = volume;
    vid.muted = isMuted;

    const resumePos = savedVideoTimeRef.current > 0 ? savedVideoTimeRef.current : initialSeekTime || 0;
    if (resumePos > 0 && !hasAppliedInitialSeek) {
      const clampedStart = Number.isFinite(dur) && dur > 0 ? Math.min(dur, resumePos) : resumePos;
      vid.currentTime = clampedStart;
      setCurrentTime(clampedStart);
      setHasAppliedInitialSeek(true);
    }

    if (!userPausedRef.current && vid.paused) {
      vid
        .play()
        .then(() => {
          setIsPlaying(true);
          setVideoState('playing');
        })
        .catch(() => {
          setIsPlaying(false);
          setVideoState('paused');
        });
    } else {
      setVideoState(vid.paused ? 'paused' : 'playing');
      setIsPlaying(!vid.paused);
    }
  };

  const handlePlayPause = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      userPausedRef.current = false;
      if (savedVideoTimeRef.current > 0 && Math.abs(vid.currentTime - savedVideoTimeRef.current) > 1.5) {
        const maxDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : Infinity;
        vid.currentTime = Math.min(maxDur, savedVideoTimeRef.current);
      }
      vid
        .play()
        .then(() => {
          setIsPlaying(true);
          setVideoState('playing');
          triggerHud('Reproduzindo');
        })
        .catch(() => {
          setIsPlaying(false);
          setVideoState('paused');
        });
    } else {
      userPausedRef.current = true;
      savedVideoTimeRef.current = vid.currentTime;
      vid.pause();
      setIsPlaying(false);
      setVideoState('paused');
      triggerHud('Pausado');
    }
  };

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    const vid = videoRef.current;
    if (!vid || !Number.isFinite(time)) return;
    const maxDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration > 0 ? duration : Infinity;
    const clamped = Math.min(maxDur, Math.max(0, time));
    vid.currentTime = clamped;
    savedVideoTimeRef.current = clamped;
    setCurrentTime(clamped);
    onTimeUpdateProgress?.(course.id, clamped, Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration);
  };

  const handleSeek = (offset: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    const maxDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration > 0 ? duration : Infinity;
    const newTime = Math.min(maxDur, Math.max(0, vid.currentTime + offset));
    vid.currentTime = newTime;
    savedVideoTimeRef.current = newTime;
    setCurrentTime(newTime);
    triggerHud(`${offset > 0 ? '+' : ''}${offset}s`);
    onTimeUpdateProgress?.(course.id, newTime, Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration);
  };

  const handleRateChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
      triggerHud(`${rate}x`);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
      setIsMuted(val === 0);
    }
    triggerHud(`Volume: ${Math.round(val * 100)}%`);
  };

  const handleMuteToggle = () => {
    if (videoRef.current) {
      const nextMute = !videoRef.current.muted;
      videoRef.current.muted = nextMute;
      setIsMuted(nextMute);
      triggerHud(nextMute ? 'Sem áudio' : 'Áudio ativado');
    }
  };

  const handleFullscreen = () => {
    const container = containerRef.current as any;
    const video = videoRef.current as any;
    const doc = document as any;

    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      if (container?.requestFullscreen) {
        container
          .requestFullscreen()
          .then(() => setIsFullscreen(true))
          .catch(() => {
            if (video?.webkitEnterFullscreen) {
              video.webkitEnterFullscreen();
            }
          });
      } else if (container?.webkitRequestFullscreen) {
        container.webkitRequestFullscreen();
        setIsFullscreen(true);
      } else if (video?.webkitEnterFullscreen) {
        video.webkitEnterFullscreen();
        setIsFullscreen(true);
      } else {
        setIsFullscreen((prev) => !prev);
      }
    } else {
      if (doc.exitFullscreen) {
        doc.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
      } else if (doc.webkitExitFullscreen) {
        doc.webkitExitFullscreen();
        setIsFullscreen(false);
      } else {
        setIsFullscreen(false);
      }
    }
  };

  const handleToggleCompleteClick = async () => {
    if (!onToggleComplete || isSaving) return;
    setLocalSaving(true);
    setSaveFeedback(null);
    try {
      const result = await onToggleComplete(course.id);
      if (result && result.ok === false) {
        setSaveFeedback({
          kind: 'error',
          message: result.error || 'Não foi possível salvar seu progresso. Tente novamente.',
        });
      } else {
        const nextDone = result && typeof result.completed === 'boolean' ? result.completed : !isCompleted;
        setSaveFeedback({
          kind: 'success',
          message: nextDone
            ? 'Conclusão registrada com sucesso no seu progresso.'
            : 'Aula marcada como pendente novamente.',
        });
      }
    } catch {
      setSaveFeedback({
        kind: 'error',
        message: 'Erro ao salvar seu progresso. Verifique sua conexão e tente novamente.',
      });
    } finally {
      setLocalSaving(false);
    }
  };

  const handleToggleMobileTrail = () => {
    setIsMobileTrailOpen((prev) => {
      const next = !prev;
      if (next) {
        requestAnimationFrame(() => {
          trailSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }
      return next;
    });
  };

  const shouldMountVideoContainer =
    Boolean(videoSrc) &&
    (currentTab === 'video' || hasDirectVideoPlayer || hasApiControllableIframe);

  const sequenceLabel =
    currentTrailIndex >= 0 && trailCourses.length > 0
      ? `Aula ${currentTrailIndex + 1} de ${trailCourses.length}`
      : 'Aula';

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-2 bg-[#0B172E]/88 sm:backdrop-blur-sm overflow-hidden"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="classroom-lesson-title"
            initial={{ opacity: 0, scale: 0.99, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.99, y: 12 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#0F172A] rounded-none sm:rounded-2xl shadow-2xl w-full sm:w-[97vw] max-w-[1720px] flex flex-col h-[100dvh] sm:h-[95vh] sm:max-h-[96vh] border-0 sm:border border-slate-200 dark:border-slate-800 overflow-hidden"
          >
            {/* Cabeçalho da Sala de Aula */}
            <header className="px-4 py-3.5 sm:px-6 sm:py-4 bg-white dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0 flex-1 text-left">
                <p className="text-xs font-bold uppercase tracking-wider text-[#3B5AFA] dark:text-blue-400">
                  Trilha {course.system}
                </p>
                <h2
                  id="classroom-lesson-title"
                  className="font-display text-base sm:text-xl font-extrabold text-slate-900 dark:text-white leading-snug mt-0.5 break-words"
                >
                  {course.title}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{sequenceLabel}</span>
                  {course.duration && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{course.duration}</span>
                    </>
                  )}
                  {course.difficulty && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{course.difficulty}</span>
                    </>
                  )}
                </div>
              </div>

              <button
                ref={closeBtnRef}
                type="button"
                onClick={onClose}
                aria-label="Fechar sala de aula"
                className="p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA]"
              >
                <X size={20} />
              </button>
            </header>

            {/* Única Área Principal de Rolagem */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden bg-[#F9FBFC] dark:bg-[#0B0F19] p-3.5 sm:p-5">
              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,77fr)_minmax(290px,23fr)] gap-4 lg:gap-5 items-start">
                {/* Coluna Principal (~77% desktop) */}
                <div className="min-w-0 flex flex-col gap-4">
                  {/* Abas Compactas Acima do Conteúdo */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div
                      role="tablist"
                      aria-label="Materiais da aula"
                      className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/75 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 max-w-full"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={currentTab === 'video'}
                        onClick={() => handleTabSwitch('video')}
                        className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA] ${
                          currentTab === 'video'
                            ? 'bg-[#3B5AFA] text-white shadow-sm'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-700/70'
                        }`}
                      >
                        <Video size={15} />
                        <span>Videoaula</span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={currentTab === 'pdf'}
                        onClick={() => handleTabSwitch('pdf')}
                        className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA] ${
                          currentTab === 'pdf'
                            ? 'bg-[#3B5AFA] text-white shadow-sm'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-700/70'
                        }`}
                      >
                        <FileText size={15} />
                        <span>Passo a passo (PDF)</span>
                      </button>
                    </div>
                  </div>

                  {/* Palco Principal de Mídia (Videoaula ou Passo a passo PDF na mesma área) */}
                  <div className="w-full min-w-0">
                    {/* Videoaula - container escuro concentrado no player */}
                    {shouldMountVideoContainer && (
                      <div
                        ref={containerRef}
                        className={
                          currentTab === 'video'
                            ? isFullscreen
                              ? 'fixed inset-0 z-50 w-screen h-screen bg-[#080B16] flex flex-col justify-between p-2 sm:p-4 overflow-hidden'
                              : 'w-full bg-[#080B16] rounded-xl overflow-hidden border border-slate-900/20 shadow-lg flex flex-col'
                            : 'hidden'
                        }
                      >
                        {/* Viewport 16:9 ampliado */}
                        <div
                          className={`relative w-full bg-[#080B16] flex items-center justify-center overflow-hidden ${
                            isFullscreen ? 'flex-1 min-h-0 rounded-xl' : 'aspect-video w-full lg:min-h-[590px] xl:min-h-[630px]'
                          }`}
                        >
                          {videoState === 'loading' && (
                            <div className="absolute inset-0 bg-[#080B16]/85 flex flex-col items-center justify-center gap-2.5 z-30 pointer-events-none">
                              <Loader2 className="animate-spin text-[#3B5AFA]" size={26} />
                              <span className="text-xs font-semibold text-slate-300">Carregando videoaula...</span>
                            </div>
                          )}

                          <AnimatePresence>
                            {hudMessage && (
                              <motion.div
                                initial={{ scale: 0.9, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.9, opacity: 0 }}
                                className="absolute z-40 px-4 py-2 rounded-xl bg-slate-950/90 text-white font-bold text-xs sm:text-sm border border-white/15 shadow-xl pointer-events-none"
                              >
                                {hudMessage}
                              </motion.div>
                            )}
                          </AnimatePresence>

                          {hasDirectVideoPlayer ? (
                            <>
                              <video
                                key={`${course.id}-${videoSrc}`}
                                ref={videoRef}
                                src={videoSrc || undefined}
                                preload="metadata"
                                className="w-full h-full object-contain cursor-pointer"
                                controls={false}
                                autoPlay
                                playsInline
                                onTimeUpdate={handleTimeUpdate}
                                onLoadedMetadata={handleLoadedMetadata}
                                onDurationChange={syncDurationFromVideo}
                                onCanPlay={() => {
                                  syncDurationFromVideo();
                                  if (videoState === 'loading') {
                                    setVideoState(videoRef.current?.paused ? 'paused' : 'playing');
                                  }
                                }}
                                onLoadedData={() => {
                                  syncDurationFromVideo();
                                  if (videoState === 'loading') {
                                    setVideoState(videoRef.current?.paused ? 'paused' : 'playing');
                                  }
                                }}
                                onPlay={() => {
                                  userPausedRef.current = false;
                                  setIsPlaying(true);
                                  setVideoState('playing');
                                }}
                                onPause={() => {
                                  setIsPlaying(false);
                                  setVideoState('paused');
                                  if (videoRef.current) {
                                    savedVideoTimeRef.current = videoRef.current.currentTime;
                                  }
                                }}
                                onEnded={() => {
                                  setIsPlaying(false);
                                  setVideoState('paused');
                                  if (videoRef.current) {
                                    const dur = Number.isFinite(videoRef.current.duration)
                                      ? videoRef.current.duration
                                      : duration;
                                    savedVideoTimeRef.current = dur;
                                    setCurrentTime(dur);
                                    onTimeUpdateProgress?.(course.id, dur, dur);
                                  }
                                }}
                                onRateChange={() => {
                                  if (videoRef.current) setPlaybackRate(videoRef.current.playbackRate);
                                }}
                                onVolumeChange={() => {
                                  if (videoRef.current) {
                                    setVolume(videoRef.current.volume);
                                    setIsMuted(videoRef.current.muted);
                                  }
                                }}
                                onClick={handlePlayPause}
                                onDoubleClick={handleFullscreen}
                                onWaiting={() => setVideoState('loading')}
                                onPlaying={() => {
                                  setIsPlaying(true);
                                  setVideoState('playing');
                                }}
                                onError={() => {
                                  const mediaErr = videoRef.current?.error;
                                  if (mediaErr && mediaErr.code >= 2) {
                                    setVideoState('error');
                                    setIsPlaying(false);
                                  }
                                }}
                              />

                              {videoState === 'error' && (
                                <div className="absolute inset-0 bg-[#080B16]/95 flex flex-col items-center justify-center p-6 text-center z-30">
                                  <p className="text-sm font-bold text-white mb-2">
                                    Não foi possível reproduzir este vídeo no player integrado.
                                  </p>
                                  <p className="text-xs text-slate-400 mb-4 max-w-md">
                                    Verifique sua conexão e tente carregar novamente.
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setVideoState('loading');
                                      videoRef.current?.load();
                                    }}
                                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3B5AFA] hover:bg-[#2F4CE0] text-white text-xs font-bold transition-colors min-h-[40px]"
                                  >
                                    <RotateCw size={14} />
                                    Tentar novamente
                                  </button>
                                </div>
                              )}

                              <AnimatePresence>
                                {!isPlaying && videoState !== 'loading' && videoState !== 'error' && (
                                  <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
                                    <motion.button
                                      type="button"
                                      onClick={handlePlayPause}
                                      initial={{ scale: 0.9, opacity: 0 }}
                                      animate={{ scale: 1, opacity: 1 }}
                                      exit={{ scale: 1.1, opacity: 0 }}
                                      aria-label="Reproduzir vídeo"
                                      className="pointer-events-auto w-14 h-14 bg-[#3B5AFA] hover:bg-[#2F4CE0] text-white rounded-full flex items-center justify-center shadow-2xl border border-white/25 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                                    >
                                      <Play size={24} fill="currentColor" className="ml-0.5" />
                                    </motion.button>
                                  </div>
                                )}
                              </AnimatePresence>
                            </>
                          ) : (
                            <iframe
                              key={`${course.id}-${videoSrc}`}
                              ref={iframeRef}
                              src={videoSrc || undefined}
                              className="w-full h-full border-0"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                              allowFullScreen
                              title={course.title || 'Videoaula'}
                              onLoad={() => setVideoState('playing')}
                              onError={() => setVideoState('error')}
                            />
                          )}
                        </div>

                        {/* Controles do Player (dentro da moldura escura do player) */}
                        {hasDirectVideoPlayer ? (
                          <div className="bg-[#0B1020] border-t border-white/10 px-3 sm:px-4 py-2.5 flex flex-col gap-2.5 text-white">
                            {/* Scrubber */}
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={handlePlayPause}
                                aria-label={isPlaying ? 'Pausar vídeo' : 'Reproduzir vídeo'}
                                className="w-9 h-9 flex items-center justify-center bg-[#3B5AFA] hover:bg-[#2F4CE0] rounded-lg text-white shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                              >
                                {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" className="ml-0.5" />}
                              </button>

                              <span className="text-xs font-mono tabular-nums text-slate-200 w-11 text-center shrink-0">
                                {formatTime(currentTime)}
                              </span>

                              <div className="flex-1 relative h-2.5 bg-slate-800 rounded-full flex items-center cursor-pointer">
                                <input
                                  type="range"
                                  aria-label="Posição do vídeo"
                                  min="0"
                                  max={duration || 100}
                                  step="0.1"
                                  value={duration ? Math.min(duration, currentTime) : 0}
                                  onChange={handleSeekChange}
                                  disabled={!duration}
                                  className="absolute inset-0 w-full opacity-0 cursor-pointer z-20 h-full"
                                />
                                <div
                                  className="h-full bg-[#3B5AFA] rounded-full"
                                  style={{ width: `${duration ? Math.min(100, (currentTime / duration) * 100) : 0}%` }}
                                />
                              </div>

                              <span className="text-xs font-mono tabular-nums text-slate-400 w-11 text-center shrink-0">
                                {formatTime(duration)}
                              </span>
                            </div>

                            {/* Linha de controles de reprodução + Tela cheia */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleSeek(-10)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA]"
                                >
                                  <RotateCcw size={13} />
                                  <span>-10s</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSeek(10)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA]"
                                >
                                  <span>+10s</span>
                                  <RotateCw size={13} />
                                </button>

                                <div className="flex items-center gap-1 bg-slate-900/90 p-0.5 rounded-lg border border-slate-800">
                                  <Zap size={12} className="text-blue-400 ml-1.5 hidden sm:inline" />
                                  {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                                    <button
                                      key={rate}
                                      type="button"
                                      onClick={() => handleRateChange(rate)}
                                      className={`px-2 py-1 rounded-md text-[11px] font-bold transition-colors min-h-[30px] ${
                                        playbackRate === rate
                                          ? 'bg-[#3B5AFA] text-white'
                                          : 'text-slate-300 hover:text-white hover:bg-slate-800'
                                      }`}
                                    >
                                      {rate}x
                                    </button>
                                  ))}
                                </div>

                                <div className="hidden sm:flex items-center gap-1.5 bg-slate-900/90 px-2.5 py-1 rounded-lg border border-slate-800 min-h-[36px]">
                                  <button
                                    type="button"
                                    onClick={handleMuteToggle}
                                    aria-label={isMuted ? 'Ativar áudio' : 'Silenciar'}
                                    className="text-slate-300 hover:text-white"
                                  >
                                    {isMuted || volume === 0 ? (
                                      <VolumeX size={15} className="text-red-400" />
                                    ) : volume < 0.5 ? (
                                      <Volume1 size={15} />
                                    ) : (
                                      <Volume2 size={15} />
                                    )}
                                  </button>
                                  <input
                                    type="range"
                                    aria-label="Volume"
                                    min="0"
                                    max="1"
                                    step="0.05"
                                    value={isMuted ? 0 : volume}
                                    onChange={handleVolumeChange}
                                    className="w-16 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-[#3B5AFA]"
                                  />
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 ml-auto">
                                <button
                                  type="button"
                                  onClick={() => setShowShortcutsModal(true)}
                                  aria-label="Ver atalhos de teclado"
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA]"
                                >
                                  <Keyboard size={14} />
                                  <span className="hidden sm:inline">Atalhos</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={handleFullscreen}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA]"
                                >
                                  {isFullscreen ? <Minimize2 size={14} /> : <Maximize size={14} />}
                                  <span>{isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="bg-[#0B1020] border-t border-white/10 px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-3 text-white">
                            <span className="text-xs font-semibold text-slate-300">
                              {videoState === 'loading' ? 'Carregando videoaula...' : 'Player de videoaula'}
                            </span>
                            <button
                              type="button"
                              onClick={handleFullscreen}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 min-h-[36px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA]"
                            >
                              {isFullscreen ? <Minimize2 size={14} /> : <Maximize size={14} />}
                              <span>{isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Estado claro quando Videoaula indisponível */}
                    {currentTab === 'video' && !videoSrc && (
                      <div className="aspect-video w-full bg-[#080B16] rounded-xl border border-slate-800 flex flex-col items-center justify-center p-6 text-center text-white">
                        <div className="w-12 h-12 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center mb-3 text-slate-300">
                          <VideoOff size={24} />
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-white mb-1">
                          Videoaula indisponível
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-300 max-w-md mb-4">
                          Esta aula não possui vídeo publicado no momento.
                          {pdfSrc ? ' Você pode consultar o material em PDF disponível.' : ''}
                        </p>
                        {pdfSrc && (
                          <button
                            type="button"
                            onClick={() => handleTabSwitch('pdf')}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3B5AFA] hover:bg-[#2F4CE0] text-white text-xs sm:text-sm font-bold min-h-[40px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                          >
                            <FileText size={15} />
                            <span>Abrir Passo a passo (PDF)</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* Aba Passo a passo (PDF) - na mesma área */}
                    {currentTab === 'pdf' && (
                      <div className="w-full">
                        {pdfSrc ? (
                          <div className="bg-white dark:bg-[#131B2E] rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
                            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 bg-[#F9FBFC] dark:bg-slate-900/60">
                              <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                                <FileText size={17} className="text-[#3B5AFA]" />
                                <span className="text-xs sm:text-sm font-bold">
                                  Material de apoio (PDF)
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <a
                                  href={pdfSrc}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 min-h-[38px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA]"
                                >
                                  <ExternalLink size={14} />
                                  <span>Abrir em nova aba</span>
                                </a>
                                <button
                                  type="button"
                                  onClick={() => downloadFile(pdfSrc, `${course.title}.pdf`)}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white min-h-[38px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                                >
                                  <Download size={14} />
                                  <span>Baixar PDF</span>
                                </button>
                              </div>
                            </div>
                            <iframe
                              src={pdfEmbedSrc || undefined}
                              className="w-full aspect-video min-h-[360px] sm:min-h-[520px] lg:min-h-[590px] xl:min-h-[630px] border-0 bg-white"
                              title="Passo a passo em PDF"
                            />
                          </div>
                        ) : (
                          <div className="aspect-video w-full bg-white dark:bg-[#131B2E] rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center p-6 text-center">
                            <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center mb-3 text-slate-500 dark:text-slate-400">
                              <FileText size={24} />
                            </div>
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mb-1">
                              Passo a passo (PDF) indisponível
                            </h3>
                            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md mb-4">
                              Esta aula ainda não possui um documento PDF anexado.
                            </p>
                            {videoSrc && (
                              <button
                                type="button"
                                onClick={() => handleTabSwitch('video')}
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3B5AFA] hover:bg-[#2F4CE0] text-white text-xs sm:text-sm font-bold min-h-[40px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA]"
                              >
                                <Video size={15} />
                                <span>Voltar para Videoaula</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Barra Única Abaixo do Conteúdo: Aula anterior / Marcar como concluída / Próxima aula */}
                  <div className="bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 shadow-2xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <button
                        type="button"
                        disabled={!canGoPrev}
                        onClick={handleGoPrev}
                        className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors min-h-[44px] flex-1 sm:flex-initial focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA] ${
                          canGoPrev
                            ? 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
                            : 'bg-slate-50 dark:bg-slate-900/50 text-slate-400 dark:text-slate-600 border border-slate-200/70 dark:border-slate-800 cursor-not-allowed'
                        }`}
                      >
                        <ChevronLeft size={16} />
                        <span className="whitespace-nowrap">Aula anterior</span>
                      </button>

                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={handleToggleCompleteClick}
                        aria-busy={isSaving}
                        className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors min-h-[44px] flex-1 sm:flex-initial focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                          isSaving
                            ? 'bg-emerald-600/75 text-white cursor-wait'
                            : isCompleted
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                              : 'bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-600'
                        }`}
                      >
                        {isSaving ? (
                          <>
                            <Loader2 size={16} className="animate-spin" />
                            <span className="whitespace-nowrap">Salvando...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 size={16} />
                            <span className="whitespace-nowrap">
                              {isCompleted ? 'Concluída' : 'Marcar como concluída'}
                            </span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={!canGoNext}
                        onClick={handleGoNext}
                        className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors min-h-[44px] flex-1 sm:flex-initial focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA] ${
                          canGoNext
                            ? 'bg-[#3B5AFA] hover:bg-[#2F4CE0] text-white shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-900/50 text-slate-400 dark:text-slate-600 border border-slate-200/70 dark:border-slate-800 cursor-not-allowed'
                        }`}
                      >
                        <span className="whitespace-nowrap">Próxima aula</span>
                        <ChevronRight size={16} />
                      </button>
                    </div>

                    {/* Feedback inline de salvamento / erro com Tentar novamente */}
                    {saveFeedback && (
                      <div
                        role={saveFeedback.kind === 'error' ? 'alert' : 'status'}
                        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold border ${
                          saveFeedback.kind === 'error'
                            ? 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200 border-red-200 dark:border-red-800'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {saveFeedback.kind === 'error' ? (
                            <AlertCircle size={15} className="shrink-0" />
                          ) : (
                            <CheckCircle2 size={15} className="shrink-0" />
                          )}
                          <span>{saveFeedback.message}</span>
                        </div>
                        {saveFeedback.kind === 'error' && (
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={handleToggleCompleteClick}
                            className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-bold transition-colors min-h-[34px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                          >
                            Tentar novamente
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Sobre esta aula (exibe a descrição uma única vez) */}
                  <section className="bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 text-left shadow-2xs">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
                      Sobre esta aula
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {course.description ||
                        'Esta aula apresenta o passo a passo operacional deste procedimento dentro do sistema, com orientações práticas para execução no dia a dia.'}
                    </p>
                  </section>
                </div>

                {/* Coluna Lateral: Trilha da Aula (~28% desktop, expansível no celular com "Ver trilha") */}
                <aside ref={trailSectionRef} className="min-w-0 w-full flex flex-col gap-3">
                  {/* Botão Mobile "Ver trilha" */}
                  <button
                    type="button"
                    onClick={handleToggleMobileTrail}
                    aria-expanded={isMobileTrailOpen}
                    aria-controls="classroom-trail-panel"
                    className="lg:hidden w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-slate-800 text-left shadow-2xs min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ListChecks size={18} className="text-[#3B5AFA] shrink-0" />
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {isMobileTrailOpen ? 'Ocultar trilha' : 'Ver trilha'}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                        · {completedInTrailCount}/{trailCourses.length} concluídas
                      </span>
                    </div>
                    {isMobileTrailOpen ? (
                      <ChevronUp size={18} className="text-slate-500 shrink-0" />
                    ) : (
                      <ChevronDown size={18} className="text-slate-500 shrink-0" />
                    )}
                  </button>

                  {/* Painel da Trilha */}
                  <div
                    id="classroom-trail-panel"
                    className={`${
                      isMobileTrailOpen ? 'flex' : 'hidden lg:flex'
                    } flex-col gap-3.5 bg-white dark:bg-[#131B2E] border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-2xs text-left`}
                  >
                    {/* Cabeçalho e Progresso Real da Trilha */}
                    <div className="space-y-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          Trilha {course.system}
                        </h3>
                        <span className="text-xs font-bold text-[#3B5AFA] dark:text-blue-400 tabular-nums">
                          {trailProgressPct}%
                        </span>
                      </div>
                      <div
                        className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                        role="progressbar"
                        aria-valuenow={trailProgressPct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`Progresso na trilha ${course.system}`}
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            trailProgressPct === 100 ? 'bg-emerald-600' : 'bg-[#3B5AFA]'
                          }`}
                          style={{ width: `${trailProgressPct}%` }}
                        />
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                        {completedInTrailCount} de {trailCourses.length}{' '}
                        {trailCourses.length === 1 ? 'aula concluída' : 'aulas concluídas'}
                      </p>
                    </div>

                    {/* Busca por Título na Trilha */}
                    <div className="relative">
                      <label htmlFor="classroom-trail-search" className="sr-only">
                        Buscar aula na trilha
                      </label>
                      <Search
                        size={15}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                      />
                      <input
                        id="classroom-trail-search"
                        type="text"
                        value={trailSearch}
                        onChange={(e) => setTrailSearch(e.target.value)}
                        placeholder="Buscar aula por título..."
                        className="w-full pl-9 pr-9 py-2 text-xs sm:text-sm bg-[#F9FBFC] dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-[#3B5AFA] focus:outline-none focus:ring-2 focus:ring-[#3B5AFA]/20 min-h-[40px]"
                      />
                      {trailSearch && (
                        <button
                          type="button"
                          onClick={() => setTrailSearch('')}
                          aria-label="Limpar busca na trilha"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA]"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>

                    {/* Lista das Aulas na Ordem Cadastrada */}
                    {filteredTrailItems.length === 0 ? (
                      <div className="py-8 px-3 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-[#F9FBFC] dark:bg-slate-900/40 space-y-2.5">
                        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Nenhuma aula encontrada para &ldquo;{trailSearch.trim()}&rdquo;.
                        </p>
                        <button
                          type="button"
                          onClick={() => setTrailSearch('')}
                          className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#3B5AFA] dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA]"
                        >
                          Limpar busca
                        </button>
                      </div>
                    ) : (
                      <ul className="space-y-2" aria-label={`Aulas da trilha ${course.system}`}>
                        {filteredTrailItems.map(({ item, orderNumber }) => {
                          const isCurrent = item.id === course.id;
                          const isItemCompleted =
                            completedCourses.includes(item.id) || (isCurrent && isCompleted);

                          return (
                            <li key={item.id}>
                              <button
                                type="button"
                                onClick={() => onSelectCourse?.(item)}
                                aria-current={isCurrent ? 'step' : undefined}
                                className={`w-full flex items-start gap-3 p-3 rounded-xl border text-left transition-all min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5AFA] ${
                                  isCurrent
                                    ? 'bg-[#3B5AFA]/8 dark:bg-blue-950/60 border-[#3B5AFA] shadow-2xs'
                                    : 'bg-white dark:bg-slate-900/40 border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                                }`}
                              >
                                <span
                                  className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold tabular-nums shrink-0 ${
                                    isCurrent
                                      ? 'bg-[#3B5AFA] text-white'
                                      : isItemCompleted
                                        ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                  }`}
                                >
                                  {orderNumber.toString().padStart(2, '0')}
                                </span>

                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`text-xs sm:text-[13px] font-bold leading-snug break-words ${
                                      isCurrent
                                        ? 'text-[#3B5AFA] dark:text-blue-300'
                                        : 'text-slate-900 dark:text-slate-100'
                                    }`}
                                  >
                                    {item.title}
                                  </p>

                                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                    {item.duration && <span>{item.duration}</span>}
                                    {isCurrent && (
                                      <>
                                        {item.duration && <span aria-hidden="true">·</span>}
                                        <span className="font-bold text-[#3B5AFA] dark:text-blue-400">
                                          Aula atual
                                        </span>
                                      </>
                                    )}
                                    {isItemCompleted && (
                                      <>
                                        {(item.duration || isCurrent) && <span aria-hidden="true">·</span>}
                                        <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                                          <CheckCircle2 size={12} className="shrink-0" />
                                          <span>Concluída</span>
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </aside>
              </div>
            </div>

            {/* Modal de Atalhos de Teclado */}
            <AnimatePresence>
              {showShortcutsModal && (
                <div
                  className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
                  onClick={() => setShowShortcutsModal(false)}
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    onClick={(e) => e.stopPropagation()}
                    className="bg-slate-900 border border-slate-700 rounded-2xl p-5 max-w-md w-full shadow-2xl text-left space-y-4 text-white"
                  >
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                      <div className="flex items-center gap-2">
                        <Keyboard size={18} className="text-blue-400" />
                        <h4 className="text-sm font-bold">Atalhos de Teclado do Player</h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowShortcutsModal(false)}
                        aria-label="Fechar atalhos"
                        className="text-slate-400 hover:text-white p-1 rounded-lg"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Reproduzir / Pausar</span>
                        <div className="flex gap-1">
                          <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono">Espaço</kbd>
                          <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono">K</kbd>
                        </div>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Voltar 10 segundos</span>
                        <div className="flex gap-1">
                          <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono">←</kbd>
                          <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono">J</kbd>
                        </div>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Avançar 10 segundos</span>
                        <div className="flex gap-1">
                          <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono">→</kbd>
                          <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono">L</kbd>
                        </div>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Volume</span>
                        <div className="flex gap-1">
                          <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono">↑</kbd>
                          <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono">↓</kbd>
                        </div>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-slate-800/70">
                        <span className="text-slate-300">Silenciar</span>
                        <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono">M</kbd>
                      </div>
                      <div className="flex items-center justify-between py-1">
                        <span className="text-slate-300">Tela cheia</span>
                        <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono">F</kbd>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowShortcutsModal(false)}
                      className="w-full py-2.5 bg-[#3B5AFA] hover:bg-[#2F4CE0] text-white font-bold text-xs rounded-xl transition-colors"
                    >
                      Entendi
                    </button>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
