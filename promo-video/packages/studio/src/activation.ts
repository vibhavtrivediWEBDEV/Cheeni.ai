import { assertAttributes, assertEmptyElement, canonicalize, createMarkupSurfaceHostFacet, sameType, sealGraphFragment, textAttribute } from "@hypit/hypit/author-kit";
import type { ComponentPackage, ModuleManifest, StructuredSurfaceHandler, TypeRef } from "@hypit/hypit/author-kit";
import { compositionTypes } from "@hypit/hypit/composition";
import { timelineTypes } from "@hypit/hypit/timeline";
import { spatialTypes } from "@hypit/hypit/spatial";
import { temporalTypes } from "@hypit/hypit/temporal";
import { createTemporalWindowProjection, resolveTemporalContext, temporalContextAttributeVocabulary, temporalWindowAttributeNames, temporalWindowAttributeVocabulary } from "@hypit/hypit/temporal-markup";
import { renderStudio } from "./render.js";
import type { SceneOptions } from "./render.js";
import type { Timeline } from "@hypit/hypit/timeline";
import type { CanvasSpace } from "@hypit/hypit/spatial";
import type { TemporalWindow } from "@hypit/hypit/temporal";

const module = { name: "@smartyai/podcast-scene", version: "1" } as const;
const optionsType: TypeRef = { module, name: "Options" };
const producer = { module, name: "render" };
export const manifest: ModuleManifest = {
  format: "hypit.module@1", ...module,
  dependencies: [compositionTypes.visualTrack, timelineTypes.track, spatialTypes.canvas, temporalTypes.window].map(type => ({ module: type.module })),
  types: [{ name: "Options" }], capabilities: [],
  producers: [{ name: "render", inputs: [
    { name: "timeline", type: timelineTypes.track }, { name: "canvas", type: spatialTypes.canvas },
    { name: "window", type: temporalTypes.window }, { name: "options", type: optionsType },
  ], outputs: [{ name: "track", type: compositionTypes.visualTrack }], needs: [] }],
};
const inline = <T>(record: { value: { kind: string; value?: unknown } } | undefined): T => {
  if (record?.value.kind !== "inline") throw new Error("Studio inputs must be inline.");
  return record.value.value as T;
};
const value = (data: unknown) => ({ kind: "inline" as const, value: canonicalize(data) });
const component: ComponentPackage = { producers: [{ producer, handler: ({ inputs }) => ({
  outputs: { track: value(renderStudio(inline<Timeline>(inputs.timeline), inline<CanvasSpace>(inputs.canvas),
    inline<TemporalWindow>(inputs.window), inline<SceneOptions>(inputs.options))) }, needs: {},
}) }] };

const decodeSurface: StructuredSurfaceHandler = ({ element, resolveReference }) => {
  assertAttributes(element, ["id", "timeline", "canvas", ...temporalWindowAttributeNames]);
  assertEmptyElement(element);
  const id = textAttribute(element, "id");
  const context = resolveTemporalContext({ element, resolveReference });
  const window = createTemporalWindowProjection({ id: `${id}.window`, subjectId: id, element, ...context, resolveReference });
  const canvasRaw = element.attributes.canvas;
  if (typeof canvasRaw !== "object" || canvasRaw.kind !== "reference") throw new Error("canvas must be a reference.");
  const canvas = resolveReference(canvasRaw.path);
  if (!canvas || !sameType(canvas.type, spatialTypes.canvas)) throw new Error("canvas must reference a Canvas.");
  const options: SceneOptions = { id };
  const fragment = sealGraphFragment({
    inputs: [{ name: "timeline", type: timelineTypes.track }, { name: "canvas", type: spatialTypes.canvas },
      { name: "window", type: temporalTypes.window }, { name: "options", type: optionsType }],
    operations: [{ id: "render", producer, inputs: {
      timeline: { kind: "fragment-input", name: "timeline" }, canvas: { kind: "fragment-input", name: "canvas" },
      window: { kind: "fragment-input", name: "window" }, options: { kind: "fragment-input", name: "options" },
    }, result: { kind: "output", name: "track" } }],
    exports: [{ name: "track", type: compositionTypes.visualTrack,
      root: { kind: "fragment-operation", operation: "render" } }],
  });
  return { records: [...window.records, { id: `${id}.options`, type: optionsType, value: value(options), range: element.range }],
    fragments: [...window.fragments, fragment], components: [...window.components, {
      id, fragment: fragment.id, inputs: { timeline: context.timeline.ref, canvas: canvas.ref,
        window: window.ref, options: { kind: "record", id: `${id}.options` } },
      outputs: { track: `${id}.track` }, range: element.range,
    }], exports: [`${id}.track`] };
};
export const hypitPackage = { format: "hypit.node-package@1" as const, modules: [{ manifest }], components: [component],
  hostFacets: [createMarkupSurfaceHostFacet({ module, declaration: {
    name: "studio", tag: "Studio", mode: "structured" as const,
    outputs: [compositionTypes.visualTrack, timelineTypes.track, temporalTypes.window, temporalTypes.instant,
      temporalTypes.windowSpec, temporalTypes.instantSpec, optionsType],
    vocabulary: { summary: "Illustrated two-host podcast scene with a mock product demo.",
      attributes: [...temporalContextAttributeVocabulary, ...temporalWindowAttributeVocabulary,
        { name: "id", kind: "expression" as const, required: true, summary: "Scene id" },
        { name: "canvas", kind: "expression" as const, required: true, summary: "Canvas" }],
      children: [], ports: [{ name: "track", type: compositionTypes.visualTrack, summary: "Podcast visuals" }],
      example: '<studio:Studio id="scene" timeline={animation.timeline} canvas={canvas} during="program"/>',
    } }, handler: decodeSurface })] };
export default hypitPackage;