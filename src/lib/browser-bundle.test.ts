import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(process.cwd(), "src");
/** The server's side of the services: it calls the backend and maps its records. */
const SERVER_FILES = ["frontend-service", "properties", "projects", "home", "activity", "compare-listings", "realtors", "listing-index", "project-mapper", "property-mapper"].map((name) => `services/${name}.ts`);

/** The project files a file always loads: its top-level imports, without types and `import()`. */
function topLevelImports(file: string): string[] {
  const code = readFileSync(file, "utf8");
  return [...code.matchAll(/^(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?"([^"]+)"/gm)].flatMap(([, path]) => {
    const base = path.startsWith("@/") ? join(SRC, path.slice(2)) : path.startsWith(".") ? resolve(dirname(file), path) : undefined;
    const found = base && [`${base}.ts`, `${base}.tsx`, join(base, "index.ts"), base].find((candidate) => /\.tsx?$/.test(candidate) && existsSync(candidate));
    return found ? [found] : [];
  });
}

/** Every project file that loads with `entry`, and the file that brought each one in. */
function loadedWith(entry: string) {
  const from = new Map<string, string>([[entry, ""]]);
  for (const file of from.keys()) for (const next of topLevelImports(file)) if (!from.has(next)) from.set(next, file);
  return new Map([...from].map(([file, by]) => [relative(SRC, file).replaceAll("\\", "/"), relative(SRC, by).replaceAll("\\", "/")]));
}

describe("what every page's JavaScript contains (performance audit PERF-95)", () => {
  it.each(["app/providers.tsx", "lib/queries.ts"])("%s doesn't bring the server's side of the services along", (entry) => {
    const files = loadedWith(join(SRC, entry));
    expect(files.has("services/property-requests.ts")).toBe(true);
    expect(SERVER_FILES.filter((file) => files.has(file)).map((file) => `${file} (from ${files.get(file)})`)).toEqual([]);
  });
});
