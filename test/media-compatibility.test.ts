import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import * as simple from "../lib/simple.ts";
import * as comfy from "../lib/comfy.ts";
import * as face from "../lib/face.ts";
import { setupGraph, inspectSetup } from "../lib/setup.ts";

test("a long high-resolution source starts with a short part while short clips keep their full length", () => {
  assert.deepEqual(simple.initialSection(125, 1920, 1080), { start: 0, length: 6 });
  assert.deepEqual(simple.initialSection(7, 1920, 1080), { start: 0, length: 7 });
  assert.equal(simple.largeSourcePart(125, 1920, 1080), true);
  assert.equal(simple.largeSourcePart(6, 1920, 1080), false);
});

test("mask setup checks the same centre crop as custom Simple generation", async () => {
  const source = await comfy.loadGraph("mask");
  const resolution = { width: 480, height: 864 };
  const result = setupGraph(source, { kind: "mask", hatFix: false, margin: "normal", target: "person", resolution });
  assert.equal(result.custom_size.inputs.crop, "center");
  assert.equal(result.custom_size.inputs.width, 480);
  assert.equal(result.custom_size.inputs.height, 864);
  assert.equal(Object.values(result).some((node) => Object.values(node.inputs).some((link) => simple.isLink(link) && link[0] === "custom_size")), true);
});

test("each existing soundtrack consumer uses the fallback for soundless inputs", async () => {
  const pictureGraphs = await Promise.all(["motion", "solar"].map(async (mode) => JSON.parse(await readFile(new URL(`../workflows/picture/from_picture_${mode}_flux3.api.json`, import.meta.url), "utf8")) as simple.ApiGraph));
  for (const graph of [await comfy.loadGraph("simple"), ...pictureGraphs]) {
    const readers = Object.values(graph).filter((node) => node.class_type === "H3SoundtrackOrSilence");
    assert.ok(readers.length > 0);
    for (const node of Object.values(graph)) if (node.class_type !== "H3SoundtrackOrSilence") {
      assert.equal(Object.values(node.inputs).some((link) => simple.isLink(link) && link[1] === 2 && graph[link[0]]?.class_type === "VHS_LoadVideo"), false);
    }
  }
});

test("face workflow matches installed enum and model paths without hiding missing weights", async () => {
  const graph = await comfy.loadGraph("face");
  const registry = { H3FaceTrackCrop: { input: { required: {
    select: [["largest_face"]], detector: [["face_yolov8m.pt"]], fallback_detector: [["segm/person_yolov8m-seg.pt"]],
  } } } };
  face.matchFaceNodeOptions(graph, registry.H3FaceTrackCrop.input);
  assert.equal(graph["7"].inputs.select, "largest_face");
  assert.equal(graph["7"].inputs.detector, "face_yolov8m.pt");
  assert.equal(graph["6"].inputs.fallback_detector, "segm/person_yolov8m-seg.pt");
  assert.equal(graph["7"].inputs.fallback_detector, "none");
  assert.deepEqual(inspectSetup(await comfy.loadGraph("face"), registry).models, []);
  registry.H3FaceTrackCrop.input.required.detector[0] = ["unrelated.pt"];
  assert.equal(inspectSetup(await comfy.loadGraph("face"), registry).models.length, 1);
});
