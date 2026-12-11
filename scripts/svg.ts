import { optimize, type CustomPlugin } from 'svgo';

const BANNED_ELEMENTS = new Set([
  'script', 'foreignObject', 'style', 'iframe', 'object', 'embed', 'image',
  'animate', 'animateTransform', 'animateMotion', 'set', 'handler', 'listener',
]);

/** Strips anything that could run code or load something from elsewhere. */
const sanitize: CustomPlugin = {
  name: 'sanitize',
  fn: () => ({
    doctype: { enter: (node, parent) => detach(node, parent) },
    element: {
      enter: (node, parent) => {
        const localName = node.name.slice(node.name.indexOf(':') + 1);
        if (BANNED_ELEMENTS.has(localName)) return detach(node, parent);
        for (const [name, value] of Object.entries(node.attributes)) {
          const compact = value.replace(/[\u0000- ]/g, '').toLowerCase();
          const isHref = name === 'href' || name.endsWith(':href');
          if (
            /^on/i.test(name) ||
            compact.includes('javascript:') ||
            (isHref && !compact.startsWith('#')) ||
            /url\((?!['"]?#)/.test(compact)
          ) {
            delete node.attributes[name];
          }
        }
      },
    },
  }),
};

function detach(node: unknown, parent: { children: unknown[] }): void {
  parent.children = parent.children.filter((child) => child !== node);
}

export function processSvg(source: string, idPrefix: string): string {
  const { data } = optimize(source, {
    multipass: true,
    plugins: [
      sanitize,
      // preset-default keeps viewBox and currentColor.
      'preset-default',
      'removeDimensions',
      // Inlined SVGs share one document, so ids (arrow markers etc.) must not collide.
      { name: 'prefixIds', params: { prefix: idPrefix, delim: '-' } },
      sanitize,
    ],
  });
  if (!data.startsWith('<svg')) throw new Error('not an SVG file');
  if (!/^<svg[^>]*\sviewBox=/.test(data)) {
    throw new Error('the <svg> element needs a viewBox (or width and height to derive one from)');
  }
  return data;
}
