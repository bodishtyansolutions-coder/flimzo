import { z } from "zod";
import { FEELINGS, LIST_KEYS, optionsOf, type Direction, type ListKey } from "./direction";

const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const name = z.string().trim().min(1).max(60);
const id = z.string().min(1).max(60);
export const paletteShape = z.object({ id, name, colors: z.array(color).min(2).max(8) });
export const lightingShape = z.object({
  id, name,
  lights: z.array(z.object({ angle: z.number().min(-360).max(360), height: z.enum(["low", "eye", "high", "top"]), color, power: z.number().min(0).max(100), soft: z.number().min(0).max(100) })).min(1).max(4),
});
const lists = Object.fromEntries(LIST_KEYS.map((k) => [k, z.enum(optionsOf(k).map((x) => x.id) as [string, ...string[]]).optional()])) as Record<ListKey, z.ZodOptional<z.ZodEnum<Record<string, string>>>>;

/** Checks the director's choices coming from the browser. Unknown options are refused, never passed on. */
export const directionShape: z.ZodType<Direction> = z.object({
  ...lists,
  palette: paletteShape.optional(),
  lighting: lightingShape.optional(),
  feelings: z.record(id, z.object({ id: z.enum(FEELINGS.map((f) => f.id) as [string, ...string[]]), level: z.union([z.literal(1), z.literal(2), z.literal(3)]) })).optional(),
}).strip();
