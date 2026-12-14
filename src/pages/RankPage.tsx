// Classement d'un onglet (Domotique, Homelab) : lignes, réserve par année, masqués de l'onglet, écartés.
import { useMemo, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { ChevronDown, Download, Eye, EyeOff, Plus, RotateCcw, Undo2, X } from 'lucide-react';
import { toast } from 'sonner';
import { cx, Empty, PageHeader, Panel } from 'vibe-design';
import { DropZone, Tile } from '../components/Tile';
import { EditableRows } from '../components/TierRows';
import { boardSlug, freshRows, uid, UPLOAD_URL, useStore } from '../store';
import type { Product, Row } from '../types';

export function RankPage() {
  const { board: slug } = useParams();
  const store = useStore();
  const { state, update, products, move, snapshot } = store;
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const board = state.boards.find((b) => boardSlug(b.name) === slug);

  const taken = useMemo(() => new Set([...state.boards.flatMap((b) => b.rows.flatMap((r) => r.items)), ...state.excluded]), [state]);
  const categories = useMemo(() => [...new Set(products.map((p) => p.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')), [products]);
  const years = useMemo(() => [...new Set(products.map((p) => (p.year ?? 'Sans date').toString()))], [products]);

  if (!store.ready) return <Empty>Chargement des fiches…</Empty>;
  if (!board) return <Navigate to={`/${boardSlug(state.boards[0].name)}`} replace />;

  const q = query.trim().toLowerCase();
  const boardId = board.id;
  // masqués : propres à cet onglet ; un produit masqué ici reste proposé dans l'autre
  const hiddenHere = new Set(board.hidden);
  const free = (p: Product) => !taken.has(p.slug) && !hiddenHere.has(p.slug);
  const visible = (p: Product) => free(p) && (!category || p.category === category) && (!q || `${p.title} ${p.category}`.toLowerCase().includes(q));
  const shown = products.filter(visible);
  const filtering = !!(q || category);
  const hideAction = (slug: string) => ({ icon: <EyeOff size={12} />, title: `Masquer dans ${board.name} (pas concerné)`, tone: 'hud' as const, run: () => move(slug, { kind: 'hidden', boardId }) });
  const excludeAction = (slug: string) => ({ icon: <X size={12} />, title: 'Écarter ce produit (je n\'en parle pas)', run: () => move(slug, { kind: 'excluded' }) });
  const editBoard = (fn: (rows: Row[]) => Row[] | void) =>
    update((s) => { const b = s.boards.find((x) => x.id === boardId)!; const r = fn(b.rows); if (r) b.rows = r; });

  const exportJson = () => {
    const data = snapshot();
    const file = `${data.period}.json`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }));
    a.download = file;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast.success(`${file} téléchargé`, {
      description: 'Dépose-le dans le dossier history/ du dépôt aylabs-tierlists. Il apparaîtra dans l\'Historique après « Mettre à jour ».',
      action: { label: 'Ouvrir GitHub', onClick: () => window.open(UPLOAD_URL, '_blank', 'noopener') },
      duration: 20_000,
    });
  };

  const toggle = (key: 'showNames' | 'showYears', label: string) => (
    <button type="button" onClick={() => update((s) => { s[key] = !s[key]; })} aria-pressed={state[key]}
      className={cx('chip cursor-pointer', state[key] ? 'border-hud/50 bg-hud/10 text-hud' : 'border-line text-muted')}>{label}</button>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        kicker={`Tier list · ${board.name}`}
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
            {toggle('showNames', 'Noms')}
            {toggle('showYears', 'Années')}
            <button type="button" className="btn btn-primary" onClick={exportJson} title="Télécharge le classement (deux onglets) en JSON pour l'historique">
              <Download size={15} />Exporter le JSON
            </button>
          </>
        }
      />

      <div>
        <EditableRows board={board} />
        <div className="mt-2.5 flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => editBoard((rows) => { rows.push({ id: uid(), label: 'Nouvelle', color: '#c9c9c9', items: [] }); })}><Plus size={14} />Ajouter une ligne</button>
          <div className="flex-1" />
          <button type="button" className="btn" onClick={() => {
            if (confirm(`Renvoyer en bas tous les produits de l'onglet ${board.name} ? Les lignes sont conservées.`)) editBoard((rows) => { rows.forEach((r) => { r.items = []; }); });
          }}><RotateCcw size={14} />Vider cet onglet</button>
          <button type="button" className="btn" onClick={() => {
            if (confirm(`Remplacer les lignes de l'onglet ${board.name} par S, A, B, C, D ? Ses produits retournent en bas.`)) editBoard(() => freshRows());
          }}>Lignes par défaut</button>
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
              <button type="button" className="btn !py-1 text-[12px]" title={`Masque dans ${board.name} tous les produits affichés par le filtre`}
                onClick={() => {
                  if (!confirm(`Masquer dans ${board.name} les ${shown.length} produits affichés ? Ils restent proposés dans l'autre onglet.`)) return;
                  update((s) => { const b = s.boards.find((x) => x.id === boardId)!; b.hidden.push(...shown.map((p) => p.slug).filter((x) => !b.hidden.includes(x))); });
                }}><EyeOff size={13} />Masquer les {shown.length}</button>
            )}
          </>
        }
      >
        <p className="mb-3 text-[13px] text-muted">Glisse un produit dans une ligne ; clic pour ouvrir sa fiche sur aylabs.fr. <EyeOff size={12} className="inline" /> le masque dans cet onglet seulement (pas concerné), ✕ l'écarte des deux. Pour masquer d'un coup, filtre (ex. une catégorie) puis « Masquer les N ».</p>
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
                      ? list.map((p) => <Tile key={p.slug} item={p} draggable actions={[hideAction(p.slug), excludeAction(p.slug)]} />)
                      : [<span key="empty" className="px-1 py-2 text-[13px] text-muted">{q || category ? 'Aucun résultat' : 'Tout est classé'}</span>]}
                  </DropZone>
                )}
              </section>
            );
          })}
        </div>
      </Panel>

      <Panel title={`Masqués dans ${board.name} · ${board.hidden.length}`} accent="var(--faint)">
        <p className="mb-3 text-[13px] text-muted">Produits non concernés par cet onglet : ils restent proposés dans l'autre. <Eye size={12} className="inline" /> pour les remettre dans la réserve, ou glisse-les dans une ligne.</p>
        <DropZone id={`hidden:${boardId}`} target={() => ({ kind: 'hidden', boardId })} className="min-h-24 rounded-lg p-1.5 [&_img]:opacity-50">
          {board.hidden.length
            ? board.hidden.map((slug) => {
              const p = store.bySlug.get(slug);
              return p ? <Tile key={slug} item={p} draggable actions={[{ icon: <Eye size={12} />, title: 'Remettre dans la réserve', tone: 'hud', run: () => move(slug, { kind: 'pool' }) }]} /> : null;
            })
            : [<span key="empty" className="px-1 py-2 text-[13px] text-muted">Aucun. Survole un produit de la réserve et clique sur l'œil barré pour le masquer ici.</span>]}
        </DropZone>
      </Panel>

      <Panel title={`Écartés · ${state.excluded.length}`} accent="var(--bad)">
        <p className="mb-3 text-[13px] text-muted">Produits dont tu ne parleras dans aucun onglet. ↺ pour les remettre dans la réserve, ou glisse-les dans une ligne.</p>
        <DropZone id="excluded" target={() => ({ kind: 'excluded' })} className="min-h-24 rounded-lg p-1.5 [&_img]:grayscale [&_img]:opacity-60">
          {state.excluded.length
            ? state.excluded.map((slug) => {
              const p = store.bySlug.get(slug);
              return p ? <Tile key={slug} item={p} draggable actions={[{ icon: <Undo2 size={12} />, title: 'Remettre dans la réserve', tone: 'hud', run: () => move(slug, { kind: 'pool' }) }]} /> : null;
            })
            : [<span key="empty" className="px-1 py-2 text-[13px] text-muted">Aucun. ✕ sur un produit pour l'écarter, ou glisse-le ici.</span>]}
        </DropZone>
      </Panel>
    </div>
  );
}
