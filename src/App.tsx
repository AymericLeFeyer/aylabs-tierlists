// Cadre Vibe Design : la tier list (Domotique) et l'historique des années précédentes.
import { History, ListOrdered } from 'lucide-react';
import { Navigate, Route, Routes } from 'react-router';
import { AppShell, RefreshButton, SidebarSection, SourceRow, StatusRow, type NavItem } from 'vibe-design';
import { HistoryPage } from './pages/HistoryPage';
import { RankPage } from './pages/RankPage';
import { useStore } from './store';

export function App() {
  const { state, products, productsAt, productsError, reloadProducts } = useStore();
  const placed = state.boards.reduce((s, b) => s + b.rows.reduce((t, r) => t + r.items.length, 0), 0);
  const left = products.length - placed - state.excluded.length;

  const nav: NavItem[] = [
    { to: '/', label: `Tier list · ${placed}`, short: 'Tier list', icon: ListOrdered, end: true },
    { to: '/historique', label: 'Historique', icon: History },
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
        <Route path="/" element={<RankPage />} />
        <Route path="/historique" element={<HistoryPage />} />
        {/* anciennes adresses des onglets */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
