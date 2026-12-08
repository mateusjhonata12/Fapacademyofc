/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { 
  Search, 
  Play, 
  FileText, 
  BookOpen, 
  Settings, 
  Sparkles,
  LayoutDashboard, 
  GraduationCap,
  ChevronRight,
  ChevronLeft,
  Clock,
  BarChart,
  Menu,
  X,
  CheckCircle2,
  Home as HomeIcon,
  ArrowRight,
  Trophy,
  Users,
  Zap,
  Plus,
  Download,
  Video,
  Upload,
  LogIn,
  ShieldCheck,
  LogOut,
  Sun,
  Moon,
  Loader2,
  Rewind,
  FastForward,
  RotateCcw,
  RotateCw,
  Pause,
  Maximize,
  Minimize2,
  ArrowBigLeft,
  ArrowBigRight,
  ExternalLink,
  VolumeX,
  Volume1,
  Volume2,
  FileCode,
  Globe,
  Award,
  BarChart2,
  TrendingUp,
  Link2,
  Check,
  AlertCircle,
  FileUp,
  DollarSign,
  Calculator,
  FileSpreadsheet,
  Briefcase,
  Lock,
  ShieldAlert,
  Filter,
  Layers,
  VideoOff,
  Keyboard
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AIAssistant } from './lib/AIAssistant';
import { GeminiVideoUploader } from './components/GeminiVideoUploader';
import { CertificateModal } from './components/CertificateModal';
import { CertificatesView } from './components/CertificatesView';
import { CertificateBanners } from './components/CertificateBanners';
import { UserDashboard } from './components/UserDashboard';
import { ResumeCourseCard } from './components/ResumeCourseCard';
import { Certificate, WatchProgressItem } from './types';
import { 
  signInAnonymously,
  onAuthStateChanged,
  OAuthProvider,
  signInWithPopup
} from 'firebase/auth';
import { 
  ref, 
  uploadBytes, 
  getDownloadURL 
} from 'firebase/storage';
import { 
  BarChart as RechartsBarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend, 
  ResponsiveContainer, 
  Cell,
  PieChart,
  Pie,
  LineChart,
  Line,
  AreaChart,
  Area
} from 'recharts';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  setDoc,
  getDocs,
  getDocFromServer,
  query,
  where
} from 'firebase/firestore';
import { db, auth, storage, handleFirestoreError, OperationType } from './lib/firebase';
import { saveLocalFile, getLocalFile } from './lib/indexedDB';
import { supabase, isConfigured } from './lib/supabase';

const downloadFile = async (url: string, filename: string) => {
  if (!url) return;
  if (url.startsWith('blob:') || url.startsWith('data:')) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return;
  }
  
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error("CORS constraint or resource not accessible directly");
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);
  } catch (error) {
    console.warn("Fallback to opening target link in new tab:", error);
    window.open(url, '_blank');
  }
};

// --- Tipos ---
export type SectorType = 'Finanças' | 'Contabilidade' | 'Secretaria' | 'Comercial';
export const SECTORS: SectorType[] = ['Finanças', 'Contabilidade', 'Secretaria', 'Comercial'];

interface Course {
  id: string;
  title: string;
  system: '7Edu' | 'TOTVS';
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

const getCourseSectors = (course: Partial<Course>): SectorType[] => {
  if (course.sectors && Array.isArray(course.sectors) && course.sectors.length > 0) {
    return course.sectors;
  }
  if (course.sector) {
    return [course.sector];
  }
  return ['Finanças'];
};

const hasCourseVideo = (course: Partial<Course>): boolean => {
  return Boolean(course.videoUrl && course.videoUrl.trim() !== '');
};

const isCourseAvailableInPortal = (course: Partial<Course>): boolean => {
  if (course.status === 'inativa') return false;
  const hasVideo = hasCourseVideo(course);
  const hasPdf = Boolean(course.pdfUrl && course.pdfUrl.trim() !== '');
  return hasVideo || hasPdf;
};

interface SidebarItemProps {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
  badge?: React.ReactNode;
  hasNotification?: boolean;
}

interface CourseCardProps {
  course: Course;
  isCompleted: boolean;
  onToggleComplete: (id: string) => void;
  onOpenMedia: (type: 'video' | 'pdf') => void;
  theme?: 'light' | 'dark';
}

type TabType = 'Home' | '7Edu' | 'TOTVS' | 'Todos' | 'Certificados' | 'Admin' | 'GeminiVideo' | 'MeuEmpenho' | 'Finanças' | 'Contabilidade' | 'Secretaria' | 'Comercial';

interface User {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: 'admin' | 'user';
  completedCourses?: string[];
  allowedSectors?: SectorType[];
}

// --- Dados Simulados ---
const INITIAL_USERS: User[] = [
  { id: '1', name: 'Mateus Jhonata', email: 'mateusjhonata123@gmail.com', password: '123', role: 'admin', allowedSectors: ['Finanças', 'Contabilidade', 'Secretaria', 'Comercial'] },
  { id: '2', name: 'Administrador Fap', email: 'admin@fap.com.br', password: 'admin', role: 'admin', allowedSectors: ['Finanças', 'Contabilidade', 'Secretaria', 'Comercial'] },
  { id: '3', name: 'João Silva', email: 'joao@fap.com.br', password: 'user123', role: 'user', allowedSectors: ['Finanças', 'Contabilidade'] },
  { id: '4', name: 'Maria Santos', email: 'maria@fap.com.br', password: 'user456', role: 'user', allowedSectors: ['Secretaria', 'Comercial'] },
];

const COURSES: Course[] = [
  {
    id: '1',
    title: 'Lançamento de Desconto Condicional',
    system: '7Edu',
    sector: 'Finanças',
    duration: '15 min',
    difficulty: 'Intermediário',
    thumbnail: 'https://i.pinimg.com/736x/02/5a/32/025a32bbd863c42e35e4a87cd372be81.jpg',
    videoUrl: 'https://drive.google.com/file/d/1qqbQdzFoUvhM_JuXFJ0Et2UOY3P8DkvP/view?usp=sharing',
    status: 'ativa'
  },
  {
    id: '2',
    title: 'Alteração de Data de Boleto',
    system: '7Edu',
    sector: 'Finanças',
    duration: '10 min',
    difficulty: 'Iniciante',
    thumbnail: 'https://i.pinimg.com/736x/59/e4/55/59e4554eed17f3bbf64aaf1d2b5d0e06.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '3',
    title: 'Alteração de Contrato',
    system: '7Edu',
    sector: 'Secretaria',
    duration: '20 min',
    difficulty: 'Avançado',
    thumbnail: 'https://i.pinimg.com/736x/fc/a0/2e/fca02e2d40c27ff314f401f86e13d75f.jpg',
    videoUrl: 'https://drive.google.com/file/d/1nfIfrx7tk5WwpQTzxgkvqG7fubsMvOld/view?usp=sharing',
    status: 'ativa'
  },
  {
    id: '4',
    title: 'Lançar Negociação',
    system: '7Edu',
    sector: 'Comercial',
    duration: '25 min',
    difficulty: 'Avançado',
    thumbnail: 'https://i.pinimg.com/736x/b0/00/a6/b000a6dff49949b26bbf932dc7bbddf5.jpg',
    videoUrl: '',
    pdfUrl: '',
    status: 'inativa'
  },
  {
    id: '8',
    title: 'Lançamento de Contrato / Pensionato',
    system: '7Edu',
    sector: 'Secretaria',
    duration: '22 min',
    difficulty: 'Intermediário',
    thumbnail: 'https://i.pinimg.com/1200x/61/ba/f1/61baf113e8c2e798d4bec4a783a9229c.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '9',
    title: 'Lançar Bolsa Dissídio',
    system: '7Edu',
    sector: 'Finanças',
    duration: '15 min',
    difficulty: 'Intermediário',
    thumbnail: 'https://i.pinimg.com/736x/1d/b6/f7/1db6f75828876c1d6c16f9e893f27f09.jpg',
    videoUrl: 'https://drive.google.com/file/d/1z32Pj7qHM9yqcanXApi7wrDdY7YlwBrO/view?usp=drive_link',
    pdfUrl: 'https://drive.google.com/file/d/19_dwY4Uj-RoLjjSnNNNe4BndeAu8Rz0M/view?usp=drive_link',
    status: 'ativa'
  },
  {
    id: '10',
    title: 'Lançar Taxa de Evento',
    system: '7Edu',
    sector: 'Finanças',
    duration: '12 min',
    difficulty: 'Iniciante',
    thumbnail: 'https://i.pinimg.com/736x/5b/48/25/5b4825901279276a6b6e557cde6b902f.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '11',
    title: 'Baixar Arquivo Bancário',
    system: '7Edu',
    sector: 'Contabilidade',
    duration: '18 min',
    difficulty: 'Intermediário',
    thumbnail: 'https://i.pinimg.com/1200x/55/4f/fa/554ffab47b99d836c193031ac6dafa7f.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '20',
    title: 'Baixar Declaração de Pagamentos',
    system: '7Edu',
    sector: 'Contabilidade',
    duration: '10 min',
    difficulty: 'Iniciante',
    thumbnail: 'https://i.pinimg.com/736x/83/1c/0d/831c0dd3d6cd518e330eed0909427703.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '12',
    title: 'Lançar Bolsa (Desconto / Filantrópica)',
    system: 'TOTVS',
    sector: 'Finanças',
    sectors: ['Comercial', 'Finanças'],
    duration: '20 min',
    difficulty: 'Intermediário',
    thumbnail: 'https://i.pinimg.com/736x/b7/a7/96/b7a79630680a20b165bdad440b2bd368.jpg',
    videoUrl: 'https://drive.google.com/file/d/1EsRd7mKseO80HdJ2FYBsnkLb48jFUFX8/view?usp=drive_link',
    pdfUrl: 'https://drive.google.com/file/d/1ZGWjTF0BeKxFaM5ncR2z_722sNxACIxD/view?usp=drive_link',
    status: 'ativa'
  },
  {
    id: '13',
    title: 'Cancelar Lançamento',
    system: 'TOTVS',
    sector: 'Contabilidade',
    duration: '10 min',
    difficulty: 'Iniciante',
    thumbnail: 'https://i.pinimg.com/736x/9c/7b/63/9c7b639a76ff775b1d0b89aceb8cebc2.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '14',
    title: 'Baixar Boletos',
    system: 'TOTVS',
    sector: 'Finanças',
    duration: '15 min',
    difficulty: 'Iniciante',
    thumbnail: 'https://i.pinimg.com/736x/d5/6d/55/d56d55038df48a5e87577c8b33609e0f.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '15',
    title: 'Registrar e Cancelar Remessa de Boletos',
    system: 'TOTVS',
    sector: 'Contabilidade',
    duration: '25 min',
    difficulty: 'Avançado',
    thumbnail: 'https://i.pinimg.com/1200x/b6/38/c2/b638c2455e4877a1bbfd4c3c0575da9c.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '16',
    title: 'Baixar Declaração de Pagamentos',
    system: 'TOTVS',
    sector: 'Contabilidade',
    duration: '12 min',
    difficulty: 'Iniciante',
    thumbnail: 'https://i.pinimg.com/736x/7a/3b/1b/7a3b1b8403a073057292533a5f82e31f.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '17',
    title: 'Baixar Declaração de Débitos',
    system: 'TOTVS',
    sector: 'Contabilidade',
    duration: '12 min',
    difficulty: 'Iniciante',
    thumbnail: 'https://i.pinimg.com/1200x/e9/e8/1f/e9e81f7db763553e51869ed3abe9dc43.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '18',
    title: 'Aceite de Contrato',
    system: 'TOTVS',
    sector: 'Secretaria',
    duration: '15 min',
    difficulty: 'Intermediário',
    thumbnail: 'https://i.pinimg.com/736x/7f/3a/aa/7f3aaaa7ea3f0c3cf9ff780d218dc107.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '19',
    title: 'Retorno de Cobrança',
    system: 'TOTVS',
    sector: 'Finanças',
    duration: '20 min',
    difficulty: 'Intermediário',
    thumbnail: 'https://i.pinimg.com/736x/e1/3e/63/e13e63fb996ee070375592625c1c8b32.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '21',
    title: 'Assistente de parcelas / gerar parcelas',
    system: 'TOTVS',
    sector: 'Finanças',
    duration: '18 min',
    difficulty: 'Intermediário',
    thumbnail: 'https://i.pinimg.com/736x/5f/8e/6c/5f8e6cbc8801b5b41bae70b9c02322c4.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '22',
    title: 'Cadastrar logos',
    system: 'TOTVS',
    sector: 'Secretaria',
    duration: '10 min',
    difficulty: 'Iniciante',
    thumbnail: 'https://i.pinimg.com/1200x/93/01/3b/93013bc2b7dc1c7a82df5ebff448f96d.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '28',
    title: 'Lançar contrato de Pensionato',
    system: 'TOTVS',
    sector: 'Secretaria',
    duration: '10 min',
    difficulty: 'Iniciante',
    thumbnail: 'https://i.pinimg.com/736x/a1/14/97/a11497ccc8d4ac79fcc11fb5415833cc.jpg',
    videoUrl: 'https://drive.google.com/file/d/1Jb7EafaacxTWH9FNDwV3ZsPNF6rBRQiD/view?usp=sharing',
    status: 'ativa'
  },
  {
    id: '23',
    title: 'Devolução de mensalidade',
    system: 'TOTVS',
    sector: 'Finanças',
    duration: '15 min',
    difficulty: 'Intermediário',
    thumbnail: 'https://i.pinimg.com/1200x/85/95/7f/85957f8aba52e654066b75a51482dec7.jpg',
    videoUrl: 'https://drive.google.com/file/d/15--i0-TmR3DHZXfZLZrgHRJUzn9Kt-MZ/view?usp=drive_link',
    status: 'ativa'
  },
  {
    id: '24',
    title: 'Lançamento mensal de Boletos',
    system: 'TOTVS',
    sector: 'Finanças',
    duration: '20 min',
    difficulty: 'Intermediário',
    thumbnail: 'https://i.pinimg.com/1200x/18/ea/66/18ea66f817ab3b0a487c83796437e383.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '25',
    title: 'Lançamento individual de boletos',
    system: 'TOTVS',
    sector: 'Finanças',
    duration: '12 min',
    difficulty: 'Iniciante',
    thumbnail: 'https://i.pinimg.com/736x/62/50/28/625028aeb510d0c0f7fd68629240e806.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '26',
    title: 'Vincular 2 lançamentos em um 1 boleto',
    system: 'TOTVS',
    sector: 'Finanças',
    duration: '15 min',
    difficulty: 'Avançado',
    thumbnail: 'https://i.pinimg.com/1200x/c9/79/ad/c979add200083998f27138d82d15dfb7.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: '27',
    title: 'Devolução de mensalidade',
    system: '7Edu',
    sector: 'Finanças',
    duration: '14 min',
    difficulty: 'Intermediário',
    thumbnail: 'https://i.pinimg.com/1200x/30/0d/c9/300dc97960d1a89943538da53942c891.jpg',
    videoUrl: '',
    status: 'inativa'
  },
  {
    id: 'LyrhP5ZRGmbk0YmGqLoi',
    title: 'Apresentação Geral',
    system: 'TOTVS',
    sector: 'Finanças',
    sectors: ['Finanças', 'Contabilidade'],
    duration: '25 min',
    difficulty: 'Iniciante',
    thumbnail: 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&auto=format&fit=crop&q=80',
    videoUrl: 'https://drive.google.com/file/d/1zUOsn8_GMLFnRozztnnRl7044XmhYjpQ/view?usp=drive_link',
    status: 'ativa'
  },
  {
    id: 'course_1787927832673_xcjlce',
    title: 'Lançamento de Pensionato Filho de Obreiro',
    system: '7Edu',
    sector: 'Secretaria',
    sectors: ['Secretaria', 'Finanças'],
    duration: '18 min',
    difficulty: 'Intermediário',
    thumbnail: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=80',
    videoUrl: 'https://drive.google.com/file/d/1oTGTkdFjyuWOhNlMl6NJ0qOsOo4uaXNC/view?usp=sharing',
    status: 'ativa'
  },
  {
    id: 'course_1787931150291_l0vvsq',
    title: 'Removendo Desconto Condicional 7edu',
    system: '7Edu',
    sector: 'Finanças',
    sectors: ['Finanças'],
    duration: '12 min',
    difficulty: 'Iniciante',
    thumbnail: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=800&auto=format&fit=crop&q=80',
    videoUrl: 'https://drive.google.com/file/d/1nfIfrx7tk5WwpQTzxgkvqG7fubsMvOld/view?usp=sharing',
    status: 'ativa'
  },
  {
    id: 'course_1787931731887_iq6p15',
    title: 'Cancelamento de Bolsa Dissídio 100%',
    system: '7Edu',
    sector: 'Finanças',
    sectors: ['Finanças'],
    duration: '15 min',
    difficulty: 'Intermediário',
    thumbnail: 'https://images.unsplash.com/photo-1450133064473-71024230f91b?w=800&auto=format&fit=crop&q=80',
    videoUrl: 'https://drive.google.com/file/d/1IVdRelEmoi5mQJpXQeNFOvuQMmhV_fBt/view?usp=sharing',
    status: 'ativa'
  },
  {
    id: 'course_1789522985684_3tiw9e',
    title: 'Aluno Bolsa Campo Regular',
    system: 'TOTVS',
    sector: 'Comercial',
    sectors: ['Comercial'],
    duration: '43 min',
    difficulty: 'Intermediário',
    thumbnail: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=800&auto=format&fit=crop&q=80',
    videoUrl: 'https://drive.google.com/file/d/1SKJN14VXg_lfENcO47r6UXgDHm0KF9YY/view?usp=sharing',
    status: 'ativa'
  },
  {
    id: 'course_1789523620818_1uo1ey',
    title: 'Aluno Bolsa Campo - Bolsista',
    system: 'TOTVS',
    sector: 'Comercial',
    sectors: ['Comercial'],
    duration: '15 min',
    difficulty: 'Iniciante',
    thumbnail: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=800&auto=format&fit=crop&q=80',
    videoUrl: 'https://drive.google.com/file/d/1FfcpRoY8fd34cgYLzVjtEPNkX0mChvfJ/view?usp=sharing',
    status: 'ativa'
  }
];

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>('Home');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  const [completedCourses, setCompletedCourses] = useState<string[]>([]);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const savedTheme = localStorage.getItem('fapacademy_theme');
    // Forçar tema claro como padrão conforme solicitado pelo usuário
    return savedTheme === 'dark' ? 'light' : 'light';
  });

  const handleContentScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const scrollTop = e.currentTarget.scrollTop;
    if (scrollTop > 15) {
      if (!isHeaderScrolled) setIsHeaderScrolled(true);
    } else {
      if (isHeaderScrolled) setIsHeaderScrolled(false);
    }
  };

  useEffect(() => {
    localStorage.setItem('fapacademy_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const [users, setUsers] = useState<User[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [modalType, setModalType] = useState<'video' | 'pdf' | null>(null);
  const [initialSeekTime, setInitialSeekTime] = useState<number | undefined>(undefined);
  const [watchProgress, setWatchProgress] = useState<Record<string, WatchProgressItem>>(() => {
    try {
      const saved = localStorage.getItem('fapacademy_watch_progress');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const handleUpdateWatchProgress = (courseId: string, currentTime: number, duration: number) => {
    if (currentTime <= 0) return;
    setWatchProgress(prev => {
      const updated = {
        ...prev,
        [courseId]: {
          courseId,
          currentTime,
          duration: duration || prev[courseId]?.duration || 0,
          lastWatchedAt: Date.now(),
        }
      };
      try {
        localStorage.setItem('fapacademy_watch_progress', JSON.stringify(updated));
        if (currentUser?.id) {
          localStorage.setItem(`fapacademy_watch_progress_${currentUser.id}`, JSON.stringify(updated));
        }
      } catch {}
      return updated;
    });
  };

  const [showToast, setShowToast] = useState(false);
  const [isAppLoading, setIsAppLoading] = useState(false);

  // --- Estados de Certificados ---
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [selectedCertModal, setSelectedCertModal] = useState<Certificate | null>(null);
  const [isCertModalOpen, setIsCertModalOpen] = useState(false);

  // Apenas aulas ativas e disponíveis (com vídeo ou PDF) aparecem no portal
  const publishedCourses = useMemo(() => {
    return courses.filter(isCourseAvailableInPortal);
  }, [courses]);

  // Cálculo de Conclusão dos Treinamentos (considera apenas aulas disponíveis no portal)
  const courses7Edu = useMemo(() => publishedCourses.filter(c => c.system === '7Edu'), [publishedCourses]);
  const coursesTotvs = useMemo(() => publishedCourses.filter(c => c.system === 'TOTVS'), [publishedCourses]);

  const completed7EduCount = useMemo(() => {
    return courses7Edu.filter(c => completedCourses.includes(c.id)).length;
  }, [courses7Edu, completedCourses]);

  const completedTotvsCount = useMemo(() => {
    return coursesTotvs.filter(c => completedCourses.includes(c.id)).length;
  }, [coursesTotvs, completedCourses]);

  const is7Edu100 = courses7Edu.length > 0 && completed7EduCount === courses7Edu.length;
  const isTotvs100 = coursesTotvs.length > 0 && completedTotvsCount === coursesTotvs.length;
  const isFinancas100 = is7Edu100 && isTotvs100;

  // Carrega e Sincroniza os Certificados do Usuário no Firestore
  useEffect(() => {
    if (!currentUser?.id) {
      setCertificates([]);
      return;
    }

    const q = query(collection(db, 'certificates'), where('userId', '==', currentUser.id));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched: Certificate[] = [];
      snapshot.forEach(docSnap => {
        fetched.push({ id: docSnap.id, ...docSnap.data() } as Certificate);
      });
      setCertificates(fetched);
    }, (err) => {
      console.warn("Aviso na sincronização de certificados:", err);
    });

    return () => unsubscribe();
  }, [currentUser?.id]);

  // Validação em Banco e Emissão Automática
  useEffect(() => {
    if (!currentUser?.id) return;

    const autoIssueCertificates = async () => {
      const userId = currentUser.id;
      const userName = currentUser.name || 'Colaborador';
      const nowFormatted = new Date().toLocaleDateString('pt-BR');
      const nowTimeFormatted = new Date().toLocaleString('pt-BR');

      // 1. Validar e Emitir Certificado do 7Edu
      if (is7Edu100) {
        const certId = `certificado_7edu_${userId}`;
        const certRef = doc(db, 'certificates', certId);
        try {
          const docSnap = await getDocFromServer(certRef);
          if (!docSnap.exists()) {
            const newCert: Certificate = {
              id: certId,
              userId,
              nomeUsuario: userName,
              tipoCertificado: '7Edu',
              treinamento: 'Sistema 7Edu',
              dataConclusao: nowFormatted,
              dataEmissao: nowTimeFormatted,
              timestampConclusao: Date.now(),
              status: 'emitido'
            };
            await setDoc(certRef, newCert);
          }
        } catch (e) {
          console.warn("Aviso ao emitir certificado 7Edu:", e);
        }
      }

      // 2. Validar e Emitir Certificado do TOTVS
      if (isTotvs100) {
        const certId = `certificado_totvs_${userId}`;
        const certRef = doc(db, 'certificates', certId);
        try {
          const docSnap = await getDocFromServer(certRef);
          if (!docSnap.exists()) {
            const newCert: Certificate = {
              id: certId,
              userId,
              nomeUsuario: userName,
              tipoCertificado: 'TOTVS',
              treinamento: 'Sistema TOTVS',
              dataConclusao: nowFormatted,
              dataEmissao: nowTimeFormatted,
              timestampConclusao: Date.now(),
              status: 'emitido'
            };
            await setDoc(certRef, newCert);
          }
        } catch (e) {
          console.warn("Aviso ao emitir certificado TOTVS:", e);
        }
      }

      // 3. Validar e Emitir Certificado de Finanças (Apenas se 7Edu E TOTVS concluídos)
      if (isFinancas100) {
        const certId = `certificado_financas_${userId}`;
        const certRef = doc(db, 'certificates', certId);
        try {
          const docSnap = await getDocFromServer(certRef);
          if (!docSnap.exists()) {
            const newCert: Certificate = {
              id: certId,
              userId,
              nomeUsuario: userName,
              tipoCertificado: 'Financas',
              treinamento: 'Finanças',
              dataConclusao: nowFormatted,
              dataEmissao: nowTimeFormatted,
              timestampConclusao: Date.now(),
              prerequisitosConcluidos: ['7Edu', 'TOTVS'],
              status: 'emitido'
            };
            await setDoc(certRef, newCert);
          }
        } catch (e) {
          console.warn("Aviso ao emitir certificado Finanças:", e);
        }
      }
    };

    autoIssueCertificates();
  }, [is7Edu100, isTotvs100, isFinancas100, currentUser?.id, currentUser?.name]);

  const cert7Edu = useMemo(() => {
    const found = certificates.find(c => c.tipoCertificado === '7Edu');
    if (found) return found;
    if (is7Edu100 && currentUser) {
      return {
        id: `certificado_7edu_${currentUser.id}`,
        userId: currentUser.id,
        nomeUsuario: currentUser.name,
        tipoCertificado: '7Edu' as const,
        treinamento: 'Sistema 7Edu',
        dataConclusao: new Date().toLocaleDateString('pt-BR'),
        dataEmissao: new Date().toLocaleString('pt-BR'),
        timestampConclusao: Date.now(),
        status: 'emitido' as const
      };
    }
    return null;
  }, [certificates, is7Edu100, currentUser]);

  const certTotvs = useMemo(() => {
    const found = certificates.find(c => c.tipoCertificado === 'TOTVS');
    if (found) return found;
    if (isTotvs100 && currentUser) {
      return {
        id: `certificado_totvs_${currentUser.id}`,
        userId: currentUser.id,
        nomeUsuario: currentUser.name,
        tipoCertificado: 'TOTVS' as const,
        treinamento: 'Sistema TOTVS',
        dataConclusao: new Date().toLocaleDateString('pt-BR'),
        dataEmissao: new Date().toLocaleString('pt-BR'),
        timestampConclusao: Date.now(),
        status: 'emitido' as const
      };
    }
    return null;
  }, [certificates, isTotvs100, currentUser]);

  const certFinancas = useMemo(() => {
    const found = certificates.find(c => c.tipoCertificado === 'Financas');
    if (found) return found;
    if (isFinancas100 && currentUser) {
      return {
        id: `certificado_financas_${currentUser.id}`,
        userId: currentUser.id,
        nomeUsuario: currentUser.name,
        tipoCertificado: 'Financas' as const,
        treinamento: 'Finanças',
        dataConclusao: new Date().toLocaleDateString('pt-BR'),
        dataEmissao: new Date().toLocaleString('pt-BR'),
        timestampConclusao: Date.now(),
        prerequisitosConcluidos: ['7Edu', 'TOTVS'],
        status: 'emitido' as const
      };
    }
    return null;
  }, [certificates, isFinancas100, currentUser]);

  // Função para resetar apenas o empenho (progresso das aulas)
  const handleResetEmpenhoOnly = async () => {
    if (!currentUser?.id) {
      alert("Nenhum usuário logado para redefinir.");
      return;
    }

    const confirmReset = window.confirm(
      "Deseja resetar apenas o Empenho (dados de engajamento e progresso das vídeo-aulas) para validação?"
    );
    if (!confirmReset) return;

    setIsAppLoading(true);
    try {
      const userId = currentUser.id;
      setCompletedCourses([]);
      localStorage.removeItem('fapacademy_progress');

      try {
        const userRef = doc(db, 'users', userId);
        await updateDoc(userRef, {
          completedCourses: []
        });
      } catch (e) {
        console.warn("Aviso ao atualizar progresso do usuário no Firestore:", e);
      }

      alert("Dados de empenho e engajamento resetados com sucesso para validação!");
    } catch (err) {
      console.error("Erro ao resetar empenho:", err);
      alert("Empenho local redefinido com sucesso.");
    } finally {
      setIsAppLoading(false);
    }
  };

  // Função para eliminar/revogar apenas os certificados emitidos
  const handleResetCertificatesOnly = async () => {
    if (!currentUser?.id) {
      alert("Nenhum usuário logado para redefinir.");
      return;
    }

    const confirmReset = window.confirm(
      "Deseja eliminar/revogar todos os Certificados emitidos para este usuário?"
    );
    if (!confirmReset) return;

    setIsAppLoading(true);
    try {
      const userId = currentUser.id;
      const certIds = [
        `certificado_7edu_${userId}`,
        `certificado_totvs_${userId}`,
        `certificado_financas_${userId}`
      ];

      for (const certId of certIds) {
        try {
          await deleteDoc(doc(db, 'certificates', certId));
        } catch (e) {
          console.warn(`Aviso ao excluir certificado ${certId}:`, e);
        }
      }

      try {
        const qCert = query(collection(db, 'certificates'), where('userId', '==', userId));
        const snapshotCert = await getDocs(qCert);
        for (const certDoc of snapshotCert.docs) {
          await deleteDoc(doc(db, 'certificates', certDoc.id));
        }
      } catch (e) {
        console.warn("Aviso ao buscar certificados adicionais para exclusão:", e);
      }

      setCertificates([]);
      alert("Todos os certificados do usuário foram eliminados com sucesso!");
    } catch (err) {
      console.error("Erro ao eliminar certificados:", err);
      alert("Certificados locais eliminados com sucesso.");
    } finally {
      setIsAppLoading(false);
    }
  };

  // Função para resetar o empenho (progresso das aulas) e redefinir certificados
  const handleResetProgressAndCertificates = async () => {
    if (!currentUser?.id) {
      alert("Nenhum usuário logado para redefinir.");
      return;
    }

    const confirmReset = window.confirm(
      "Atenção: Esta ação administrativa irá redefinir todo o seu empenho (progresso de aulas) e revogar os certificados emitidos. Deseja prosseguir com a redefinição definitiva?"
    );
    if (!confirmReset) return;

    setIsAppLoading(true);
    try {
      const userId = currentUser.id;

      // 1. Apagar os certificados do usuário no Firestore
      const certIds = [
        `certificado_7edu_${userId}`,
        `certificado_totvs_${userId}`,
        `certificado_financas_${userId}`
      ];

      for (const certId of certIds) {
        try {
          await deleteDoc(doc(db, 'certificates', certId));
        } catch (e) {
          console.warn(`Aviso ao excluir certificado ${certId}:`, e);
        }
      }

      // Deleta qualquer outro certificado associado ao userId
      try {
        const qCert = query(collection(db, 'certificates'), where('userId', '==', userId));
        const snapshotCert = await getDocs(qCert);
        for (const certDoc of snapshotCert.docs) {
          await deleteDoc(doc(db, 'certificates', certDoc.id));
        }
      } catch (e) {
        console.warn("Aviso ao buscar certificados adicionais para exclusão:", e);
      }

      // 2. Limpar o progresso (empenho das aulas)
      setCompletedCourses([]);
      localStorage.removeItem('fapacademy_progress');

      // 3. Atualizar documento do usuário no Firestore
      try {
        const userRef = doc(db, 'users', userId);
        await updateDoc(userRef, {
          completedCourses: []
        });
      } catch (e) {
        console.warn("Aviso ao atualizar progresso do usuário no Firestore:", e);
      }

      setCertificates([]);

      alert("Empenho de aulas e certificados foram redefinidos com sucesso!");
    } catch (err) {
      console.error("Erro ao resetar progresso e certificados:", err);
      alert("Progresso local redefinido com sucesso.");
    } finally {
      setIsAppLoading(false);
    }
  };

  // Função administrativa para zerar todas as estatísticas de engajamento da plataforma
  const handleResetAllEngagementStats = async () => {
    const confirmReset = window.confirm(
      "Deseja realmente zerar todas as estatísticas de engajamento da plataforma?\n\n" +
      "Esta ação irá redefinir as conclusões de aulas para 0 para todos os colaboradores, " +
      "permitindo iniciar a contagem oficial a partir de agora com os acessos reais."
    );
    if (!confirmReset) return;

    setIsAppLoading(true);
    try {
      // 1. Limpar progresso local da sessão atual
      setCompletedCourses([]);
      localStorage.removeItem('fapacademy_progress');
      localStorage.setItem('fapacademy_stats_reset_time', String(Date.now()));

      // 2. Atualizar estado local de todos os usuários
      const updatedUsers = users.map(u => ({
        ...u,
        completedCourses: []
      }));
      setUsers(updatedUsers);

      // 3. Atualizar no Firestore cada usuário cadastrado
      for (const u of users) {
        try {
          const userRef = doc(db, 'users', u.id);
          await updateDoc(userRef, { completedCourses: [] });
        } catch (e) {
          console.warn(`Aviso ao zerar progresso do usuário ${u.id}:`, e);
        }
      }

      // 4. Limpar certificados emitidos no estado
      setCertificates([]);

      alert("Estatísticas zeradas com sucesso! Todas as métricas de engajamento foram reiniciadas e começam a valer a partir do zero.");
    } catch (err) {
      console.error("Erro ao zerar estatísticas:", err);
      alert("Estatísticas locais zeradas com sucesso.");
    } finally {
      setIsAppLoading(false);
    }
  };

  // --- Listeners de Dados ---
  useEffect(() => {
    // Carrega de antemão do localStorage caso esteja totalmente sem conexão
    const offlineCoursesJSON = localStorage.getItem('fapacademy_offline_courses');
    let offlineCourses: Course[] = [];
    if (offlineCoursesJSON) {
      try {
        offlineCourses = JSON.parse(offlineCoursesJSON);
      } catch (e) {
        console.warn("Erro ao deserializar fapacademy_offline_courses:", e);
      }
    }

    // Cursos (Sempre visíveis publicamente agora)
    const coursesUnsubscribe = onSnapshot(collection(db, 'courses'), 
      async (snapshot) => {
        const coursesData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Course));
        
        // Resolve local file URLs from IndexedDB if they are local keys
        const updatedCourses = await Promise.all(coursesData.map(async (course) => {
          const updatedCourse = { ...course };

          // Preserva URLs reais e mantém aulas inativas/em elaboração sem vídeo de erro fictício
          if (updatedCourse.videoUrl === '/uploads/aula_exemplo.mp4') {
            updatedCourse.videoUrl = '';
            updatedCourse.status = 'inativa';
          }

          if (course.videoUrl && course.videoUrl.startsWith('local-file-')) {
            try {
              const blob = await getLocalFile(course.videoUrl);
              if (blob) {
                updatedCourse.videoUrl = URL.createObjectURL(blob);
              }
            } catch (err) {
              console.error("Erro ao carregar arquivo de vídeo local:", err);
            }
          }
          if (course.pdfUrl && course.pdfUrl.startsWith('local-file-')) {
            try {
              const blob = await getLocalFile(course.pdfUrl);
              if (blob) {
                updatedCourse.pdfUrl = URL.createObjectURL(blob);
              }
            } catch (err) {
              console.error("Erro ao carregar material PDF local:", err);
            }
          }
          return updatedCourse;
        }));

        // Une os cursos do banco com os cursos offline salvos localmente
        const allCourses = [...offlineCourses, ...updatedCourses];
        const uniqueCoursesMap = new Map<string, Course>();
        allCourses.forEach(c => uniqueCoursesMap.set(c.id, c));
        const mergedCourses = Array.from(uniqueCoursesMap.values());

        // Sort: items with createdAt descending, then items without by numeric ID ascending
        mergedCourses.sort((a, b) => {
          const aTime = a.createdAt || 0;
          const bTime = b.createdAt || 0;
          if (aTime || bTime) {
            return bTime - aTime;
          }
          const aId = parseInt(a.id) || 999;
          const bId = parseInt(b.id) || 999;
          return aId - bId;
        });

        setCourses(mergedCourses);
        setIsAppLoading(false);

        if (snapshot.empty && mergedCourses.length === 0) {
          COURSES.forEach(async (c) => {
            const { id, ...data } = c;
            await setDoc(doc(db, 'courses', id), {
              ...data,
              createdAt: Date.now() - (30 - (parseInt(id) || 0)) * 60000
            });
          });
        }
      },
      async (error) => {
        console.error("Erro ao carregar cursos do Firestore:", error);
        // Fallback local total se o Firestore falhar totalmente (off-line)
        const staticCoursesWithBlobs = await Promise.all(COURSES.map(async (course) => {
          const updatedCourse = { ...course };
          if (course.videoUrl && course.videoUrl.startsWith('local-file-')) {
            const blob = await getLocalFile(course.videoUrl);
            if (blob) updatedCourse.videoUrl = URL.createObjectURL(blob);
          }
          if (course.pdfUrl && course.pdfUrl.startsWith('local-file-')) {
            const blob = await getLocalFile(course.pdfUrl);
            if (blob) updatedCourse.pdfUrl = URL.createObjectURL(blob);
          }
          return updatedCourse;
        }));

        const fallbackMerged = [...offlineCourses, ...staticCoursesWithBlobs];
        const uniqueCoursesMap = new Map<string, Course>();
        fallbackMerged.forEach(c => uniqueCoursesMap.set(c.id, c));
        setCourses(Array.from(uniqueCoursesMap.values()));
        setIsAppLoading(false);
      }
    );

    return () => {
      coursesUnsubscribe();
    };
  }, []);

  // Listener de Usuários (Visível para administradores para métricas)
  useEffect(() => {
    if (!currentUser) {
      setUsers([]);
      return;
    }

    const usersUnsubscribe = onSnapshot(collection(db, 'users'), 
      (snapshot) => {
        const usersData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as User));
        setUsers(usersData);
        
        if (snapshot.empty) {
          INITIAL_USERS.forEach(async (u) => {
            const { id, ...data } = u;
            await setDoc(doc(db, 'users', id), data);
          });
        }
      },
      (error) => {
        console.warn("Aviso ao sincronizar lista de usuários:", error);
      }
    );

    return () => usersUnsubscribe();
  }, [currentUser]);

  // Sincronização em tempo real do perfil e progresso do usuário logado
  useEffect(() => {
    if (!currentUser?.id) return;

    const userDocUnsubscribe = onSnapshot(doc(db, 'users', currentUser.id), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as User;
        if (Array.isArray(data.completedCourses)) {
          setCompletedCourses(data.completedCourses);
          localStorage.setItem('fapacademy_progress', JSON.stringify(data.completedCourses));
        }
        // Mantém atualizado o objeto do usuário local caso cargo, nome ou setores permitidos mudem
        if (
          data.name !== currentUser.name || 
          data.role !== currentUser.role || 
          JSON.stringify(data.allowedSectors) !== JSON.stringify(currentUser.allowedSectors)
        ) {
          const updated = { ...currentUser, ...data };
          setCurrentUser(updated);
          localStorage.setItem('fapacademy_user', JSON.stringify(updated));
        }
      }
    }, (err) => {
      console.warn("Aviso na sincronização em tempo real do usuário:", err);
    });

    return () => userDocUnsubscribe();
  }, [currentUser?.id]);

  // --- Carregar Sessão ---
  useEffect(() => {
    const savedUser = localStorage.getItem('fapacademy_user');
    if (savedUser) {
      try {
        setCurrentUser(JSON.parse(savedUser));
      } catch (e) {
        console.error("Erro ao carregar usuário", e);
      }
    }
  }, []);

  const handleLogin = async (loginData: Pick<User, 'email' | 'password'>) => {
    setIsAppLoading(true);
    try {
      // Busca limitada para satisfazer as regras e eficiência
      const q = query(
        collection(db, 'users'), 
        where('email', '==', loginData.email.toLowerCase()), 
        where('password', '==', loginData.password)
      );
      const querySnapshot = await getDocs(q);
      
      if (!querySnapshot.empty) {
        const userDoc = querySnapshot.docs[0];
        const user = { id: userDoc.id, ...userDoc.data() } as User;
        setCurrentUser(user);
        if (Array.isArray(user.completedCourses)) {
          setCompletedCourses(user.completedCourses);
          localStorage.setItem('fapacademy_progress', JSON.stringify(user.completedCourses));
        }
        localStorage.setItem('fapacademy_user', JSON.stringify(user));
      } else {
        alert("E-mail ou senha incorretos");
      }
    } catch (error) {
      console.error("Erro no login:", error);
      alert("Erro ao conectar com o banco de dados. Verifique sua conexão.");
    } finally {
      setIsAppLoading(false);
    }
  };

  const handleMicrosoftLogin = async () => {
    setIsAppLoading(true);
    try {
      const provider = new OAuthProvider('microsoft.com');
      provider.setCustomParameters({
        tenant: 'organizations', // Restringe a contas corporativas Microsoft (Azure AD)
        prompt: 'select_account'
      });
      
      const result = await signInWithPopup(auth, provider);
      const email = result.user.email?.toLowerCase();
      
      if (!email) {
        throw new Error("Não foi possível obter o e-mail da conta Microsoft.");
      }
      
      // Verifica se o usuário já existe na coleção 'users' do Firestore
      const q = query(
        collection(db, 'users'), 
        where('email', '==', email)
      );
      const querySnapshot = await getDocs(q);
      
      let userObj: User;
      
      if (!querySnapshot.empty) {
        const userDoc = querySnapshot.docs[0];
        userObj = { id: userDoc.id, ...userDoc.data() } as User;
      } else {
        // Registra automaticamente o usuário corporativo novo
        const newId = result.user.uid || Math.random().toString(36).substr(2, 9);
        const name = result.user.displayName || email.split('@')[0].toUpperCase();
        const newUser: User = {
          id: newId,
          name,
          email,
          role: 'user',
          password: 'corporate-oauth-user', // Senha padrão fictícia de controle
          allowedSectors: ['Finanças', 'Contabilidade', 'Secretaria', 'Comercial']
        };
        await setDoc(doc(db, 'users', newId), newUser);
        userObj = newUser;
      }
      
      setCurrentUser(userObj);
      localStorage.setItem('fapacademy_user', JSON.stringify(userObj));
    } catch (error: any) {
      console.error("Erro no login Microsoft:", error);
      
      // Tratamento amigável caso o provedor Microsoft ainda não esteja ativo no Console do Firebase
      if (error.code === 'auth/operation-not-allowed' || error.code === 'auth/configuration-not-found' || error.message?.includes('provider') || error.code?.includes('configuration')) {
        const wishToSimulate = window.confirm(
          "O login integrado com Microsoft 365 / Azure AD não está ativado no Console do Firebase de desenvolvimento.\n\n" +
          "Para ativá-lo em ambiente real:\n" +
          "1. Vá ao Firebase Console -> Authentication -> Sign-in Method\n" +
          "2. Clique em 'Adicionar novo provedor' -> Microsoft e insira o Application ID e Secret do Azure AD.\n\n" +
          "Gostaria de rodar uma simulação de autenticação com e-mail corporativo para ver como o fluxo e o controle de progresso se comportam?"
        );
        
        if (wishToSimulate) {
          const testEmail = window.prompt("Insira um endereço de e-mail corporativo fictício (ex: seu.nome@suaempresa.com.br):", "colaborador@fap.com.br");
          if (testEmail && testEmail.trim()) {
            const emailClean = testEmail.trim().toLowerCase();
            const q = query(
              collection(db, 'users'), 
              where('email', '==', emailClean)
            );
            const querySnapshot = await getDocs(q);
            let userObj: User;
            if (!querySnapshot.empty) {
              const userDoc = querySnapshot.docs[0];
              userObj = { id: userDoc.id, ...userDoc.data() } as User;
            } else {
              const newId = "ms-" + Math.random().toString(36).substr(2, 9);
              userObj = {
                id: newId,
                name: emailClean.split('@')[0].toUpperCase(),
                email: emailClean,
                role: 'user',
                password: 'corporate-oauth-user',
                allowedSectors: ['Finanças', 'Contabilidade', 'Secretaria', 'Comercial']
              };
              await setDoc(doc(db, 'users', newId), userObj);
            }
            setCurrentUser(userObj);
            localStorage.setItem('fapacademy_user', JSON.stringify(userObj));
          }
        }
      } else {
        alert("Erro ao realizar login corporativo: " + (error.message || error));
      }
    } finally {
      setIsAppLoading(false);
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('fapacademy_user');
    setActiveTab('Home');
  };

  // --- Carregar Progresso ---
  useEffect(() => {
    const saved = localStorage.getItem('fapacademy_progress');
    if (saved) {
      try {
        setCompletedCourses(JSON.parse(saved));
      } catch (e) {
        console.error("Erro ao carregar progresso", e);
      }
    }
  }, []);

  // --- Salvar Progresso ---
  useEffect(() => {
    localStorage.setItem('fapacademy_progress', JSON.stringify(completedCourses));
  }, [completedCourses]);

  const isAdmin = currentUser?.role?.toLowerCase() === 'admin' || currentUser?.email === 'mateusjhonata123@gmail.com';

  const userAllowedSectors = useMemo(() => {
    if (isAdmin) return SECTORS;
    if (currentUser?.allowedSectors && currentUser.allowedSectors.length > 0) {
      return currentUser.allowedSectors;
    }
    return SECTORS;
  }, [isAdmin, currentUser]);

  const [selectedSectorFilter, setSelectedSectorFilter] = useState<SectorType | 'Todos'>('Todos');
  const [statusFilter, setStatusFilter] = useState<'todos' | 'video'>('todos');

  // Cursos acessíveis pelo usuário logado conforme permissões de setor
  const userAccessibleCourses = useMemo(() => {
    if (isAdmin) return publishedCourses;
    return publishedCourses.filter(course => {
      const cSectors = getCourseSectors(course);
      return userAllowedSectors.some(sec => cSectors.includes(sec));
    });
  }, [isAdmin, publishedCourses, userAllowedSectors]);

  // --- Lógica de Filtro ---
  const filteredCourses = useMemo(() => {
    return userAccessibleCourses
      .filter(course => {
        const cSectors = getCourseSectors(course);
        
        let matchesTab = true;
        if (activeTab === 'Todos' || activeTab === 'Home') {
          matchesTab = true;
        } else if (activeTab === '7Edu' || activeTab === 'TOTVS') {
          matchesTab = course.system === activeTab;
        } else if (SECTORS.includes(activeTab as any)) {
          matchesTab = cSectors.includes(activeTab as SectorType);
        }

        let matchesSectorFilter = true;
        if (selectedSectorFilter !== 'Todos') {
          matchesSectorFilter = cSectors.includes(selectedSectorFilter);
        }

        let matchesStatus = true;
        if (statusFilter === 'video') {
          matchesStatus = Boolean(course.videoUrl && course.videoUrl.trim() !== '');
        }

        const queryLower = searchQuery.toLowerCase().trim();
        const matchesSearch = !queryLower || 
          course.title.toLowerCase().includes(queryLower) ||
          cSectors.some(s => s.toLowerCase().includes(queryLower)) ||
          course.system.toLowerCase().includes(queryLower) ||
          (course.description && course.description.toLowerCase().includes(queryLower));

        return matchesTab && matchesSectorFilter && matchesStatus && matchesSearch;
      })
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [activeTab, selectedSectorFilter, statusFilter, searchQuery, userAccessibleCourses]);

  const toggleComplete = async (id: string) => {
    const isNowCompleted = !completedCourses.includes(id);
    if (isNowCompleted) {
      setShowToast(true);
      setTimeout(() => setShowToast(false), 3000);
    }
    const newCompleted = completedCourses.includes(id) 
      ? completedCourses.filter(item => item !== id) 
      : [...completedCourses, id];
      
    setCompletedCourses(newCompleted);
    localStorage.setItem('fapacademy_progress', JSON.stringify(newCompleted));

    if (currentUser?.id) {
      try {
        await updateDoc(doc(db, 'users', currentUser.id), {
          completedCourses: newCompleted,
          updatedAt: Date.now()
        });
      } catch (e) {
        console.warn("Aviso ao salvar progresso no Firestore:", e);
      }
    }
  };

  const userCompletedCount = useMemo(() => {
    return completedCourses.filter(id => userAccessibleCourses.some(c => c.id === id)).length;
  }, [completedCourses, userAccessibleCourses]);

  const progressPercentage = Math.round((userCompletedCount / Math.max(1, userAccessibleCourses.length)) * 100);
  const hasUnlockedCertificates = is7Edu100 || isTotvs100 || isFinancas100;
  const unlockedCount = (is7Edu100 ? 1 : 0) + (isTotvs100 ? 1 : 0) + (isFinancas100 ? 1 : 0);

  return (
    <AnimatePresence mode="wait">
      {!currentUser ? (
        <motion.div
          key="login"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.3 }}
        >
          <LoginView users={users} onLogin={handleLogin} onMicrosoftLogin={handleMicrosoftLogin} />
        </motion.div>
      ) : (
        <motion.div 
          key="app"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className={`flex min-h-screen font-sans transition-colors duration-300 ${theme === 'dark' ? 'dark bg-[#0B0F19] text-slate-100' : 'bg-[#F1F5F9] text-slate-900'}`}
        >
          {/* --- Overlay Mobile --- */}
          <AnimatePresence>
            {isSidebarOpen && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsSidebarOpen(false)}
                className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-md lg:hidden"
              />
            )}
          </AnimatePresence>

          {/* --- Sidebar --- */}
      <aside 
        className={`fixed inset-y-0 left-0 z-50 lg:sticky lg:top-0 h-screen transition-all duration-300 ease-in-out overflow-hidden flex flex-col shrink-0 border-r border-[#16274A] bg-[#0B172E] text-white shadow-2xl lg:shadow-none ${
          isSidebarOpen 
            ? 'translate-x-0 w-64 min-w-[16rem]' 
            : '-translate-x-full lg:translate-x-0 lg:w-0 lg:min-w-0 w-0 pointer-events-none'
        }`}
      >
        <div className="flex h-full flex-col min-h-0 bg-[#0B172E]">
          {/* Logo Header */}
          <div className="p-4 border-b border-blue-900/40 shrink-0">
            <button 
              onClick={() => { setActiveTab('Home'); if (window.innerWidth < 1024) setIsSidebarOpen(false); }}
              className="flex items-center gap-3 hover:opacity-85 transition-opacity w-full text-left"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-sky-500 text-white shadow-md shadow-blue-500/20 shrink-0">
                <GraduationCap size={22} />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-lg font-black tracking-tight block leading-tight text-white">
                  FapAcademy
                </span>
                <span className="text-[10px] font-bold text-blue-400 uppercase tracking-wider block">
                  Treinamento Integrado
                </span>
              </div>
            </button>
          </div>

          {/* Navegação - Rola internamente caso a tela seja pequena, sem criar espaço vazio */}
          <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-1 overscroll-contain">
            <SidebarItem 
              icon={<HomeIcon size={18} />} 
              label="Início" 
              active={activeTab === 'Home'} 
              onClick={() => { setActiveTab('Home'); if (window.innerWidth < 1024) setIsSidebarOpen(false); }} 
            />
            <SidebarItem 
              icon={<LayoutDashboard size={18} />} 
              label="Todos os Cursos" 
              active={activeTab === 'Todos'} 
              onClick={() => { setActiveTab('Todos'); if (window.innerWidth < 1024) setIsSidebarOpen(false); }} 
            />
            <SidebarItem 
              icon={<BarChart2 size={18} className="text-emerald-400" />} 
              label="Meu Empenho" 
              active={activeTab === 'MeuEmpenho'} 
              onClick={() => { setActiveTab('MeuEmpenho'); if (window.innerWidth < 1024) setIsSidebarOpen(false); }} 
            />
            <SidebarItem 
              icon={<Award size={18} className={hasUnlockedCertificates ? "text-amber-400 animate-pulse" : "text-amber-400"} />} 
              label="Certificados" 
              active={activeTab === 'Certificados'} 
              hasNotification={hasUnlockedCertificates}
              badge={
                hasUnlockedCertificates ? (
                  <span className="px-2 py-0.5 text-[10px] font-black uppercase rounded-full bg-amber-500 text-slate-950 animate-pulse flex items-center gap-1 shadow-sm shrink-0">
                    <Sparkles size={10} /> {unlockedCount} {unlockedCount > 1 ? 'Novos' : 'Novo'}
                  </span>
                ) : null
              }
              onClick={() => { setActiveTab('Certificados'); if (window.innerWidth < 1024) setIsSidebarOpen(false); }} 
            />
            
            <div className="pt-2.5 pb-1">
              <p className="px-3 text-[10px] font-black uppercase tracking-wider text-blue-300/70">
                Setores
              </p>
            </div>
            {SECTORS.map((sector) => {
              const isAllowed = userAllowedSectors.includes(sector);
              const sectorCoursesCount = publishedCourses.filter(c => getCourseSectors(c).includes(sector)).length;
              
              const icon = sector === 'Finanças' ? <DollarSign size={18} className={isAllowed ? "text-emerald-400" : "text-slate-500"} />
                : sector === 'Contabilidade' ? <Calculator size={18} className={isAllowed ? "text-indigo-400" : "text-slate-500"} />
                : sector === 'Secretaria' ? <FileSpreadsheet size={18} className={isAllowed ? "text-amber-400" : "text-slate-500"} />
                : <Briefcase size={18} className={isAllowed ? "text-purple-400" : "text-slate-500"} />;

              return (
                <SidebarItem 
                  key={sector}
                  icon={icon}
                  label={sector} 
                  active={activeTab === sector} 
                  badge={
                    !isAllowed ? (
                      <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded flex items-center gap-1 shadow-xs shrink-0 bg-red-950/70 text-red-300 border border-red-800/80">
                        <Lock size={10} /> Restrito
                      </span>
                    ) : (
                      <span className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full shrink-0 ${
                        activeTab === sector 
                          ? 'bg-blue-800 text-white' 
                          : 'bg-blue-950/80 text-blue-200 border border-blue-800/50'
                      }`}>
                        {sectorCoursesCount}
                      </span>
                    )
                  }
                  onClick={() => {
                    if (!isAllowed) {
                      alert(`Acesso Restrito: Seu perfil de colaborador não possui autorização para visualizar os treinamentos do setor de ${sector}. Entre em contato com a administração caso necessite de liberação.`);
                      return;
                    }
                    setActiveTab(sector); 
                    setSelectedSectorFilter('Todos');
                    if (window.innerWidth < 1024) setIsSidebarOpen(false); 
                  }} 
                />
              );
            })}

            <div className="pt-2.5 pb-1">
              <p className="px-3 text-[10px] font-black uppercase tracking-wider text-blue-300/70">
                Sistemas
              </p>
            </div>
            <SidebarItem 
              icon={<BookOpen size={18} />} 
              label="7Edu" 
              active={activeTab === '7Edu'} 
              onClick={() => { setActiveTab('7Edu'); setSelectedSectorFilter('Todos'); if (window.innerWidth < 1024) setIsSidebarOpen(false); }} 
            />
            <SidebarItem 
              icon={<Settings size={18} />} 
              label="TOTVS" 
              active={activeTab === 'TOTVS'} 
              onClick={() => { setActiveTab('TOTVS'); setSelectedSectorFilter('Todos'); if (window.innerWidth < 1024) setIsSidebarOpen(false); }} 
            />

            {currentUser && (currentUser.role?.toLowerCase() === 'admin' || currentUser.email === 'mateusjhonata123@gmail.com') && (
                <>
                  <div className="pt-2.5 pb-1">
                    <p className="px-3 text-[10px] font-black uppercase tracking-wider text-blue-300/70">
                      Administração
                    </p>
                  </div>
                  <SidebarItem 
                    icon={<Users size={18} />} 
                    label="Controle Geral" 
                    active={activeTab === 'Admin'} 
                    onClick={() => { setActiveTab('Admin'); if (window.innerWidth < 1024) setIsSidebarOpen(false); }} 
                  />
                </>
              )}
          </nav>

          {/* Bloco Inferior Compacto: Tema + Progresso + Usuário / Login (Acompanha a barra perfeitamente sem vácuo) */}
          <div className="shrink-0 border-t border-blue-900/40 bg-[#081226]">
            {/* Alternador de Tema */}
            <div className="px-4 py-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {theme === 'dark' ? <Moon size={14} className="text-blue-400" /> : <Sun size={14} className="text-amber-400" />}
                <span className="text-xs font-semibold text-slate-300">
                  Tema {theme === 'dark' ? 'Escuro' : 'Claro'}
                </span>
              </div>
              <button
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className={`relative inline-flex h-5 w-10 items-center rounded-full transition-colors focus:outline-none ${
                  theme === 'dark' ? 'bg-[#3B82F6]' : 'bg-slate-700'
                }`}
                title={`Alternar para tema ${theme === 'dark' ? 'claro' : 'escuro'}`}
              >
                <div
                  className={`flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white shadow-sm transition-transform ${
                    theme === 'dark' ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Progresso Geral na Sidebar */}
            <div className="px-4 py-2 border-t border-blue-900/40">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Seu Progresso
                </span>
                <span className="text-xs font-black text-blue-400">
                  {progressPercentage}%
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full overflow-hidden bg-blue-950 border border-blue-900/40">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPercentage}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500"
                />
              </div>
              <p className="mt-1 text-[10px] text-slate-400">
                {userCompletedCount} de {userAccessibleCourses.length} aulas concluídas
              </p>
            </div>

            {/* User Profile / Login (Final da Barra Lateral) */}
            <div className="p-3 border-t border-blue-900/40 bg-[#070F20]">
              <div className="flex items-center gap-2.5 rounded-xl p-2 border border-blue-900/50 bg-blue-950/40 hover:bg-blue-950/60 transition-all shadow-sm">
                <div className="h-8 w-8 rounded-lg flex items-center justify-center text-xs font-black text-white shrink-0 shadow-sm bg-gradient-to-tr from-blue-600 to-indigo-600">
                  {currentUser?.name ? currentUser.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) : 'US'}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="truncate text-xs font-bold leading-tight text-white">
                    {currentUser?.name}
                  </p>
                  <p className="truncate text-[10px] leading-tight text-slate-400">
                    {currentUser?.email}
                  </p>
                  <p className="truncate text-[9px] font-bold mt-0.5 text-blue-400">
                    {isAdmin ? 'Acesso Global' : userAllowedSectors.join(' • ')}
                  </p>
                </div>
                <button 
                  onClick={handleLogout}
                  className="p-1.5 rounded-lg transition-colors shrink-0 text-slate-400 hover:text-red-400 hover:bg-red-500/20"
                  title="Sair / Desconectar"
                >
                  <LogOut size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* --- Conteúdo Principal --- */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Header Fixed Glassmorphism - Senior SaaS UX/UI */}
        <header 
          className={`sticky top-0 z-40 flex h-14 items-center justify-between px-4 sm:px-6 transition-all duration-300 border-b ${
            theme === 'dark'
              ? isHeaderScrolled
                ? 'bg-[#0B0F19]/90 border-slate-800/90 shadow-xl shadow-black/40 backdrop-blur-xl text-white'
                : 'bg-[#0F172A]/85 border-slate-800/60 shadow-sm backdrop-blur-md text-white'
              : isHeaderScrolled
                ? 'bg-white/95 border-slate-200/90 shadow-md backdrop-blur-xl text-slate-900'
                : 'bg-white/90 border-slate-200/80 shadow-sm backdrop-blur-md text-slate-900'
          }`}
        >
          {/* Lado Esquerdo: Menu Hamburger + Logo FapAcademy */}
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className={`p-2 rounded-xl transition-all flex items-center justify-center border shadow-sm shrink-0 active:scale-95 ${
                theme === 'dark' 
                  ? 'text-slate-300 hover:text-white hover:bg-slate-800/80 border-slate-800/60' 
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border-slate-200/80'
              }`}
              title={isSidebarOpen ? "Ocultar Menu Lateral" : "Exibir Menu Lateral"}
            >
              {isSidebarOpen ? <X size={19} /> : <Menu size={19} />}
            </button>

            <button 
              onClick={() => setActiveTab('Home')}
              className="flex items-center gap-2.5 px-1 py-1 rounded-xl transition-all hover:opacity-90 group text-left shrink-0"
            >
              <div className="h-8 w-8 rounded-lg bg-gradient-to-tr from-blue-600 via-indigo-600 to-sky-500 flex items-center justify-center text-white shadow-md shadow-blue-500/20 group-hover:scale-105 transition-transform">
                <GraduationCap size={18} />
              </div>
              <span className={`font-display font-black text-base tracking-tight leading-none ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                FapAcademy
              </span>
            </button>
          </div>

          {/* Lado Centro: Pesquisa Integrada Limpa */}
          <div className="flex flex-1 items-center justify-center px-4 max-w-md">
            {activeTab !== 'Home' && (
              <div className="relative w-full max-w-sm sm:max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                <input 
                  type="text" 
                  placeholder="Pesquisar procedimento..." 
                  className={`w-full rounded-xl border py-1.5 pl-9 pr-4 text-xs sm:text-sm outline-none transition-all shadow-inner ${
                    theme === 'dark'
                      ? 'bg-slate-900/70 border-slate-800 text-slate-100 placeholder-slate-400 focus:border-blue-500/80 focus:bg-slate-900 focus:ring-2 focus:ring-blue-500/20'
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/10'
                  }`}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            )}
          </div>

          {/* Lado Direito: Alternador de Tema + Perfil do Usuário Limpo */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className={`p-2 rounded-xl transition-all border flex items-center justify-center shadow-sm shrink-0 active:scale-95 ${
                theme === 'dark' 
                  ? 'text-slate-300 hover:text-amber-300 hover:bg-slate-800/80 border-slate-800/60' 
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border-slate-200/80'
              }`}
              title={`Alternar para modo ${theme === 'dark' ? 'claro' : 'escuro'}`}
            >
              {theme === 'dark' ? <Sun size={17} className="text-amber-400" /> : <Moon size={17} className="text-slate-700" />}
            </button>

            <div 
              onClick={() => setActiveTab('MeuEmpenho')}
              className={`flex items-center gap-2 p-1 sm:px-2.5 sm:py-1 rounded-xl border transition-all cursor-pointer group shadow-sm shrink-0 active:scale-95 ${
                theme === 'dark' 
                  ? 'bg-slate-900/60 hover:bg-slate-800/80 border-slate-800/80' 
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200'
              }`}
              title="Acessar Meu Empenho"
            >
              <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-xs font-black text-white shadow-sm ring-1 ring-blue-400/30 group-hover:scale-105 transition-transform">
                {currentUser?.name ? currentUser.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) : 'FA'}
              </div>
              <span className={`hidden md:inline-block text-xs font-bold ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>
                {currentUser?.name || 'Colaborador'}
              </span>
            </div>
          </div>
        </header>

        {/* Área de Conteúdo Dinâmica */}
        <div className="flex-1 overflow-y-auto pb-20 lg:pb-0" onScroll={handleContentScroll}>
          <AnimatePresence mode="wait">
            {activeTab === 'Home' ? (
              <HomeView 
                key="home" 
                onNavigate={(tab) => {
                  setActiveTab(tab);
                  setSelectedSectorFilter('Todos');
                }} 
                theme={theme}
                courses={publishedCourses}
                completedCourses={completedCourses}
                userAllowedSectors={userAllowedSectors}
                watchProgress={watchProgress}
                onOpenMedia={(course, type, seekTime) => {
                  setSelectedCourse(course);
                  setModalType(type);
                  if (seekTime !== undefined) {
                    setInitialSeekTime(seekTime);
                  } else {
                    setInitialSeekTime(watchProgress[course.id]?.currentTime || 0);
                  }
                }}
              />
            ) : activeTab === 'MeuEmpenho' ? (
              <UserDashboard 
                key="meu-empenho"
                userName={currentUser?.name || ''}
                courses={userAccessibleCourses}
                completedCourses={completedCourses}
                onNavigateToTab={(tab) => {
                  setActiveTab(tab);
                  setSelectedSectorFilter('Todos');
                }}
                onOpenMedia={(course, type) => {
                  setSelectedCourse(course);
                  setModalType(type);
                }}
                onResetEmpenho={handleResetEmpenhoOnly}
                onEliminarCertificados={handleResetCertificatesOnly}
                onResetAll={handleResetProgressAndCertificates}
                theme={theme}
              />
            ) : activeTab === 'Certificados' ? (
              <CertificatesView 
                key="certificates"
                userName={currentUser?.name || ''}
                courses={userAccessibleCourses}
                completedCourses={completedCourses}
                cert7Edu={cert7Edu}
                certTotvs={certTotvs}
                certFinancas={certFinancas}
                onViewCert={(cert) => {
                  setSelectedCertModal(cert);
                  setIsCertModalOpen(true);
                }}
                onDownloadCert={(cert) => {
                  setSelectedCertModal(cert);
                  setIsCertModalOpen(true);
                }}
                onNavigateToSystem={(system) => setActiveTab(system as TabType)}
                onResetEmpenho={handleResetEmpenhoOnly}
                onEliminarCertificados={handleResetCertificatesOnly}
                onResetProgress={handleResetProgressAndCertificates}
                theme={theme}
              />
            ) : activeTab === 'Admin' ? (
              <AdminView 
                key="admin" 
                users={users} 
                onAddUser={async (user) => {
                  setIsAppLoading(true);
                  try {
                    const { id, ...data } = user;
                    await setDoc(doc(db, 'users', id), data);
                  } catch (e) {
                    handleFirestoreError(e, OperationType.CREATE, 'users');
                  } finally {
                    setIsAppLoading(false);
                  }
                }} 
                onDeleteUser={async (id) => {
                  setIsAppLoading(true);
                  try {
                    await deleteDoc(doc(db, 'users', id));
                  } catch (e) {
                    handleFirestoreError(e, OperationType.DELETE, 'users');
                  } finally {
                    setIsAppLoading(false);
                  }
                }}
                onUpdateUser={async (updatedUser) => {
                  setIsAppLoading(true);
                  try {
                    const { id, ...data } = updatedUser;
                    await updateDoc(doc(db, 'users', id), data as any);
                  } catch (e) {
                    handleFirestoreError(e, OperationType.UPDATE, 'users');
                  } finally {
                    setIsAppLoading(false);
                  }
                }}
                courses={courses}
                onAddCourse={async (course) => {
                  setIsAppLoading(true);
                  const newId = course.id || `course_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
                  const fullCourse: Course = {
                    ...course,
                    id: newId,
                    createdAt: course.createdAt || Date.now()
                  };
                  
                  // Immediate local UI update
                  setCourses(prev => {
                    const updated = [fullCourse, ...prev.filter(c => c.id !== newId)];
                    try {
                      localStorage.setItem('fapacademy_offline_courses', JSON.stringify(updated));
                    } catch (err) {
                      console.warn("Storage save error:", err);
                    }
                    return updated;
                  });

                  // Cloud Firestore sync
                  try {
                    const { id, ...data } = fullCourse;
                    await setDoc(doc(db, 'courses', id), {
                      ...data,
                      createdAt: fullCourse.createdAt
                    }, { merge: true });
                  } catch (e) {
                    console.warn("Firestore sync offline/deferred, mantido localmente:", e);
                  } finally {
                    setIsAppLoading(false);
                  }
                }}
                onDeleteCourse={async (id) => {
                  setIsAppLoading(true);
                  // Immediate local UI update
                  setCourses(prev => {
                    const updated = prev.filter(c => c.id !== id);
                    try {
                      localStorage.setItem('fapacademy_offline_courses', JSON.stringify(updated));
                    } catch (err) {
                      console.warn("Storage save error:", err);
                    }
                    return updated;
                  });

                  try {
                    await deleteDoc(doc(db, 'courses', id));
                  } catch (e) {
                    console.warn("Firestore delete deferred:", e);
                  } finally {
                    setIsAppLoading(false);
                  }
                }}
                onUpdateCourse={async (updatedCourse) => {
                  setIsAppLoading(true);
                  // Immediate local UI update
                  setCourses(prev => {
                    const updated = prev.map(c => c.id === updatedCourse.id ? updatedCourse : c);
                    try {
                      localStorage.setItem('fapacademy_offline_courses', JSON.stringify(updated));
                    } catch (err) {
                      console.warn("Storage save error:", err);
                    }
                    return updated;
                  });

                  try {
                    const { id, ...data } = updatedCourse;
                    await setDoc(doc(db, 'courses', id), data, { merge: true });
                  } catch (e) {
                    console.warn("Firestore update deferred, mantido localmente:", e);
                  } finally {
                    setIsAppLoading(false);
                  }
                }}
                onSyncData={async () => {
                  setIsAppLoading(true);
                  try {
                    // Sync original courses - Use a more robust check (delete existing and rewrite to ensure 25)
                    const coursesCol = collection(db, 'courses');
                    const currentCoursesSnap = await getDocs(coursesCol);
                    // Sync baseline courses safely without deleting custom courses or registered videos
                    const existingMap = new Map();
                    currentCoursesSnap.docs.forEach(d => existingMap.set(d.id, d.data()));
                    
                    for (const course of COURSES) {
                      const { id, ...data } = course;
                      const existing = existingMap.get(id);
                      // Preserve existing video and pdf if registered by user
                      const videoUrl = (existing?.videoUrl && existing.videoUrl.trim() !== '')
                        ? existing.videoUrl
                        : (course.videoUrl || '');
                      const pdfUrl = (existing?.pdfUrl && existing.pdfUrl.trim() !== '')
                        ? existing.pdfUrl
                        : (course.pdfUrl || '');

                      await setDoc(doc(db, 'courses', id), {
                        ...data,
                        ...existing,
                        videoUrl,
                        pdfUrl,
                        updatedAt: Date.now()
                      }, { merge: true });
                    }

                    // Sync original users
                    for (const user of INITIAL_USERS) {
                      const userDoc = await getDocFromServer(doc(db, 'users', user.id));
                      if (!userDoc.exists()) {
                        const { id, ...data } = user;
                        await setDoc(doc(db, 'users', id), data);
                      }
                    }
                    alert("Aulas sincronizadas com sucesso! Todos os vídeos e materiais foram vinculados e preservados.");
                  } catch (e) {
                    console.error("Erro ao sincronizar dados", e);
                  } finally {
                    setIsAppLoading(false);
                  }
                }}
                onResetProgress={handleResetProgressAndCertificates}
                onResetEngagementStats={handleResetAllEngagementStats}
                theme={theme}
              />
            ) : (
              <motion.div 
                key="study-area"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="p-4 lg:p-8"
              >
                <CertificateBanners 
                  is7Edu100={is7Edu100}
                  isTotvs100={isTotvs100}
                  isFinancas100={isFinancas100}
                  cert7Edu={cert7Edu}
                  certTotvs={certTotvs}
                  certFinancas={certFinancas}
                  onViewCert={(cert) => {
                    setSelectedCertModal(cert);
                    setIsCertModalOpen(true);
                  }}
                  onDownloadCert={(cert) => {
                    setSelectedCertModal(cert);
                    setIsCertModalOpen(true);
                  }}
                  theme={theme}
                />

                <div className="mb-8">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        {SECTORS.includes(activeTab as any) && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-500/10 text-blue-500 border border-blue-500/20">
                            Setor Institucional
                          </span>
                        )}
                        {(activeTab === '7Edu' || activeTab === 'TOTVS') && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-500/10 text-indigo-500 border border-indigo-500/20">
                            Sistema Integrado
                          </span>
                        )}
                      </div>
                      <h1 className={`text-3xl font-bold tracking-tight ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                        {activeTab === 'Todos' 
                          ? 'Todos os Treinamentos' 
                          : SECTORS.includes(activeTab as any)
                            ? `Setor de ${activeTab}`
                            : `Treinamentos ${activeTab}`}
                      </h1>
                      <p className={`mt-1 transition-colors text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
                        {filteredCourses.length} {filteredCourses.length === 1 ? 'procedimento disponível' : 'procedimentos disponíveis'} {searchQuery ? 'para sua pesquisa' : 'para capacitação operacional'}.
                      </p>
                    </div>

                    {/* Filtros: Status & Setor */}
                    <div className="flex flex-col gap-2">
                      {/* Filtro por Status: Todas / Vídeo Aulas */}
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar sm:flex-wrap max-w-full -mx-4 px-4 sm:mx-0 sm:px-0">
                        <span className={`text-xs font-semibold mr-1 flex items-center gap-1 shrink-0 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                          <Sparkles size={13} /> Conteúdo:
                        </span>
                        <button
                          onClick={() => setStatusFilter('todos')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 active:scale-95 ${
                            statusFilter === 'todos'
                              ? 'bg-blue-600 text-white shadow-sm'
                              : theme === 'dark'
                                ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-700/80 border border-slate-700'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                          }`}
                        >
                          Todas ({userAccessibleCourses.length})
                        </button>
                        <button
                          onClick={() => setStatusFilter('video')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 active:scale-95 ${
                            statusFilter === 'video'
                              ? 'bg-blue-600 text-white shadow-sm'
                              : theme === 'dark'
                                ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-700/80 border border-slate-700'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                          }`}
                        >
                          <Play size={11} fill="currentColor" /> Vídeo Aulas ({userAccessibleCourses.filter(hasCourseVideo).length})
                        </button>
                      </div>

                      {/* Filtro Rápido de Setor se estiver em abas gerais ou de sistema */}
                      {!SECTORS.includes(activeTab as any) && (
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 pt-0.5 no-scrollbar sm:flex-wrap max-w-full -mx-4 px-4 sm:mx-0 sm:px-0">
                          <span className={`text-xs font-semibold mr-1 flex items-center gap-1 shrink-0 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                            <Filter size={13} /> Setor:
                          </span>
                          <button
                            onClick={() => setSelectedSectorFilter('Todos')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 active:scale-95 ${
                              selectedSectorFilter === 'Todos'
                                ? 'bg-blue-600 text-white shadow-sm'
                                : theme === 'dark'
                                  ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-700/80 border border-slate-700'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                            }`}
                          >
                            Todos os Setores
                          </button>
                          {SECTORS.map(sec => {
                            const isAllowed = userAllowedSectors.includes(sec);
                            const count = userAccessibleCourses.filter(c => getCourseSectors(c).includes(sec)).length;
                            return (
                              <button
                                key={sec}
                                disabled={!isAllowed}
                                onClick={() => setSelectedSectorFilter(sec)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 active:scale-95 ${
                                  !isAllowed
                                    ? 'opacity-40 cursor-not-allowed bg-slate-800 text-slate-500'
                                    : selectedSectorFilter === sec
                                      ? 'bg-blue-600 text-white shadow-sm'
                                      : theme === 'dark'
                                        ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-700/80 border border-slate-700'
                                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                                }`}
                                title={!isAllowed ? `Acesso restrito ao setor ${sec}` : undefined}
                              >
                                {!isAllowed && <Lock size={11} className="text-red-400" />}
                                {sec} ({count})
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Grid de Cards */}
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  <AnimatePresence mode="popLayout">
                    {filteredCourses.map((course) => (
                      <CourseCard 
                        key={course.id} 
                        course={course} 
                        isCompleted={completedCourses.includes(course.id)}
                        onToggleComplete={toggleComplete}
                        onOpenMedia={(type) => {
                          setSelectedCourse(course);
                          setModalType(type);
                        }}
                        theme={theme}
                      />
                    ))}
                  </AnimatePresence>
                </div>

                {filteredCourses.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-20 text-center">
                    <div className="rounded-full bg-slate-200 p-6 mb-4">
                      <Search size={48} className="text-slate-400" />
                    </div>
                    <h3 className="text-lg font-semibold text-slate-900">Nenhum resultado encontrado</h3>
                    <p className="text-slate-500">Tente ajustar sua busca ou filtro para encontrar o que procura.</p>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Modal de Mídia */}
        {(() => {
          const liveSelectedCourse = selectedCourse 
            ? (courses.find(c => c.id === selectedCourse.id) || selectedCourse)
            : null;
          return (
            <MediaModal 
              isOpen={!!modalType} 
              type={modalType} 
              course={liveSelectedCourse} 
              courses={userAccessibleCourses}
              initialSeekTime={initialSeekTime}
              onTimeUpdateProgress={handleUpdateWatchProgress}
              onSelectCourse={(c) => {
                setSelectedCourse(c);
                setInitialSeekTime(watchProgress[c.id]?.currentTime || 0);
              }}
              isCompleted={liveSelectedCourse ? completedCourses.includes(liveSelectedCourse.id) : false}
              onToggleComplete={toggleComplete}
              onClose={() => {
                setModalType(null);
                setSelectedCourse(null);
                setInitialSeekTime(undefined);
              }} 
              onPrev={(() => {
                if (!liveSelectedCourse) return undefined;
                const currentIndex = filteredCourses.findIndex(c => c.id === liveSelectedCourse.id);
                if (currentIndex > 0) {
                  return () => setSelectedCourse(filteredCourses[currentIndex - 1]);
                }
                return undefined;
              })()}
              onNext={(() => {
                if (!liveSelectedCourse) return undefined;
                const currentIndex = filteredCourses.findIndex(c => c.id === liveSelectedCourse.id);
                if (currentIndex !== -1 && currentIndex < filteredCourses.length - 1) {
                  return () => setSelectedCourse(filteredCourses[currentIndex + 1]);
                }
                return undefined;
              })()}
            />
          );
        })()}

        {/* Modal de Certificados */}
        <CertificateModal 
          isOpen={isCertModalOpen}
          certificate={selectedCertModal}
          userName={currentUser?.name || ''}
          onClose={() => {
            setIsCertModalOpen(false);
            setSelectedCertModal(null);
          }}
        />

        {/* Achievement Toast */}
        <AnimatePresence>
          {showToast && (
            <motion.div
              initial={{ opacity: 0, y: 50, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.8 }}
              className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-3 bg-emerald-600 text-white px-6 py-4 rounded-2xl shadow-2xl shadow-emerald-200"
            >
              <div className="h-10 w-10 bg-white/20 rounded-xl flex items-center justify-center">
                <Trophy size={24} className="text-white" />
              </div>
              <div>
                <p className="font-bold text-lg leading-none mb-1">Parabéns!</p>
                <p className="text-emerald-100 text-sm">Você concluiu mais um treinamento.</p>
              </div>
              <button 
                onClick={() => setShowToast(false)}
                className="ml-4 p-1 hover:bg-white/10 rounded-md transition-colors"
              >
                <X size={18} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
        {/* Mobile Bottom Navigation Bar - Fast native navigation on mobile devices */}
        <nav 
          aria-label="Navegação inferior mobile"
          className="fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-white/95 dark:bg-[#0B172E]/95 backdrop-blur-xl border-t border-slate-200/90 dark:border-blue-950/80 px-2 py-1 flex items-center justify-around shadow-2xl safe-bottom"
        >
          <button
            onClick={() => { setActiveTab('Home'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all min-w-[56px] active:scale-95 ${
              activeTab === 'Home' 
                ? 'text-blue-600 dark:text-blue-400 font-extrabold' 
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <HomeIcon size={19} className={activeTab === 'Home' ? 'stroke-[2.5]' : 'stroke-2'} />
            <span className="text-[10px] mt-0.5">Início</span>
          </button>

          <button
            onClick={() => { setActiveTab('Todos'); setSelectedSectorFilter('Todos'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all min-w-[56px] active:scale-95 ${
              activeTab === 'Todos' || SECTORS.includes(activeTab as any) || activeTab === '7Edu' || activeTab === 'TOTVS'
                ? 'text-blue-600 dark:text-blue-400 font-extrabold' 
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <LayoutDashboard size={19} className={activeTab === 'Todos' || SECTORS.includes(activeTab as any) ? 'stroke-[2.5]' : 'stroke-2'} />
            <span className="text-[10px] mt-0.5">Aulas</span>
          </button>

          <button
            onClick={() => { setActiveTab('MeuEmpenho'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            className={`flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all min-w-[56px] active:scale-95 ${
              activeTab === 'MeuEmpenho' 
                ? 'text-emerald-600 dark:text-emerald-400 font-extrabold' 
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <BarChart2 size={19} className={activeTab === 'MeuEmpenho' ? 'text-emerald-500 stroke-[2.5]' : 'stroke-2'} />
            <span className="text-[10px] mt-0.5">Empenho</span>
          </button>

          <button
            onClick={() => { setActiveTab('Certificados'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            className={`relative flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all min-w-[56px] active:scale-95 ${
              activeTab === 'Certificados' 
                ? 'text-amber-500 font-extrabold' 
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Award size={19} className={activeTab === 'Certificados' ? 'text-amber-500 stroke-[2.5]' : 'stroke-2'} />
            <span className="text-[10px] mt-0.5">Diplomas</span>
            {hasUnlockedCertificates && (
              <span className="absolute top-0.5 right-2 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900 animate-pulse" />
            )}
          </button>

          <button
            onClick={() => setIsSidebarOpen(true)}
            className="flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all min-w-[56px] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white active:scale-95"
            title="Abrir menu lateral"
          >
            <Menu size={19} className="stroke-2" />
            <span className="text-[10px] mt-0.5">Menu</span>
          </button>
        </nav>
      </main>

      {/* AI Assistant Chatbot with tool and voice capabilities */}
      <AIAssistant 
        courses={userAccessibleCourses} 
        onOpenCourse={(course, type) => {
          setSelectedCourse(course);
          setModalType(type);
          setTimeout(() => {
            if ((window as any).__mediaModalSetTab) {
              (window as any).__mediaModalSetTab(type);
            }
          }, 50);
        }} 
      />
    </motion.div>
  )}
      
      {/* Global Loading Overlay */}
      <AnimatePresence>
        {isAppLoading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-white/80 backdrop-blur-md"
          >
            <div className="relative">
              <motion.div 
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                className="h-16 w-16 rounded-full border-4 border-slate-100 border-t-[#3B82F6]"
              />
              <div className="absolute inset-0 flex items-center justify-center text-[#3B82F6]">
                <GraduationCap size={24} />
              </div>
            </div>
            <p className="mt-4 font-bold text-slate-800 animate-pulse">Processando...</p>
          </motion.div>
        )}
      </AnimatePresence>
    </AnimatePresence>
  );
}

// --- Subcomponentes ---

const HomeView: React.FC<{ 
  onNavigate: (tab: TabType) => void, 
  theme: 'light' | 'dark',
  courses?: Course[],
  completedCourses?: string[],
  userAllowedSectors?: SectorType[],
  isAdmin?: boolean,
  onOpenMedia?: (course: Course, type: 'video' | 'pdf', seekTime?: number) => void,
  watchProgress?: Record<string, WatchProgressItem>
}> = ({ onNavigate, theme, courses = [], completedCourses = [], userAllowedSectors = SECTORS, isAdmin = false, onOpenMedia, watchProgress = {} }) => {
  const count7Edu = courses.filter(c => c.system === '7Edu').length;
  const countTotvs = courses.filter(c => c.system === 'TOTVS').length;

  const completed7Edu = courses.filter(c => c.system === '7Edu' && completedCourses.includes(c.id)).length;
  const completedTotvs = courses.filter(c => c.system === 'TOTVS' && completedCourses.includes(c.id)).length;

  const percent7Edu = count7Edu > 0 ? Math.round((completed7Edu / count7Edu) * 100) : 0;
  const percentTotvs = countTotvs > 0 ? Math.round((completedTotvs / countTotvs) * 100) : 0;

  const featuredCourses = courses.slice(0, 3);

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex flex-col min-h-screen"
    >
      {/* Hero Section Moderno */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#0B0F19] via-[#0F172A] to-[#1E293B] py-16 lg:py-24 px-4 lg:px-8 text-white border-b border-slate-800/80">
        {/* Animated Background Mesh Grid */}
        <div 
          className="absolute inset-0 opacity-[0.07] pointer-events-none"
          style={{
            backgroundImage: `radial-gradient(circle at 1px 1px, rgba(255,255,255,0.8) 1px, transparent 0)`,
            backgroundSize: '32px 32px'
          }}
        />

        {/* Glows de fundo decorativos animados */}
        <motion.div 
          animate={{
            scale: [1, 1.25, 0.95, 1],
            x: ['-50%', '-45%', '-55%', '-50%'],
            y: ['-50%', '-60%', '-40%', '-50%'],
            opacity: [0.22, 0.38, 0.2, 0.22]
          }}
          transition={{
            duration: 12,
            repeat: Infinity,
            ease: 'easeInOut'
          }}
          className="absolute top-1/3 left-1/2 w-[700px] h-[450px] bg-gradient-to-r from-blue-600 to-indigo-600 blur-[140px] rounded-full pointer-events-none"
        />

        <motion.div 
          animate={{
            scale: [1, 1.35, 0.9, 1],
            x: [0, 50, -30, 0],
            y: [0, -40, 25, 0],
            opacity: [0.18, 0.35, 0.15, 0.18]
          }}
          transition={{
            duration: 16,
            repeat: Infinity,
            ease: 'easeInOut'
          }}
          className="absolute bottom-0 right-10 w-[500px] h-[320px] bg-indigo-500/30 blur-[120px] rounded-full pointer-events-none"
        />

        <motion.div 
          animate={{
            scale: [0.9, 1.3, 0.95, 0.9],
            x: [0, -40, 30, 0],
            y: [0, 30, -25, 0],
            opacity: [0.12, 0.28, 0.12, 0.12]
          }}
          transition={{
            duration: 18,
            repeat: Infinity,
            ease: 'easeInOut'
          }}
          className="absolute bottom-10 left-10 w-[420px] h-[280px] bg-sky-500/20 blur-[110px] rounded-full pointer-events-none"
        />

        {/* Floating Particles & Sparkles */}
        <motion.div 
          animate={{
            y: [0, -15, 0],
            opacity: [0.3, 0.8, 0.3],
            scale: [0.9, 1.1, 0.9]
          }}
          transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-16 left-[12%] text-blue-400/60 pointer-events-none hidden md:block"
        >
          <Sparkles size={28} />
        </motion.div>

        <motion.div 
          animate={{
            y: [0, 18, 0],
            rotate: [0, 10, -5, 0],
            opacity: [0.2, 0.6, 0.2]
          }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
          className="absolute top-28 right-[15%] text-indigo-400/50 pointer-events-none hidden md:block"
        >
          <Trophy size={32} />
        </motion.div>

        <motion.div 
          animate={{
            y: [0, -20, 0],
            x: [0, 10, 0],
            opacity: [0.2, 0.7, 0.2]
          }}
          transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut', delay: 2 }}
          className="absolute bottom-20 left-[18%] text-amber-400/50 pointer-events-none hidden md:block"
        >
          <Award size={30} />
        </motion.div>

        <motion.div 
          animate={{
            y: [0, 14, 0],
            opacity: [0.25, 0.75, 0.25]
          }}
          transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 0.5 }}
          className="absolute bottom-24 right-[20%] text-emerald-400/50 pointer-events-none hidden md:block"
        >
          <BookOpen size={28} />
        </motion.div>

        {/* Animated Graduation Cap Icon in background */}
        <motion.div 
          animate={{
            y: [0, -22, 0, 15, 0],
            rotate: [0, 3, -2, 1, 0],
            scale: [1, 1.04, 0.97, 1],
            opacity: [0.06, 0.1, 0.05, 0.06]
          }}
          transition={{
            duration: 14,
            repeat: Infinity,
            ease: 'easeInOut'
          }}
          className="absolute -top-10 right-0 pointer-events-none text-blue-300"
        >
          <GraduationCap size={580} />
        </motion.div>
        
        <div className="relative z-10 max-w-5xl mx-auto text-center">
          <motion.div
            initial={{ y: 25, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-4 py-1.5 text-xs font-bold text-blue-300 backdrop-blur-md mb-6 shadow-sm">
              <Sparkles size={14} className="text-blue-400 animate-spin" style={{ animationDuration: '4s' }} />
              <span>Plataforma Oficial FapAcademy</span>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight mb-6 leading-[1.15]">
              Capacitação de Excelência nos Sistemas{' '}
              <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-sky-400 bg-clip-text text-transparent">
                7Edu &amp; TOTVS
              </span>
            </h1>

            <p className="text-base sm:text-lg lg:text-xl text-slate-300/90 mb-10 max-w-3xl mx-auto leading-relaxed font-medium">
              Sua jornada de aprendizado corporativo para os setores de Finanças e Atendimento. 
              Aprenda procedimentos operacionais padrão, assista aos guias em vídeo e obtenha suas certificações institucionais.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <button 
                onClick={() => {
                  document.getElementById('system-selection')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="group w-full sm:w-auto flex items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-8 py-4 text-base font-extrabold text-white hover:from-blue-500 hover:to-indigo-500 transition-all shadow-xl shadow-blue-600/30 active:scale-95 border border-blue-400/30"
              >
                <span>Escolher Sistema</span>
                <ArrowRight size={20} className="group-hover:translate-x-1.5 transition-transform" />
              </button>

              <button 
                onClick={() => onNavigate('MeuEmpenho')}
                className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-2xl bg-slate-800/80 hover:bg-slate-800 px-7 py-4 text-base font-bold text-slate-200 hover:text-white transition-all border border-slate-700/80 backdrop-blur-md active:scale-95"
              >
                <BarChart2 size={18} className="text-emerald-400" />
                <span>Acompanhar Meu Empenho</span>
              </button>
            </div>
          </motion.div>

          {/* Cards de Métricas em Destaque no Hero */}
          <motion.div 
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.25 }}
            className="mt-14 grid grid-cols-2 lg:grid-cols-4 gap-4 text-left max-w-4xl mx-auto"
          >
            <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/60 backdrop-blur-md">
              <div className="flex items-center gap-3 mb-1">
                <div className="p-2 rounded-lg bg-blue-500/20 text-blue-400">
                  <BookOpen size={18} />
                </div>
                <span className="font-display text-xl font-bold text-white">{courses.length} {courses.length === 1 ? 'Aula' : 'Aulas'}</span>
              </div>
              <p className="text-xs text-slate-400 font-medium">Procedimentos cadastrados</p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/60 backdrop-blur-md">
              <div className="flex items-center gap-3 mb-1">
                <div className="p-2 rounded-lg bg-indigo-500/20 text-indigo-400">
                  <Zap size={18} />
                </div>
                <span className="font-display text-xl font-bold text-white">2 Sistemas</span>
              </div>
              <p className="text-xs text-slate-400 font-medium">7Edu e TOTVS integrados</p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/60 backdrop-blur-md">
              <div className="flex items-center gap-3 mb-1">
                <div className="p-2 rounded-lg bg-amber-500/20 text-amber-400">
                  <Award size={18} />
                </div>
                <span className="font-display text-xl font-bold text-white">3 Diplomas</span>
              </div>
              <p className="text-xs text-slate-400 font-medium">Certificados emitíveis</p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-800/40 border border-slate-700/60 backdrop-blur-md">
              <div className="flex items-center gap-3 mb-1">
                <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-400">
                  <FileText size={18} />
                </div>
                <span className="font-display text-xl font-bold text-white">100% On-line</span>
              </div>
              <p className="text-xs text-slate-400 font-medium">PDFs e Vídeos em HD</p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Componente em Destaque: Retomar Último Treinamento em Andamento */}
      <ResumeCourseCard 
        courses={courses}
        completedCourses={completedCourses}
        watchProgress={watchProgress}
        theme={theme}
        onResumeCourse={(c, time) => {
          onOpenMedia?.(c, 'video', time);
        }}
        onOpenPdf={(c) => {
          onOpenMedia?.(c, 'pdf');
        }}
      />

      {/* Grid de Recursos / Diferenciais */}
      <section className="py-16 px-4 lg:px-8 max-w-7xl mx-auto w-full">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-black uppercase tracking-widest text-[#3B82F6] bg-blue-50 dark:bg-blue-950/60 px-3 py-1 rounded-full border border-blue-200 dark:border-blue-800">
            Recursos da Plataforma
          </span>
          <h2 className={`font-display text-2xl sm:text-3xl font-extrabold mt-3 mb-2 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
            Tudo o que você precisa para aprender com eficiência
          </h2>
          <p className={`text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
            Ferramentas desenhadas para simplificar seu aprendizado diário no trabalho.
          </p>
        </div>

        <motion.div 
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={{
            visible: { transition: { staggerChildren: 0.12 } }
          }}
          className="grid grid-cols-1 md:grid-cols-3 gap-8"
        >
          <FeatureCard 
            icon={<Zap className="text-amber-500" />}
            title="Acesso Agilizado"
            description="Localize qualquer procedimento operacional em poucos segundos utilizando a busca integrada."
            theme={theme}
          />
          <FeatureCard 
            icon={<Trophy className="text-[#3B82F6]" />}
            title="Evolução &amp; Certificados"
            description="Acompanhe o percentual das suas aulas concluídas e libere seus certificados oficiais ao atingir 100%."
            theme={theme}
          />
          <FeatureCard 
            icon={<FileText className="text-emerald-500" />}
            title="Passo a Passo em PDF"
            description="Consulte materiais de apoio e manuais detalhados para baixar e consultar a qualquer momento."
            theme={theme}
          />
        </motion.div>
      </section>

      {/* Seção de Escolha de Setores da Instituição */}
      <section className={`py-16 px-4 lg:px-8 border-t transition-colors duration-300 ${theme === 'dark' ? 'bg-[#0E1526] border-slate-800' : 'bg-gradient-to-b from-blue-50/50 via-slate-50/50 to-white border-blue-100/80'}`}>
        <div className="max-w-7xl mx-auto w-full">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-12"
          >
            <span className="text-xs font-black uppercase tracking-widest text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-3 py-1 rounded-full border border-blue-200 dark:border-blue-800">
              Departamentos Institucionais
            </span>
            <h2 className={`font-display text-3xl font-black mt-3 mb-3 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
              Treinamentos por Setor
            </h2>
            <p className={`text-base max-w-xl mx-auto ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
              Acesse diretamente os procedimentos e rotinas operacionais do seu departamento de atuação.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto">
            {SECTORS.map((sector) => {
              const isAllowed = isAdmin || (userAllowedSectors && userAllowedSectors.includes(sector));
              const sectorCourses = courses.filter(c => hasCourseVideo(c) && getCourseSectors(c).includes(sector));
              const sectorCompleted = sectorCourses.filter(c => completedCourses.includes(c.id)).length;
              const sectorPct = sectorCourses.length > 0 ? Math.round((sectorCompleted / sectorCourses.length) * 100) : 0;

              const meta = sector === 'Finanças' 
                ? {
                    icon: <DollarSign size={24} className={theme === 'dark' ? "text-emerald-400" : "text-emerald-300"} />,
                    iconBg: theme === 'dark' ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-white/15 border-white/25 text-white',
                    darkGradient: 'from-emerald-900/40 via-slate-900 to-slate-950',
                    lightGradient: 'from-blue-600 via-blue-700 to-indigo-900',
                    border: 'border-emerald-500/40',
                    desc: 'Boletos, descontos condicionais, devoluções, baixas bancárias e conciliação.'
                  }
                : sector === 'Contabilidade'
                ? {
                    icon: <Calculator size={24} className={theme === 'dark' ? "text-indigo-400" : "text-sky-200"} />,
                    iconBg: theme === 'dark' ? 'bg-indigo-500/10 border-indigo-500/30' : 'bg-white/15 border-white/25 text-white',
                    darkGradient: 'from-indigo-900/40 via-slate-900 to-slate-950',
                    lightGradient: 'from-blue-600 via-indigo-600 to-blue-900',
                    border: 'border-indigo-500/40',
                    desc: 'Relatórios gerenciais contábeis, lançamentos e parametrizações operacionais.'
                  }
                : sector === 'Secretaria'
                ? {
                    icon: <FileSpreadsheet size={24} className={theme === 'dark' ? "text-amber-400" : "text-amber-300"} />,
                    iconBg: theme === 'dark' ? 'bg-amber-500/10 border-amber-500/30' : 'bg-white/15 border-white/25 text-white',
                    darkGradient: 'from-amber-900/40 via-slate-900 to-slate-950',
                    lightGradient: 'from-blue-700 via-blue-800 to-indigo-950',
                    border: 'border-amber-500/40',
                    desc: 'Contratos acadêmicos, matrículas, bolsas dissídio e registros de estudantes.'
                  }
                : {
                    icon: <Briefcase size={24} className={theme === 'dark' ? "text-purple-400" : "text-purple-200"} />,
                    iconBg: theme === 'dark' ? 'bg-purple-500/10 border-purple-500/30' : 'bg-white/15 border-white/25 text-white',
                    darkGradient: 'from-purple-900/40 via-slate-900 to-slate-950',
                    lightGradient: 'from-blue-600 via-indigo-700 to-purple-950',
                    border: 'border-purple-500/40',
                    desc: 'Captação, negociações comerciais, atendimento e propostas educacionais.'
                  };

              return (
                <button
                  key={sector}
                  onClick={() => {
                    if (!isAllowed) {
                      alert(`Acesso Restrito: Seu perfil de usuário não possui autorização para o setor de ${sector}. Entre em contato com o administrador.`);
                      return;
                    }
                    onNavigate(sector);
                  }}
                  className={`group relative overflow-hidden rounded-2xl border p-6 text-left transition-all duration-300 flex flex-col justify-between shadow-lg ${
                    isAllowed 
                      ? 'hover:-translate-y-1.5 hover:shadow-2xl active:scale-95 cursor-pointer' 
                      : 'opacity-70 cursor-not-allowed'
                  } ${
                    theme === 'dark' 
                      ? `bg-gradient-to-br ${meta.darkGradient} ${meta.border} text-white` 
                      : `bg-gradient-to-br ${meta.lightGradient} border-blue-400/40 text-white shadow-xl shadow-blue-700/25 hover:border-blue-300 hover:shadow-2xl hover:shadow-blue-600/35`
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <div className={`p-2.5 rounded-xl border ${meta.iconBg}`}>
                        {meta.icon}
                      </div>
                      {isAllowed ? (
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                          theme === 'dark'
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            : 'bg-white/20 backdrop-blur-md text-white border-white/30'
                        }`}>
                          {sectorCourses.length} {sectorCourses.length === 1 ? 'Aula' : 'Aulas'}
                        </span>
                      ) : (
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border flex items-center gap-1 ${
                          theme === 'dark'
                            ? 'bg-red-500/20 text-red-400 border-red-500/30'
                            : 'bg-red-500/30 text-red-100 border-red-400/40'
                        }`}>
                          <Lock size={10} /> Restrito
                        </span>
                      )}
                    </div>
                    
                    <h3 className="font-display text-lg font-bold mb-1.5 text-white">
                      {sector}
                    </h3>
                    <p className={`text-xs leading-relaxed mb-4 ${theme === 'dark' ? 'text-slate-400' : 'text-blue-100/90'}`}>
                      {meta.desc}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-white/15 flex items-center justify-between text-xs">
                    {isAllowed ? (
                      <>
                        <span className={theme === 'dark' ? "font-semibold text-slate-400" : "font-semibold text-blue-200"}>
                          Concluído: <b className="text-white">{sectorPct}%</b>
                        </span>
                        <div className={`flex items-center gap-1 font-bold ${
                          theme === 'dark' ? 'text-blue-400' : 'text-white group-hover:text-blue-200'
                        } group-hover:translate-x-0.5 transition-transform`}>
                          <span>Acessar</span>
                          <ArrowRight size={14} />
                        </div>
                      </>
                    ) : (
                      <span className={`text-[11px] italic ${theme === 'dark' ? 'text-slate-500' : 'text-blue-200/80'}`}>
                        Requer autorização
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Seção de Escolha de Sistemas */}
      <section id="system-selection" className={`py-16 px-4 lg:px-8 border-t transition-colors duration-300 ${theme === 'dark' ? 'bg-[#0B0F19] border-slate-800' : 'bg-slate-100/70 border-slate-200/80'}`}>
        <div className="max-w-7xl mx-auto w-full">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-12"
          >
            <span className="text-xs font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-3 py-1 rounded-full border border-indigo-200 dark:border-indigo-800">
              Trilhas de Aprendizado
            </span>
            <h2 className={`font-display text-3xl font-black mt-3 mb-3 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
              Selecione o Sistema para Estudar
            </h2>
            <p className={`text-base max-w-xl mx-auto ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
              Navegue pelos módulos práticos dos sistemas operacionais da Faculdade Adventista do Paraná.
            </p>
          </motion.div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
            <SystemCard 
              title="SISTEMA 7EDU" 
              subtitle="Gestão Acadêmica e Financeira Educacional"
              badgeText={`${count7Edu} Procedimentos`}
              progressPercent={percent7Edu}
              color="from-indigo-700 via-indigo-800 to-slate-900" 
              borderColor="border-indigo-500/40"
              icon={<BookOpen size={28} className="text-indigo-300" />}
              description="Aprenda sobre lançamento de desconto condicional, alterações de boletos, contratos, bolsas dissídio e procedimentos da rotina 7Edu."
              onClick={() => onNavigate('7Edu')}
            />
            <SystemCard 
              title="SISTEMA TOTVS" 
              subtitle="ERP Completo de Gestão Empresarial"
              badgeText={`${countTotvs} Procedimentos`}
              progressPercent={percentTotvs}
              color="from-emerald-700 via-emerald-800 to-slate-900" 
              borderColor="border-emerald-500/40"
              icon={<Settings size={28} className="text-emerald-300" />}
              description="Domine baixas de boletos, devoluções de cheque, boletos com PIX, relatórios contábeis e negociações avançadas no TOTVS."
              onClick={() => onNavigate('TOTVS')}
            />
          </div>
        </div>
      </section>
    </motion.div>
  );
};

const FeatureCard: React.FC<{ icon: React.ReactNode, title: string, description: string, theme: 'light' | 'dark' }> = ({ icon, title, description, theme }) => (
  <motion.div 
    variants={{
      hidden: { opacity: 0, y: 20 },
      visible: { opacity: 1, y: 0 }
    }}
    whileHover={{ y: -6 }}
    transition={{ type: "spring", stiffness: 260, damping: 20 }}
    className={`p-8 rounded-3xl border transition-all duration-300 cursor-default flex flex-col justify-between ${
      theme === 'dark' 
        ? 'bg-[#131B2E] border-slate-800 text-white shadow-black/20 hover:border-slate-700 hover:shadow-2xl' 
        : 'bg-white border-slate-200/90 text-slate-900 hover:shadow-xl hover:border-blue-200'
    }`}
  >
    <div>
      <div className={`h-14 w-14 rounded-2xl flex items-center justify-center mb-6 border transition-colors ${
        theme === 'dark' ? 'bg-slate-800/80 border-slate-700' : 'bg-slate-100 border-slate-200/80'
      }`}>
        {React.cloneElement(icon as React.ReactElement, { size: 28 })}
      </div>
      <h3 className={`font-display text-xl font-bold mb-3 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
        {title}
      </h3>
      <p className={`text-sm leading-relaxed ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
        {description}
      </p>
    </div>
  </motion.div>
);

const SystemCard: React.FC<{ 
  title: string, 
  subtitle: string,
  badgeText: string,
  progressPercent: number,
  color: string, 
  borderColor: string,
  icon: React.ReactNode,
  description: string, 
  onClick: () => void 
}> = ({ title, subtitle, badgeText, progressPercent, color, borderColor, icon, description, onClick }) => (
  <button 
    onClick={onClick}
    className={`group relative overflow-hidden rounded-3xl border ${borderColor} p-8 text-left transition-all duration-300 hover:-translate-y-1.5 hover:shadow-2xl active:scale-98 flex flex-col justify-between bg-gradient-to-br ${color} text-white shadow-xl`}
  >
    <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:opacity-20 transition-opacity">
      {React.cloneElement(icon as React.ReactElement, { size: 160 })}
    </div>

    <div className="relative z-10">
      <div className="flex items-center justify-between mb-4 gap-2">
        <div className="p-3 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20">
          {icon}
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-white/20 backdrop-blur-md border border-white/25 text-white">
          {badgeText}
        </span>
      </div>

      <h3 className="font-display text-2xl font-black mb-1 tracking-wide">{title}</h3>
      <p className="text-xs font-semibold text-white/80 mb-4">{subtitle}</p>
      <p className="text-sm text-white/85 leading-relaxed mb-6 font-normal max-w-md">{description}</p>
    </div>

    <div className="relative z-10 pt-4 border-t border-white/15 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <span className="text-xs font-bold text-white/90">Seu Progresso:</span>
        <span className="text-xs font-black text-white">{progressPercent}%</span>
      </div>

      <div className="inline-flex items-center gap-2 text-sm font-extrabold bg-white text-slate-900 px-4 py-2 rounded-xl group-hover:bg-blue-50 transition-colors shadow-md">
        <span>Acessar Trilha</span>
        <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
      </div>
    </div>
  </button>
);

const SidebarItem: React.FC<SidebarItemProps> = ({ icon, label, active, onClick, badge, hasNotification }) => {
  return (
    <button 
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium transition-all relative ${
        active 
          ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/30 font-bold' 
          : 'text-slate-300 hover:bg-white/10 hover:text-white'
      }`}
    >
      <div className="relative flex items-center justify-center shrink-0">
        {icon}
        {hasNotification && (
          <span className="absolute -top-1 -right-1 flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
          </span>
        )}
      </div>
      <span className="truncate text-left flex-1">{label}</span>
      {badge}
      {active && <ChevronRight size={15} className="ml-1 shrink-0 text-white/80" />}
    </button>
  );
}

const CourseCard: React.FC<CourseCardProps> = ({ course, isCompleted, onToggleComplete, onOpenMedia, theme = 'light' }) => {
  return (
    <motion.div 
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      whileHover={{ y: -4 }}
      className={`group flex flex-col overflow-hidden rounded-2xl border transition-all duration-300 shadow-sm hover:shadow-xl ${
        isCompleted 
          ? (theme === 'dark' ? 'border-emerald-900 bg-emerald-950/20' : 'border-emerald-200 bg-emerald-50/10') 
          : (theme === 'dark' ? 'border-slate-800 bg-[#131B2E] text-white' : 'border-slate-200 bg-white text-slate-900')
      }`}
    >
      {/* Thumbnail */}
      <div 
        className="relative aspect-video overflow-hidden cursor-pointer"
        onClick={() => onOpenMedia('video')}
      >
        <img 
          src={course.thumbnail} 
          alt={course.title} 
          className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-110 ${
            isCompleted ? 'grayscale-[0.5]' : ''
          }`}
          referrerPolicy="no-referrer"
        />
        
        {/* Overlay de Conclusão */}
        {isCompleted && (
          <div className="absolute inset-0 bg-emerald-600/20 flex items-center justify-center">
            <div className="bg-white rounded-full p-2 shadow-lg text-emerald-600">
              <CheckCircle2 size={32} />
            </div>
          </div>
        )}

        <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          <button 
            onClick={() => onOpenMedia('video')}
            className="h-12 w-12 rounded-full bg-white/90 flex items-center justify-center text-[#3B82F6] shadow-lg hover:scale-110 transition-transform"
          >
            <Play size={24} fill="currentColor" />
          </button>
        </div>
        
        <div className="absolute top-3 left-3 flex gap-1.5 flex-wrap">
          <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm ${
            course.system === '7Edu' ? 'bg-indigo-600' : 'bg-emerald-600'
          }`}>
            {course.system}
          </span>
          {course.videoUrl ? (
            <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm bg-blue-600 flex items-center gap-1">
              <Play size={9} fill="currentColor" /> Vídeo Aula
            </span>
          ) : course.pdfUrl ? (
            <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm bg-emerald-600 flex items-center gap-1">
              <FileText size={9} /> Passo a Passo
            </span>
          ) : (
            <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200 shadow-sm bg-amber-900/80 border border-amber-600/50 flex items-center gap-1">
              <Clock size={9} /> Em Elaboração
            </span>
          )}
          {course.pdfUrl && course.videoUrl && (
            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shadow-sm flex items-center gap-1 ${
              theme === 'dark' ? 'bg-slate-800/90 text-slate-200' : 'bg-white/90 text-slate-900'
            }`}>
              <FileText size={10} /> PDF
            </span>
          )}
          {isCompleted && (
            <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm bg-emerald-500">
              Concluído
            </span>
          )}
        </div>
      </div>

      {/* Conteúdo */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex justify-between items-start gap-2 mb-2">
          <h3 className={`text-base sm:text-lg font-bold leading-snug transition-colors ${
            isCompleted 
              ? (theme === 'dark' ? 'text-emerald-400' : 'text-emerald-900') 
              : (theme === 'dark' ? 'text-slate-100 group-hover:text-blue-400' : 'text-slate-900 group-hover:text-[#3B82F6]')
          }`}>
            {course.title}
          </h3>
          <button 
            onClick={() => onToggleComplete(course.id)}
            className={`w-9 h-9 shrink-0 flex items-center justify-center rounded-lg transition-colors active:scale-95 ${
              isCompleted 
                ? 'text-emerald-600 bg-emerald-100/80' 
                : (theme === 'dark' ? 'text-slate-500 hover:text-slate-300 hover:bg-slate-800' : 'text-slate-300 hover:text-slate-500 hover:bg-slate-100')
            }`}
            title={isCompleted ? "Marcar como não concluído" : "Marcar como concluído"}
            aria-label={isCompleted ? "Marcar como não concluído" : "Marcar como concluído"}
          >
            <CheckCircle2 size={22} />
          </button>
        </div>
        
        <p className={`text-xs line-clamp-2 leading-relaxed mb-3 sm:mb-4 transition-colors ${
          theme === 'dark' ? 'text-slate-400' : 'text-slate-500'
        }`}>
          {course.description || "Esta aula aborda as diretrizes essenciais, instruções e melhores práticas recomendadas para o domínio operacional dos processos administrativos."}
        </p>
        
        <div className={`mt-auto flex items-center gap-4 text-xs transition-colors ${
          theme === 'dark' ? 'text-slate-400' : 'text-slate-500'
        }`}>
          <div className="flex items-center gap-1">
            <Clock size={14} />
            <span>{course.duration}</span>
          </div>
          <div className="flex items-center gap-1">
            <BarChart size={14} />
            <span>{course.difficulty}</span>
          </div>
          {!course.videoUrl && (
            <span className="ml-auto text-[10px] font-bold text-amber-500 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              Em elaboração
            </span>
          )}
        </div>

        {/* Ações */}
        <div className="mt-4 sm:mt-6 flex flex-col sm:flex-row gap-2">
          {course.videoUrl ? (
            <button 
              onClick={() => onOpenMedia('video')}
              className={`flex flex-[2] items-center justify-center gap-2 rounded-xl py-2.5 sm:py-3 text-xs sm:text-sm font-bold transition-all shadow-sm active:scale-95 ${
                isCompleted 
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700' 
                  : 'bg-[#3B82F6] text-white hover:bg-[#2563EB]'
              } ${!course.pdfUrl ? 'w-full' : ''}`}
            >
              <Play size={16} fill="currentColor" />
              {isCompleted ? 'Reassistir' : 'Iniciar Aula'}
            </button>
          ) : course.pdfUrl ? (
            <button 
              onClick={() => onOpenMedia('pdf')}
              className="flex flex-[2] items-center justify-center gap-2 rounded-xl py-2.5 sm:py-3 text-xs sm:text-sm font-bold transition-all shadow-sm active:scale-95 bg-emerald-600 text-white hover:bg-emerald-700 w-full"
            >
              <FileText size={16} />
              Ver Passo a Passo (PDF)
            </button>
          ) : (
            <button 
              onClick={() => onOpenMedia('video')}
              className={`flex flex-[2] items-center justify-center gap-2 rounded-xl py-2.5 sm:py-3 text-xs sm:text-sm font-bold transition-all shadow-sm active:scale-95 border w-full ${
                theme === 'dark' 
                  ? 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700 hover:text-white' 
                  : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
              }`}
            >
              <Clock size={15} className="text-amber-500" />
              Ver Detalhes da Aula
            </button>
          )}
          {course.pdfUrl && course.videoUrl && (
            <button 
              onClick={(e) => {
                e.stopPropagation();
                onOpenMedia('pdf');
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 sm:py-3 text-xs sm:text-sm font-bold transition-all active:scale-95 shadow-sm text-center border ${
                theme === 'dark'
                  ? 'bg-emerald-950/30 text-emerald-400 border-emerald-900 hover:bg-emerald-900/40'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
              }`}
              title="Visualizar Passo a Passo Oficial (PDF)"
            >
              <FileText size={15} className="text-emerald-500" />
              <span>Passo a Passo</span>
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

const LoginView: React.FC<{ 
  users: User[], 
  onLogin: (data: Pick<User, 'email' | 'password'>) => void,
  onMicrosoftLogin: () => void
}> = ({ onLogin, onMicrosoftLogin }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      await onLogin({ email, password });
    } catch (err: any) {
      setError('Credenciais inválidas ou erro de conexão.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100"
      >
        <div className="p-8 text-center bg-[#0F172A] text-white">
          <div className="flex justify-center mb-4">
            <div className="h-16 w-16 rounded-2xl bg-[#3B82F6] flex items-center justify-center shadow-lg">
              <GraduationCap size={40} />
            </div>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">FapAcademy</h1>
          <p className="text-slate-400 mt-2">Plataforma de Treinamento Corporativo</p>
        </div>

        <div className="p-8">
          <form onSubmit={handleLogin} className="space-y-6">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">E-mail de Acesso</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                  <LogIn size={20} />
                </div>
                <input 
                  type="email" 
                  required
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(''); }}
                  className="w-full pl-12 pr-4 py-4 rounded-xl border border-slate-200 focus:ring-2 focus:ring-[#3B82F6] focus:border-transparent outline-none transition-all"
                  placeholder="seu@email.com.br"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">Senha</label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                  <ShieldCheck size={20} />
                </div>
                <input 
                  type={showPassword ? "text" : "password"} 
                  required
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); setError(''); }}
                  className="w-full pl-12 pr-12 py-4 rounded-xl border border-slate-200 focus:ring-2 focus:ring-[#3B82F6] focus:border-transparent outline-none transition-all"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-600 transition-colors"
                >
                  {showPassword ? (
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-eye-off"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.52 13.52 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-eye"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                  )}
                </button>
              </div>
            </div>

            {error && (
              <motion.p 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-red-500 text-sm font-medium bg-red-50 p-3 rounded-lg border border-red-100"
              >
                {error}
              </motion.p>
            )}

            <button 
              type="submit"
              disabled={isLoading}
              className={`w-full text-white py-4 rounded-xl font-bold transition-all shadow-lg flex items-center justify-center gap-2 ${
                isLoading ? 'bg-slate-400 cursor-not-allowed' : 'bg-[#3B82F6] hover:bg-[#2563EB] shadow-blue-100'
              }`}
            >
              {isLoading ? (
                <>
                  <div className="h-5 w-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Autenticando...
                </>
              ) : (
                <>
                  Entrar no Sistema <ArrowRight size={20} />
                </>
              )}
            </button>
          </form>

          <div className="relative flex py-5 items-center">
            <div className="flex-grow border-t border-slate-100 animate-pulse"></div>
            <span className="flex-shrink mx-4 text-slate-400 text-xs uppercase tracking-wider font-bold">ou acesse via</span>
            <div className="flex-grow border-t border-slate-100 animate-pulse"></div>
          </div>

          <button 
            type="button"
            onClick={onMicrosoftLogin}
            className="w-full flex items-center justify-center gap-3 px-4 py-3.5 bg-white border border-slate-200 hover:border-slate-300 rounded-xl font-bold text-slate-700 hover:text-slate-900 shadow-sm hover:shadow-md transition-all active:scale-[0.98] cursor-pointer"
          >
            <div className="grid grid-cols-2 gap-[2px] w-4 h-4 flex-shrink-0 animate-bounce">
              <div className="w-[7px] h-[7px] bg-[#F25022]"></div>
              <div className="w-[7px] h-[7px] bg-[#7FBA00]"></div>
              <div className="w-[7px] h-[7px] bg-[#00A4EF]"></div>
              <div className="w-[7px] h-[7px] bg-[#FFB900]"></div>
            </div>
            <span>E-mail Corporativo (Microsoft 365)</span>
          </button>

          <div className="mt-8 pt-6 border-t border-slate-100 text-center">
            <div className="flex items-center justify-center gap-2 text-slate-400 text-xs font-medium">
              <ShieldCheck size={14} />
              <span>Acesso restrito a colaboradores autorizados</span>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

const AdminView: React.FC<{ 
  users: User[], 
  onAddUser: (user: User) => void,
  onDeleteUser: (id: string) => void,
  onUpdateUser: (user: User) => void,
  courses: Course[],
  onAddCourse: (course: Course) => void,
  onDeleteCourse: (id: string) => void,
  onUpdateCourse: (course: Course) => void,
  onSyncData: () => void,
  onResetProgress?: () => void,
  onResetEngagementStats?: () => void,
  theme?: 'light' | 'dark'
}> = ({ users, onAddUser, onDeleteUser, onUpdateUser, courses, onAddCourse, onDeleteCourse, onUpdateCourse, onSyncData, onResetProgress, onResetEngagementStats, theme = 'light' }) => {
  const [adminTab, setAdminTab] = useState<'users' | 'courses' | 'engagement'>('users');
  const [isAdding, setIsAdding] = useState(false);
  const [isBulk, setIsBulk] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [newUser, setNewUser] = useState<{
    name: string;
    email: string;
    password?: string;
    role: 'user' | 'admin';
    allowedSectors: SectorType[];
  }>({ 
    name: '', 
    email: '', 
    password: '', 
    role: 'user', 
    allowedSectors: ['Finanças', 'Contabilidade', 'Secretaria', 'Comercial'] 
  });
  const [newCourse, setNewCourse] = useState<Omit<Course, 'id'>>({ 
    title: '', 
    system: '7Edu', 
    sector: 'Finanças',
    sectors: ['Finanças'],
    duration: '', 
    difficulty: 'Iniciante', 
    thumbnail: '', 
    videoUrl: '', 
    pdfUrl: '', 
    description: '' 
  });
  const [bulkText, setBulkText] = useState('');
  const [isCourseBulk, setIsCourseBulk] = useState(false);
  const [bulkCourseText, setBulkCourseText] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  // Gera dados estatísticos e analíticos em tempo real com base no engajamento REAL dos usuários (começando do zero)
  const getEngagementData = () => {
    const progressDataStr = localStorage.getItem('fapacademy_progress');
    let localCompletedCourses: string[] = [];
    if (progressDataStr) {
      try {
        localCompletedCourses = JSON.parse(progressDataStr);
      } catch (_) {}
    }
    
    // Inicializa o mapa com 0 conclusões para cada aula
    const completionsMap: Record<string, number> = {};
    courses.forEach((c) => {
      completionsMap[c.id] = 0;
    });

    // 1. Contabiliza conclusões registradas de todos os usuários no banco de dados
    let anyUserHasProgress = false;
    users.forEach(u => {
      if (Array.isArray(u.completedCourses) && u.completedCourses.length > 0) {
        anyUserHasProgress = true;
        u.completedCourses.forEach(cid => {
          if (completionsMap[cid] !== undefined) {
            completionsMap[cid] += 1;
          }
        });
      }
    });

    // 2. Se os usuários do banco ainda não sincronizaram, computa o progresso local da sessão
    if (!anyUserHasProgress && localCompletedCourses.length > 0) {
      localCompletedCourses.forEach(cid => {
        if (completionsMap[cid] !== undefined) {
          completionsMap[cid] += 1;
        }
      });
    }

    // Ordena as aulas mais assistidas (Top 5)
    const popularLessonsData = courses
      .map(c => ({
        name: c.title.length > 25 ? c.title.substring(0, 25) + '...' : c.title,
        Conclusões: completionsMap[c.id] || 0,
        Sistema: c.system
      }))
      .sort((a, b) => b.Conclusões - a.Conclusões)
      .slice(0, 5);

    // Porcentagem de conclusão média dos alunos cadastrados
    const userCompletions = users.map((u) => {
      const arr = Array.isArray(u.completedCourses) ? u.completedCourses : [];
      return Math.round((arr.length / Math.max(courses.length, 1)) * 100);
    });

    const averageCompletion = users.length > 0
      ? Math.round(userCompletions.reduce((sum, val) => sum + val, 0) / users.length)
      : 0;

    // Distribuição de conclusão em faixas percentuais
    const distribution = [
      { name: '0-20%', value: userCompletions.filter(v => v <= 20).length },
      { name: '21-50%', value: userCompletions.filter(v => v > 20 && v <= 50).length },
      { name: '51-80%', value: userCompletions.filter(v => v > 50 && v <= 80).length },
      { name: '81-100%', value: userCompletions.filter(v => v > 80).length }
    ];

    let eduViews = 0;
    let totvsViews = 0;
    courses.forEach(c => {
      const views = completionsMap[c.id] || 0;
      if (c.system === '7Edu') eduViews += views;
      else totvsViews += views;
    });

    const totalCompletions = eduViews + totvsViews;

    const systemViewsData = [
      { name: '7Edu', value: eduViews, color: '#6366F1' },
      { name: 'TOTVS', value: totvsViews, color: '#10B981' }
    ];

    return {
      popularLessonsData,
      averageCompletion,
      distribution,
      systemViewsData,
      totalCompletions
    };
  };

  const [videoInputMode, setVideoInputMode] = useState<'link' | 'upload'>('link');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState<string>('');

  const normalizeVideoUrl = (rawUrl: string): string => {
    if (!rawUrl) return '';
    let url = rawUrl.trim();

    // If iframe was pasted, extract src
    const iframeMatch = url.match(/src=["']([^"']+)["']/i);
    if (iframeMatch && iframeMatch[1]) {
      url = iframeMatch[1].trim();
    }

    // Strip quotes
    url = url.replace(/^["']|["']$/g, '');

    // Allow special prefixes
    if (url.startsWith('blob:') || url.startsWith('data:') || url.startsWith('local-file-') || url.startsWith('/uploads/')) {
      return url;
    }

    // Auto-fix missing protocol
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      if (url.startsWith('//')) {
        url = 'https:' + url;
      } else {
        url = 'https://' + url;
      }
    }

    return url;
  };

  const handleFileUpload = async (file: File, type: 'video' | 'pdf') => {
    setIsUploading(true);
    setUploadProgress(5);
    const sizeInMB = (file.size / (1024 * 1024)).toFixed(1);
    setUploadStatus(`Preparando "${file.name}" (${sizeInMB} MB)...`);
    
    // Create instant local blob url for immediate preview
    const instantBlobUrl = URL.createObjectURL(file);
    const localId = `local-file-${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

    if (type === 'video') {
      setNewCourse(prev => ({ ...prev, videoUrl: instantBlobUrl }));
    } else {
      setNewCourse(prev => ({ ...prev, pdfUrl: instantBlobUrl }));
    }

    // Always cache in local IndexedDB first for instant access
    try {
      await saveLocalFile(localId, file);
    } catch (dbErr) {
      console.warn("IndexedDB warning:", dbErr);
    }

    let finalUrl = "";
    let uploadedSuccessfully = false;

    // 1. Primary: Chunked streaming upload to /api/upload-chunk (1.5MB chunks, no memory crash or proxy payload limits)
    try {
      setUploadStatus("Enviando arquivo em pedaços para o servidor...");
      const chunkSize = 1.5 * 1024 * 1024; // 1.5MB per chunk
      const totalChunks = Math.ceil(file.size / chunkSize);
      const uploadId = `up_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;

      for (let i = 0; i < totalChunks; i++) {
        const start = i * chunkSize;
        const end = Math.min(file.size, start + chunkSize);
        const chunkBlob = file.slice(start, end);

        const currentPct = Math.min(95, Math.round(((i + 1) / totalChunks) * 95));
        setUploadProgress(currentPct);
        setUploadStatus(`Enviando parte ${i + 1} de ${totalChunks} (${currentPct}%)...`);

        const res = await fetch('/api/upload-chunk', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'x-upload-id': uploadId,
            'x-chunk-index': String(i),
            'x-total-chunks': String(totalChunks),
            'x-filename': encodeURIComponent(file.name)
          },
          body: chunkBlob
        });

        if (!res.ok) {
          throw new Error(`Falha no envio da parte ${i + 1}: HTTP ${res.status}`);
        }

        const data = await res.json();
        if (data.done && data.url) {
          finalUrl = data.url;
          uploadedSuccessfully = true;
          setUploadProgress(100);
          setUploadStatus("Arquivo salvo com sucesso no servidor!");
          try {
            await saveLocalFile(finalUrl, file);
          } catch (_) {}
          break;
        }
      }
    } catch (chunkErr) {
      console.warn("Upload chunked falhou, tentando alternativas:", chunkErr);
    }

    // 2. Secondary fallback: direct /api/upload if file is <= 15MB
    if (!uploadedSuccessfully && file.size <= 15 * 1024 * 1024) {
      try {
        setUploadStatus("Tentando envio direto...");
        const reader = new FileReader();
        const dataUrlPromise = new Promise<string>((resolve, reject) => {
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const dataUrl = await dataUrlPromise;
        const response = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, dataUrl })
        });
        if (response.ok) {
          const result = await response.json();
          if (result.url) {
            finalUrl = result.url;
            uploadedSuccessfully = true;
            setUploadProgress(100);
            setUploadStatus("Arquivo salvo com sucesso!");
          }
        }
      } catch (directErr) {
        console.warn("Fallback direto falhou:", directErr);
      }
    }

    // 3. Fallback: Supabase Storage
    if (!uploadedSuccessfully && isConfigured) {
      try {
        setUploadStatus("Tentando Supabase Storage...");
        const filePath = `courses/${type}s/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const { error } = await supabase.storage
          .from('videos-sistema')
          .upload(filePath, file, { cacheControl: '3600', upsert: true });

        if (!error) {
          const { data: { publicUrl } } = supabase.storage.from('videos-sistema').getPublicUrl(filePath);
          finalUrl = publicUrl;
          uploadedSuccessfully = true;
          setUploadProgress(100);
          setUploadStatus("Upload concluído no Supabase!");
        }
      } catch (supaErr) {
        console.warn("Supabase upload error:", supaErr);
      }
    }

    // 4. Fallback: Firebase Storage
    if (!uploadedSuccessfully) {
      try {
        setUploadStatus("Tentando Firebase Storage...");
        const storageRef = ref(storage, `courses/${type}s/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
        const snapshot = await uploadBytes(storageRef, file);
        finalUrl = await getDownloadURL(snapshot.ref);
        uploadedSuccessfully = true;
        setUploadProgress(100);
        setUploadStatus("Upload concluído no Firebase!");
      } catch (fbErr) {
        console.warn("Firebase Storage upload error:", fbErr);
      }
    }

    // 5. Ultimate Fallback: local blob & indexedDB
    if (!finalUrl) {
      finalUrl = instantBlobUrl || localId;
      setUploadProgress(100);
      setUploadStatus("Mídia pronta para reprodução local!");
    }

    // Set URL and auto-fill defaults
    if (type === 'video') {
      setNewCourse(prev => ({ 
        ...prev, 
        videoUrl: finalUrl,
        duration: prev.duration || "15 min",
        thumbnail: prev.thumbnail || (prev.system === '7Edu' 
          ? "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=80" 
          : "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&auto=format&fit=crop&q=80")
      }));
    } else {
      setNewCourse(prev => ({ ...prev, pdfUrl: finalUrl }));
    }

    setTimeout(() => {
      setIsUploading(false);
      setUploadStatus('');
      setUploadProgress(0);
    }, 1200);
  };

  const handleSubmitUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (newUser.name && newUser.email) {
      const allowedSectors = newUser.allowedSectors && newUser.allowedSectors.length > 0 
        ? newUser.allowedSectors 
        : ['Finanças', 'Contabilidade', 'Secretaria', 'Comercial'];

      if (editingUser) {
        onUpdateUser({ ...editingUser, ...newUser, allowedSectors });
      } else {
        onAddUser({ 
          id: Math.random().toString(36).substr(2, 9), 
          ...newUser, 
          allowedSectors 
        });
      }
      setNewUser({ 
        name: '', 
        email: '', 
        password: '', 
        role: 'user', 
        allowedSectors: ['Finanças', 'Contabilidade', 'Secretaria', 'Comercial'] 
      });
      setIsAdding(false);
      setEditingUser(null);
    }
  };

  const isValidVideoUrl = (urlStr: string) => {
    if (!urlStr) return false;
    const clean = normalizeVideoUrl(urlStr);
    if (
      clean.startsWith('local-file-') || 
      clean.startsWith('blob:') || 
      clean.startsWith('data:') || 
      clean.startsWith('/uploads/') ||
      clean.includes('/uploads/')
    ) return true;
    try {
      const parsed = new URL(clean);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch (_) {
      return false;
    }
  };

  const isValidPdfUrl = (urlStr: string) => {
    if (!urlStr) return true;
    const clean = normalizeVideoUrl(urlStr);
    if (
      clean.startsWith('local-file-') || 
      clean.startsWith('blob:') || 
      clean.startsWith('data:') || 
      clean.startsWith('/uploads/') ||
      clean.includes('/uploads/')
    ) return true;
    try {
      const parsed = new URL(clean);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch (_) {
      return false;
    }
  };

  const handleSubmitCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourse.title || !newCourse.title.trim()) {
      alert("Por favor, preencha o título da aula.");
      return;
    }

    const selectedSectors = (newCourse.sectors && newCourse.sectors.length > 0)
      ? newCourse.sectors
      : (newCourse.sector ? [newCourse.sector] : ['Finanças']);

    // O vídeo é OPCIONAL: se não for fornecido, a aula é salva como rascunho e não aparece para os alunos
    const cleanVideoUrl = newCourse.videoUrl?.trim() ? normalizeVideoUrl(newCourse.videoUrl.trim()) : '';
    if (cleanVideoUrl && !isValidVideoUrl(cleanVideoUrl)) {
      alert("O link de vídeo fornecido não é válido. Verifique a URL ou deixe em branco para adicionar o vídeo posteriormente.");
      return;
    }

    const cleanPdfUrl = newCourse.pdfUrl ? normalizeVideoUrl(newCourse.pdfUrl) : '';

    const finalThumbnail = newCourse.thumbnail?.trim() || (
      newCourse.system === '7Edu'
        ? "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=80"
        : "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&auto=format&fit=crop&q=80"
    );

    const finalDuration = newCourse.duration?.trim() || "15 min";
    const finalDescription = newCourse.description?.trim() || `Material didático e procedimentos práticos no setor ${selectedSectors.join(', ')} (${newCourse.system}).`;

    const courseData: Course = {
      id: editingCourse ? editingCourse.id : `course_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      title: newCourse.title.trim(),
      system: newCourse.system,
      sector: selectedSectors[0],
      sectors: selectedSectors,
      duration: finalDuration,
      difficulty: newCourse.difficulty,
      thumbnail: finalThumbnail,
      videoUrl: cleanVideoUrl,
      pdfUrl: cleanPdfUrl,
      description: finalDescription,
      status: (cleanVideoUrl || cleanPdfUrl) ? 'ativa' : 'inativa',
      createdAt: editingCourse?.createdAt || Date.now()
    };

    try {
      if (editingCourse) {
        onUpdateCourse(courseData);
        alert(cleanVideoUrl 
          ? "Aula atualizada com sucesso!" 
          : "Aula salva com sucesso! Como ainda não possui vídeo, ela permanecerá oculta para os alunos até a adição do vídeo.");
      } else {
        onAddCourse(courseData);
        alert(cleanVideoUrl 
          ? "Aula cadastrada com sucesso!" 
          : "Aula cadastrada com sucesso! Como ainda não possui vídeo, ela permanecerá oculta para os alunos até que o vídeo seja importado.");
      }
      setNewCourse({ title: '', system: '7Edu', sector: 'Finanças', sectors: ['Finanças'], duration: '', difficulty: 'Iniciante', thumbnail: '', videoUrl: '', pdfUrl: '', description: '' });
      setIsAdding(false);
      setEditingCourse(null);
    } catch (err: any) {
      alert("Erro ao salvar aula: " + (err.message || err));
    }
  };

  const handleEditUser = (user: User) => {
    setEditingUser(user);
    setNewUser({ 
      name: user.name, 
      email: user.email, 
      password: user.password || '', 
      role: user.role,
      allowedSectors: user.allowedSectors && user.allowedSectors.length > 0
        ? user.allowedSectors
        : ['Finanças', 'Contabilidade', 'Secretaria', 'Comercial']
    });
    setIsBulk(false);
    setIsAdding(true);
  };

  const handleEditCourse = (course: Course) => {
    setEditingCourse(course);
    const sectors = getCourseSectors(course);
    setNewCourse({ 
      title: course.title, 
      system: course.system, 
      sector: sectors[0] || 'Finanças',
      sectors: sectors,
      duration: course.duration, 
      difficulty: course.difficulty, 
      thumbnail: course.thumbnail,
      videoUrl: course.videoUrl || '',
      pdfUrl: course.pdfUrl || '',
      description: course.description || ''
    });
    setVideoInputMode(course.videoUrl && (course.videoUrl.startsWith('/uploads/') || course.videoUrl.startsWith('blob:') || course.videoUrl.startsWith('data:')) ? 'upload' : 'link');
    setIsAdding(true);
  };

  const handleBulkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = bulkText.split('\n').filter(line => line.trim() !== '');
    lines.forEach(line => {
      const parts = line.split(/[,;\t]/).map(s => s.trim());
      if (parts.length >= 2) {
        const [name, email, password] = parts;
        onAddUser({
          id: Math.random().toString(36).substr(2, 9),
          name,
          email,
          password: password || '123', // Senha padrão se não fornecida
          role: 'Usuário'
        });
      }
    });
    setBulkText('');
    setIsAdding(false);
    setIsBulk(false);
  };

  const handleBulkCourseFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setBulkCourseText(reader.result as string);
    };
    reader.readAsText(file);
  };

  const handleBulkCourseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = bulkCourseText.split('\n').filter(line => line.trim() !== '');
    let addedCount = 0;
    lines.forEach(line => {
      const parts = line.includes('|') 
        ? line.split('|').map(s => s.trim())
        : line.includes(';') 
          ? line.split(';').map(s => s.trim())
          : line.includes('\t')
            ? line.split('\t').map(s => s.trim())
            : line.split(',').map(s => s.trim());

      if (parts.length >= 2) {
        const title = parts[0];
        let system: '7Edu' | 'TOTVS' = '7Edu';
        let videoUrl = '';
        let duration = '15 min';
        let pdfUrl = '';

        if (parts[1]?.toLowerCase().includes('totvs')) {
          system = 'TOTVS';
          videoUrl = parts[2] || '';
          duration = parts[3] || '15 min';
          pdfUrl = parts[4] || '';
        } else if (parts[1]?.toLowerCase().includes('7edu')) {
          system = '7Edu';
          videoUrl = parts[2] || '';
          duration = parts[3] || '15 min';
          pdfUrl = parts[4] || '';
        } else {
          videoUrl = parts[1] || '';
          if (parts[2]?.toLowerCase().includes('totvs')) system = 'TOTVS';
          duration = parts[3] || '15 min';
          pdfUrl = parts[4] || '';
        }

        const detectedSectors: SectorType[] = [];
        parts.forEach(part => {
          const lower = part.toLowerCase();
          if ((lower.includes('contabil') || lower.includes('contabilidade')) && !detectedSectors.includes('Contabilidade')) detectedSectors.push('Contabilidade');
          if ((lower.includes('secretar') || lower.includes('secretaria')) && !detectedSectors.includes('Secretaria')) detectedSectors.push('Secretaria');
          if (lower.includes('comercial') && !detectedSectors.includes('Comercial')) detectedSectors.push('Comercial');
          if ((lower.includes('finan') || lower.includes('finanças') || lower.includes('financas')) && !detectedSectors.includes('Finanças')) detectedSectors.push('Finanças');
        });
        const finalSectors = detectedSectors.length > 0 ? detectedSectors : ['Finanças'];

        const cleanVideo = videoUrl ? normalizeVideoUrl(videoUrl) : '';
        onAddCourse({
          id: `course_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
          title,
          system,
          sector: finalSectors[0],
          sectors: finalSectors,
          duration: duration || "15 min",
          difficulty: 'Iniciante',
          thumbnail: system === '7Edu'
            ? "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=80"
            : "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=800&auto=format&fit=crop&q=80",
          videoUrl: cleanVideo,
          pdfUrl: pdfUrl ? normalizeVideoUrl(pdfUrl) : '',
          description: `Procedimentos e rotinas práticas no setor ${finalSectors.join(', ')} (${system}).`,
          createdAt: Date.now()
        });
        addedCount++;
      }
    });

    alert(`${addedCount} aula(s) importada(s) com sucesso!`);
    setBulkCourseText('');
    setIsAdding(false);
    setIsCourseBulk(false);
  };

  const backupFileInputRef = React.useRef<HTMLInputElement>(null);

  const handleExportCoursesJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(courses, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `fapacademy_aulas_backup_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportCoursesJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (Array.isArray(parsed) && parsed.length > 0) {
          let count = 0;
          for (const item of parsed) {
            if (item.title && item.system) {
              onAddCourse({
                id: item.id || `course_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
                title: item.title,
                system: item.system,
                sector: item.sector || (item.sectors && item.sectors[0]) || 'Finanças',
                sectors: item.sectors || (item.sector ? [item.sector] : ['Finanças']),
                duration: item.duration || '15 min',
                difficulty: item.difficulty || 'Iniciante',
                thumbnail: item.thumbnail || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=80',
                videoUrl: item.videoUrl || '/uploads/aula_exemplo.mp4',
                pdfUrl: item.pdfUrl || '',
                description: item.description || '',
                createdAt: item.createdAt || Date.now()
              });
              count++;
            }
          }
          alert(`${count} aula(s) restaurada(s)/importada(s) com sucesso da cópia de segurança!`);
        } else {
          alert("O arquivo selecionado não contém uma lista válida de aulas.");
        }
      } catch (err) {
        alert("Erro ao ler arquivo JSON de backup.");
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="p-4 lg:p-8 max-w-6xl mx-auto"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-8 pb-6 border-b border-slate-200/80 dark:border-slate-800">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Painel Administrativo
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Gerencie usuários, treinamentos e acompanhe o engajamento em tempo real.
          </p>
        </div>

        {/* Barra Organizada de Botões e Ferramentas */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {/* Grupo de Ferramentas de Manutenção e Sistema */}
          <div className="flex items-center gap-2 flex-wrap">
            <button 
              onClick={onSyncData}
              className="flex items-center justify-center gap-1.5 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 px-3.5 py-2.5 rounded-xl font-bold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors border border-emerald-200 dark:border-emerald-800/60 shadow-sm text-xs"
              title="Sincronizar base de aulas padrão"
            >
              <ShieldCheck size={16} />
              <span>Sincronizar</span>
            </button>

            {onResetEngagementStats && (
              <button 
                onClick={onResetEngagementStats}
                className="flex items-center justify-center gap-1.5 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200 px-3.5 py-2.5 rounded-xl font-bold hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors border border-amber-300 dark:border-amber-700/60 shadow-sm text-xs"
                title="Zerar todas as estatísticas para iniciar a contagem a partir de agora"
              >
                <BarChart2 size={16} />
                <span>Zerar Estatísticas</span>
              </button>
            )}

            {onResetProgress && (
              <button 
                onClick={onResetProgress}
                className="flex items-center justify-center gap-1.5 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 px-3.5 py-2.5 rounded-xl font-bold hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors border border-rose-200 dark:border-rose-800/60 shadow-sm text-xs"
                title="Redefinir permanentemente o progresso de aulas e certificados do seu usuário"
              >
                <RotateCcw size={16} />
                <span>Resetar Empenho</span>
              </button>
            )}
          </div>

          <div className="hidden sm:block w-px h-8 bg-slate-200 dark:bg-slate-800 my-auto" />

          {/* Grupo de Ações Primárias do Contexto */}
          <div className="flex items-center gap-2">
            {adminTab === 'users' ? (
              <>
                <button 
                  onClick={() => { setIsAdding(true); setIsBulk(true); }}
                  className="flex items-center justify-center gap-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-xl font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700 text-xs sm:text-sm shadow-sm"
                >
                  <Plus size={18} /> Importar Vários
                </button>
                <button 
                  onClick={() => { setIsAdding(true); setIsBulk(false); setEditingUser(null); }}
                  className="flex items-center justify-center gap-2 bg-[#3B82F6] hover:bg-[#2563EB] text-white px-5 py-2.5 rounded-xl font-bold transition-all shadow-md shadow-blue-500/20 text-xs sm:text-sm"
                >
                  <Plus size={18} /> Novo Usuário
                </button>
              </>
            ) : adminTab === 'courses' ? (
              <>
                <input 
                  ref={backupFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleImportCoursesJSON}
                />
                <button 
                  onClick={handleExportCoursesJSON}
                  className="flex items-center justify-center gap-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-3 py-2 rounded-xl font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700 text-xs shadow-sm"
                  title="Exportar todas as aulas e vídeos cadastrados em arquivo JSON de backup"
                >
                  <Download size={15} /> Exportar Base
                </button>
                <button 
                  onClick={() => backupFileInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-3 py-2 rounded-xl font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700 text-xs shadow-sm"
                  title="Restaurar base de aulas e vídeos a partir de arquivo JSON de backup"
                >
                  <Upload size={15} /> Restaurar Base
                </button>
                <button 
                  onClick={() => { setIsAdding(true); setIsCourseBulk(true); setEditingCourse(null); }}
                  className="flex items-center justify-center gap-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-3 py-2 rounded-xl font-bold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors border border-slate-200 dark:border-slate-700 text-xs shadow-sm"
                  title="Importar lista de aulas via texto ou arquivo CSV/TXT"
                >
                  <FileUp size={15} /> Em Lote
                </button>
                <button 
                  onClick={() => { setIsAdding(true); setIsCourseBulk(false); setEditingCourse(null); setNewCourse({ title: '', system: '7Edu', duration: '', difficulty: 'Iniciante', thumbnail: '', videoUrl: '', pdfUrl: '' }); }}
                  className="flex items-center justify-center gap-1.5 bg-[#3B82F6] hover:bg-[#2563EB] text-white px-3.5 py-2 rounded-xl font-bold transition-all shadow-md shadow-blue-500/20 text-xs sm:text-sm"
                >
                  <Plus size={16} /> Nova Aula
                </button>
              </>
            ) : (
              onResetEngagementStats && (
                <button 
                  onClick={onResetEngagementStats}
                  className="flex items-center justify-center gap-2 bg-amber-600 hover:bg-amber-500 text-white px-5 py-2.5 rounded-xl font-bold transition-all shadow-md shadow-amber-600/20 text-xs sm:text-sm"
                  title="Zerar todas as estatísticas para iniciar a contagem a partir de agora"
                >
                  <RotateCcw size={17} /> Zerar Estatísticas
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {/* Admin Tabs */}
      <div className={`flex flex-wrap gap-2 mb-8 p-1 rounded-2xl w-fit transition-colors duration-300 ${
        theme === 'dark' ? 'bg-slate-900 border border-slate-800' : 'bg-slate-100'
      }`}>
        <button 
          onClick={() => setAdminTab('users')}
          className={`px-6 py-2.5 rounded-xl font-bold text-sm transition-all ${
            adminTab === 'users' 
              ? (theme === 'dark' ? 'bg-slate-800 text-[#3B82F6] shadow-sm' : 'bg-white text-[#3B82F6] shadow-sm') 
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          Usuários
        </button>
        <button 
          onClick={() => setAdminTab('courses')}
          className={`px-6 py-2.5 rounded-xl font-bold text-sm transition-all ${
            adminTab === 'courses' 
              ? (theme === 'dark' ? 'bg-slate-800 text-[#3B82F6] shadow-sm' : 'bg-white text-[#3B82F6] shadow-sm') 
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          Aulas e Conteúdo
        </button>
        <button 
          onClick={() => setAdminTab('engagement')}
          className={`px-6 py-2.5 rounded-xl font-bold text-sm transition-all ${
            adminTab === 'engagement' 
              ? (theme === 'dark' ? 'bg-slate-800 text-[#3B82F6] shadow-sm' : 'bg-white text-[#3B82F6] shadow-sm') 
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          Engajamento dos Usuários
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {[
          { label: 'Total de Usuários', value: users.length, icon: <Users className="text-blue-600 dark:text-blue-400" size={22} />, bg: 'bg-blue-50 dark:bg-blue-950/40' },
          { label: 'Aulas Ativas', value: courses.filter(isCourseAvailableInPortal).length, icon: <GraduationCap className="text-indigo-600 dark:text-indigo-400" size={22} />, bg: 'bg-indigo-50 dark:bg-indigo-950/40' },
          { label: 'Sistemas', value: '2', icon: <LayoutDashboard className="text-emerald-600 dark:text-emerald-400" size={22} />, bg: 'bg-emerald-50 dark:bg-emerald-950/40' },
        ].map((stat, i) => (
          <div key={i} className={`p-6 rounded-2xl border transition-colors flex items-center gap-4 ${
            theme === 'dark' ? 'bg-[#131B2E] border-slate-800' : 'bg-white border-slate-100 shadow-sm'
          }`}>
            <div className={`p-3 rounded-xl ${stat.bg}`}>{stat.icon}</div>
            <div>
              <p className="text-sm text-slate-500 dark:text-slate-400 font-medium">{stat.label}</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">{stat.value}</p>
            </div>
          </div>
        ))}
      </div>

      {adminTab === 'users' && (
        <div className="bg-white dark:bg-[#131B2E] rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden transition-colors">
          <div className="p-6 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Usuários Cadastrados</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400 text-xs uppercase tracking-wider font-bold border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="px-6 py-4 min-w-[200px]">Nome</th>
                  <th className="px-6 py-4 min-w-[200px]">E-mail</th>
                  <th className="px-6 py-4">Cargo</th>
                  <th className="px-6 py-4 min-w-[240px]">Setores Liberados</th>
                  <th className="px-6 py-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {[...users].sort((a, b) => {
                  const isMainAdminA = a.email === 'mateusjhonata123@gmail.com';
                  const isMainAdminB = b.email === 'mateusjhonata123@gmail.com';
                  if (isMainAdminA) return -1;
                  if (isMainAdminB) return 1;
                  return a.name.localeCompare(b.name);
                }).map((user) => (
                  <tr key={user.id} className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors ${user.email === 'mateusjhonata123@gmail.com' ? 'bg-blue-50/30 dark:bg-blue-950/20' : ''}`}>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className={`h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold ${user.role?.toLowerCase() === 'admin' ? 'bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60' : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                          {user.name.charAt(0)}
                        </div>
                        <div className="flex flex-col">
                          <span className="font-medium text-slate-900 dark:text-white">{user.name}</span>
                          {user.email === 'mateusjhonata123@gmail.com' && (
                            <span className="text-[10px] font-extrabold text-[#3B82F6] dark:text-blue-400 uppercase tracking-wider flex items-center gap-1">
                              <ShieldCheck size={10} /> Diretor do Sistema
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-slate-600 dark:text-slate-300">{user.email}</td>
                    <td className="px-6 py-4">
                      <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
                        user.role?.toLowerCase() === 'admin' ? 'bg-indigo-600 text-white shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}>
                        {user.role?.toLowerCase() === 'admin' ? 'Administrador' : 'Usuário'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {user.role?.toLowerCase() === 'admin' || user.email === 'mateusjhonata123@gmail.com' ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60">
                          <ShieldCheck size={13} /> Acesso Total (Todos os Setores)
                        </span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {user.allowedSectors && user.allowedSectors.length > 0 ? (
                            user.allowedSectors.map((sector) => (
                              <span 
                                key={sector} 
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                                  sector === 'Finanças' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60' :
                                  sector === 'Contabilidade' ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60' :
                                  sector === 'Secretaria' ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60' :
                                  'bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60'
                                }`}
                              >
                                {sector}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400 italic">Nenhum liberado</span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <button 
                          onClick={() => handleEditUser(user)}
                          className="text-slate-400 hover:text-[#3B82F6] dark:hover:text-blue-400 transition-colors p-1"
                          title="Editar usuário"
                        >
                          <Settings size={18} />
                        </button>
                        {user.email !== 'mateusjhonata123@gmail.com' && (
                          <button 
                            onClick={() => onDeleteUser(user.id)}
                            className="text-slate-400 hover:text-red-500 transition-colors p-1"
                            title="Remover usuário"
                          >
                            <X size={18} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {adminTab === 'courses' && (() => {
        const eduCourses = courses
          .filter(c => c.system === '7Edu')
          .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));

        const totvsCourses = courses
          .filter(c => c.system === 'TOTVS' || c.system !== '7Edu')
          .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));

        return (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className={`text-xl font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                  Aulas Disponíveis por Sistema
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Aulas divididas em 2 colunas por sistema e ordenadas em ordem alfabética (A-Z).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                  7Edu: {eduCourses.length}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  TOTVS: {totvsCourses.length}
                </span>
                {SECTORS.map(sec => {
                  const cnt = courses.filter(c => getCourseSectors(c).includes(sec)).length;
                  return (
                    <span key={sec} className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      {sec}: {cnt}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Coluna 1: Sistema 7Edu */}
              <div className={`rounded-2xl border overflow-hidden transition-colors ${
                theme === 'dark' ? 'bg-[#131B2E] border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
              }`}>
                <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-indigo-50/50 dark:bg-indigo-950/20">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-lg text-xs font-black uppercase tracking-wider bg-indigo-600 text-white shadow-sm">
                      7Edu
                    </span>
                    <h3 className={`font-bold text-sm ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                      Sistema 7Edu (A-Z)
                    </h3>
                  </div>
                  <span className="text-xs font-semibold text-slate-500">
                    {eduCourses.length} {eduCourses.length === 1 ? 'aula' : 'aulas'}
                  </span>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/60 max-h-[600px] overflow-y-auto">
                  {eduCourses.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 text-xs">
                      Nenhuma aula cadastrada para o sistema 7Edu.
                    </div>
                  ) : (
                    eduCourses.map((course) => (
                      <div key={course.id} className="p-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img 
                            src={course.thumbnail} 
                            alt="" 
                            className="h-10 w-16 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0" 
                            referrerPolicy="no-referrer" 
                          />
                          <div className="min-w-0 flex flex-col">
                            <span className={`font-bold text-sm truncate ${theme === 'dark' ? 'text-slate-100' : 'text-slate-900'}`} title={course.title}>
                              {course.title}
                            </span>
                            <div className="flex items-center gap-2 text-xs text-slate-400 font-medium mt-0.5 flex-wrap">
                              {getCourseSectors(course).map(sec => (
                                <span key={sec} className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  sec === 'Contabilidade' ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' :
                                  sec === 'Secretaria' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' :
                                  sec === 'Comercial' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300' :
                                  'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                }`}>
                                  {sec}
                                </span>
                              ))}
                              {!isCourseAvailableInPortal(course) ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-700 flex items-center gap-1">
                                  <VideoOff size={11} /> Em Elaboração (Oculto)
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-1">
                                  <Video size={11} /> Publicado
                                </span>
                              )}
                              <span>•</span>
                              <span>{course.difficulty}</span>
                              {course.duration && (
                                <>
                                  <span>•</span>
                                  <span>{course.duration}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button 
                            onClick={() => handleEditCourse(course)}
                            className="text-slate-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/40 p-2 rounded-xl transition-colors"
                            title="Editar aula"
                          >
                            <Settings size={17} />
                          </button>
                          <button 
                            onClick={() => onDeleteCourse(course.id)}
                            className="text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 p-2 rounded-xl transition-colors"
                            title="Excluir aula"
                          >
                            <X size={17} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Coluna 2: Sistema TOTVS */}
              <div className={`rounded-2xl border overflow-hidden transition-colors ${
                theme === 'dark' ? 'bg-[#131B2E] border-slate-800' : 'bg-white border-slate-200/80 shadow-sm'
              }`}>
                <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-emerald-50/50 dark:bg-emerald-950/20">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-lg text-xs font-black uppercase tracking-wider bg-emerald-600 text-white shadow-sm">
                      TOTVS
                    </span>
                    <h3 className={`font-bold text-sm ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                      Sistema TOTVS (A-Z)
                    </h3>
                  </div>
                  <span className="text-xs font-semibold text-slate-500">
                    {totvsCourses.length} {totvsCourses.length === 1 ? 'aula' : 'aulas'}
                  </span>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800/60 max-h-[600px] overflow-y-auto">
                  {totvsCourses.length === 0 ? (
                    <div className="p-8 text-center text-slate-400 text-xs">
                      Nenhuma aula cadastrada para o sistema TOTVS.
                    </div>
                  ) : (
                    totvsCourses.map((course) => (
                      <div key={course.id} className="p-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img 
                            src={course.thumbnail} 
                            alt="" 
                            className="h-10 w-16 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0" 
                            referrerPolicy="no-referrer" 
                          />
                          <div className="min-w-0 flex flex-col">
                            <span className={`font-bold text-sm truncate ${theme === 'dark' ? 'text-slate-100' : 'text-slate-900'}`} title={course.title}>
                              {course.title}
                            </span>
                            <div className="flex items-center gap-2 text-xs text-slate-400 font-medium mt-0.5 flex-wrap">
                              {getCourseSectors(course).map(sec => (
                                <span key={sec} className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  sec === 'Contabilidade' ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' :
                                  sec === 'Secretaria' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' :
                                  sec === 'Comercial' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300' :
                                  'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                }`}>
                                  {sec}
                                </span>
                              ))}
                              {!isCourseAvailableInPortal(course) ? (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-700 flex items-center gap-1">
                                  <VideoOff size={11} /> Em Elaboração (Oculto)
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-1">
                                  <Video size={11} /> Publicado
                                </span>
                              )}
                              <span>•</span>
                              <span>{course.difficulty}</span>
                              {course.duration && (
                                <>
                                  <span>•</span>
                                  <span>{course.duration}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button 
                            onClick={() => handleEditCourse(course)}
                            className="text-slate-400 hover:text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/40 p-2 rounded-xl transition-colors"
                            title="Editar aula"
                          >
                            <Settings size={17} />
                          </button>
                          <button 
                            onClick={() => onDeleteCourse(course.id)}
                            className="text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 p-2 rounded-xl transition-colors"
                            title="Excluir aula"
                          >
                            <X size={17} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {adminTab === 'engagement' && (
        <div className="space-y-8">
          {/* Banner de Ação e Status do Engajamento */}
          <div className={`p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
            theme === 'dark' ? 'bg-[#131B2E] border-slate-800' : 'bg-gradient-to-r from-blue-50 to-indigo-50/50 border-blue-100 shadow-sm'
          }`}>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart2 className="text-blue-500" size={20} />
                Métricas de Engajamento em Tempo Real
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Estatísticas calculadas diretamente do progresso dos colaboradores. Você pode zerar tudo para iniciar uma nova rodada.
              </p>
            </div>
            {onResetEngagementStats && (
              <button
                onClick={onResetEngagementStats}
                className="flex items-center justify-center gap-2 bg-amber-600 hover:bg-amber-500 text-white px-4 py-2.5 rounded-xl font-bold transition-all shadow-md shadow-amber-600/20 text-xs sm:text-sm shrink-0"
                title="Zerar todas as conclusões para iniciar uma contagem oficial a partir de agora"
              >
                <RotateCcw size={16} /> Zerar Estatísticas (Iniciar Valendo)
              </button>
            )}
          </div>

          {/* Analytics Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className={`p-6 rounded-2xl border transition-colors ${theme === 'dark' ? 'bg-[#131B2E] border-slate-800' : 'bg-white border-slate-100 shadow-sm'}`}>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Total Conclusões</p>
              <h2 className={`text-4xl font-extrabold mt-2 ${theme === 'dark' ? 'text-blue-400' : 'text-blue-600'}`}>
                {getEngagementData().systemViewsData.reduce((acc, curr) => acc + curr.value, 0)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">Acumulado em todas as vídeo-aulas</p>
            </div>

            <div className={`p-6 rounded-2xl border transition-colors ${theme === 'dark' ? 'bg-[#131B2E] border-slate-800' : 'bg-white border-slate-100 shadow-sm'}`}>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Média de Conclusão</p>
              <h2 className={`text-4xl font-extrabold mt-2 ${theme === 'dark' ? 'text-emerald-400' : 'text-emerald-500'}`}>
                {getEngagementData().averageCompletion}%
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">Porcentagem de conclusão média dos alunos</p>
            </div>

            <div className={`p-6 rounded-2xl border transition-colors ${theme === 'dark' ? 'bg-[#131B2E] border-slate-800' : 'bg-white border-slate-100 shadow-sm'}`}>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">7Edu Assistidas</p>
              <h2 className={`text-4xl font-extrabold mt-2 ${theme === 'dark' ? 'text-indigo-400' : 'text-indigo-500'}`}>
                {getEngagementData().systemViewsData.find(d => d.name === '7Edu')?.value || 0}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">Aulas concluídas no sistema 7Edu</p>
            </div>

            <div className={`p-6 rounded-2xl border transition-colors ${theme === 'dark' ? 'bg-[#131B2E] border-slate-800' : 'bg-white border-slate-100 shadow-sm'}`}>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">TOTVS Assistidas</p>
              <h2 className={`text-4xl font-extrabold mt-2 ${theme === 'dark' ? 'text-emerald-400' : 'text-emerald-500'}`}>
                {getEngagementData().systemViewsData.find(d => d.name === 'TOTVS')?.value || 0}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">Aulas concluídas no sistema TOTVS</p>
            </div>
          </div>

          {/* Bento-grid Charts container */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Chart 1: Bar Chart "Aulas mais assistidas" */}
            <div className={`lg:col-span-2 p-6 rounded-2xl border transition-colors ${theme === 'dark' ? 'bg-[#131B2E] border-slate-800 pt-8' : 'bg-white border-slate-100 shadow-sm'}`}>
              <div className="mb-4">
                <h3 className={`text-lg font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>Aulas Mais Assistidas (Top 5)</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Ranking das vídeo-aulas com o maior número de conclusões</p>
              </div>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsBarChart
                    data={getEngagementData().popularLessonsData}
                    layout="vertical"
                    margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#1E293B' : '#F1F5F9'} />
                    <XAxis type="number" stroke={theme === 'dark' ? '#94A3B8' : '#64748B'} />
                    <YAxis dataKey="name" type="category" width={140} stroke={theme === 'dark' ? '#94A3B8' : '#64748B'} style={{ fontSize: '11px' }} />
                    <Tooltip 
                      contentStyle={theme === 'dark' ? { backgroundColor: '#1E293B', border: 'none', borderRadius: '8px', color: '#fff' } : undefined}
                    />
                    <Legend />
                    <Bar dataKey="Conclusões" fill="#3B82F6" barSize={16}>
                      {getEngagementData().popularLessonsData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.Sistema === '7Edu' ? '#6366F1' : '#10B981'} />
                      ))}
                    </Bar>
                  </RechartsBarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Chart 2: Donut Chart "Visualizações por Sistema" */}
            <div className={`p-6 rounded-2xl border transition-colors ${theme === 'dark' ? 'bg-[#131B2E] border-slate-800' : 'bg-white border-slate-100 shadow-sm'}`}>
              <div className="mb-4">
                <h3 className={`text-lg font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>Estudo por Área</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Divisão de aulas assistidas entre 7Edu e TOTVS</p>
              </div>
              <div className="h-64 flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={getEngagementData().systemViewsData}
                      cx="55%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={70}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {getEngagementData().systemViewsData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={theme === 'dark' ? { backgroundColor: '#1E293B', border: 'none', borderRadius: '8px', color: '#fff' } : undefined}
                    />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="text-center text-xs text-slate-500 dark:text-slate-400 mt-2">
                Aulas do sistema <span className="text-[#6366F1] font-bold">7Edu</span> representam a maior taxa de visualizações.
              </div>
            </div>
          </div>

          {/* Distribution chart and Stats Table */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Chart 3: Area/Line Chart of Completion Distribution */}
            <div className={`p-6 rounded-2xl border transition-colors ${theme === 'dark' ? 'bg-[#131B2E] border-slate-800' : 'bg-white border-slate-100 shadow-sm'}`}>
              <div className="mb-4">
                <h3 className={`text-lg font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>Distribuição de Conclusão</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Quantidade de alunos por faixa de conclusão (%)</p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={getEngagementData().distribution}
                    margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="#3B82F6" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="name" stroke={theme === 'dark' ? '#94A3B8' : '#64748B'} />
                    <YAxis stroke={theme === 'dark' ? '#94A3B8' : '#64748B'} />
                    <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#1E293B' : '#F1F5F9'} />
                    <Tooltip 
                      contentStyle={theme === 'dark' ? { backgroundColor: '#1E293B', border: 'none', borderRadius: '8px', color: '#fff' } : undefined}
                    />
                    <Area type="monotone" dataKey="value" stroke="#3B82F6" fillOpacity={1} fill="url(#colorValue)" name="Alunos" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Engagement list summary table */}
            <div className={`p-6 rounded-2xl border transition-colors ${theme === 'dark' ? 'bg-[#131B2E] border-slate-800' : 'bg-white border-slate-100 shadow-sm'}`}>
              <div className="mb-4">
                <h3 className={`text-lg font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>Performance de Alunos</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Métricas individuais de aproveitamento por colaborador</p>
              </div>
              <div className="overflow-y-auto max-h-64 pr-2">
                <div className="space-y-4">
                  {users.map((u) => {
                    const arr = Array.isArray(u.completedCourses) ? u.completedCourses : [];
                    const pct = Math.round((arr.length / Math.max(courses.length, 1)) * 100);
                    return (
                      <div key={u.id} className="flex items-center justify-between border-b pb-3 border-dashed border-slate-200 dark:border-slate-800">
                        <div>
                          <p className={`text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{u.name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                        </div>
                        <div className="text-right">
                          <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${
                            pct >= 75 ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : pct >= 40 ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}>
                            {pct}% Concluído
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-[#131B2E] border border-transparent dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-xl overflow-hidden transition-colors"
            >
              <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  {adminTab === 'users' 
                    ? (isBulk ? 'Importar Vários Usuários' : editingUser ? 'Editar Usuário' : 'Novo Usuário')
                    : (isCourseBulk ? 'Importar Aulas em Lote (Links / Arquivo)' : editingCourse ? 'Editar Aula' : 'Nova Aula')}
                </h3>
                <button onClick={() => { setIsAdding(false); setEditingUser(null); setEditingCourse(null); setIsCourseBulk(false); }} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                  <X size={24} />
                </button>
              </div>
              
              <div className="max-h-[70vh] overflow-y-auto">
                {adminTab === 'users' ? (
                  isBulk ? (
                    <form onSubmit={handleBulkSubmit} className="p-6 space-y-4">
                      <div>
                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">Lista de Usuários</label>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">Cole um por linha no formato: Nome, Email, Senha (opcional)</p>
                        <textarea 
                          required
                          value={bulkText}
                          onChange={(e) => setBulkText(e.target.value)}
                          className="w-full h-48 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-[#3B82F6] focus:border-transparent outline-none transition-all resize-none font-mono text-sm"
                          placeholder="Ex:&#10;João Silva, joao@fap.com.br, senha123&#10;Maria Santos, maria@fap.com.br"
                        />
                      </div>
                      <button type="submit" className="w-full bg-[#3B82F6] text-white py-4 rounded-xl font-bold hover:bg-[#2563EB] transition-colors mt-4">Importar Lista</button>
                    </form>
                  ) : (
                    <form onSubmit={handleSubmitUser} className="p-6 space-y-4">
                      <div>
                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">Nome Completo</label>
                        <input type="text" required value={newUser.name} onChange={(e) => setNewUser({...newUser, name: e.target.value})} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-[#3B82F6] focus:border-transparent outline-none transition-all" />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">E-mail Corporativo</label>
                        <input type="email" required value={newUser.email} onChange={(e) => setNewUser({...newUser, email: e.target.value})} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-[#3B82F6] focus:border-transparent outline-none transition-all" />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">Senha de Acesso</label>
                        <input type="text" required value={newUser.password} onChange={(e) => setNewUser({...newUser, password: e.target.value})} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-[#3B82F6] focus:border-transparent outline-none transition-all" />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">Cargo / Permissão</label>
                        <select value={newUser.role} onChange={(e) => setNewUser({...newUser, role: e.target.value as any})} className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-[#3B82F6] focus:border-transparent outline-none transition-all appearance-none">
                          <option value="user">Usuário Padrão</option>
                          <option value="admin">Administrador (Acesso Total)</option>
                        </select>
                      </div>

                      {/* Setores Liberados para Acesso */}
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="block text-sm font-bold text-slate-700 dark:text-slate-300">Setores Liberados para Acesso *</label>
                          <button 
                            type="button" 
                            onClick={() => {
                              const all: SectorType[] = ['Finanças', 'Contabilidade', 'Secretaria', 'Comercial'];
                              const hasAll = (newUser.allowedSectors || []).length === all.length;
                              setNewUser({
                                ...newUser,
                                allowedSectors: hasAll ? [] : all
                              });
                            }}
                            className="text-xs font-bold text-[#3B82F6] dark:text-blue-400 hover:underline"
                          >
                            {(newUser.allowedSectors || []).length === 4 ? 'Desmarcar Todos' : 'Liberar Todos os 4 Setores'}
                          </button>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-2.5">
                          O usuário terá acesso apenas aos vídeos e aulas cadastrados nos setores selecionados abaixo:
                        </p>
                        <div className="grid grid-cols-2 gap-2.5">
                          {SECTORS.map((sector) => {
                            const isSelected = (newUser.allowedSectors || []).includes(sector);
                            return (
                              <label 
                                key={sector} 
                                className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                                  isSelected 
                                    ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700 text-blue-900 dark:text-blue-200 shadow-sm' 
                                    : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                <input 
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={(e) => {
                                    const current = newUser.allowedSectors || [];
                                    if (e.target.checked) {
                                      setNewUser({ ...newUser, allowedSectors: [...current, sector] });
                                    } else {
                                      setNewUser({ ...newUser, allowedSectors: current.filter(s => s !== sector) });
                                    }
                                  }}
                                  className="w-4 h-4 rounded text-[#3B82F6] focus:ring-[#3B82F6]"
                                />
                                <div className="flex items-center gap-1.5 text-xs font-bold">
                                  {sector === 'Finanças' && <DollarSign size={14} className="text-emerald-600 dark:text-emerald-400" />}
                                  {sector === 'Contabilidade' && <Calculator size={14} className="text-indigo-600 dark:text-indigo-400" />}
                                  {sector === 'Secretaria' && <FileSpreadsheet size={14} className="text-amber-600 dark:text-amber-400" />}
                                  {sector === 'Comercial' && <Briefcase size={14} className="text-purple-600 dark:text-purple-400" />}
                                  <span>{sector}</span>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <button type="submit" className="w-full bg-[#3B82F6] text-white py-4 rounded-xl font-bold hover:bg-[#2563EB] transition-colors mt-4">{editingUser ? 'Salvar Alterações' : 'Confirmar Cadastro'}</button>
                    </form>
                  )
                ) : isCourseBulk ? (
                  <form onSubmit={handleBulkCourseSubmit} className="p-6 space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300">Lista de Aulas ou Arquivo</label>
                        <label className="cursor-pointer text-xs font-bold text-[#3B82F6] dark:text-blue-400 hover:underline flex items-center gap-1 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-800">
                          <Upload size={13} />
                          Carregar Arquivo (.csv / .txt)
                          <input 
                            type="file" 
                            accept=".csv,.txt" 
                            className="hidden" 
                            onChange={handleBulkCourseFileUpload} 
                          />
                        </label>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mb-2 leading-relaxed">
                        Cole uma aula por linha. Aceita links do YouTube, Google Drive, OneDrive, Vimeo, Loom ou vídeos diretos.<br />
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Formato:</span> <code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-blue-600 dark:text-blue-400 font-mono text-[11px]">Título | Sistema (7Edu ou TOTVS) | Link do Vídeo | Duração | Link PDF</code>
                      </p>
                      <textarea 
                        required
                        value={bulkCourseText}
                        onChange={(e) => setBulkCourseText(e.target.value)}
                        className="w-full h-48 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-[#3B82F6] focus:border-transparent outline-none transition-all resize-none font-mono text-xs"
                        placeholder="Exemplos:&#10;Gestão Financeira e Contas | TOTVS | https://www.youtube.com/watch?v=dQw4w9WgXcQ | 15 min&#10;Cadastro de Alunos e Matrículas | 7Edu | https://drive.google.com/file/d/1a2b3c/view | 20 min&#10;Emissão de Boletos e Remessa | 7Edu | https://vimeo.com/123456789 | 12 min"
                      />
                    </div>
                    <div className="flex gap-3 pt-2">
                      <button 
                        type="button" 
                        onClick={() => { setIsAdding(false); setIsCourseBulk(false); }}
                        className="flex-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 py-3.5 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                      >
                        Cancelar
                      </button>
                      <button 
                        type="submit" 
                        className="flex-1 bg-[#3B82F6] text-white py-3.5 rounded-xl font-bold hover:bg-[#2563EB] transition-colors shadow-md shadow-blue-500/20"
                      >
                        Importar Aulas
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleSubmitCourse} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                    <div>
                      <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">Título da Aula *</label>
                      <input 
                        type="text" 
                        required 
                        value={newCourse.title} 
                        onChange={(e) => setNewCourse({...newCourse, title: e.target.value})} 
                        placeholder="Ex: Como emitir notas fiscais e conciliação bancária"
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:ring-2 focus:ring-[#3B82F6] focus:border-transparent outline-none transition-all font-medium text-slate-900 dark:text-white" 
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Sistema *</label>
                        <select 
                          value={newCourse.system} 
                          onChange={(e) => setNewCourse({...newCourse, system: e.target.value as any})} 
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium text-slate-800 dark:text-slate-200 text-sm focus:ring-2 focus:ring-[#3B82F6]"
                        >
                          <option value="7Edu">7Edu</option>
                          <option value="TOTVS">TOTVS</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Dificuldade</label>
                        <select 
                          value={newCourse.difficulty} 
                          onChange={(e) => setNewCourse({...newCourse, difficulty: e.target.value as any})} 
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium text-slate-800 dark:text-slate-200 text-sm focus:ring-2 focus:ring-[#3B82F6]"
                        >
                          <option value="Iniciante">Iniciante</option>
                          <option value="Intermediário">Intermediário</option>
                          <option value="Avançado">Avançado</option>
                        </select>
                      </div>
                    </div>

                    {/* Setores do Treinamento - Seleção Múltipla */}
                    <div className="border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 p-3.5 rounded-2xl space-y-2">
                      <div className="flex items-center justify-between">
                        <div>
                          <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                            Setores do Treinamento * <span className="font-normal text-[11px] text-blue-700 dark:text-blue-400">(Selecione 1 ou mais setores para a aula aparecer em outros setores)</span>
                          </label>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const current = newCourse.sectors && newCourse.sectors.length > 0 ? newCourse.sectors : ['Finanças'];
                            const allSelected = current.length === SECTORS.length;
                            setNewCourse({
                              ...newCourse,
                              sector: 'Finanças',
                              sectors: allSelected ? ['Finanças'] : [...SECTORS]
                            });
                          }}
                          className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          {(newCourse.sectors || ['Finanças']).length === SECTORS.length ? 'Apenas 1 Setor' : 'Marcar Todos'}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                        {SECTORS.map((sector) => {
                          const currentSectors = newCourse.sectors && newCourse.sectors.length > 0 
                            ? newCourse.sectors 
                            : (newCourse.sector ? [newCourse.sector] : ['Finanças']);
                          const isSelected = currentSectors.includes(sector);

                          return (
                            <button
                              key={sector}
                              type="button"
                              onClick={() => {
                                let next: SectorType[];
                                if (isSelected) {
                                  if (currentSectors.length === 1) {
                                    alert("A aula precisa pertencer a pelo menos 1 setor.");
                                    return;
                                  }
                                  next = currentSectors.filter(s => s !== sector);
                                } else {
                                  next = [...currentSectors, sector];
                                }
                                setNewCourse({
                                  ...newCourse,
                                  sector: next[0],
                                  sectors: next
                                });
                              }}
                              className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-bold transition-all text-left ${
                                isSelected
                                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700'
                              }`}
                            >
                              <span className="shrink-0">
                                {sector === 'Finanças' && '💰'}
                                {sector === 'Contabilidade' && '📊'}
                                {sector === 'Secretaria' && '📋'}
                                {sector === 'Comercial' && '💼'}
                              </span>
                              <span className="truncate flex-1">{sector}</span>
                              {isSelected ? (
                                <Check size={14} className="shrink-0 text-white" />
                              ) : (
                                <Plus size={14} className="shrink-0 text-slate-400" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1">Descrição / Resumo da Aula</label>
                      <textarea 
                        value={newCourse.description} 
                        onChange={(e) => setNewCourse({...newCourse, description: e.target.value})} 
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-[#3B82F6] focus:border-transparent outline-none transition-all h-16 resize-none text-sm" 
                        placeholder="Objetivos e tópicos abordados nesta aula..."
                      />
                    </div>

                    {/* Vídeo da Aula - Abas de Link vs Arquivo */}
                    <div className="border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-4 rounded-2xl space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <label className="block text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                            <Video size={16} className="text-[#3B82F6]" />
                            Vídeo da Aula
                            <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">(Opcional)</span>
                          </label>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Aulas sem link ou vídeo ficam guardadas como rascunho e só aparecem para os alunos após o vídeo ser importado.
                          </p>
                        </div>
                        <div className="flex bg-slate-200/80 dark:bg-slate-800 p-0.5 rounded-lg text-xs font-bold shrink-0">
                          <button
                            type="button"
                            onClick={() => setVideoInputMode('link')}
                            className={`px-3 py-1 rounded-md transition-all flex items-center gap-1 ${videoInputMode === 'link' ? 'bg-white dark:bg-slate-700 text-[#3B82F6] dark:text-blue-300 shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}`}
                          >
                            <Link2 size={13} />
                            Inserir Link
                          </button>
                          <button
                            type="button"
                            onClick={() => setVideoInputMode('upload')}
                            className={`px-3 py-1 rounded-md transition-all flex items-center gap-1 ${videoInputMode === 'upload' ? 'bg-white dark:bg-slate-700 text-[#3B82F6] dark:text-blue-300 shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}`}
                          >
                            <FileUp size={13} />
                            Subir Arquivo
                          </button>
                        </div>
                      </div>

                      {videoInputMode === 'link' ? (
                        <div className="space-y-2">
                          <div className="relative">
                            <input 
                              type="text" 
                              value={newCourse.videoUrl} 
                              onChange={(e) => setNewCourse({...newCourse, videoUrl: e.target.value})} 
                              className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-[#3B82F6] focus:border-transparent outline-none transition-all text-sm font-mono pr-24" 
                              placeholder="Cole o link: YouTube, Google Drive, OneDrive, Vimeo, MP4..." 
                            />
                            {newCourse.videoUrl && (
                              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                                {getUrlType(newCourse.videoUrl)}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">Compatível com:</span>
                            {['YouTube', 'Google Drive', 'OneDrive', 'SharePoint', 'Vimeo', 'Loom', 'Supabase', 'MP4 direto'].map(p => (
                              <span key={p} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded text-[10px] text-slate-600 dark:text-slate-300">✓ {p}</span>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <label className={`border-2 border-dashed border-blue-300 dark:border-blue-700/80 hover:border-blue-500 dark:hover:border-blue-500 bg-blue-50/50 dark:bg-blue-950/20 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-2xl p-4 flex flex-col items-center justify-center cursor-pointer transition-all ${isUploading ? 'opacity-50 pointer-events-none' : ''}`}>
                            <input 
                              type="file" 
                              className="hidden" 
                              disabled={isUploading}
                              accept="video/mp4,video/webm,video/ogg,video/quicktime,video/*" 
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleFileUpload(file, 'video');
                              }}
                            />
                            <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-300 flex items-center justify-center mb-2">
                              {isUploading ? <Loader2 size={22} className="animate-spin" /> : <Upload size={22} />}
                            </div>
                            <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                              {isUploading ? 'Processando e enviando...' : 'Clique para selecionar o vídeo ou arraste aqui'}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              Formatos suportados: MP4, WebM, MOV, OGG (até 300MB)
                            </span>
                          </label>

                          {isUploading && (
                            <div className="space-y-1.5 bg-white dark:bg-slate-900 p-3 rounded-xl border border-blue-100 dark:border-slate-800 shadow-sm">
                              <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                                <span>{uploadStatus || 'Enviando...'}</span>
                                <span className="text-blue-600 dark:text-blue-400">{uploadProgress}%</span>
                              </div>
                              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                <div 
                                  className="h-full bg-[#3B82F6] transition-all duration-300 rounded-full" 
                                  style={{ width: `${uploadProgress}%` }}
                                />
                              </div>
                            </div>
                          )}

                          {newCourse.videoUrl && !isUploading && (
                            <div className="flex items-center justify-between text-xs bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 p-2.5 rounded-xl font-medium">
                              <span className="flex items-center gap-1.5 truncate">
                                <Check size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                                Vídeo pronto para a aula!
                              </span>
                              <span className="text-[10px] bg-emerald-200 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-100 px-2 py-0.5 rounded font-bold shrink-0">
                                Carregado
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Pré-visualização do Player */}
                      {newCourse.videoUrl && isValidVideoUrl(newCourse.videoUrl) && !isUploading && (
                        <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-white space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold flex items-center gap-1.5 text-blue-400">
                              <Play size={13} className="fill-current" />
                              Pré-visualização do Vídeo:
                            </span>
                            <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-semibold">
                              ✓ Reprodução Pronta
                            </span>
                          </div>
                          <div className="w-full aspect-video max-h-[180px] rounded-lg overflow-hidden bg-black flex items-center justify-center">
                            {(() => {
                              const previewUrl = getDirectStreamOrEmbedUrl(newCourse.videoUrl);
                              return isDirectVideo(previewUrl) ? (
                                <video
                                  key={previewUrl}
                                  src={previewUrl}
                                  controls
                                  preload="metadata"
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <iframe
                                  src={previewUrl}
                                  className="w-full h-full border-0"
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                                  allowFullScreen
                                  title="Prévia da Aula"
                                />
                              );
                            })()}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Material de Apoio (PDF / Documentos) */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <FileText size={15} className="text-[#3B82F6]" />
                          Material de Apoio (PDF / Documento)
                        </label>
                        <span className="text-[10px] text-slate-400 font-semibold">Opcional</span>
                      </div>
                      <div className="flex gap-2">
                        <input 
                          type="text" 
                          value={newCourse.pdfUrl} 
                          onChange={(e) => setNewCourse({...newCourse, pdfUrl: e.target.value})} 
                          className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-[#3B82F6] focus:border-transparent outline-none text-sm" 
                          placeholder="Link do PDF ou arquivo..." 
                        />
                        <label className={`cursor-pointer bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 text-xs font-bold transition-colors whitespace-nowrap ${isUploading ? 'opacity-50 pointer-events-none' : ''}`}>
                          <Upload size={14} />
                          Subir PDF
                          <input 
                            type="file" 
                            className="hidden" 
                            disabled={isUploading}
                            accept=".pdf,.doc,.docx" 
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleFileUpload(file, 'pdf');
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Duração Estimada</label>
                        <input 
                          type="text" 
                          value={newCourse.duration} 
                          onChange={(e) => setNewCourse({...newCourse, duration: e.target.value})} 
                          placeholder="Ex: 15 min"
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm" 
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Capa / Thumbnail (URL)</label>
                        <input 
                          type="text" 
                          value={newCourse.thumbnail} 
                          onChange={(e) => setNewCourse({...newCourse, thumbnail: e.target.value})} 
                          placeholder="Deixe em branco para automático"
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm" 
                        />
                      </div>
                    </div>

                    <button 
                      type="submit" 
                      disabled={isUploading}
                      className={`w-full text-white py-3.5 rounded-xl font-bold transition-all shadow-md mt-2 flex items-center justify-center gap-2 ${isUploading ? 'bg-slate-400 cursor-not-allowed' : 'bg-[#3B82F6] hover:bg-[#2563EB] shadow-blue-500/20'}`}
                    >
                      {isUploading ? (
                        <>
                          <Loader2 size={18} className="animate-spin" />
                          Aguarde o envio do vídeo...
                        </>
                      ) : (
                        <>
                          <Check size={18} />
                          {editingCourse 
                            ? (newCourse.videoUrl?.trim() ? 'Salvar Alterações da Aula' : 'Salvar Alterações (Rascunho sem Vídeo)') 
                            : (newCourse.videoUrl?.trim() ? 'Cadastrar e Publicar Aula' : 'Salvar Aula como Rascunho (Sem Vídeo)')}
                        </>
                      )}
                    </button>
                  </form>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

const extractYouTubeId = (url: string): string => {
  if (!url) return '';
  const clean = url.trim();
  try {
    const parsed = new URL(clean.startsWith('http') ? clean : `https://${clean}`);
    const v = parsed.searchParams.get('v');
    if (v && v.length === 11) return v;
  } catch (_) {}
  const regExp = /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|shorts\/|live\/|watch\?v=|watch\?.+&v=))([\w-]{11})/i;
  const match = clean.match(regExp);
  if (match && match[1]) return match[1];
  if (clean.includes('youtube') || clean.includes('youtu.be')) {
    const generalMatch = clean.match(/([\w-]{11})/);
    if (generalMatch && generalMatch[1]) return generalMatch[1];
  }
  return '';
};

const extractVimeoId = (url: string): string => {
  const match = url.match(/vimeo(?:\.com|\.com\/manage\/videos|\.com\/channels\/[^\/]+|\.com\/groups\/[^\/]+\/videos)?\/(\d+)/i) || 
                url.match(/player\.vimeo\.com\/video\/(\d+)/i) || 
                url.match(/vimeo\.com\/(\d+)/i);
  return match && match[1] ? match[1] : '';
};

const isGoogleDriveUrl = (url: string): boolean => {
  if (!url) return false;
  const lower = url.trim().toLowerCase();
  return (
    lower.includes('drive.google.com') ||
    lower.includes('drive.usercontent.google.com') ||
    lower.includes('docs.google.com/file/')
  );
};

const extractGoogleDriveId = (url: string) => {
  if (!url) return null;
  const match1 = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (match1 && match1[1]) return match1[1];
  const match2 = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (match2 && match2[1]) return match2[1];
  const match3 = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match3 && match3[1]) return match3[1];
  return null;
};

const isDirectVideo = (url: string) => {
  if (!url) return false;
  const lower = url.trim().toLowerCase();
  
  if (
    lower.includes('/api/stream-drive') ||
    lower.includes('drive.usercontent.google.com') ||
    lower.startsWith('/uploads/') ||
    lower.includes('/uploads/')
  ) {
    return true;
  }

  if (
    lower.includes('youtube.com') || lower.includes('youtu.be') ||
    lower.includes('vimeo.com') || lower.includes('loom.com') ||
    lower.includes('drive.google.com') || lower.includes('sharepoint.com') ||
    lower.includes('onedrive.live.com') || lower.includes('1drv.ms') ||
    lower.includes('dailymotion.com') || lower.includes('streamable.com') ||
    lower.includes('wistia.net') || lower.includes('vidyard.com')
  ) {
    return false;
  }

  return (
    lower.startsWith('blob:') ||
    lower.startsWith('data:') ||
    lower.startsWith('/uploads/') ||
    lower.includes('/uploads/') ||
    lower.startsWith('local-file-') ||
    lower.includes('.mp4') ||
    lower.includes('.webm') ||
    lower.includes('.ogg') ||
    lower.includes('.mov') ||
    lower.includes('.m3u8') ||
    lower.includes('.m4v') ||
    lower.includes('supabase.co') ||
    lower.includes('firebasestorage.googleapis.com') ||
    lower.includes('dropbox.com') ||
    lower.includes('raw=1') ||
    lower.includes('s3.amazonaws.com') ||
    lower.includes('cloudinary.com') ||
    lower.includes('b-cdn.net') ||
    lower.includes('blob.core.windows.net')
  );
};

const getUrlType = (url: string) => {
  if (!url) return 'Vazia';
  const parsed = url.toLowerCase();
  if (parsed.includes('youtube.com') || parsed.includes('youtu.be')) return 'YouTube';
  if (parsed.includes('vimeo.com')) return 'Vimeo';
  if (parsed.includes('loom.com')) return 'Loom';
  if (parsed.includes('streamable.com')) return 'Streamable';
  if (parsed.includes('dailymotion.com')) return 'DailyMotion';
  if (parsed.includes('wistia.net') || parsed.includes('wistia.com')) return 'Wistia';
  if (parsed.includes('vidyard.com')) return 'Vidyard';
  if (parsed.includes('sharepoint.com')) return 'SharePoint';
  if (parsed.includes('onedrive.live.com') || parsed.includes('1drv.ms')) return 'OneDrive';
  if (parsed.includes('drive.google.com')) return 'Google Drive';
  if (parsed.includes('dropbox.com')) return 'Dropbox (MP4 Direto)';
  if (parsed.includes('supabase.co')) return 'Supabase Storage';
  if (parsed.includes('firebasestorage.googleapis.com')) return 'Firebase Storage';
  if (parsed.startsWith('/uploads/') || parsed.includes('/uploads/')) return 'Arquivo no Servidor (MP4)';
  if (parsed.startsWith('blob:') || isDirectVideo(url)) return 'Vídeo Direto / MP4 (HTML5)';
  return 'Servidor de Mídia / Web';
};

const getEmbedUrl = (url: string) => {
  if (!url) return '';
  let parsedUrl = url.trim();

  // If pasted with iframe tag, extract src
  const iframeMatch = parsedUrl.match(/src=["']([^"']+)["']/i);
  if (iframeMatch && iframeMatch[1]) {
    parsedUrl = iframeMatch[1].trim().replace(/&amp;/g, '&');
  }

  // 1. YouTube (watch, shorts, live, shortlink, embed, mobile)
  if (parsedUrl.includes('youtube.com') || parsedUrl.includes('youtu.be')) {
    const videoId = extractYouTubeId(parsedUrl);
    if (videoId) {
      let embed = `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1&enablejsapi=1`;
      const timeMatch = parsedUrl.match(/[?&]t=(\d+)s?/);
      if (timeMatch && timeMatch[1]) {
        embed += `&start=${timeMatch[1]}`;
      }
      return embed;
    }
    return parsedUrl;
  }

  // 2. Vimeo
  if (parsedUrl.includes('vimeo.com')) {
    const vimeoId = extractVimeoId(parsedUrl);
    if (vimeoId) {
      return `https://player.vimeo.com/video/${vimeoId}?autoplay=1`;
    }
    return parsedUrl;
  }

  // 3. Loom
  if (parsedUrl.includes('loom.com')) {
    const loomMatch = parsedUrl.match(/loom\.com\/(?:share|embed)\/([a-zA-Z0-9_-]+)/);
    if (loomMatch && loomMatch[1]) {
      return `https://www.loom.com/embed/${loomMatch[1]}?autoplay=1`;
    }
    if (parsedUrl.includes('/share/')) {
      return parsedUrl.replace('/share/', '/embed/');
    }
    return parsedUrl;
  }

  // 4. Streamable
  if (parsedUrl.includes('streamable.com')) {
    const code = parsedUrl.split('streamable.com/')[1]?.split('?')[0];
    if (code && !code.startsWith('e/')) {
      return `https://streamable.com/e/${code}`;
    }
    return parsedUrl;
  }

  // 5. DailyMotion
  if (parsedUrl.includes('dailymotion.com')) {
    const code = parsedUrl.split('/video/')[1]?.split('?')[0];
    if (code) {
      return `https://www.dailymotion.com/embed/video/${code}`;
    }
    return parsedUrl;
  }

  // 6. Google Drive Video
  if (isGoogleDriveUrl(parsedUrl)) {
    const fileId = extractGoogleDriveId(parsedUrl);
    if (fileId) {
      return `https://drive.google.com/file/d/${fileId}/preview`;
    }
    return parsedUrl;
  }

  // 7. Dropbox (Convert to direct streaming link)
  if (parsedUrl.includes('dropbox.com')) {
    let clean = parsedUrl.replace('www.dropbox.com', 'dl.dropboxusercontent.com');
    clean = clean.replace('dl=0', 'raw=1');
    if (!clean.includes('raw=1')) {
      clean += clean.includes('?') ? '&raw=1' : '?raw=1';
    }
    return clean;
  }

  // 8. SharePoint and OneDrive
  if (parsedUrl.includes('sharepoint.com')) {
    if (parsedUrl.includes('Embed.aspx')) return parsedUrl;
    const sharepointMatch = parsedUrl.match(/(https:\/\/[^\/]+)\/:v:\/s\/([^\/]+)\/([^\/?]+)/);
    if (sharepointMatch) {
      const [_, domain, site, id] = sharepointMatch;
      return `${domain}/sites/${site}/_layouts/15/Embed.aspx?UniqueId=${id}&action=embedview`;
    }
    const personalMatch = parsedUrl.match(/(https:\/\/[^\/]+)\/:v:\/g\/personal\/([^\/]+)\/([^\/?]+)/);
    if (personalMatch) {
      const [_, domain, user, id] = personalMatch;
      return `${domain}/personal/${user}/_layouts/15/Embed.aspx?UniqueId=${id}&action=embedview`;
    }
    try {
      const urlObj = new URL(parsedUrl);
      urlObj.searchParams.set('action', 'embedview');
      return urlObj.toString();
    } catch (e) {
      if (!parsedUrl.includes('action=embedview')) {
        parsedUrl += parsedUrl.includes('?') ? '&action=embedview' : '?action=embedview';
      }
      return parsedUrl;
    }
  }

  if (parsedUrl.includes('onedrive.live.com') || parsedUrl.includes('1drv.ms')) {
    if (parsedUrl.includes('embed') || parsedUrl.includes('Embed.aspx')) return parsedUrl;
    try {
      const urlObj = new URL(parsedUrl);
      const resid = urlObj.searchParams.get('resid') || urlObj.searchParams.get('id');
      const authkey = urlObj.searchParams.get('authkey');
      if (resid) {
        return `https://onedrive.live.com/embed?resid=${resid}${authkey ? `&authkey=${authkey}` : ''}&em=2`;
      }
      urlObj.searchParams.set('action', 'embedview');
      return urlObj.toString();
    } catch (e) {
      if (!parsedUrl.includes('action=embedview')) {
        parsedUrl += parsedUrl.includes('?') ? '&action=embedview' : '?action=embedview';
      }
      return parsedUrl;
    }
  }

  // 9. Wistia
  if (parsedUrl.includes('wistia.com') || parsedUrl.includes('wistia.net')) {
    const wistiaMatch = parsedUrl.match(/(?:wistia\.com\/medias|wistia\.net\/embed\/iframe)\/([a-zA-Z0-9]+)/);
    if (wistiaMatch && wistiaMatch[1]) {
      return `https://fast.wistia.net/embed/iframe/${wistiaMatch[1]}`;
    }
  }

  // 10. Vidyard
  if (parsedUrl.includes('vidyard.com')) {
    const vidyardMatch = parsedUrl.match(/(?:vidyard\.com\/watch|play\.vidyard\.com)\/([a-zA-Z0-9_-]+)/);
    if (vidyardMatch && vidyardMatch[1]) {
      return `https://play.vidyard.com/${vidyardMatch[1]}`;
    }
  }

  return parsedUrl;
};

const getDirectStreamOrEmbedUrl = (url: string) => {
  if (!url || url.trim() === '') return '';
  const trimmed = url.trim();
  if (trimmed.toLowerCase().endsWith('.pdf')) {
    return '';
  }
  if (isGoogleDriveUrl(trimmed)) {
    const driveId = extractGoogleDriveId(trimmed);
    if (driveId) {
      return `https://drive.google.com/file/d/${driveId}/preview`;
    }
  }
  return getEmbedUrl(trimmed);
};

const MediaModal: React.FC<{ 
  isOpen: boolean, 
  type: 'video' | 'pdf' | null, 
  course: Course | null, 
  courses?: Course[],
  onSelectCourse?: (course: Course) => void,
  onClose: () => void,
  onPrev?: () => void,
  onNext?: () => void,
  onTypeChange?: (type: 'video' | 'pdf') => void,
  isCompleted?: boolean,
  onToggleComplete?: (id: string) => void,
  initialSeekTime?: number,
  onTimeUpdateProgress?: (courseId: string, currentTime: number, duration: number) => void
}> = ({ isOpen, type, course, courses = [], onSelectCourse, onClose, onPrev, onNext, onTypeChange, isCompleted, onToggleComplete, initialSeekTime, onTimeUpdateProgress }) => {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const iframeRef = React.useRef<HTMLIFrameElement>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const searchRef = React.useRef<HTMLDivElement>(null);
  const [playbackRate, setPlaybackRate] = React.useState(1);
  const [currentTab, setCurrentTab] = useState<'video' | 'pdf'>('video');
  const [currentTime, setCurrentTime] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isPipActive, setIsPipActive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [useIframeFallback, setUseIframeFallback] = useState(false);
  const [videoState, setVideoState] = useState<'loading' | 'playing' | 'paused' | 'error'>('loading');
  const [diagnosticLogs, setDiagnosticLogs] = useState<string[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const [resolvedVideoUrl, setResolvedVideoUrl] = useState<string>('');
  const [resolvedPdfUrl, setResolvedPdfUrl] = useState<string>('');
  const [hudMessage, setHudMessage] = useState<string | null>(null);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [hasAppliedInitialSeek, setHasAppliedInitialSeek] = useState(false);

  const triggerHud = (msg: string) => {
    setHudMessage(msg);
  };

  useEffect(() => {
    if (hudMessage) {
      const timer = setTimeout(() => setHudMessage(null), 1200);
      return () => clearTimeout(timer);
    }
  }, [hudMessage]);

  const addLog = (msg: string) => {
    setDiagnosticLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
  };

  const userPausedRef = React.useRef(false);

  useEffect(() => {
    if (!isOpen || !course) {
      setResolvedVideoUrl('');
      setResolvedPdfUrl('');
      return;
    }

    setUseIframeFallback(false);
    let active = true;
    let localVideoUrlBlob = '';
    let localPdfUrlBlob = '';

    // Synchronous initial resolution to avoid stale video flashes when switching courses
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
          if (!rawPdf) {
            setResolvedPdfUrl(rawVideo);
          }
          setCurrentTab('pdf');
          addLog("Material em formato PDF identificado. Exibindo na aba Passo a Passo.");
        } else if (rawVideo.startsWith('local-file-')) {
          try {
            const blob = await getLocalFile(rawVideo);
            if (blob && active) {
              const bUrl = URL.createObjectURL(blob);
              localVideoUrlBlob = bUrl;
              setResolvedVideoUrl(bUrl);
              addLog(`Vídeo local convertido com sucesso em Blob URL: ${bUrl}`);
            }
          } catch (err) {
            console.error(err);
            addLog(`Erro ao resolver vídeo local: ${err}`);
          }
        }
      } else if (rawPdf) {
        setCurrentTab('pdf');
      }

      if (rawPdf && rawPdf.startsWith('local-file-')) {
        try {
          const blob = await getLocalFile(rawPdf);
          if (blob && active) {
            const bUrl = URL.createObjectURL(blob);
            localPdfUrlBlob = bUrl;
            setResolvedPdfUrl(bUrl);
            addLog(`PDF local convertido com sucesso em Blob URL: ${bUrl}`);
          }
        } catch (err) {
          console.error(err);
          addLog(`Erro ao resolver PDF local: ${err}`);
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
  }, [isOpen, course]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  useEffect(() => {
    if (isOpen && type) {
      setCurrentTab(type);
    }
  }, [isOpen, type, course]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setIsSearchFocused(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Expose tab setter and video controls to window for AI Assistant automation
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

  useEffect(() => {
    if (isOpen && course) {
      userPausedRef.current = false;
      setVideoState('loading');
      setIsPlaying(false);
      setHasAppliedInitialSeek(false);
      const startT = initialSeekTime && initialSeekTime > 0 ? initialSeekTime : 0;
      setCurrentTime(startT);
      setDuration(0);
      const logs = [];
      logs.push(`Painel aberto para o curso: "${course.title}"`);
      if (course.videoUrl) {
        logs.push(`URL original recebida: ${course.videoUrl}`);
        const typeStr = getUrlType(course.videoUrl);
        logs.push(`Tipo de mídia identificada: ${typeStr}`);
        const converted = getDirectStreamOrEmbedUrl(course.videoUrl);
        logs.push(`URL convertida para reprodução: ${converted}`);
      } else {
        logs.push(`Aviso: Este treinamento não possui URL de vídeo cadastrada.`);
      }
      setDiagnosticLogs(logs);
    }
  }, [isOpen, course, initialSeekTime]);

  // Safety timeout so embedded players (Drive/YouTube/Vimeo) never get stuck behind the loading spinner
  useEffect(() => {
    if (!isOpen || currentTab !== 'video' || !resolvedVideoUrl) return;
    const embedUrl = getDirectStreamOrEmbedUrl(resolvedVideoUrl);
    if (!embedUrl || isDirectVideo(embedUrl)) return;
    const timer = setTimeout(() => {
      setVideoState(prev => (prev === 'loading' ? 'playing' : prev));
    }, 1400);
    return () => clearTimeout(timer);
  }, [isOpen, currentTab, resolvedVideoUrl, course?.id]);

  // Keyboard Shortcuts Listener for Video Controls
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
        setVolume(v => {
          const nv = Math.min(1, Math.round((v + 0.1) * 10) / 10);
          if (videoRef.current) {
            videoRef.current.volume = nv;
            videoRef.current.muted = false;
          }
          setIsMuted(false);
          triggerHud(`Volume: ${Math.round(nv * 100)}% 🔊`);
          return nv;
        });
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        setVolume(v => {
          const nv = Math.max(0, Math.round((v - 0.1) * 10) / 10);
          if (videoRef.current) {
            videoRef.current.volume = nv;
            videoRef.current.muted = nv === 0;
          }
          setIsMuted(nv === 0);
          triggerHud(`Volume: ${Math.round(nv * 100)}% 🔉`);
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
  }, [isOpen, currentTab, isPlaying, isMuted, isFullscreen, currentTime, duration, resolvedVideoUrl]);

  if (!course) return null;

  const isVideoBlob = course.videoUrl?.startsWith('blob:');
  const isPdfBlob = course.pdfUrl?.startsWith('blob:');

  const getPdfEmbedUrl = (url: string) => {
    if (!url) return '';
    let parsedUrl = url.trim();

    // 1. Google Drive PDF
    if (parsedUrl.includes('drive.google.com')) {
      if (parsedUrl.includes('/view')) {
        return parsedUrl.split('/view')[0] + '/preview';
      }
      if (parsedUrl.includes('/open?id=')) {
        const id = parsedUrl.split('/open?id=')[1]?.split('&')[0];
        if (id) return `https://drive.google.com/file/d/${id}/preview`;
      }
      if (!parsedUrl.endsWith('/preview') && parsedUrl.includes('/file/d/')) {
        const parts = parsedUrl.split('/file/d/');
        if (parts[1]) {
          const id = parts[1].split('/')[0];
          return `https://drive.google.com/file/d/${id}/preview`;
        }
      }
      return parsedUrl;
    }

    // 2. SharePoint and OneDrive
    if (parsedUrl.includes('sharepoint.com') || parsedUrl.includes('onedrive.live.com')) {
      if (!parsedUrl.includes('action=embedview')) {
        parsedUrl += parsedUrl.includes('?') ? '&action=embedview' : '?action=embedview';
      }
      return parsedUrl;
    }

    return parsedUrl;
  };

  const effectiveVideoUrl = resolvedVideoUrl && resolvedVideoUrl !== "" && !resolvedVideoUrl.startsWith('file://')
    ? getDirectStreamOrEmbedUrl(resolvedVideoUrl)
    : null;

  const videoSrc = effectiveVideoUrl || null;
  const hasDirectVideoPlayer = Boolean(videoSrc && isDirectVideo(videoSrc));

  const pdfSrc = resolvedPdfUrl && !resolvedPdfUrl.startsWith('file://')
    ? resolvedPdfUrl
    : null;

  const pdfEmbedSrc = pdfSrc ? getPdfEmbedUrl(pdfSrc) : null;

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
    if (course && time > 0) {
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

    if (initialSeekTime && initialSeekTime > 0 && !hasAppliedInitialSeek) {
      const clampedStart = Number.isFinite(dur) && dur > 0 ? Math.min(dur, initialSeekTime) : initialSeekTime;
      vid.currentTime = clampedStart;
      setCurrentTime(clampedStart);
      setHasAppliedInitialSeek(true);
      triggerHud(`Retomado em ${formatTime(clampedStart)} ⏱️`);
    }

    if (!userPausedRef.current && vid.paused) {
      vid.play().then(() => {
        setIsPlaying(true);
        setVideoState('playing');
      }).catch(() => {
        addLog("Tentativa de auto-play bloqueada pelo navegador.");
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
      vid.play().then(() => {
        setIsPlaying(true);
        setVideoState('playing');
        triggerHud('Reproduzindo ▶');
      }).catch(() => {
        setIsPlaying(false);
        setVideoState('paused');
      });
    } else {
      userPausedRef.current = true;
      vid.pause();
      setIsPlaying(false);
      setVideoState('paused');
      triggerHud('Pausado ⏸');
    }
  };

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    const vid = videoRef.current;
    if (!vid || !Number.isFinite(time)) return;
    const maxDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : (duration > 0 ? duration : Infinity);
    const clamped = Math.min(maxDur, Math.max(0, time));
    vid.currentTime = clamped;
    setCurrentTime(clamped);
    if (course) {
      onTimeUpdateProgress?.(course.id, clamped, Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration);
    }
  };

  const formatTime = (time: number) => {
    if (!Number.isFinite(time) || time < 0) return '0:00';
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const handleSeek = (offset: number) => {
    const vid = videoRef.current;
    if (!vid) return;
    const maxDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : (duration > 0 ? duration : Infinity);
    const newTime = Math.min(maxDur, Math.max(0, vid.currentTime + offset));
    vid.currentTime = newTime;
    setCurrentTime(newTime);
    triggerHud(`${offset > 0 ? '+' : ''}${offset}s ${offset > 0 ? '⏩' : '⏪'}`);
    addLog(`Pulou ${offset > 0 ? '+' : ''}${offset} segundos no vídeo.`);
    if (course) {
      onTimeUpdateProgress?.(course.id, newTime, Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration);
    }
  };

  const handleRateChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
      triggerHud(`Velocidade: ${rate}x ⚡`);
      addLog(`Velocidade de reprodução alterada para ${rate}x.`);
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
    triggerHud(`Volume: ${Math.round(val * 100)}% 🔊`);
  };

  const handleMuteToggle = () => {
    if (videoRef.current) {
      const nextMute = !videoRef.current.muted;
      videoRef.current.muted = nextMute;
      setIsMuted(nextMute);
      triggerHud(nextMute ? 'Sem áudio 🔇' : 'Áudio ativado 🔊');
    }
  };

  const togglePictureInPicture = async () => {
    if (videoRef.current) {
      try {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
          setIsPipActive(false);
        } else if (document.pictureInPictureEnabled) {
          await videoRef.current.requestPictureInPicture();
          setIsPipActive(true);
        }
      } catch (err: any) {
        addLog(`Picture-in-Picture: ${err.message}`);
      }
    }
  };

  const handleFullscreen = () => {
    const container = containerRef.current as any;
    const video = videoRef.current as any;
    const doc = document as any;

    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      if (container?.requestFullscreen) {
        container.requestFullscreen().then(() => setIsFullscreen(true)).catch((err: any) => {
          addLog(`Erro ao ativar Tela Cheia: ${err.message}`);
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
        setIsFullscreen(prev => !prev);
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

  const toggleFullscreen = handleFullscreen;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-4 bg-slate-900/90 sm:backdrop-blur-md overflow-hidden">
          <motion.div 
            initial={{ opacity: 0, scale: 0.98, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 15 }}
            className="bg-white dark:bg-[#0B0F19] rounded-none sm:rounded-3xl shadow-2xl w-full max-w-[1440px] my-auto overflow-hidden flex flex-col h-[100dvh] sm:h-auto sm:max-h-[96vh] border-0 sm:border border-slate-100 dark:border-slate-800"
          >
            {/* Header Modal - Pro LMS Platform Responsive */}
            <div className="p-3 sm:p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col gap-2.5 bg-white dark:bg-[#0F172A] shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="p-2 sm:p-2.5 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/20 shrink-0">
                    <GraduationCap size={18} className="sm:size-[22px]" />
                  </div>
                  <div className="min-w-0 flex-1 text-left">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[9px] sm:text-[10px] text-blue-600 dark:text-blue-400 font-extrabold uppercase tracking-widest bg-blue-50 dark:bg-blue-950/60 border border-blue-200/60 dark:border-blue-800/60 px-1.5 sm:px-2 py-0.5 rounded-md">
                        {course?.system}
                      </span>
                      <span className="text-[9px] sm:text-[10px] text-slate-400 dark:text-slate-500 font-medium uppercase tracking-wider">
                        {currentTab === 'pdf' ? 'Passo a Passo (PDF)' : 'Vídeo Aula'}
                      </span>
                    </div>
                    <h3 className="text-xs sm:text-base md:text-lg font-black text-slate-900 dark:text-white truncate leading-tight mt-0.5">
                      {course?.title}
                    </h3>
                  </div>
                </div>

                {/* Right controls: Concluir + Search toggle + Close */}
                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  {courses && courses.length > 0 && (
                    <button
                      onClick={() => setShowMobileSearch(!showMobileSearch)}
                      className={`p-2 rounded-xl border sm:hidden transition-colors ${
                        showMobileSearch 
                          ? 'bg-blue-600 text-white border-blue-600' 
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                      title="Pesquisar outra aula"
                    >
                      <Search size={16} />
                    </button>
                  )}

                  <button
                    onClick={() => course && onToggleComplete?.(course.id)}
                    className={`flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-black transition-all border active:scale-95 shadow-sm ${
                      isCompleted
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-md shadow-emerald-600/20'
                    }`}
                    title={isCompleted ? "Aula marcada como concluída! Clique para alterar" : "Clique para registrar conclusão desta aula"}
                  >
                    <CheckCircle2 size={16} className={isCompleted ? "text-emerald-500" : "text-white"} />
                    <span className="hidden sm:inline">{isCompleted ? 'Concluída ✓' : 'Marcar Concluída'}</span>
                  </button>

                  <button 
                    onClick={onClose} 
                    className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0 border border-slate-200/80 dark:border-slate-800"
                    aria-label="Fechar"
                  >
                    <X size={18} className="sm:size-[20px]" />
                  </button>
                </div>
              </div>

              {/* Dynamic search bar: Always available on desktop, collapsible on mobile */}
              {courses && courses.length > 0 && (
                <div className={`relative w-full ${showMobileSearch ? 'block' : 'hidden sm:block sm:max-w-md sm:mx-auto'}`} ref={searchRef}>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                    <input
                      type="text"
                      placeholder="Navegar e buscar outra aula..."
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setIsSearchFocused(true);
                      }}
                      onFocus={() => setIsSearchFocused(true)}
                      className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-slate-50 dark:bg-slate-900/80 hover:bg-slate-100 dark:hover:bg-slate-900 focus:bg-white dark:focus:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-blue-500 rounded-xl outline-none transition-all font-medium text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-blue-500/20"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  {/* Dropdown containing all matching courses */}
                  <AnimatePresence>
                    {isSearchFocused && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 10 }}
                        className="absolute left-0 right-0 top-full mt-2 bg-white dark:bg-[#131B2E] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 z-[100] max-h-64 overflow-y-auto p-1.5"
                      >
                        {(() => {
                          const query = searchQuery.toLowerCase().trim();
                          const matches = courses.filter(c => 
                            c.title.toLowerCase().includes(query) || 
                            c.system.toLowerCase().includes(query)
                          );

                          if (matches.length === 0) {
                            return <p className="text-[11px] text-slate-400 py-3 text-center font-medium">Nenhuma aula encontrada</p>;
                          }

                          return (
                            <div className="space-y-0.5">
                              {matches.map((c) => (
                                <button
                                  key={c.id}
                                  onClick={() => {
                                    onSelectCourse?.(c);
                                    setSearchQuery('');
                                    setIsSearchFocused(false);
                                    setShowMobileSearch(false);
                                  }}
                                  className={`w-full flex items-center justify-between p-2 rounded-xl text-left select-none transition-colors ${
                                    c.id === course?.id 
                                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold' 
                                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 max-w-[80%]">
                                    <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${
                                      c.system === '7Edu' ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                    }`}>
                                      {c.system}
                                    </span>
                                    <span className="text-[11px] font-bold truncate leading-tight">{c.title}</span>
                                  </div>
                                  <span className="text-[9px] text-slate-400 shrink-0 font-mono italic">{c.duration}</span>
                                </button>
                              ))}
                            </div>
                          );
                        })()}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>

            {/* Selector de Abas em Destaque (Pill Control LMS) */}
            {videoSrc && pdfSrc && (
              <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-slate-900 p-1.5 sm:p-2 gap-2 shadow-inner shrink-0">
                <button
                  onClick={() => setCurrentTab('video')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 sm:py-2.5 px-3 min-h-[44px] text-xs sm:text-sm font-black rounded-xl transition-all uppercase tracking-wide active:scale-98 ${
                    currentTab === 'video'
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/25 ring-2 ring-blue-400/50'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Play size={15} fill={currentTab === 'video' ? 'currentColor' : 'none'} />
                  <span className="truncate">🎬 Vídeo Aula</span>
                </button>
                <button
                  onClick={() => setCurrentTab('pdf')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 sm:py-2.5 px-3 min-h-[44px] text-xs sm:text-sm font-black rounded-xl transition-all uppercase tracking-wide active:scale-98 ${
                    currentTab === 'pdf'
                      ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/25 ring-2 ring-emerald-400/50'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <FileText size={15} />
                  <span className="truncate">📄 Passo a Passo (PDF)</span>
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto pb-24 sm:pb-6 bg-slate-50 dark:bg-[#0B0F19]">
              {!videoSrc && !pdfSrc ? (
                <div className="flex flex-col items-center justify-center p-8 sm:p-16 text-center max-w-xl mx-auto">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300 flex items-center justify-center mb-4 border border-amber-200 dark:border-amber-800 shadow-sm">
                    <Clock size={28} />
                  </div>
                  <span className="text-[10px] uppercase font-black tracking-widest text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 rounded-md mb-2">
                    Grade Curricular • Em Elaboração
                  </span>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mb-2">
                    Aula em Elaboração
                  </h3>
                  <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm leading-relaxed mb-4">
                    Esta aula já faz parte do currículo oficial do sistema <strong>{course.system}</strong>. O material em vídeo e passo a passo estão em fase de gravação e finalização técnica.
                  </p>
                  <div className="w-full bg-slate-100 dark:bg-slate-800/80 rounded-2xl p-4 text-left text-xs space-y-2 border border-slate-200 dark:border-slate-700">
                    <div className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>Setor:</span>
                      <strong className="text-slate-800 dark:text-slate-200">{getCourseSectors(course).join(', ')}</strong>
                    </div>
                    <div className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>Duração Prevista:</span>
                      <strong className="text-slate-800 dark:text-slate-200">{course.duration}</strong>
                    </div>
                    <div className="flex justify-between text-slate-500 dark:text-slate-400">
                      <span>Nível:</span>
                      <strong className="text-slate-800 dark:text-slate-200">{course.difficulty}</strong>
                    </div>
                    {course.description && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{course.description}</p>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col">
                  {/* Se selecionada a aba de vídeo mas a aula ainda não possui vídeo anexado */}
                  {!videoSrc && currentTab === 'video' && (
                    <div className="flex flex-col items-center justify-center p-8 sm:p-16 text-center max-w-xl mx-auto">
                      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300 flex items-center justify-center mb-4 border border-amber-200 dark:border-amber-800 shadow-sm">
                        <Clock size={28} />
                      </div>
                      <span className="text-[10px] uppercase font-black tracking-widest text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 rounded-md mb-2">
                        Grade Curricular • Em Elaboração
                      </span>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mb-2">
                        Vídeo em Gravação
                      </h3>
                      <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm leading-relaxed mb-6">
                        O material audiovisual para esta aula está em fase de gravação.
                        {pdfSrc ? ' Você já pode estudar e acompanhar todos os procedimentos pelo Passo a Passo em PDF.' : ' Em breve o vídeo oficial estará publicado no player.'}
                      </p>
                      {pdfSrc && (
                        <button
                          onClick={() => setCurrentTab('pdf')}
                          className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-emerald-600/20 flex items-center gap-2 transition-all active:scale-95"
                        >
                          <FileText size={16} />
                          Abrir Passo a Passo (PDF)
                        </button>
                      )}
                    </div>
                  )}

                  {/* Vídeo Aula - Visível apenas quando tab === 'video' e possui vídeo */}
                  {videoSrc && currentTab === 'video' && (
                    <div className="bg-gradient-to-b from-[#070B14] via-[#0B1120] to-[#070B14] p-2.5 sm:p-5 flex flex-col gap-3 relative overflow-hidden">
                      {/* Ambient Theater Glow */}
                      <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[560px] h-[220px] bg-blue-600/15 blur-3xl rounded-full" />

                      {/* Video Container - Proporção adaptada para mobile e desktop sem cortar o player */}
                      <div 
                        ref={containerRef}
                        className={`group relative flex flex-col items-center justify-center overflow-hidden mx-auto transition-all ${
                          isFullscreen 
                            ? 'fixed inset-0 z-50 w-screen h-screen bg-[#070B14] flex flex-col justify-between p-2 sm:p-4 overflow-y-auto' 
                            : 'w-full max-w-5xl mx-auto flex flex-col gap-3'
                        }`}
                      >
                        {/* Viewport do Vídeo */}
                        <div className={`relative w-full flex items-center justify-center bg-black overflow-hidden ${
                          isFullscreen 
                            ? 'flex-1 w-full min-h-0 rounded-2xl border border-white/10 shadow-2xl' 
                            : 'w-full aspect-video min-h-[240px] sm:min-h-[450px] rounded-2xl shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85)] border border-white/10 ring-1 ring-blue-500/15'
                        }`}>
                          {/* Loading Ring overlay */}
                          {videoState === 'loading' && (
                            <div className="absolute inset-0 bg-[#070B14]/85 backdrop-blur-sm flex flex-col items-center justify-center gap-2.5 z-30 pointer-events-none">
                              <div className="w-11 h-11 rounded-2xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center">
                                <Loader2 className="animate-spin text-blue-400" size={24} />
                              </div>
                              <span className="text-[11px] sm:text-xs font-bold text-slate-300 tracking-wider uppercase">
                                Carregando aula...
                              </span>
                            </div>
                          )}

                          {/* Status and Shortcuts Overlays on Screen (apenas para player HTML5 direto para não sobrepor controles do Drive) */}
                          {hasDirectVideoPlayer && (
                            <div className="absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 z-20 flex items-center gap-2">
                              <button
                                onClick={() => setShowShortcutsModal(true)}
                                className="px-2.5 py-1 text-[10px] sm:text-xs font-bold rounded-lg text-slate-200 bg-slate-900/80 hover:bg-slate-800 border border-slate-700/80 backdrop-blur-md transition-all active:scale-95 flex items-center gap-1.5 shadow-md"
                                title="Ver atalhos de teclado"
                              >
                                <Keyboard size={13} className="text-blue-400" />
                                <span className="hidden sm:inline">Atalhos</span>
                              </button>

                              <span className={`px-2.5 py-1 text-[10px] sm:text-xs font-extrabold rounded-lg text-white flex items-center gap-1.5 backdrop-blur-md shadow-md border ${
                                videoState === 'loading' ? 'bg-amber-600/80 border-amber-500/50' :
                                videoState === 'playing' ? 'bg-emerald-600/80 border-emerald-500/50' :
                                videoState === 'error' ? 'bg-red-600/80 border-red-500/50' :
                                'bg-slate-700/80 border-slate-600/50'
                              }`}>
                                <span className={`w-2 h-2 rounded-full bg-white ${videoState === 'playing' || videoState === 'loading' ? 'animate-ping' : ''}`} />
                                {videoState === 'loading' ? 'Carregando' :
                                 videoState === 'playing' ? 'Reproduzindo' :
                                 videoState === 'error' ? 'Acesso Restrito' :
                                 'Pausado'}
                              </span>
                            </div>
                          )}

                          {/* Central Feedback HUD Indicator */}
                          <AnimatePresence>
                            {hudMessage && (
                              <motion.div
                                initial={{ scale: 0.8, opacity: 0, y: 10 }}
                                animate={{ scale: 1, opacity: 1, y: 0 }}
                                exit={{ scale: 0.8, opacity: 0, y: -10 }}
                                className="absolute z-40 px-5 py-2.5 rounded-2xl bg-slate-950/90 text-white font-black text-sm sm:text-base border border-blue-500/40 shadow-2xl flex items-center gap-2 pointer-events-none backdrop-blur-md"
                              >
                                <span>{hudMessage}</span>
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
                                onPlay={() => { setIsPlaying(true); setVideoState('playing'); }}
                                onPause={() => { setIsPlaying(false); setVideoState('paused'); }}
                                onEnded={() => {
                                  setIsPlaying(false);
                                  setVideoState('paused');
                                  if (videoRef.current && course) {
                                    const dur = Number.isFinite(videoRef.current.duration) ? videoRef.current.duration : duration;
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
                                onPlaying={() => { setIsPlaying(true); setVideoState('playing'); }}
                                onError={() => {
                                  const mediaErr = videoRef.current?.error;
                                  if (mediaErr && mediaErr.code >= 2) {
                                    setVideoState('error');
                                    setIsPlaying(false);
                                    addLog(`Não foi possível reproduzir o vídeo diretamente (código ${mediaErr.code}).`);
                                  }
                                }}
                              />

                              {/* Fallback when direct video stream fails */}
                              {videoState === 'error' && (
                                <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center z-30">
                                  <p className="text-sm font-bold text-white mb-2">Não foi possível reproduzir este vídeo no player integrado.</p>
                                  <p className="text-xs text-slate-400 mb-4 max-w-md">
                                    Ocorreu uma falha de conexão com o arquivo ou ele exige acesso autorizado na nuvem.
                                  </p>
                                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setVideoState('loading');
                                        if (videoRef.current) {
                                          videoRef.current.load();
                                        }
                                      }}
                                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-black border border-slate-700 transition-all"
                                    >
                                      <RotateCw size={14} />
                                      Tentar novamente
                                    </button>
                                    {course.videoUrl && (
                                      <a
                                        href={course.videoUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black transition-all"
                                      >
                                        <ExternalLink size={14} />
                                        Abrir vídeo em nova aba
                                      </a>
                                    )}
                                  </div>
                                </div>
                              )}

                              {/* Central Pause Overlay Indicator (Interativo) */}
                              <AnimatePresence>
                                {!isPlaying && videoState !== 'loading' && videoState !== 'error' && (
                                  <div className="absolute inset-0 flex items-center justify-center z-30 pointer-events-auto">
                                    <motion.button
                                      type="button"
                                      onClick={handlePlayPause}
                                      initial={{ scale: 0.8, opacity: 0 }}
                                      animate={{ scale: 1, opacity: 1 }}
                                      exit={{ scale: 1.2, opacity: 0 }}
                                      className="w-14 h-14 sm:w-16 sm:h-16 bg-blue-600/90 hover:bg-blue-500 text-white rounded-full flex items-center justify-center shadow-2xl backdrop-blur-md border border-white/30 cursor-pointer active:scale-95 transition-transform"
                                      title="Clique para reproduzir (Espaço)"
                                    >
                                      <Play size={26} fill="currentColor" className="ml-1 text-white" />
                                    </motion.button>
                                  </div>
                                )}
                              </AnimatePresence>
                            </>
                          ) : (
                            <div className="w-full h-full relative bg-black">
                              {/* Modern Embedded Player (Google Drive / YouTube / Vimeo / SharePoint / OneDrive) */}
                              <iframe
                                key={`${course.id}-${videoSrc}`}
                                ref={iframeRef}
                                src={videoSrc || undefined}
                                className="w-full h-full border-0"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                                allowFullScreen
                                title={course.title || 'Vídeo Aula'}
                                onLoad={() => {
                                  setVideoState('playing');
                                  addLog("Player incorporado carregado e pronto.");
                                }}
                                onError={() => {
                                  setVideoState('error');
                                  addLog("Falha ao carregar player incorporado.");
                                }}
                              ></iframe>
                            </div>
                          )}
                        </div>

                        {/* Modern Studio Action Bar below player */}
                        {hasDirectVideoPlayer ? (
                          <div className="max-w-5xl mx-auto w-full bg-slate-900/95 dark:bg-[#0F172A]/95 backdrop-blur-xl rounded-2xl sm:rounded-3xl p-3 sm:p-5 flex flex-col gap-3.5 text-white border border-slate-800 shadow-2xl">
                            {/* Linha 1: Linha do Tempo interativa e Controles de Progresso */}
                            <div className="flex items-center gap-3 px-3.5 py-2.5 bg-slate-950/90 rounded-2xl border border-slate-800/90 shadow-inner">
                              <button
                                onClick={handlePlayPause}
                                className="w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center bg-gradient-to-tr from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 rounded-xl text-white shrink-0 transition-all active:scale-95 shadow-lg shadow-blue-600/35 ring-1 ring-blue-400/30"
                                title={isPlaying ? "Pausar (Espaço)" : "Reproduzir (Espaço)"}
                              >
                                {isPlaying ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" className="ml-0.5" />}
                              </button>

                              <span className="text-xs sm:text-sm font-mono font-black text-cyan-400 w-14 text-center shrink-0">
                                {formatTime(currentTime)}
                              </span>

                              {/* Scrubber bar */}
                              <div className="flex-1 relative h-3.5 bg-slate-800/90 rounded-full cursor-pointer flex items-center group/timeline">
                                <input
                                  type="range"
                                  min="0"
                                  max={duration || 100}
                                  step="0.1"
                                  value={duration ? Math.min(duration, currentTime) : 0}
                                  onChange={handleSeekChange}
                                  disabled={!duration}
                                  className="absolute inset-0 w-full opacity-0 cursor-pointer z-20 h-full"
                                  title="Clique ou arraste para qualquer ponto do vídeo"
                                />
                                <div
                                  className="absolute top-0 left-0 h-full bg-gradient-to-r from-blue-500 via-indigo-500 to-sky-400 rounded-full shadow-sm"
                                  style={{ width: `${duration ? Math.min(100, (currentTime / duration) * 100) : 0}%` }}
                                />
                                <div
                                  className="absolute top-1/2 -translate-y-1/2 h-4 w-4 rounded-full bg-white shadow-lg shadow-blue-500/50 scale-100 group-hover/timeline:scale-125 transition-transform duration-150 pointer-events-none ring-2 ring-blue-500"
                                  style={{ left: `calc(${duration ? Math.min(100, (currentTime / duration) * 100) : 0}% - 8px)` }}
                                />
                              </div>

                              <span className="text-xs sm:text-sm font-mono font-bold text-slate-400 w-14 text-center shrink-0">
                                {formatTime(duration)}
                              </span>

                              <span className="text-[11px] font-black text-blue-300 bg-blue-950/90 border border-blue-800/80 px-2.5 py-1 rounded-lg shrink-0 hidden sm:inline">
                                {duration ? Math.round((currentTime / duration) * 100) : 0}%
                              </span>
                            </div>

                            {/* Linha 2: Controles de Reprodução & Navegação */}
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => handleSeek(-10)}
                                  className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-black bg-slate-800/90 hover:bg-slate-700 text-blue-300 hover:text-white border border-slate-700/80 active:scale-95 transition-all shadow-sm"
                                  title="Voltar 10 segundos (← ou J)"
                                >
                                  <RotateCcw size={15} className="text-blue-400 shrink-0" />
                                  <span>-10s</span>
                                </button>

                                <button
                                  onClick={() => handleSeek(10)}
                                  className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-black bg-slate-800/90 hover:bg-slate-700 text-blue-300 hover:text-white border border-slate-700/80 active:scale-95 transition-all shadow-sm"
                                  title="Avançar 10 segundos (→ ou L)"
                                >
                                  <span>+10s</span>
                                  <RotateCw size={15} className="text-blue-400 shrink-0" />
                                </button>
                              </div>

                              <div className="flex items-center gap-1 bg-slate-950/90 p-1.5 rounded-2xl border border-slate-800/90 shadow-inner">
                                <div className="hidden xs:flex items-center gap-1 px-2 text-slate-400 text-[10px] font-black uppercase tracking-wider">
                                  <Zap size={13} className="text-blue-400" />
                                  <span>Velocidade</span>
                                </div>
                                <div className="flex items-center gap-1">
                                  {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                                    <button
                                      key={rate}
                                      onClick={() => handleRateChange(rate)}
                                      className={`px-2.5 py-1.5 rounded-xl text-xs transition-all active:scale-95 ${
                                        playbackRate === rate
                                          ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-black shadow-md shadow-blue-600/35 ring-1 ring-blue-400/50'
                                          : 'text-slate-300 hover:text-white hover:bg-slate-800/90 font-bold'
                                      }`}
                                      title={`Definir velocidade de reprodução para ${rate}x`}
                                    >
                                      {rate === 1 ? '1x' : `${rate}x`}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 bg-slate-950/90 px-3 py-2 rounded-2xl border border-slate-800/90 shadow-inner">
                                <button
                                  onClick={handleMuteToggle}
                                  className="text-slate-300 hover:text-white p-1 transition-colors active:scale-90"
                                  title={isMuted ? "Ativar som (M)" : "Silenciar (M)"}
                                >
                                  {isMuted || volume === 0 ? <VolumeX size={17} className="text-red-400" /> : volume < 0.5 ? <Volume1 size={17} /> : <Volume2 size={17} />}
                                </button>
                                <input
                                  type="range"
                                  min="0"
                                  max="1"
                                  step="0.05"
                                  value={isMuted ? 0 : volume}
                                  onChange={handleVolumeChange}
                                  className="w-16 sm:w-24 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
                                  title="Ajustar volume (↑ / ↓)"
                                />
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  onClick={handleFullscreen}
                                  className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-slate-800/90 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-black border border-slate-700 active:scale-95 transition-all shadow-sm"
                                  title={isFullscreen ? "Sair da tela cheia (F)" : "Modo tela cheia (F)"}
                                >
                                  {isFullscreen ? <Minimize2 size={15} className="text-amber-400" /> : <Maximize size={15} className="text-blue-400" />}
                                  <span className="hidden sm:inline">{isFullscreen ? 'Sair' : 'Tela Cheia'}</span>
                                </button>

                                <button
                                  onClick={onPrev}
                                  disabled={!onPrev}
                                  className={`flex items-center justify-center gap-1 px-3.5 py-2.5 rounded-xl text-xs font-black transition-all ${
                                    onPrev
                                      ? 'bg-slate-800/90 text-slate-200 hover:text-white hover:bg-slate-700 border border-slate-700 active:scale-95 shadow-sm'
                                      : 'text-slate-600 bg-slate-900 border border-slate-800/60 cursor-not-allowed opacity-50'
                                  }`}
                                  title="Aula Anterior"
                                >
                                  <ChevronLeft size={15} />
                                  <span className="hidden sm:inline">Anterior</span>
                                </button>

                                <button
                                  onClick={onNext}
                                  disabled={!onNext}
                                  className={`flex items-center justify-center gap-1 px-4 py-2.5 rounded-xl text-xs font-black transition-all ${
                                    onNext
                                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-500 hover:to-indigo-500 shadow-md shadow-blue-600/25 active:scale-95 ring-1 ring-blue-400/30'
                                      : 'text-slate-600 bg-slate-900 border border-slate-800/60 cursor-not-allowed opacity-50'
                                  }`}
                                  title="Próxima Aula"
                                >
                                  <span className="hidden sm:inline">Próxima</span>
                                  <ChevronRight size={15} />
                                </button>

                                {course.videoUrl && (
                                  <a
                                    href={course.videoUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hidden md:flex items-center justify-center gap-1 px-2.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold border border-slate-700 transition-all"
                                    title="Abrir arquivo de mídia original em nova aba"
                                  >
                                    <ExternalLink size={13} />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        ) : (
                          /* Barra Moderna Exclusiva para Player Incorporado */
                          <div className="max-w-5xl mx-auto w-full bg-slate-900/90 dark:bg-[#0F172A]/95 backdrop-blur-xl rounded-2xl px-3.5 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-white border border-white/10 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.75)]">
                            {/* Lado Esquerdo: Informações da Aula e Status */}
                            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-wrap">
                              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-950/80 border border-slate-800/90">
                                <span className={`w-2 h-2 rounded-full ${videoState === 'loading' ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'}`} />
                                <span className="text-[11px] font-black tracking-wide text-slate-200 uppercase">
                                  {videoState === 'loading' ? 'Carregando' : 'Videoaula'}
                                </span>
                              </div>

                              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 font-semibold">
                                <span className="flex items-center gap-1 text-slate-300">
                                  <Clock size={13} className="text-blue-400" />
                                  {course.duration}
                                </span>
                                <span className="text-slate-700">•</span>
                                <span className="text-slate-300">{course.difficulty}</span>
                              </div>

                              <button
                                onClick={() => onToggleComplete?.(course.id)}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all active:scale-95 border ${
                                  isCompleted
                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25'
                                    : 'bg-slate-800/90 hover:bg-emerald-600 text-slate-200 hover:text-white border-slate-700 hover:border-emerald-500'
                                }`}
                                title={isCompleted ? 'Aula concluída' : 'Marcar aula como concluída'}
                              >
                                <CheckCircle2 size={14} className={isCompleted ? 'text-emerald-400' : 'text-slate-400'} />
                                <span>{isCompleted ? 'Concluída' : 'Concluir Aula'}</span>
                              </button>
                            </div>

                            {/* Lado Direito: Ações Rápidas & Navegação */}
                            <div className="flex items-center gap-2 ml-auto flex-wrap">
                              {pdfSrc && (
                                <button
                                  onClick={() => setCurrentTab('pdf')}
                                  className="flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 rounded-xl text-xs font-bold border border-emerald-500/30 active:scale-95 transition-all"
                                  title="Abrir material em PDF desta aula"
                                >
                                  <FileText size={14} />
                                  <span className="hidden md:inline">PDF</span>
                                </button>
                              )}

                              <button
                                onClick={handleFullscreen}
                                className="flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-800/90 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-black border border-slate-700/80 active:scale-95 transition-all"
                                title={isFullscreen ? "Sair da tela cheia (F)" : "Modo tela cheia (F)"}
                              >
                                {isFullscreen ? <Minimize2 size={15} className="text-amber-400" /> : <Maximize size={15} className="text-blue-400" />}
                                <span className="hidden sm:inline">{isFullscreen ? 'Sair' : 'Tela Cheia'}</span>
                              </button>

                              <button
                                onClick={onPrev}
                                disabled={!onPrev}
                                className={`flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl text-xs font-black transition-all ${
                                  onPrev
                                    ? 'bg-slate-800/90 text-slate-200 hover:text-white hover:bg-slate-700 border border-slate-700/80 active:scale-95'
                                    : 'text-slate-600 bg-slate-900 border border-slate-800/60 cursor-not-allowed opacity-50'
                                }`}
                                title="Aula Anterior"
                              >
                                <ChevronLeft size={15} />
                                <span className="hidden sm:inline">Anterior</span>
                              </button>

                              <button
                                onClick={onNext}
                                disabled={!onNext}
                                className={`flex items-center justify-center gap-1 px-4 py-2 rounded-xl text-xs font-black transition-all ${
                                  onNext
                                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-500 hover:to-indigo-500 shadow-lg shadow-blue-600/30 active:scale-95 ring-1 ring-blue-400/40'
                                    : 'text-slate-600 bg-slate-900 border border-slate-800/60 cursor-not-allowed opacity-50'
                                }`}
                                title="Próxima Aula"
                              >
                                <span className="hidden sm:inline">Próxima</span>
                                <ChevronRight size={15} />
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Modal Popover de Atalhos de Teclado */}
                        <AnimatePresence>
                          {showShortcutsModal && (
                            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowShortcutsModal(false)}>
                              <motion.div
                                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                                onClick={(e) => e.stopPropagation()}
                                className="bg-slate-900 border border-slate-700 rounded-2xl p-5 max-w-md w-full shadow-2xl text-left space-y-4"
                              >
                                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                                  <div className="flex items-center gap-2">
                                    <Keyboard size={18} className="text-blue-400" />
                                    <h4 className="text-sm font-black text-white">Atalhos de Teclado do Player</h4>
                                  </div>
                                  <button onClick={() => setShowShortcutsModal(false)} className="text-slate-400 hover:text-white p-1">
                                    <X size={16} />
                                  </button>
                                </div>

                                <div className="space-y-2.5 text-xs">
                                  <div className="flex items-center justify-between py-1 border-b border-slate-800/60">
                                    <span className="text-slate-300 font-medium">Reproduzir / Pausar</span>
                                    <div className="flex gap-1">
                                      <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-blue-400 font-mono font-bold">Espaço</kbd>
                                      <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-blue-400 font-mono font-bold">K</kbd>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between py-1 border-b border-slate-800/60">
                                    <span className="text-slate-300 font-medium">Voltar 10 segundos</span>
                                    <div className="flex gap-1">
                                      <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-blue-400 font-mono font-bold">←</kbd>
                                      <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-blue-400 font-mono font-bold">J</kbd>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between py-1 border-b border-slate-800/60">
                                    <span className="text-slate-300 font-medium">Avançar 10 segundos</span>
                                    <div className="flex gap-1">
                                      <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-blue-400 font-mono font-bold">→</kbd>
                                      <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-blue-400 font-mono font-bold">L</kbd>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between py-1 border-b border-slate-800/60">
                                    <span className="text-slate-300 font-medium">Aumentar / Diminuir volume</span>
                                    <div className="flex gap-1">
                                      <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-blue-400 font-mono font-bold">↑</kbd>
                                      <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-blue-400 font-mono font-bold">↓</kbd>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between py-1 border-b border-slate-800/60">
                                    <span className="text-slate-300 font-medium">Ativar / Desativar Mudo</span>
                                    <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-blue-400 font-mono font-bold">M</kbd>
                                  </div>

                                  <div className="flex items-center justify-between py-1">
                                    <span className="text-slate-300 font-medium">Alternar Tela Cheia</span>
                                    <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-blue-400 font-mono font-bold">F</kbd>
                                  </div>
                                </div>

                                <button
                                  onClick={() => setShowShortcutsModal(false)}
                                  className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl transition-all"
                                >
                                  Entendi
                                </button>
                              </motion.div>
                            </div>
                          )}
                        </AnimatePresence>
                      </div>

                    </div>
                  )}

                  {/* Material de Apoio (PDF) - Visível apenas quando tab === 'pdf' */}
                  {pdfSrc && currentTab === 'pdf' && (
                    <div className="p-2 sm:p-6 lg:p-8 bg-slate-100 dark:bg-slate-900/60">
                      <div className="max-w-6xl mx-auto space-y-3 sm:space-y-4">
                        {/* Mobile Helper Card */}
                        <div className="sm:hidden bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 p-3 rounded-xl text-left">
                          <p className="text-xs font-black text-blue-900 dark:text-blue-200 mb-1 flex items-center gap-1.5">
                            <FileText size={15} className="text-blue-600 dark:text-blue-400" />
                            Visualização no Celular
                          </p>
                          <p className="text-[11px] text-blue-700 dark:text-blue-300 mb-2.5">
                            Para dar zoom e folhear confortavelmente o PDF Passo a Passo na tela do seu aparelho:
                          </p>
                          <a 
                            href={pdfSrc} 
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 text-white text-xs font-extrabold shadow-md active:scale-95"
                          >
                            <Download size={15} />
                            Abrir PDF em Tela Cheia / Baixar
                          </a>
                        </div>

                        <div className="hidden sm:flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 sm:p-4 bg-white dark:bg-[#131B2E] rounded-xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm text-left">
                          <div className="flex items-center gap-3">
                            <div className="p-2.5 sm:p-3 rounded-xl sm:rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 shadow-sm shrink-0">
                              <FileText size={24} />
                            </div>
                            <div>
                              <h4 className="text-sm sm:text-xl font-black text-slate-900 dark:text-white">Material de Apoio Oficial (PDF)</h4>
                              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">Documentação e guias operacionais completos para estudo.</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <a 
                              href={pdfSrc} 
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 sm:px-5 sm:py-3 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-extrabold hover:bg-emerald-700 transition-all shadow-md active:scale-95"
                            >
                              <Download size={14} />
                              Baixar / Abrir PDF em Nova Aba
                            </a>
                          </div>
                        </div>

                        {/* PDF Viewer - Proportional Viewport */}
                        <div className="bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden w-full">
                          <iframe 
                            src={pdfEmbedSrc || undefined} 
                            className="w-full min-h-[380px] sm:min-h-[750px] h-[58vh] sm:h-[78vh] border-0"
                            title="Material PDF Passo a Passo"
                          ></iframe>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Informações detalhadas da aula & Trilha de Aulas (Side Playlist LMS) */}
                  <div className="p-4 sm:p-6 md:p-8 bg-slate-50 dark:bg-[#0B0F19] grid grid-cols-1 lg:grid-cols-12 gap-6 text-left border-t border-slate-200/80 dark:border-slate-800">
                    {/* Coluna Principal: Detalhes e Downloads */}
                    <div className="lg:col-span-7 space-y-6">
                      <div className="bg-white dark:bg-[#131B2E] border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 rounded-2xl shadow-sm space-y-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2.5 py-1 text-xs font-black rounded-lg uppercase tracking-wider ${
                            course.system === '7Edu' 
                              ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300 border border-indigo-200/50 dark:border-indigo-800/50' 
                              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200/50 dark:border-emerald-800/50'
                          }`}>
                            {course.system}
                          </span>
                          <span className={`px-2.5 py-1 text-xs font-bold rounded-lg ${
                            course.difficulty === 'Iniciante' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400' :
                            course.difficulty === 'Intermediário' ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400' :
                            'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400'
                          }`}>
                            {course.difficulty}
                          </span>
                          {course.duration && (
                            <span className="px-2.5 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 rounded-lg flex items-center gap-1">
                              <Clock size={12} />
                              {course.duration}
                            </span>
                          )}
                        </div>

                        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-snug">
                          {course.title}
                        </h1>

                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-normal">
                          {course.description || "Esta aula aborda as diretrizes essenciais, instruções e melhores práticas recomendadas para o domínio operacional dos processos administrativos."}
                        </p>
                      </div>

                      {/* Card de Ações Rápidas & Download de Arquivos */}
                      <div className="bg-white dark:bg-[#131B2E] border border-slate-200/80 dark:border-slate-800 p-5 rounded-2xl shadow-sm space-y-3">
                        <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                          <Download size={15} className="text-blue-500" />
                          Materiais e Downloads da Aula
                        </h4>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          {course.videoUrl ? (
                            <button 
                              onClick={() => downloadFile(course.videoUrl!, `${course.title}.mp4`)}
                              className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs py-3 px-4 rounded-xl shadow-md shadow-blue-500/15 transition-all active:scale-[0.98]"
                              title="Baixar Vídeo Aula para assistir offline"
                            >
                              <Video size={15} />
                              Baixar Vídeo (.mp4)
                            </button>
                          ) : (
                            <div className="flex items-center justify-center gap-1.5 text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-900/50 text-xs font-medium py-3 px-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 cursor-not-allowed">
                              <Video size={14} />
                              Vídeo indisponível para download
                            </div>
                          )}

                          {pdfSrc ? (
                            <button 
                              onClick={() => downloadFile(pdfSrc, `${course.title}.pdf`)}
                              className="flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs py-3 px-4 rounded-xl shadow-md shadow-emerald-500/15 transition-all active:scale-[0.98]"
                              title="Baixar PDF Passo a Passo oficial"
                            >
                              <FileText size={15} />
                              Baixar Passo a Passo (PDF)
                            </button>
                          ) : (
                            <div className="flex items-center justify-center gap-1.5 text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-900/50 text-xs font-medium py-3 px-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 cursor-not-allowed">
                              <FileText size={14} />
                              Sem PDF Passo a Passo
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Coluna Lateral: Trilha de Aulas do Sistema (Playlist LMS) */}
                    <div className="lg:col-span-5 bg-white dark:bg-[#131B2E] border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm p-4 sm:p-5 flex flex-col h-full max-h-[500px]">
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />
                          <h4 className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider">
                            Trilha de Aulas • {course.system}
                          </h4>
                        </div>
                        <span className="text-[10px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                          {courses.filter(c => c.system === course.system).length} aulas
                        </span>
                      </div>

                      <div className="overflow-y-auto space-y-2 mt-3 pr-1 flex-1">
                        {(() => {
                          const sameSystemCourses = courses
                            .filter(c => c.system === course.system)
                            .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
                          
                          const listToShow = sameSystemCourses.length > 0 
                            ? sameSystemCourses 
                            : courses.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));

                          return listToShow.map((item, idx) => {
                            const isCurrent = item.id === course.id;

                            return (
                              <button
                                key={item.id}
                                onClick={() => onSelectCourse?.(item)}
                                className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-all ${
                                  isCurrent
                                    ? 'bg-blue-50 dark:bg-blue-950/70 border-2 border-blue-500 shadow-sm'
                                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 border border-transparent'
                                }`}
                              >
                                <div className="relative shrink-0">
                                  <img 
                                    src={item.thumbnail} 
                                    alt="" 
                                    className="w-14 h-10 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                                    referrerPolicy="no-referrer"
                                  />
                                  {isCurrent && (
                                    <div className="absolute inset-0 bg-blue-600/40 rounded-lg flex items-center justify-center">
                                      <Play size={14} fill="white" className="text-white" />
                                    </div>
                                  )}
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 mb-0.5">
                                    <span className="text-[9px] font-bold text-slate-400">
                                      #{idx + 1}
                                    </span>
                                    {isCurrent && (
                                      <span className="text-[9px] font-extrabold text-blue-600 dark:text-blue-400 uppercase tracking-widest bg-blue-100 dark:bg-blue-900/60 px-1.5 py-0.2 rounded">
                                        Assistindo
                                      </span>
                                    )}
                                  </div>
                                  <p className={`text-xs font-bold truncate leading-snug ${
                                    isCurrent ? 'text-blue-700 dark:text-blue-300' : 'text-slate-800 dark:text-slate-200'
                                  }`}>
                                    {item.title}
                                  </p>
                                  <span className="text-[10px] text-slate-400 font-mono">
                                    {item.duration || 'Vídeo aula'}
                                  </span>
                                </div>
                              </button>
                            );
                          });
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Barra Fixa Inferior para Mobile - Acesso Imediato sem rolagem */}
            <div className="sm:hidden shrink-0 bg-slate-950 border-t border-slate-800 px-3 py-2 flex items-center justify-between gap-2 shadow-2xl z-30">
              <button
                onClick={onPrev}
                disabled={!onPrev}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition-all ${
                  onPrev 
                    ? 'bg-slate-800 text-slate-200 active:scale-95 border border-slate-700' 
                    : 'text-slate-600 bg-slate-900/60 border border-slate-800/40 cursor-not-allowed opacity-40'
                }`}
                title="Aula anterior"
              >
                <ChevronLeft size={16} />
                <span>Anterior</span>
              </button>

              <button
                onClick={() => course && onToggleComplete?.(course.id)}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-extrabold transition-all shadow-md active:scale-95 ${
                  isCompleted
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                    : 'bg-emerald-600 text-white shadow-emerald-600/30'
                }`}
                title={isCompleted ? "Aula concluída! Toque para alterar" : "Marcar aula como concluída"}
              >
                <CheckCircle2 size={16} className={isCompleted ? "text-emerald-400" : "text-white"} />
                <span>{isCompleted ? 'Concluída ✓' : 'Concluir'}</span>
              </button>

              <button
                onClick={onNext}
                disabled={!onNext}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition-all ${
                  onNext 
                    ? 'bg-blue-600 text-white active:scale-95 shadow-md shadow-blue-600/20' 
                    : 'text-slate-600 bg-slate-900/60 border border-slate-800/40 cursor-not-allowed opacity-40'
                }`}
                title="Próxima aula"
              >
                <span>Próxima</span>
                <ChevronRight size={16} />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
