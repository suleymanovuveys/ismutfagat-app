export interface KnowledgeEntry {
  id: string;
  /** High-precision phrases (score +4) or specific single words (score +2). Avoid generic words like "dunya", "su", "ay", "tarix". */
  keywords: string[];
  /** Optional negative keywords — if any appear in the query, skip this entry. */
  exclude?: string[];
  /** Optional minimum score required to accept this entry (default 3 for multi-word specificity or 2). */
  minScore?: number;
  badge: string;
  answer: string;
  more?: string;
}
