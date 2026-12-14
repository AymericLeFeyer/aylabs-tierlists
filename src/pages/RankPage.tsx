// La tier list : lignes S → D fixes, réserve par année, écartés.
import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, Download, History, RotateCcw, Undo2, X } from 'lucide-react';
import { toast } from 'sonner';
import { cx, Empty, PageHeader, Panel } from 'vibe-design';
import { DropZone, Tile } from '../components/Tile';
import { RankRows } from '../components/TierRows';
import { UPLOAD_URL, usePreviousRanks, useStore } from '../store';
import type { Product, TierState } from '../types';

/** Pastilles de l'en-tête : interrupteurs et export, tous à la même hauteur. */
const pill = 'chip h-7 cursor-pointer gap-1.5 px-3 transition';

export function RankPage() {
  const store = useStore();
  const { state, update, products, move, snapshot } = store;
  const previous = usePreviousRanks();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');

  const board = state.boards[0];
  const taken = useMemo(() => new Set([...state.boards.flatMap((b) => b.rows.flatMap((r) => r.items)), ...state.excluded]), [state]);
  const categories = useMemo(() => [...new Set(products.map((p) => p.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')), [products]);
  const years = useMemo(() => [...new Set(products.map((p) => (p.year ?? 'Sans date').toString()))], [products]);

  if (!store.ready || !board) return <Empty>Chargement des fiches…</Empty>;

  const q = query.trim().toLowerCase();
  const free = (p: Product) => !taken.has(p.slug);
  const visible = (p: Product) => free(p) && (!category || p.category === category) && (!q || `${p.title} ${p.category}`.toLowerCase().includes(q));
  const shown = products.filter(visible);
  const filtering = !!(q || category);
  const excludeAction = (slug: string) => ({ icon: <X size={12} />, title: 'Écarter ce produit (je n\'en parle pas)', run: () => move(slug, { kind: 'excluded' }) });

  const exportJson = () => {
    const data = snapshot();
    const file = `${data.period}.json`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }));
    a.download = file;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast.success(`${file} téléchargé`, {
      description: 'Dépose-le dans le dossier history/ du dépôt aylabs-tierlists. Il apparaîtra dans l\'Historique après « git pull ».',
      action: { label: 'Ouvrir GitHub', onClick: () => window.open(UPLOAD_URL, '_blank', 'noopener') },
      duration: 20_000,
    });
  };

  const toggle = (key: keyof Pick<TierState, 'showNames' | 'showYears' | 'showHistory'>, label: ReactNode, title: string) => (
    <button type="button" onClick={() => update((s) => { s[key] = !s[key]; })} aria-pressed={state[key]} title={title}
      className={cx(pill, state[key] ? 'border-hud/50 bg-hud/10 text-hud' : 'border-line text-muted hover:text-text')}>{label}</button>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Tier list · Domotique"
        title={
          <h1
            key={state.title}
            contentEditable
            suppressContentEditableWarning
            spellCheck={false}
            title="Cliquer pour renommer"
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
            onBlur={(e) => { const v = e.currentTarget.textContent?.trim() || 'Tier list'; update((s) => { s.title = v; }); }}
            className="rounded px-1 -mx-1 text-2xl font-semibold text-text outline-none hover:bg-panel-2 focus:bg-panel-2 md:text-3xl"
          >{state.title}</h1>
        }
        right={
          <>
            {toggle('showNames', 'Noms', 'Afficher le nom sous chaque produit')}
            {toggle('showYears', 'Années', 'Afficher l\'année de test sur chaque produit')}
            {toggle('showHistory', <><History size={12} />Historique</>, 'Révéler le classement de la dernière tier list sur les produits déjà classés')}
            <button type="button" onClick={exportJson} title="Télécharge le classement en JSON pour l'historique"
              className={cx(pill, 'border-hud/50 bg-hud/15 text-hud hover:bg-hud/25')}>
              <Download size={12} />Exporter le JSON
            </button>
          </>
        }
      />

      <div>
        <RankRows board={board} />
        <div className="mt-2.5 flex justify-end">
          <button type="button" className="btn" onClick={() => {
            if (confirm('Renvoyer en bas tous les produits classés ?')) update((s) => { s.boards[0].rows.forEach((r) => { r.items = []; }); });
          }}><RotateCcw size={14} />Vider la tier list</button>
        </div>
      </div>

      <Panel
        title="Produits testés"
        right={
          <>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="!py-1 text-[13px]">
              <option value="">Toutes les catégories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filtrer…" className="w-44 !py-1 text-[13px]" />
            {filtering && shown.length > 0 && (
              <button type="button" className="btn !py-1 text-[12px]" title="Écarte tous les produits affichés par le filtre"
                onClick={() => {
                  if (!confirm(`Écarter les ${shown.length} produits affichés ?`)) return;
                  update((s) => { s.excluded.push(...shown.map((p) => p.slug).filter((x) => !s.excluded.includes(x))); });
                }}><X size={13} />Écarter les {shown.length}</button>
            )}
          </>
        }
      >
        <p className="mb-3 text-[13px] text-muted">
          Glisse un produit dans une ligne ; clic pour ouvrir sa fiche sur aylabs.fr, ✕ pour l'écarter. <History size={12} className="inline text-hud" /> : déjà classé
          dans une tier list précédente (« Historique » en haut révèle le classement). Pour écarter d'un coup, filtre (ex. la catégorie Homelab) puis « Écarter les N ».
        </p>
        <div className="divide-y divide-line-soft">
          {years.map((y) => {
            const all = products.filter((p) => (p.year ?? 'Sans date').toString() === y);
            const list = all.filter(visible);
            const left = all.filter(free).length;
            const closed = state.closedYears.includes(y);
            return (
              <section key={y} className="py-2">
                <button type="button" className="flex w-full items-center gap-2.5 py-1.5 text-left"
                  onClick={() => update((s) => { s.closedYears = closed ? s.closedYears.filter((x) => x !== y) : [...s.closedYears, y]; })}>
                  <ChevronDown size={15} className={cx('text-faint transition-transform', closed && '-rotate-90')} />
                  <span className="font-display text-lg font-semibold">{y}</span>
                  <span className="num text-[12px] text-muted">{left} à classer / {all.length}</span>
                </button>
                {!closed && (
                  <DropZone id={`pool:${y}`} target={() => ({ kind: 'pool' })} className="min-h-12 rounded-lg p-1.5">
                    {list.length
                      ? list.map((p) => <Tile key={p.slug} item={p} draggable previous={previous.get(p.slug)} actions={[excludeAction(p.slug)]} />)
                      : [<span key="empty" className="px-1 py-2 text-[13px] text-muted">{filtering ? 'Aucun résultat' : 'Tout est classé'}</span>]}
                  </DropZone>
                )}
              </section>
            );
          })}
        </div>
      </Panel>

      <Panel title={`Écartés · ${state.excluded.length}`} accent="var(--bad)">
        <p className="mb-3 text-[13px] text-muted">Produits dont tu ne parleras pas. ↺ pour les remettre dans la réserve, ou glisse-les dans une ligne.</p>
        <DropZone id="excluded" target={() => ({ kind: 'excluded' })} className="min-h-24 rounded-lg p-1.5 [&_img]:grayscale [&_img]:opacity-60">
          {state.excluded.length
            ? state.excluded.map((slug) => {
              const p = store.bySlug.get(slug);
              return p ? <Tile key={slug} item={p} draggable previous={previous.get(slug)} actions={[{ icon: <Undo2 size={12} />, title: 'Remettre dans la réserve', tone: 'hud', run: () => move(slug, { kind: 'pool' }) }]} /> : null;
            })
            : [<span key="empty" className="px-1 py-2 text-[13px] text-muted">Aucun. ✕ sur un produit pour l'écarter, ou glisse-le ici.</span>]}
        </DropZone>
      </Panel>
    </div>
  );
}
