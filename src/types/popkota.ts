export type SchoolLevel = 'SD' | 'SMP' | 'SMA/SMK';
export type SportCategory = 'Individu' | 'Beregu' | 'Beladiri' | 'Akuatik';
export type MatchStage = 'Penyisihan' | 'Perempat Final' | 'Semifinal' | 'Final';
export type MatchStatus = 'scheduled' | 'live' | 'finished';
export type WinnerSide = 'A' | 'B' | 'draw' | 'none';
export type MedalType = 'gold' | 'silver' | 'bronze' | 'none';
export type NotificationMedalType = 'gold' | 'silver' | 'bronze' | 'match_win';

export interface Sport {
  id: string;
  name: string;
  category: SportCategory;
  venue: string;
  unit: string;
  higherIsBetter: boolean;
  totalEvents: number;
  completedEvents: number;
  visibility: 'public';
  updatedAt?: unknown;
}

export interface Contingent {
  id: string;
  name: string;
  level: SchoolLevel;
  district: string;
  gold: number;
  silver: number;
  bronze: number;
  totalPoints: number;
  athletesCount: number;
  visibility: 'public';
  updatedAt?: unknown;
}

export interface Athlete {
  id: string;
  name: string;
  contingentId: string;
  contingentName: string;
  schoolLevel: SchoolLevel;
  sportId: string;
  sportName: string;
  eventNumber: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  bestScore: number;
  latestScore: number;
  scoreUnit: string;
  goldMedals: number;
  silverMedals: number;
  bronzeMedals: number;
  performanceLabels: string[];
  performanceScores: number[];
  visibility: 'public';
  updatedAt?: unknown;
}

export interface MatchItem {
  id: string;
  sportId: string;
  sportName: string;
  eventNumber: string;
  stage: MatchStage;
  status: MatchStatus;
  participantAId: string;
  participantAName: string;
  contingentAId: string;
  contingentAName: string;
  scoreA: number;
  participantBId: string;
  participantBName: string;
  contingentBId: string;
  contingentBName: string;
  scoreB: number;
  winnerSide: WinnerSide;
  winnerName: string;
  winnerContingentId: string;
  winnerContingentName: string;
  medalAwarded: MedalType;
  venue: string;
  matchDate?: string;
  startTime?: string;
  scheduledTime: string;
  visibility: 'public';
  updatedAt?: unknown;
}

export interface WinnerNotification {
  id: string;
  matchId: string;
  sportId: string;
  sportName: string;
  eventNumber: string;
  stage: MatchStage;
  winnerName: string;
  winnerContingentName: string;
  runnerUpName: string;
  scoreSummary: string;
  medalType: NotificationMedalType;
  message: string;
  visibility: 'public';
  createdAt?: unknown;
}

export type AccentTheme = 'blue' | 'emerald' | 'crimson' | 'amber';
export type ResetMode = 'seed' | 'empty' | 'appearance' | 'all';

export interface SiteConfig {
  brandTitle: string;
  logoUrl: string;
  heroImageUrl: string;
  trophyImageUrl: string;
  sprintImageUrl: string;
  badmintonImageUrl: string;
  eventBadgeText: string;
  heroTitle: string;
  heroSubtitle: string;
  stadiumCaption: string;
  stadiumSubcaption: string;
  accentTheme: AccentTheme;
  defaultDarkMode: boolean;
  announcementTitle: string;
  announcementBody: string;
  organizerName: string;
  eventDates: string;
  contactInfo: string;
  showHeroVisuals: boolean;
  showStandings: boolean;
  showMatches: boolean;
  showAthletes: boolean;
  showCharts: boolean;
  showNotifications: boolean;
  updatedAt?: string;
}

