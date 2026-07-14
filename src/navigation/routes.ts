export type AppRoute =
  | { name: 'dashboard' }
  | { name: 'myShows' }
  | { name: 'toSee' }
  | { name: 'archived' }
  | { name: 'search' }
  | { name: 'show'; showId: number; fromArchived?: boolean; fromToSee?: boolean }
  | {
      name: 'episode';
      showId: number;
      seasonNumber: number;
      episodeNumber: number;
    };
