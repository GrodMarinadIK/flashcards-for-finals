// Hash routes: #/, #/topics/<subject>, #/study?decks=a/b,c/d&mode=learn, ...
export interface Route {
  name: string;
  parts: string[];
  query: URLSearchParams;
}

export function parseHash(hash: string): Route {
  const [path, search = ''] = hash.replace(/^#\/?/, '').split('?');
  const [name = '', ...parts] = path.split('/').filter(Boolean);
  return { name, parts, query: new URLSearchParams(search) };
}

/** Keeps "/" and "," readable in shared links. */
export const decksQuery = (refs: string[]) => refs.map((r) => r.split('/').map(encodeURIComponent).join('/')).join(',');

export const studyHash = (refs: string[], mode: string) => `#/study?decks=${decksQuery(refs)}&mode=${mode}`;

export const parseDecks = (query: URLSearchParams) =>
  [...new Set((query.get('decks') ?? '').split(',').filter(Boolean))];
