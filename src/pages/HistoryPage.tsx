// Historique : les classements exportés (history/*.json) et l'évolution des produits d'une année sur l'autre.
import { useMemo, useState } from 'react';
import { Empty, Notice, PageHeader, Panel, RefreshButton, Segmented, cx } from 'vibe-design';
import { ReadonlyRows } from '../components/TierRows';
import { ink, useHistory, useStore } from '../store';
import type { ExportItem, TierExport } from '../types';

interface Cell { label: string; color: string; rank: number; board: string }

export function HistoryPage() {
  const { items, loading, error, pull } = useHistory();
  const { snapshot, ready } = useStore();
  const [file, setFile] = useState<string | null>(null);
  const [boardIdx, setBoardIdx] = useState(0);
  const current = items.find((h) => h.file === file) ?? items[0];
  const boards = current?.boards.filter((b) => b.rows.some((r) => r.items.length)) ?? [];
  const board = boards[Math.min(boardIdx, Math.max(boards.length - 1, 0))];

  // produit × classement, pour ceux classés au moins deux fois (classement en cours compris)
  const evolution = useMemo(() => {
    const cols: { name: string; data: TierExport }[] = [...items].reverse().map((h) => ({ name: h.period || h.file, data: h }));
    if (ready) cols.push({ name: 'En cours', data: snapshot() });
    const rows = new Map<string, { item: ExportItem; cells: (Cell | undefined)[] }>();
    cols.forEach((c, ci) => c.data.boards.forEach((b) => b.rows.forEach((r, ri) => r.items.forEach((it) => {
      const key = it.slug || `t:${it.title.toLowerCase()}`;
      if (!rows.has(key)) rows.set(key, { item: it, cells: [] });
      rows.get(key)!.cells[ci] = { label: r.label, color: r.color, rank: ri, board: b.name };
    }))));
    const list = [...rows.values()].filter((r) => r.cells.filter(Boolean).length >= 2).sort((a, b) => a.item.title.localeCompare(b.item.title, 'fr'));
    return { cols, list };
  }, [items, ready, snapshot]);

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Historique"
        title={current?.title ?? 'Historique'}
        right={
          <>
            {items.length > 0 && (
              <Segmented label="Classement" value={current!.file} onChange={(f) => { setFile(f); setBoardIdx(0); }}
                options={items.map((h) => ({ value: h.file, label: h.period || h.file.replace('.json', '') }))} />
            )}
            <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
              <RefreshButton run={pull} title="Récupérer les exports déposés sur GitHub (git pull)" size={15} />git pull
            </span>
          </>
        }
      />

      {error && <Notice tone="warn">{error}</Notice>}
      {loading ? <Empty>Chargement…</Empty> : !current ? (
        <Empty>Aucun classement dans history/. Exporte le JSON depuis un onglet de classement et dépose-le sur GitHub.</Empty>
      ) : (
        <div className="space-y-3">
          {boards.length > 1 && (
            <Segmented label="Onglet" size="md" value={boardIdx} onChange={setBoardIdx}
              options={boards.map((b, i) => ({ value: i, label: `${b.name} · ${b.rows.reduce((s, r) => s + r.items.length, 0)}` }))} />
          )}
          {board ? <ReadonlyRows rows={board.rows} /> : <Empty>Ce classement est vide.</Empty>}
          {current.excluded.length > 0 && <p className="text-[13px] text-muted">Écartés : {current.excluded.map((x) => x.title).join(', ')}</p>}
          {current.note && <p className="text-[13px] text-muted">{current.note}</p>}
        </div>
      )}

      <Panel title="Évolution d'une année sur l'autre" right={<span className="text-[12px] text-muted">produits classés au moins deux fois</span>}>
        {evolution.list.length === 0 ? <Empty>Aucun produit classé deux fois pour l'instant.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line">
                  <th className="label py-2 pr-3 text-left font-normal">Produit</th>
                  {evolution.cols.map((c) => <th key={c.name} className="label w-28 py-2 text-center font-normal">{c.name}</th>)}
                  <th className="label w-28 py-2 text-center font-normal">Tendance</th>
                </tr>
              </thead>
              <tbody>
                {evolution.list.map(({ item, cells }) => {
                  const seen = cells.filter((c): c is Cell => !!c);
                  const [prev, last] = seen.slice(-2);
                  const trend = last.rank < prev.rank ? 'up' : last.rank > prev.rank ? 'down' : 'same';
                  return (
                    <tr key={item.slug ?? item.title} className="border-b border-line-soft last:border-b-0">
                      <td className="py-1.5 pr-3">
                        <div className="flex items-center gap-2.5">
                          {item.image ? <img src={item.image} alt="" referrerPolicy="no-referrer" loading="lazy" className="h-8 w-8 shrink-0 rounded bg-white object-contain" /> : <span className="h-8 w-8 shrink-0 rounded bg-white/90" />}
                          {item.url ? <a href={item.url} target="_blank" rel="noopener" className="text-text hover:text-hud">{item.title}</a> : <span>{item.title}</span>}
                        </div>
                      </td>
                      {evolution.cols.map((c, ci) => {
                        const cell = cells[ci];
                        return (
                          <td key={c.name} className="text-center">
                            {cell ? <span title={cell.board} className="inline-block min-w-9 rounded px-2 py-0.5 font-display font-bold" style={{ background: cell.color, color: ink(cell.color) }}>{cell.label}</span> : <span className="text-faint">—</span>}
                          </td>
                        );
                      })}
                      <td className={cx('num text-center text-[12px]', trend === 'up' ? 'text-good' : trend === 'down' ? 'text-bad' : 'text-muted')}>
                        {trend === 'up' ? '▲ monte' : trend === 'down' ? '▼ descend' : '='}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
