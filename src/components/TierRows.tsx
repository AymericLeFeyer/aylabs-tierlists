// Les lignes d'une tier list : S, A, B, C, D fixes (classement en cours) ou celles d'un export (historique).
import { X } from 'lucide-react';
import { cx } from 'vibe-design';
import { ink, usePreviousRanks, useStore } from '../store';
import type { Board, ExportItem } from '../types';
import { DropZone, Tile } from './Tile';

function Label({ color, label }: { color: string; label: string }) {
  return (
    <div className="flex w-28 shrink-0 items-center justify-center text-center" style={{ background: color, color: ink(color) }}>
      <span className={cx('font-display font-bold leading-tight [overflow-wrap:anywhere] px-2 py-2', label.length > 3 ? 'text-[15px]' : 'text-2xl')}>{label}</span>
    </div>
  );
}

export function RankRows({ board }: { board: Board }) {
  const { bySlug, move } = useStore();
  const previous = usePreviousRanks();
  return (
    <div className="panel overflow-hidden !p-0">
      {board.rows.map((row) => (
        <div key={row.id} className="flex min-h-[100px] border-b border-line last:border-b-0">
          <Label color={row.color} label={row.label} />
          <DropZone id={`row:${row.id}`} ordered target={(index) => ({ kind: 'row', rowId: row.id, index })} className="flex-1 bg-panel-2/40 p-1.5">
            {row.items.map((slug) => {
              const p = bySlug.get(slug);
              return p ? <Tile key={slug} item={p} draggable previous={previous.get(slug)}
                actions={[{ icon: <X size={12} />, title: 'Écarter ce produit (je n\'en parle pas)', run: () => move(slug, { kind: 'excluded' }) }]} /> : null;
            })}
          </DropZone>
        </div>
      ))}
    </div>
  );
}

export function ReadonlyRows({ rows }: { rows: { label: string; color: string; items: ExportItem[] }[] }) {
  return (
    <div className="panel overflow-hidden !p-0">
      {rows.map((row, i) => (
        <div key={i} className="flex min-h-[100px] border-b border-line last:border-b-0">
          <Label color={row.color} label={row.label} />
          <div className="flex flex-1 flex-wrap content-start gap-1.5 bg-panel-2/40 p-1.5">
            {row.items.map((it, k) => <Tile key={it.slug ?? `${it.title}-${k}`} item={it} />)}
          </div>
        </div>
      ))}
    </div>
  );
}
