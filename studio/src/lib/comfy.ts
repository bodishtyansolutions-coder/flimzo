import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "./db";

/** A ComfyUI workflow of your own, running on a RunPod serverless endpoint made from their ComfyUI template. */
export type Comfy = { name: string; endpoint: string; usdPerSecond: number; workflow: string };

export async function getComfy(): Promise<Comfy | null> {
  const [r] = await (await getDb()).select().from(schema.setting).where(eq(schema.setting.key, "comfy"));
  return (r?.value as Comfy | undefined) ?? null;
}

export async function saveComfy(value: Comfy | null) {
  const db = await getDb();
  if (!value) return void (await db.delete(schema.setting).where(eq(schema.setting.key, "comfy")));
  readWorkflow(value.workflow);
  await db.insert(schema.setting).values({ key: "comfy", value }).onConflictDoUpdate({ target: schema.setting.key, set: { value } });
}

type Nodes = Record<string, { class_type: string; inputs: Record<string, unknown> }>;
export function readWorkflow(text: string): Nodes {
  let w: unknown;
  try {
    w = JSON.parse(text);
  } catch {
    throw new Error("This is not a ComfyUI file");
  }
  const nodes = Object.values((w ?? {}) as object);
  if (!nodes.length || !nodes.every((n) => n && typeof n === "object" && "class_type" in n)) throw new Error("Export the workflow in ComfyUI with Workflow > Export (API), then load that file");
  if (!text.includes("{{prompt}}")) throw new Error("Write {{prompt}} in the workflow where the text of the shot belongs");
  return w as Nodes;
}

/** Puts the shot into the workflow. A field that is only a placeholder keeps its type, so numbers stay numbers. */
export function fill(workflow: string, values: Record<string, string | number>): Nodes {
  const put = (v: unknown): unknown => {
    if (typeof v === "string") {
      const whole = v.match(/^\{\{(\w+)\}\}$/);
      if (whole && whole[1] in values) return values[whole[1]];
      return v.replace(/\{\{(\w+)\}\}/g, (all, k: string) => (k in values ? String(values[k]) : all));
    }
    if (Array.isArray(v)) return v.map(put);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, put(x)]));
    return v;
  };
  return put(readWorkflow(workflow)) as Nodes;
}
