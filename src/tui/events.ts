export type TuiMessage =
  | { id: string; role: "user"; content: string }
  | { id: string; role: "assistant"; content: string; streaming?: boolean }
  | { id: string; role: "system"; content: string; tone?: "info" | "success" | "warning" | "error" };

export type ToolStatus = "running" | "done" | "error";

export interface TuiToolEvent {
  id: string;
  name: string;
  args: Record<string, unknown>;
  summary: string;
  status: ToolStatus;
  outputPreview?: string;
}

export type TuiTranscriptItem =
  | { type: "message"; message: TuiMessage }
  | { type: "tool"; tool: TuiToolEvent };
