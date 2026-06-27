import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "fs";
import { homedir } from "os";
import { join, resolve } from "path";
import type { ChatMessage } from "./types.js";

const SAFE_SESSION_RE = /[^A-Za-z0-9._-]+/g;

function sessionsDir(): string {
  return join(process.env.CYCODE_HOME || join(homedir(), ".cycode"), "sessions");
}

function newSessionId(): string {
  const ts = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 15);
  return `session_${ts}_${Math.random().toString(16).slice(2, 10)}`;
}

function normalizeSessionId(sessionId?: string): string {
  if (!sessionId) return newSessionId();
  let name = sessionId.trim().replace(/\\/g, "/").split("/").pop() ?? "";
  name = name.replace(SAFE_SESSION_RE, "-").replace(/^[-._]+|[-._]+$/g, "");
  return name || newSessionId();
}

function sessionPath(sessionId: string): string {
  const dir = resolve(sessionsDir());
  const path = resolve(dir, `${normalizeSessionId(sessionId)}.json`);
  if (resolve(path, "..") !== dir) throw new Error("Invalid session id");
  return path;
}

export function saveSession(messages: ChatMessage[], model: string, sessionId?: string): string {
  mkdirSync(sessionsDir(), { recursive: true });
  const id = normalizeSessionId(sessionId);
  const data = {
    id,
    model,
    saved_at: new Date().toISOString().replace("T", " ").slice(0, 19),
    messages,
  };
  writeFileSync(sessionPath(id), JSON.stringify(data, null, 2), "utf8");
  return id;
}

export function loadSession(sessionId: string): [ChatMessage[], string] | null {
  const path = sessionPath(sessionId);
  if (!existsSync(path)) return null;
  const data = JSON.parse(readFileSync(path, "utf8")) as { messages: ChatMessage[]; model: string };
  return [data.messages, data.model];
}

export function listSessions(): Array<{ id: string; model: string; saved_at: string; preview: string }> {
  if (!existsSync(sessionsDir())) return [];

  const files = readdirSync(sessionsDir())
    .filter((file) => file.endsWith(".json"))
    .sort()
    .reverse();

  const sessions = [];
  for (const file of files) {
    try {
      const data = JSON.parse(readFileSync(join(sessionsDir(), file), "utf8")) as {
        id?: string;
        model?: string;
        saved_at?: string;
        messages?: Array<{ role?: string; content?: string }>;
      };
      let preview = "";
      for (const message of data.messages ?? []) {
        if (message.role === "user" && message.content) {
          preview = message.content.slice(0, 80);
          break;
        }
      }
      sessions.push({
        id: data.id ?? file.replace(/\.json$/, ""),
        model: data.model ?? "?",
        saved_at: data.saved_at ?? "?",
        preview,
      });
    } catch {
      continue;
    }
  }
  return sessions.slice(0, 20);
}
