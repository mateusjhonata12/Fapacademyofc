import React from 'react';
import { motion } from 'framer-motion';
import { Play, RotateCcw, Clock, BookOpen, ArrowRight, Sparkles, CheckCircle2, FileText, ChevronRight } from 'lucide-react';
import { Course, SectorType, WatchProgressItem } from '../types';

interface ResumeCourseCardProps {
  courses: Course[];
  completedCourses: string[];
  watchProgress: Record<string, WatchProgressItem>;
  onResumeCourse: (course: Course, seekTime: number) => void;
  onOpenPdf?: (course: Course) => void;
  theme?: 'light' | 'dark';
}

export const ResumeCourseCard: React.FC<ResumeCourseCardProps> = ({
  courses = [],
  completedCourses = [],
  watchProgress = {},
  onResumeCourse,
  onOpenPdf,
  theme = 'dark'
}) => {
  // Format seconds to MM:SS
  const formatTime = (seconds: number) => {
    if (!seconds || isNaN(seconds) || seconds < 0) return '00:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Find the latest in-progress course: started by user, not yet completed, sorted by lastWatchedAt desc
  const inProgressData = React.useMemo(() => {
    const list: Array<{ course: Course; progress: WatchProgressItem }> = [];

    (Object.values(watchProgress) as WatchProgressItem[]).forEach((item) => {
      if (!item || !item.courseId) return;
      if (completedCourses.includes(item.courseId)) return; // Already finished
      
      const course = courses.find((c) => c.id === item.courseId);
      if (course) {
        list.push({ course, progress: item });
      }
    });

    list.sort((a, b) => (b.progress.lastWatchedAt || 0) - (a.progress.lastWatchedAt || 0));

    if (list.length > 0) {
      return { isResuming: true, course: list[0].course, progress: list[0].progress };
    }

    // Fallback: If no video has been watched yet, recommend the first uncompleted course
    const firstUncompleted = courses.find((c) => !completedCourses.includes(c.id));
    if (firstUncompleted) {
      return {
        isResuming: false,
        course: firstUncompleted,
        progress: {
          courseId: firstUncompleted.id,
          currentTime: 0,
          duration: 0,
          lastWatchedAt: 0
        }
      };
    }

    return null;
  }, [courses, completedCourses, watchProgress]);

  if (!inProgressData) {
    return null;
  }

  const { isResuming, course, progress } = inProgressData;
  const currentTime = progress.currentTime || 0;
  const duration = progress.duration || 0;

  // Calculate percentage
  let percentage = 0;
  if (duration > 0) {
    percentage = Math.min(99, Math.max(1, Math.round((currentTime / duration) * 100)));
  } else if (currentTime > 0) {
    // If duration not reported yet, estimate reasonable progress
    percentage = Math.min(95, Math.max(5, Math.round((currentTime / 90) * 100)));
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 sm:-mt-8 mb-10 relative z-20"
    >
      <div className="relative rounded-3xl p-[1px] bg-gradient-to-r from-blue-500 via-indigo-500 to-sky-400 shadow-2xl shadow-blue-900/25">
        <div className="rounded-[23px] bg-slate-900/95 dark:bg-[#0B0F19]/95 backdrop-blur-xl p-4 sm:p-6 lg:p-7 text-white overflow-hidden relative">
          
          {/* Subtle Ambient Glow */}
          <div className="absolute top-0 right-0 w-96 h-96 bg-blue-600/10 blur-[100px] pointer-events-none rounded-full" />
          <div className="absolute bottom-0 left-1/3 w-80 h-80 bg-indigo-600/10 blur-[100px] pointer-events-none rounded-full" />

          {/* Top Pill / Status Line */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <span className="flex h-2.5 w-2.5 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-blue-500"></span>
              </span>
              <span className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-blue-400 flex items-center gap-1.5">
                <RotateCcw size={13} className="text-blue-400" />
                {isResuming ? 'Último Curso em Andamento • Retomar de Onde Parou' : 'Treinamento Sugerido Para Iniciar'}
              </span>
            </div>

            {isResuming && currentTime > 0 && (
              <span className="text-[11px] sm:text-xs font-mono font-bold text-slate-300 bg-slate-800/80 px-2.5 py-1 rounded-lg border border-slate-700/60">
                Posição salva: <strong className="text-blue-400">{formatTime(currentTime)}</strong>
                {duration > 0 && ` / ${formatTime(duration)}`}
              </span>
            )}
          </div>

          {/* Main Card Body */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-center">
            
            {/* Thumbnail Box */}
            <div className="lg:col-span-4 xl:col-span-3 relative group">
              <div className="relative aspect-video rounded-2xl overflow-hidden border border-slate-700/80 shadow-lg bg-slate-800">
                <img
                  src={course.thumbnail}
                  alt={course.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-black/20" />
                
                {/* Overlay Play Button */}
                <button
                  onClick={() => onResumeCourse(course, isResuming ? currentTime : 0)}
                  className="absolute inset-0 flex items-center justify-center bg-black/30 group-hover:bg-black/10 transition-colors"
                  title="Clique para retomar"
                >
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-blue-600/90 text-white flex items-center justify-center shadow-xl group-hover:scale-110 group-hover:bg-blue-500 transition-all">
                    <Play size={24} fill="currentColor" className="ml-1" />
                  </div>
                </button>

                {/* Duration Badge */}
                <div className="absolute bottom-2.5 right-2.5 bg-black/80 backdrop-blur-md px-2 py-0.5 rounded-md text-[10px] font-mono font-bold text-white flex items-center gap-1 border border-white/10">
                  <Clock size={10} />
                  <span>{course.duration || '15 min'}</span>
                </div>
              </div>
            </div>

            {/* Course Info & Progress */}
            <div className="lg:col-span-5 xl:col-span-6 space-y-3">
              {/* Badges */}
              <div className="flex flex-wrap items-center gap-2">
                <span className={`text-[10px] sm:text-xs font-black uppercase tracking-wider px-2.5 py-0.5 rounded-lg border ${
                  course.system === '7Edu'
                    ? 'bg-indigo-950/80 text-indigo-300 border-indigo-700/60'
                    : 'bg-emerald-950/80 text-emerald-300 border-emerald-700/60'
                }`}>
                  {course.system}
                </span>

                <span className="text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded-lg bg-slate-800 text-slate-300 border border-slate-700">
                  {course.sector || 'Finanças'}
                </span>

                <span className="text-[10px] sm:text-xs font-semibold px-2 py-0.5 rounded-lg bg-slate-800/60 text-slate-400">
                  {course.difficulty}
                </span>
              </div>

              {/* Title */}
              <h3 className="text-lg sm:text-xl lg:text-2xl font-black text-white tracking-tight leading-snug">
                {course.title}
              </h3>

              {/* Progress Bar & Stats */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-medium">
                    {isResuming ? `Progresso do vídeo: ${percentage}% concluído` : 'Ainda não iniciado'}
                  </span>
                  <span className="font-mono font-bold text-blue-400">
                    {isResuming ? `${formatTime(currentTime)} assistidos` : 'Comece agora'}
                  </span>
                </div>

                <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden p-0.5 border border-slate-700/60">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: isResuming ? `${percentage}%` : '4%' }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                    className="h-full bg-gradient-to-r from-blue-500 via-indigo-500 to-sky-400 rounded-full"
                  />
                </div>
              </div>
            </div>

            {/* Action Buttons Column */}
            <div className="lg:col-span-3 flex flex-col gap-2.5 pt-2 lg:pt-0">
              <button
                onClick={() => onResumeCourse(course, isResuming ? currentTime : 0)}
                className="w-full group flex items-center justify-center gap-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-black text-sm py-3.5 px-4 rounded-xl shadow-lg shadow-blue-600/30 active:scale-95 transition-all border border-blue-400/40"
              >
                <Play size={18} fill="currentColor" className="group-hover:scale-110 transition-transform" />
                <span>{isResuming ? `Retomar Aula (${formatTime(currentTime)})` : 'Iniciar Vídeo Aula'}</span>
                <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform ml-auto" />
              </button>

              {isResuming && currentTime > 0 && (
                <button
                  onClick={() => onResumeCourse(course, 0)}
                  className="w-full flex items-center justify-center gap-1.5 bg-slate-800/80 hover:bg-slate-800 text-slate-300 hover:text-white font-bold text-xs py-2 px-3 rounded-xl border border-slate-700/70 transition-all active:scale-95"
                  title="Voltar ao início do vídeo (00:00)"
                >
                  <RotateCcw size={13} className="text-slate-400" />
                  <span>Reiniciar do Começo</span>
                </button>
              )}

              {course.pdfUrl && onOpenPdf && (
                <button
                  onClick={() => onOpenPdf(course)}
                  className="w-full flex items-center justify-center gap-1.5 bg-slate-800/50 hover:bg-slate-800 text-emerald-400 font-bold text-xs py-2 px-3 rounded-xl border border-slate-700/60 transition-all active:scale-95"
                >
                  <FileText size={13} />
                  <span>Ver Passo a Passo (PDF)</span>
                </button>
              )}
            </div>

          </div>
        </div>
      </div>
    </motion.div>
  );
};
