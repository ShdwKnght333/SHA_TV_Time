export type ShowStatus = 'returning' | 'ended' | 'in_production' | 'unknown';

export interface TrackedShow {
  id: string;
  title: string;
  nextEpisode: string;
  progressLabel: string;
  posterColor: string;
  totalUnwatched: number;
  status: ShowStatus;
}

export interface TrendingShow {
  id: string;
  title: string;
  rank: number;
  network: string;
}
