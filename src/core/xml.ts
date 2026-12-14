/** A small, forgiving XML reader. Namespace prefixes are dropped; DTDs and custom entities are ignored. */
export interface XmlNode {
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  text: string;
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

export function unescapeXml(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (whole, body: string) => {
    if (body[0] !== '#') return ENTITIES[body.toLowerCase()] ?? whole;
    const code = /^#x/i.test(body) ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

export function escapeXml(value: unknown): string {
  return String(value)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const local = (name: string) => name.slice(name.indexOf(':') + 1);

/** Index just past the tag that starts at `from`, skipping `>` inside quoted attributes. */
function tagEnd(xml: string, from: number): number {
  let quote = '';
  for (let i = from; i < xml.length; i++) {
    const char = xml[i]!;
    if (quote) {
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '>') return i;
  }
  return -1;
}

/** Returns the document's root element, or null when there is none. */
export function parseXml(xml: string): XmlNode | null {
  const document: XmlNode = { name: '', attrs: {}, children: [], text: '' };
  const stack: XmlNode[] = [document];
  let root: XmlNode | null = null;
  let at = 0;

  while (at < xml.length) {
    const top = stack[stack.length - 1]!;
    const open = xml.indexOf('<', at);
    if (open < 0) break;
    top.text += unescapeXml(xml.slice(at, open));

    if (xml.startsWith('<!--', open)) {
      const end = xml.indexOf('-->', open + 4);
      at = end < 0 ? xml.length : end + 3;
    } else if (xml.startsWith('<![CDATA[', open)) {
      const end = xml.indexOf(']]>', open + 9);
      top.text += xml.slice(open + 9, end < 0 ? xml.length : end);
      at = end < 0 ? xml.length : end + 3;
    } else if (xml[open + 1] === '?') {
      const end = xml.indexOf('?>', open + 2);
      at = end < 0 ? xml.length : end + 2;
    } else if (xml[open + 1] === '!') {
      const bracket = xml.indexOf('[', open);
      const plain = xml.indexOf('>', open);
      const end = bracket >= 0 && bracket < plain ? xml.indexOf(']>', bracket) + 1 : plain;
      at = end <= 0 ? xml.length : end + 1;
    } else {
      const end = tagEnd(xml, open + 1);
      if (end < 0) break;
      at = end + 1;
      if (xml[open + 1] === '/') {
        const name = local(xml.slice(open + 2, end).trim());
        const index = stack.findLastIndex((node) => node.name === name);
        if (index > 0) stack.length = index;
        continue;
      }
      const closed = xml[end - 1] === '/';
      const body = xml.slice(open + 1, closed ? end - 1 : end);
      const name = /^[^\s]+/.exec(body)?.[0];
      if (!name) continue;
      const node: XmlNode = { name: local(name), attrs: {}, children: [], text: '' };
      for (const match of body.slice(name.length).matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        if (!match[1]!.startsWith('xmlns')) node.attrs[local(match[1]!)] = unescapeXml(match[2] ?? match[3] ?? '');
      }
      top.children.push(node);
      if (top === document && root === null) root = node;
      if (!closed) stack.push(node);
    }
  }
  return root;
}

export const child = (node: XmlNode | null | undefined, name: string) => node?.children.find((item) => item.name === name);
export const childrenOf = (node: XmlNode | null | undefined, name: string) => node?.children.filter((item) => item.name === name) ?? [];
export const textOf = (node: XmlNode | null | undefined, name: string) => child(node, name)?.text.trim() || undefined;

/** First element with this name anywhere under `node`, including `node` itself. */
export function findNode(node: XmlNode | null | undefined, name: string): XmlNode | undefined {
  if (node === null || node === undefined) return undefined;
  const pending: XmlNode[] = [node];
  while (pending.length > 0) {
    const item = pending.pop()!;
    if (item.name === name) return item;
    for (let i = item.children.length - 1; i >= 0; i--) {
      pending.push(item.children[i]!);
    }
  }
  return undefined;
}
