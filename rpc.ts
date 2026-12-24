// RPC contract for syncing Project sidebar state through an OpenCode server.

import { Rpc } from "@opencode/plugin/rpc";

const entrySchema = {
  type: "object",
  properties: {
    updatedAt: { type: "number" },
    device: { type: "string" },
    value: {},
  },
  required: ["updatedAt", "device", "value"],
  additionalProperties: false,
} as const;

const snapshotSchema = {
  type: "object",
  properties: {
    version: { type: "number" },
    revision: { type: "number" },
    stores: {
      type: "object",
      additionalProperties: entrySchema,
    },
  },
  required: ["version", "revision", "stores"],
  additionalProperties: false,
} as const;

export const ProjectSidebarSync = Rpc.define({
  id: "project-sidebar",
  methods: {
    getState: {
      input: { type: "object", additionalProperties: false },
      output: snapshotSchema,
    },
    putState: {
      input: {
        type: "object",
        properties: {
          device: { type: "string" },
          entries: { type: "object" },
        },
        required: ["device", "entries"],
        additionalProperties: false,
      },
      output: snapshotSchema,
    },
  },
  events: {},
});
