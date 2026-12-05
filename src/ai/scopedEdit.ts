import { z } from "zod";
import { generateStructured, type AiDeps } from "@/ai/client";
import { slideFactText, ungroundedNumbers } from "@/ai/grounding";
import { SCOPED_EDIT_PROMPT_VERSION, SCOPED_EDIT_SYSTEM, scopedEditUserPrompt } from "@/ai/prompts/scopedEdit";
import type { Sentence } from "@/ai/sentences";
import { applyField, countUnits, editablePaths, getField, limitFor, normalizeText, pathKey, type FieldPath } from "@/editor/fields";
import type { ProposedChange } from "@/editor/aiChanges";
import { isLocked } from "@/editor/locks";

export type { ProposedChange };
import type { Slide } from "@/slides/schema";

/**
 * Scoped AI edit (PLAN.md §7): the user selects a field, a slide or the whole
 * deck and gives an instruction. The model gets only the selected, unlocked
 * fields as editable (everything else is read-only context) and returns only
 * those. Nothing is applied here: the editor shows the result as a diff to
 * accept or reject.
 */

export const EditScopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("field"), slideId: z.string().min(1).max(40), path: z.array(z.union([z.string().max(40), z.number().int().min(0)])).min(1).max(6) }),
  z.object({ kind: z.literal("slide"), slideId: z.string().min(1).max(40) }),
  z.object({ kind: z.literal("deck") }),
]);
export type EditScope = z.infer<typeof EditScopeSchema>;

export const InstructionSchema = z.string().trim().min(3, "Say what to change").max(500, "Keep the instruction under 500 characters");


export interface EditProposal {
  changes: ProposedChange[];
  /** Fields left out because they're locked. */
  lockedCount: number;
  costUsd: number;
  promptVersion: string;
}

export class ScopedEditError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScopedEditError";
  }
}

interface Field {
  key: string;
  slide: Slide;
  path: FieldPath;
}

const fieldKey = (slideId: string, path: FieldPath) => `${slideId}/${pathKey(path)}`;

function inScope(slides: Slide[], scope: EditScope): Slide[] {
  if (scope.kind === "deck") return slides;
  const slide = slides.find((s) => s.id === scope.slideId);
  if (!slide) throw new ScopedEditError("That slide isn't in the deck any more.");
  return [slide];
}

function selectFields(slides: Slide[], scope: EditScope): { fields: Field[]; lockedCount: number } {
  const fields: Field[] = [];
  let lockedCount = 0;
  for (const slide of inScope(slides, scope)) {
    const paths =
      scope.kind === "field"
        ? editablePaths(slide).filter((p) => pathKey(p) === pathKey(scope.path))
        : editablePaths(slide);
    for (const path of paths) {
      if (isLocked(slide, path)) lockedCount++;
      else fields.push({ key: fieldKey(slide.id, path), slide, path });
    }
  }
  if (scope.kind === "field" && fields.length === 0 && lockedCount === 0) throw new ScopedEditError("That text isn't on the slide any more.");
  return { fields, lockedCount };
}

/** The model's answer: changed fields only, each within its limit and with no new numbers. */
export function editSchemaFor(fields: Field[], sourcesFor: (slide: Slide) => Sentence[]) {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const keys = fields.map((f) => f.key) as [string, ...string[]];
  return z
    .object({
      edits: z
        .array(z.object({ key: z.enum(keys).describe("The field's key, exactly as given"), text: z.string().describe("The new text, one line") }))
        .max(fields.length)
        .describe("Only the fields you changed"),
    })
    .superRefine((value, ctx) => {
      const seen = new Set<string>();
      value.edits.forEach((edit, i) => {
        const field = byKey.get(edit.key)!;
        if (seen.has(edit.key)) ctx.addIssue({ code: "custom", path: ["edits", i, "key"], message: `${edit.key} is listed twice` });
        seen.add(edit.key);
        const limit = limitFor(field.slide.type, field.path)!;
        const text = normalizeText(edit.text);
        const n = countUnits(text, limit.unit);
        if (n === 0) ctx.addIssue({ code: "custom", path: ["edits", i, "text"], message: `${edit.key} can't be empty` });
        if (n > limit.max) {
          ctx.addIssue({ code: "custom", path: ["edits", i, "text"], message: `${edit.key} has ${n} ${limit.unit}; the limit is ${limit.max}` });
        }
        // Numbers must already be on the slide or in its cited sources.
        const known: Sentence[] = [{ id: -1, text: slideFactText(field.slide) }, ...sourcesFor(field.slide)];
        const invented = ungroundedNumbers(text, known);
        if (invented.length) {
          ctx.addIssue({
            code: "custom",
            path: ["edits", i, "text"],
            message: `${edit.key}: ${invented.join(", ")} isn't on the slide or in its sources; don't add numbers`,
          });
        }
      });
    });
}

export async function proposeScopedEdit(
  input: {
    userId: string;
    slides: Slide[];
    scope: EditScope;
    instruction: string;
    /** The deck's source sentences, if it has a source document. */
    sentences: Sentence[] | null;
  },
  deps?: AiDeps,
): Promise<EditProposal> {
  const { fields, lockedCount } = selectFields(input.slides, input.scope);
  if (fields.length === 0) throw new ScopedEditError("Everything in this selection is locked. Unlock something to edit it with AI.");

  const byId = new Map((input.sentences ?? []).map((s) => [s.id, s]));
  const sourcesFor = (slide: Slide) => (slide.sourceRefs ?? []).map((id) => byId.get(id)).filter((s): s is Sentence => !!s);
  const scoped = inScope(input.slides, input.scope);
  const editableKeys = new Set(fields.map((f) => f.key));

  const prompt = scopedEditUserPrompt({
    instruction: input.instruction,
    outline: input.slides.map((s) => ("title" in s && s.title ? s.title : s.type.replaceAll("_", " "))),
    slides: scoped.map((slide) => ({
      number: input.slides.indexOf(slide) + 1,
      type: slide.type,
      readOnly: editablePaths(slide)
        .filter((p) => !editableKeys.has(fieldKey(slide.id, p)))
        .map((p) => ({ label: limitFor(slide.type, p)!.label, text: String(getField(slide, p)) })),
      sources: sourcesFor(slide).map((s) => s.text),
    })),
    editable: fields.map((f) => {
      const limit = limitFor(f.slide.type, f.path)!;
      return { key: f.key, label: limit.label, limit: `at most ${limit.max} ${limit.unit}`, text: String(getField(f.slide, f.path)) };
    }),
  });

  const result = await generateStructured(
    {
      userId: input.userId,
      action: "scoped_edit",
      // One field or slide is a small rewrite; the whole deck needs the stronger model.
      tier: input.scope.kind === "deck" ? "strong" : "cheap",
      schema: editSchemaFor(fields, sourcesFor),
      system: SCOPED_EDIT_SYSTEM,
      prompt,
      maxTokens: input.scope.kind === "deck" ? 16000 : 4000,
    },
    deps,
  );

  const byKey = new Map(fields.map((f) => [f.key, f]));
  const changes: ProposedChange[] = [];
  for (const edit of result.data.edits) {
    const f = byKey.get(edit.key)!;
    const before = String(getField(f.slide, f.path));
    // Same checks as typing it by hand (limits, schema).
    const applied = applyField(f.slide, f.path, edit.text);
    if (!applied.ok || !applied.changed) continue;
    changes.push({ slideId: f.slide.id, path: f.path, label: limitFor(f.slide.type, f.path)!.label, before, after: normalizeText(edit.text) });
  }
  return { changes, lockedCount, costUsd: result.costUsd, promptVersion: SCOPED_EDIT_PROMPT_VERSION };
}
