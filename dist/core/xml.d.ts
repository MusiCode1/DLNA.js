/** A small, forgiving XML reader. Namespace prefixes are dropped; DTDs and custom entities are ignored. */
export interface XmlNode {
    name: string;
    attrs: Record<string, string>;
    children: XmlNode[];
    text: string;
}
export declare function unescapeXml(value: string): string;
export declare function escapeXml(value: unknown): string;
/** Returns the document's root element, or null when there is none. */
export declare function parseXml(xml: string): XmlNode | null;
export declare const child: (node: XmlNode | null | undefined, name: string) => XmlNode | undefined;
export declare const childrenOf: (node: XmlNode | null | undefined, name: string) => XmlNode[];
export declare const textOf: (node: XmlNode | null | undefined, name: string) => string | undefined;
/** First element with this name anywhere under `node`, including `node` itself. */
export declare function findNode(node: XmlNode | null | undefined, name: string): XmlNode | undefined;
//# sourceMappingURL=xml.d.ts.map