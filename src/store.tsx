// État de l'app : fiches du site, classement en cours (state.json) et glisser-déposer.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Board, ExportItem, HistoryEntry, Product, Row, TierExport, TierState } from './types';

export const UPLOAD_URL = 'https://github.com/AymericLeFeyer/aylabs-tierlists/upload/main/history';
export const BOARD_NAME = 'Domotique';

const DEFAULT_ROWS = [
  { label: 'S', color: '#ff7f7f' },
  { label: 'A', color: '#ffbf7f' },
  { label: 'B', color: '#ffdf7f' },
  { label: 'C', color: '#bfff7f' },
  { label: 'D', color: '#7fbfff' },
];
const uid = () => Math.random().toString(36).slice(2, 9);
const freshRows = (): Row[] => DEFAULT_ROWS.map((r) => ({ ...r, id: uid(), items: [] }));
const freshBoard = (): Board => ({ id: uid(), name: BOARD_NAME, rows: freshRows() });

const initialState = (): TierState => ({
  title: `Tier list ${new Date().getFullYear()}`,
  showNames: true,
  showYears: true,
  showHistory: false,
  closedYears: [],
  boards: [freshBoard()],
  excluded: [],
});

type SavedBoard = Board & { hidden?: string[] };
type Saved = Partial<Omit<TierState, 'boards'>> & { rows?: Row[]; boards?: SavedBoard[] };

/**
 * Anciennes formes → une seule tier list Domotique :
 * - une liste de lignes sans onglets (v1) ;
 * - deux onglets Domotique / Homelab avec leurs masqués : on garde Domotique, les masqués deviennent des écartés,
 *   les produits classés dans Homelab retournent dans la réserve.
 */
function migrate(saved: Saved): Partial<TierState> {
  const { rows, boards, ...rest } = saved;
  const first: SavedBoard | undefined = boards?.find((b) => b.name === BOARD_NAME) ?? boards?.[0];
  const board: Board = first ? { id: first.id, name: BOARD_NAME, rows: first.rows } : rows ? { id: uid(), name: BOARD_NAME, rows } : freshBoard();
  const excluded = [...new Set([...(rest.excluded ?? []), ...(first?.hidden ?? [])])];
  return { ...rest, excluded, boards: [board] };
}

/** Texte noir ou blanc selon la luminosité du fond. */
export function ink(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111' : '#fff';
}

const json = async <T,>(url: string): Promise<T> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} : ${res.status}`);
  return res.json() as Promise<T>;
};

/** Où lâcher un produit. */
export type Target = { kind: 'row'; rowId: string; index: number } | { kind: 'pool' } | { kind: 'excluded' };

interface Store {
  products: Product[];
  bySlug: Map<string, Product>;
  productsAt: number | undefined;
  productsError: string | null;
  state: TierState;
  ready: boolean;
  update: (fn: (s: TierState) => void) => void;
  move: (slug: string, target: Target) => void;
  snapshot: () => TierExport;
  reloadProducts: () => Promise<unknown>;
  drag: { slug: string | null; zone: string | null; index: number };
  setDrag: (d: Partial<Store['drag']>) => void;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore hors de StoreProvider');
  return s;
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const productsQ = useQuery({ queryKey: ['products'], queryFn: () => json<Product[]>('/api/products') });
  const [state, setState] = useState<TierState>(initialState);
  const [ready, setReady] = useState(false);
  const [drag, setDragState] = useState<Store['drag']>({ slug: null, zone: null, index: 0 });

  useEffect(() => {
    json<Saved | null>('/api/state').then((saved) => {
      if (saved) setState((s) => ({ ...s, ...migrate(saved) }));
      setReady(true);
    });
  }, []);

  // enregistrement différé de chaque modification
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!ready) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      fetch('/api/state', { method: 'PUT', body: JSON.stringify(state, null, 2) });
    }, 250);
  }, [state, ready]);

  const update = useCallback((fn: (s: TierState) => void) => {
    setState((s) => {
      const next = structuredClone(s);
      fn(next);
      return next;
    });
  }, []);

  const move = useCallback((slug: string, target: Target) => update((s) => {
    // un produit n'est qu'à un endroit : une ligne, la réserve ou les écartés
    for (const r of s.boards[0].rows) r.items = r.items.filter((x) => x !== slug);
    s.excluded = s.excluded.filter((x) => x !== slug);
    if (target.kind === 'excluded') s.excluded.push(slug);
    if (target.kind === 'row') s.boards[0].rows.find((r) => r.id === target.rowId)?.items.splice(target.index, 0, slug);
  }), [update]);

  const products = useMemo(() => productsQ.data ?? [], [productsQ.data]);
  const bySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);

  const snapshot = useCallback((): TierExport => {
    const toItem = (slug: string): ExportItem | null => {
      const p = bySlug.get(slug);
      return p ? { slug, title: p.title, image: p.image || null, url: p.url, year: p.year, category: p.category } : null;
    };
    const now = new Date();
    return {
      version: 1,
      title: state.title,
      period: `${String(now.getMonth() + 1).padStart(2, '0')}-${now.getFullYear()}`,
      exportedAt: now.toISOString(),
      boards: state.boards.map((b) => ({
        name: b.name,
        rows: b.rows.map((r) => ({ label: r.label, color: r.color, items: r.items.map(toItem).filter((x): x is ExportItem => !!x) })),
      })),
      excluded: state.excluded.map(toItem).filter((x): x is ExportItem => !!x),
    };
  }, [state, bySlug]);

  const setDrag = useCallback((d: Partial<Store['drag']>) => setDragState((cur) => ({ ...cur, ...d })), []);

  const value: Store = {
    products,
    bySlug,
    productsAt: productsQ.dataUpdatedAt || undefined,
    productsError: productsQ.error ? (productsQ.error as Error).message : null,
    state,
    ready: ready && productsQ.isSuccess,
    update,
    move,
    snapshot,
    // ?fresh=1 : le serveur relit GitHub sans attendre la fin de son cache
    reloadProducts: async () => qc.setQueryData(['products'], await json<Product[]>('/api/products?fresh=1')),
    drag,
    setDrag,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Classements de history/, avec un `git pull` à la demande. */
export function useHistory() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['history'], queryFn: () => json<{ pullError: string | null; items: HistoryEntry[] }>('/api/history') });
  const pull = async () => {
    const res = await json<{ pullError: string | null; items: HistoryEntry[] }>('/api/history?pull=1');
    qc.setQueryData(['history'], res);
    if (res.pullError) throw new Error(`git pull : ${res.pullError}`);
  };
  return { items: q.data?.items ?? [], loading: q.isLoading, at: q.dataUpdatedAt || undefined, error: q.error ? (q.error as Error).message : null, pull };
}

export interface PreviousRank { label: string; color: string; period: string }

/**
 * Classement de chaque produit dans la dernière tier list des années précédentes (exports de l'année en cours ignorés :
 * ils montreraient le classement qu'on est en train de faire).
 */
export function usePreviousRanks(): Map<string, PreviousRank> {
  const { items } = useHistory();
  return useMemo(() => {
    const year = new Date().getFullYear();
    const out = new Map<string, PreviousRank>();
    // items est trié du plus récent au plus ancien : le premier classement trouvé est le dernier en date
    for (const h of items) {
      if (Number(h.period?.split('-')[1]) >= year) continue;
      for (const b of h.boards) for (const r of b.rows) for (const it of r.items) {
        if (it.slug && !out.has(it.slug)) out.set(it.slug, { label: r.label, color: r.color, period: h.period });
      }
    }
    return out;
  }, [items]);
}
