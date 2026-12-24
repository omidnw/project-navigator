// Minimal server-plugin API declarations used to typecheck the hybrid server half.

declare module "@opencode/plugin" {
  export const Plugin: {
    define<P>(plugin: P): P;
  };
}

declare module "@opencode/plugin/rpc" {
  export const Rpc: {
    define<D>(definition: D): D;
  };
}
