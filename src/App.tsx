import { lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { Layout } from '@/ui/components/Layout';
import { HomePage } from '@/ui/pages/HomePage';
import { useSettings } from '@/state/settingsStore';

// secondary pages as dynamic imports: kept out of the initial chunk
const PlayPage = lazy(() => import('@/ui/pages/PlayPage').then((m) => ({ default: m.PlayPage })));
const DevPage = lazy(() => import('@/ui/pages/DevPage').then((m) => ({ default: m.DevPage })));
const DailyPage = lazy(() => import('@/ui/pages/DailyPage').then((m) => ({ default: m.DailyPage })));
const ChallengerPage = lazy(() =>
  import('@/ui/pages/ChallengerPage').then((m) => ({ default: m.ChallengerPage })),
);
const LeaderboardPage = lazy(() =>
  import('@/ui/pages/LeaderboardPage').then((m) => ({ default: m.LeaderboardPage })),
);
const AchievementsPage = lazy(() =>
  import('@/ui/pages/AchievementsPage').then((m) => ({ default: m.AchievementsPage })),
);
const StatsPage = lazy(() => import('@/ui/pages/StatsPage').then((m) => ({ default: m.StatsPage })));
const SettingsPage = lazy(() =>
  import('@/ui/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

export default function App() {
  const load = useSettings((s) => s.load);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/play" element={<PlayPage />} />
          <Route path="/dev" element={<DevPage />} />
          <Route path="/daily" element={<DailyPage />} />
          <Route path="/challenger" element={<ChallengerPage />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/achievements" element={<AchievementsPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
