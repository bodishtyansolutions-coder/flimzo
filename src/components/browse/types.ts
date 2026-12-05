export type CardItem = {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  poster: string;
  backdrop: string;
  accent: string;
  tags: string[];
  match?: number;
  year: number;
  genre: string;
  episodes: number;
  maturity: string;
  logo?: string | null;
  /** Continue watching */
  episode?: number;
  progress?: number;
};
