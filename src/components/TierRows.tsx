// Les lignes d'une tier list : éditables (classement en cours) ou figées (historique).
import { ArrowDown, ArrowUp, Palette, Trash2, X } from 'lucide-react';
import { cx } from 'vibe-design';
import { ink, useStore } from '../store';
import type { Board, ExportItem } from '../types';
import { DropZone, Tile } from './Tile';

function Label({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <div className="relative flex w-32 shrink-0 items-center justify-center text-center" style={{ background: color, color: ink(color) }}>
      {children}
    </div>
  );
}
const nameClass = (label: string) => cx('font-display font-bold leading-tight outline-none [overflow-wrap:anywhere] px-2 py-2', label.length > 3 ? 'text-[15px]' : 'text-2xl');

export function EditableRows({ board }: { board: Board }) {
  const { update, bySlug, move } = useStore();
  const edit = (fn: (b: Board) => void) => update((s) => { const b = s.boards.find((x) => x.id === board.id); if (b) fn(b); });

  return (
    <div className="panel overflow-hidden !p-0">
      {board.rows.length === 0 && <div className="p-6 text-sm text-muted">Aucune ligne : « Ajouter une ligne » ou « Lignes par défaut ».</div>}
      {board.rows.map((row, i) => (
        <div key={row.id} className="group/row flex min-h-[100px] border-b border-line last:border-b-0">
          <Label color={row.color}>
            <div
              contentEditable
              suppressContentEditableWarning
              spellCheck={false}
              className={nameClass(row.label)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
              onBlur={(e) => { const v = e.currentTarget.textContent?.trim() || '?'; edit((b) => { b.rows[i].label = v; }); }}
            >{row.label}</div>
            <div className="absolute bottom-1 right-1 hidden gap-0.5 group-hover/row:flex [&>*]:grid [&>*]:h-[22px] [&>*]:w-[22px] [&>*]:cursor-pointer [&>*]:place-items-center [&>*]:rounded [&>*]:bg-black/55 [&>*]:text-white">
              <label title="Couleur" className="relative">
                <Palette size={12} />
                <input type="color" value={row.color} onChange={(e) => edit((b) => { b.rows[i].color = e.target.value; })} className="absolute h-0 w-0 opacity-0" />
              </label>
              <button type="button" title="Monter" onClick={() => edit((b) => { if (i > 0) [b.rows[i - 1], b.rows[i]] = [b.rows[i], b.rows[i - 1]]; })}><ArrowUp size={12} /></button>
              <button type="button" title="Descendre" onClick={() => edit((b) => { if (i < b.rows.length - 1) [b.rows[i + 1], b.rows[i]] = [b.rows[i], b.rows[i + 1]]; })}><ArrowDown size={12} /></button>
              <button type="button" title="Supprimer la ligne (les produits retournent en bas)" onClick={() => {
                if (row.items.length && !confirm(`Supprimer la ligne « ${row.label} » ? Ses ${row.items.length} produit(s) retournent en bas.`)) return;
                edit((b) => { b.rows.splice(i, 1); });
              }}><Trash2 size={12} /></button>
            </div>
          </Label>
          <DropZone id={`row:${row.id}`} ordered target={(index) => ({ kind: 'row', boardId: board.id, rowId: row.id, index })} className="flex-1 bg-panel-2/40 p-1.5">
            {row.items.map((slug) => {
              const p = bySlug.get(slug);
              return p ? <Tile key={slug} item={p} draggable actions={[{ icon: <X size={12} />, title: 'Écarter ce produit (je n\'en parle pas)', run: () => move(slug, { kind: 'excluded' }) }]} /> : null;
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
          <Label color={row.color}><div className={nameClass(row.label)}>{row.label}</div></Label>
          <div className="flex flex-1 flex-wrap content-start gap-1.5 bg-panel-2/40 p-1.5">
            {row.items.map((it, k) => <Tile key={it.slug ?? `${it.title}-${k}`} item={it} />)}
          </div>
        </div>
      ))}
    </div>
  );
}
