export type AppRoute =
  | { name: 'dashboard' }
  | { name: 'myShows' }
  | { name: 'toSee' }
  | { name: 'search' }
  | { name: 'show'; showId: number }
  | {
      name: 'episode';
      showId: number;
      seasonNumber: number;
      episodeNumber: number;
    };
