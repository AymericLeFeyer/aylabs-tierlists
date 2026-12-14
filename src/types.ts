/** Une fiche produit du site, telle que server.mjs la lit. */
export interface Product {
  slug: string;
  title: string;
  image: string;
  category: string;
  pubDate: string;
  year: number | null;
  ts: number;
  url: string;
}

export interface Row { id: string; label: string; color: string; items: string[] }
/** Une tier list (une seule aujourd'hui : Domotique). Gardée en liste pour le format des exports. */
export interface Board { id: string; name: string; rows: Row[] }

/** Le classement en cours, enregistré dans state.json. */
export interface TierState {
  title: string;
  showNames: boolean;
  showYears: boolean;
  /** montre le classement de la dernière tier list sur les produits déjà classés (caché par défaut : pas de spoil) */
  showHistory: boolean;
  closedYears: string[];
  boards: Board[];
  excluded: string[];
}

/** Produit recopié dans un export : il reste lisible même si la fiche change ou disparaît. */
export interface ExportItem {
  slug: string | null;
  title: string;
  image: string | null;
  url: string | null;
  year: number | null;
  category: string;
}

/** history/MM-AAAA.json */
export interface TierExport {
  version: 1;
  title: string;
  period: string;
  exportedAt: string;
  note?: string;
  boards: { name: string; rows: { label: string; color: string; items: ExportItem[] }[] }[];
  excluded: ExportItem[];
}

export type HistoryEntry = TierExport & { file: string };

/** Tuile affichable : fiche du site ou produit d'un export. */
export type TileItem = Pick<Product, 'title' | 'category'> & {
  slug: string | null;
  image: string | null;
  url: string | null;
  year: number | null;
  pubDate?: string;
};
