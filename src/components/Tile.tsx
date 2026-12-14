// Tuile produit, et zone où l'on peut lâcher des tuiles.
import { useState, type DragEvent, type ReactNode } from 'react';
import { History } from 'lucide-react';
import { cx } from 'vibe-design';
import { ink, useStore, type PreviousRank, type Target } from '../store';
import type { TileItem } from '../types';

export interface TileAction { icon: ReactNode; title: string; run: () => void; tone?: 'bad' | 'hud' }

export function Tile({ item, draggable = false, actions = [], previous }: { item: TileItem; draggable?: boolean; actions?: TileAction[]; previous?: PreviousRank }) {
  const { state, drag, setDrag } = useStore();
  const [broken, setBroken] = useState(false);
  const dragging = draggable && drag.slug === item.slug;
  const tip = [item.title, [item.category, item.pubDate || item.year].filter(Boolean).join(' · '), item.url ? 'Clic : ouvrir la fiche' : 'Pas de fiche sur le site'].filter(Boolean).join('\n');
  const Tag = item.url ? 'a' : 'div';
  return (
    <Tag
      {...(item.url ? { href: item.url, target: '_blank', rel: 'noopener' } : {})}
      draggable={draggable}
      data-slug={item.slug ?? undefined}
      title={tip}
      onDragStart={(e: DragEvent) => {
        if (!draggable || !item.slug) return;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', item.slug);
        // l'image fantôme est prise avant que la tuile ne s'estompe
        setTimeout(() => setDrag({ slug: item.slug }), 0);
      }}
      onDragEnd={() => setDrag({ slug: null, zone: null })}
      className={cx('group relative flex w-[88px] shrink-0 flex-col rounded-lg no-underline', draggable && 'cursor-grab', dragging && 'opacity-30')}
    >
      <div className={cx('grid h-[88px] w-[88px] place-items-center overflow-hidden rounded-lg border border-line bg-white transition',
        item.url && 'group-hover:-translate-y-0.5 group-hover:border-hud group-hover:shadow-[0_0_14px_color-mix(in_srgb,var(--hud)_35%,transparent)]')}>
        {item.image && !broken
          ? <img src={item.image} alt={item.title} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="pointer-events-none max-h-full max-w-full object-contain" />
          : <span className="px-1.5 text-center text-[11px] font-semibold leading-tight text-neutral-700">{item.title}</span>}
      </div>
      {((state.showYears && item.year) || previous) && (
        <div className="pointer-events-none absolute left-1 top-1 flex items-center gap-0.5">
          {state.showYears && item.year && <span className="num rounded bg-bg/85 px-1 text-[10px] leading-4 text-hud">{item.year}</span>}
          {/* déjà classé l'an passé : l'icône seule par défaut, le classement une fois « Historique » activé */}
          {previous && (state.showHistory
            ? <span className="pointer-events-auto rounded px-1 font-display text-[10px] font-bold leading-4" style={{ background: previous.color, color: ink(previous.color) }}
                title={`Tier list ${previous.period} : ${previous.label}`}>{previous.label}</span>
            : <span className="pointer-events-auto grid h-4 w-4 place-items-center rounded bg-bg/85 text-hud" title="Déjà classé dans une tier list précédente">
                <History size={10} strokeWidth={2.2} />
              </span>)}
        </div>
      )}
      {actions.length > 0 && (
        <div className="absolute right-1 top-1 hidden gap-0.5 group-hover:flex">
          {actions.map((action) => (
            <button key={action.title} type="button" title={action.title}
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); action.run(); }}
              className={cx('grid h-5 w-5 place-items-center rounded bg-bg/85 text-text',
                action.tone === 'hud' ? 'hover:bg-hud hover:text-bg' : 'hover:bg-bad hover:text-white')}>
              {action.icon}
            </button>
          ))}
        </div>
      )}
      {state.showNames && <span className="mt-1 line-clamp-2 text-[11px] leading-tight text-muted">{item.title}</span>}
    </Tag>
  );
}

/**
 * Zone de dépôt : calcule la place d'insertion sous le curseur et y montre un emplacement en pointillés.
 * `ordered` : la position compte (ligne de tier list) ; sinon le produit est juste rangé (réserve, écartés).
 */
export function DropZone({ id, target, ordered = false, className, children }: {
  id: string; target: (index: number) => Target; ordered?: boolean; className?: string; children: ReactNode[];
}) {
  const { drag, setDrag, move } = useStore();
  const over = drag.slug !== null && drag.zone === id;

  const indexAt = (e: DragEvent<HTMLDivElement>) => {
    const tiles = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-slug]')].filter((t) => t.dataset.slug !== drag.slug);
    const i = tiles.findIndex((t) => {
      const b = t.getBoundingClientRect();
      return e.clientY < b.top || (e.clientY <= b.bottom && e.clientX < b.left + b.width / 2);
    });
    return i === -1 ? tiles.length : i;
  };

  const placed = [...children];
  if (over && ordered) {
    // les enfants incluent la tuile déplacée : l'index se compte sans elle
    let seen = 0;
    let at = placed.length;
    for (let k = 0; k < placed.length; k++) {
      const key = (placed[k] as { key?: string } | null)?.key;
      if (key === drag.slug) continue;
      if (seen === drag.index) { at = k; break; }
      seen++;
    }
    placed.splice(at, 0, <div key="__placeholder" className="h-[88px] w-[88px] shrink-0 rounded-lg border-2 border-dashed border-hud/70 bg-hud/5" />);
  }

  return (
    <div
      onDragOver={(e) => {
        if (!drag.slug) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const index = ordered ? indexAt(e) : 0;
        if (drag.zone !== id || drag.index !== index) setDrag({ zone: id, index });
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null) && drag.zone === id) setDrag({ zone: null });
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (drag.slug) move(drag.slug, target(ordered ? drag.index : 0));
        setDrag({ slug: null, zone: null });
      }}
      className={cx('flex flex-wrap content-start gap-1.5 transition-colors', over && 'bg-hud/[0.06] outline-2 -outline-offset-4 outline-dashed outline-hud/60', className)}
    >
      {placed}
    </div>
  );
}
