import "server-only";
import { z } from "zod";

type Node = z.core.util.JSONType;
const nodeObject = z.record(z.string(), z.json());

const pointerParts = (ref: string) =>
  ref
    .replace(/^#\/?/, "")
    .split("/")
    .filter((part) => part !== "")
    .map((part) => part.replaceAll("~1", "/").replaceAll("~0", "~"));

const lookUp = (root: Node, ref: string): Node =>
  pointerParts(ref).reduce<Node>((node, part) => {
    const parsed = nodeObject.safeParse(node);
    return parsed.success ? (parsed.data[part] ?? {}) : {};
  }, root);

const expand = (node: Node, root: Node, open: readonly string[]): Node => {
  if (Array.isArray(node)) return node.map((item) => expand(item, root, open));
  const parsed = nodeObject.safeParse(node);
  if (!parsed.success) return node;
  const { $ref: ref, ...rest } = parsed.data;
  if (typeof ref === "string") {
    // A schema that contains itself becomes "anything" at the point where it would start over.
    if (open.includes(ref)) return {};
    const target = nodeObject.safeParse(lookUp(root, ref));
    return expand({ ...(target.success ? target.data : {}), ...rest }, root, [
      ...open,
      ref,
    ]);
  }
  return Object.fromEntries(
    Object.entries(rest)
      .filter(([name]) => name !== "$defs" && name !== "definitions")
      .map(([name, value]) => [name, expand(value, root, open)]),
  );
};

/** A JSON schema with its references written out. Some services refuse tools whose input refers to itself. */
export const withoutRecursion = (schema: unknown) => {
  const root = z.json().parse(schema);
  return nodeObject.parse(expand(root, root, ["#"]));
};
