import { describe, expect, it, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createSkillTools } from "@/lib/orchestrator/agents/skill-tools";

describe("createSkillTools", () => {
  let tmpDir: string;

  const execute = async <TInput>(run: unknown, input: TInput) => {
    if (typeof run !== "function") throw new Error("tool is not executable");
    return (run as (toolInput: TInput, options: object) => unknown)(input, {
      toolCallId: "test",
      messages: [],
      context: {},
    });
  };

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "skill-tools-test-"));
    fs.writeFileSync(path.join(tmpDir, "SKILL.md"), "# Test Skill\nHello");
    fs.mkdirSync(path.join(tmpDir, "references"), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, "references", "note.md"), "ref content");
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("read_file reads a file inside skill dir", async () => {
    const { file_read: readFile } = createSkillTools(tmpDir);
    const result = await execute(readFile.execute, { filePath: "SKILL.md" });
    expect(result).toContain("# Test Skill");
  });

  it("read_file reads nested files", async () => {
    const { file_read: readFile } = createSkillTools(tmpDir);
    const result = await execute(readFile.execute, { filePath: "references/note.md" });
    expect(result).toBe("ref content");
  });

  it("read_file returns error for missing file", async () => {
    const { file_read: readFile } = createSkillTools(tmpDir);
    const result = await execute(readFile.execute, { filePath: "nonexistent.md" });
    expect(result).toContain("错误");
  });

  it("read_file blocks path traversal", async () => {
    const { file_read: readFile } = createSkillTools(tmpDir);
    await expect(execute(readFile.execute, { filePath: "../../etc/passwd" })).rejects.toThrow("路径越界");
  });

  it("list_files lists root directory", async () => {
    const { list_files: listFiles } = createSkillTools(tmpDir);
    const result = await execute(listFiles.execute, {});
    expect(result).toContain("SKILL.md");
    expect(result).toContain("references/");
  });

  it("list_files lists subdirectory", async () => {
    const { list_files: listFiles } = createSkillTools(tmpDir);
    const result = await execute(listFiles.execute, { dirPath: "references" });
    expect(result).toContain("note.md");
  });

  it("list_files returns error for missing dir", async () => {
    const { list_files: listFiles } = createSkillTools(tmpDir);
    const result = await execute(listFiles.execute, { dirPath: "nope" });
    expect(result).toContain("错误");
  });
});
