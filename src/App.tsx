// Cadre Vibe Design : un onglet de classement par famille (Domotique, Homelab), puis l'historique.
import { History, House, Server } from 'lucide-react';
import { Navigate, Route, Routes } from 'react-router';
import { AppShell, RefreshButton, SidebarSection, SourceRow, StatusRow, type NavItem } from 'vibe-design';
import { HistoryPage } from './pages/HistoryPage';
import { RankPage } from './pages/RankPage';
import { boardSlug, useStore } from './store';

const ICONS = [House, Server];

export function App() {
  const { state, products, productsAt, productsError, reloadProducts } = useStore();
  const count = (i: number) => state.boards[i]?.rows.reduce((s, r) => s + r.items.length, 0) ?? 0;
  const placed = state.boards.reduce((s, _, i) => s + count(i), 0);
  const left = products.length - placed - state.excluded.length;

  const nav: NavItem[] = [
    ...state.boards.map((b, i) => ({ to: `/${boardSlug(b.name)}`, label: `${b.name} · ${count(i)}`, short: b.name, icon: ICONS[i] ?? Server, group: 'Classement' })),
    { to: '/historique', label: 'Historique', icon: History, group: 'Archives' },
  ];

  return (
    <AppShell
      brand={{ name: 'Tier lists', tagline: 'produits AyLabs', icon: '/logo.svg' }}
      nav={nav}
      actions={<RefreshButton run={reloadProducts} title="Relire les fiches du site" size={18} />}
      sidebar={
        <SidebarSection title="Fiches" action={<RefreshButton run={reloadProducts} title="Relire les fiches du site" />}>
          <SourceRow label={`aylabs · ${products.length} fiches`} at={productsAt} error={productsError} stale={24 * 3600_000} />
          <StatusRow label="Classés" value={placed} tone={placed ? 'good' : 'off'} />
          <StatusRow label="À classer" value={Math.max(left, 0)} tone={left > 0 ? 'info' : 'off'} />
          <StatusRow label="Écartés" value={state.excluded.length} tone="off" />
        </SidebarSection>
      }
    >
      <Routes>
        <Route path="/historique" element={<HistoryPage />} />
        <Route path="/:board" element={<RankPage />} />
        <Route path="*" element={<Navigate to={`/${boardSlug(state.boards[0]?.name ?? 'domotique')}`} replace />} />
      </Routes>
    </AppShell>
  );
}
