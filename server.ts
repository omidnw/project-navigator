// OpenCode server half: exposes the Project sidebar sync RPC backed by a JSON snapshot file.

import { Plugin } from "@opencode/plugin";
import { ProjectSidebarSync } from "./rpc";
import { createSyncFileStore, createSyncRpcHandlers, syncFilePath } from "./src/server-sync";

export default Plugin.define({
  id: "project-sidebar",
  async setup(ctx: any) {
    const store = createSyncFileStore(syncFilePath());
    const handlers = createSyncRpcHandlers(store);
    await ctx.rpc.register(ProjectSidebarSync, {
      getState: (input: unknown) => handlers.getState(input),
      putState: (input: unknown) => handlers.putState(input),
    });
  },
});
