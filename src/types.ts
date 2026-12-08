export type SystemType = '7Edu' | 'TOTVS';

export type SectorType = 'Finanças' | 'Contabilidade' | 'Secretaria' | 'Comercial';

export const SECTORS: SectorType[] = ['Finanças', 'Contabilidade', 'Secretaria', 'Comercial'];

export interface Course {
  id: string;
  title: string;
  system: SystemType;
  sector?: SectorType;
  sectors?: SectorType[];
  duration: string;
  difficulty: 'Iniciante' | 'Intermediário' | 'Avançado';
  thumbnail: string;
  videoUrl?: string;
  pdfUrl?: string;
  createdAt?: number;
  description?: string;
  status?: 'ativa' | 'inativa';
}

export const getCourseSectors = (course: Partial<Course>): SectorType[] => {
  if (course.sectors && Array.isArray(course.sectors) && course.sectors.length > 0) {
    return course.sectors;
  }
  if (course.sector) {
    return [course.sector];
  }
  return ['Finanças'];
};

export const hasCourseVideo = (course: Partial<Course>): boolean => {
  return Boolean(course.videoUrl && course.videoUrl.trim() !== '');
};

export interface User {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: 'admin' | 'user';
  completedCourses?: string[];
  allowedSectors?: SectorType[];
}

export type CertificateType = '7Edu' | 'TOTVS' | 'Financas';

export interface Certificate {
  id: string; // e.g. 'certificado_7edu_USERID'
  userId: string;
  nomeUsuario: string;
  tipoCertificado: CertificateType;
  treinamento: string; // 'Sistema 7Edu' | 'Sistema TOTVS' | 'Finanças'
  dataConclusao: string; // 'DD/MM/YYYY'
  dataEmissao: string; // 'DD/MM/YYYY HH:mm'
  timestampConclusao: number;
  prerequisitosConcluidos?: string[]; // ['7Edu', 'TOTVS']
  status: 'emitido' | 'ativo';
}

export interface WatchProgressItem {
  courseId: string;
  courseTitle?: string;
  currentTime: number;
  duration: number;
  lastWatchedAt: number;
  playbackRate?: number;
}
