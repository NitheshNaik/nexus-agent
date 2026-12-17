// Marks text with the CSS Custom Highlight API, which leaves the rendered DOM untouched.
const NAME = 'keyword';

export const canHighlight = typeof window !== 'undefined' && 'Highlight' in window && Boolean(window.CSS?.highlights);

/** Highlight whole-term matches of `term` inside `root`. Returns the first matching range, if any. */
export function highlightTerm(root, term) {
  if (!canHighlight) return null;
  CSS.highlights.delete(NAME);
  if (!root || !term) return null;

  const escaped = term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(^|[^a-z0-9])(${escaped})(?![a-z0-9+#])`, 'g');
  const ranges = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    for (const match of node.data.toLowerCase().matchAll(pattern)) {
      const start = match.index + match[1].length;
      const range = new Range();
      range.setStart(node, start);
      range.setEnd(node, start + match[2].length);
      ranges.push(range);
    }
  }
  if (ranges.length) CSS.highlights.set(NAME, new window.Highlight(...ranges));
  return ranges[0] || null;
}
