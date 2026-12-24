// Minimal Node builtin declarations for the server-half sync store (GUI typecheck has no Node types).

declare const process: {
  env: Record<string, string | undefined>;
  pid: number;
};

declare module "node:fs/promises" {
  export function mkdir(path: string, options?: { recursive?: boolean }): Promise<unknown>;
  export function readFile(path: string, encoding: string): Promise<string>;
  export function rename(oldPath: string, newPath: string): Promise<void>;
  export function writeFile(path: string, data: string, encoding: string): Promise<void>;
}

declare module "node:path" {
  const path: {
    dirname(path: string): string;
    join(...parts: string[]): string;
  };
  export default path;
}

declare module "node:os" {
  const os: { homedir(): string };
  export default os;
}
