import { useEffect } from 'react';
import AppNavigator from './src/navigation/AppNavigator';
import { syncTrackedShowsEpisodes } from './src/lib/services/syncService';

export default function App() {
  useEffect(() => {
    // Sync episodes for tracked shows on app startup
    syncTrackedShowsEpisodes({ force: false });
  }, []);

  return <AppNavigator />;
}
