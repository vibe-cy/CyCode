# Ink TUI Design

## Goal

Make CyCode's default interactive mode feel like a real coding agent by replacing the readline REPL with a polished Ink-based TUI. One-shot usage through `cycode -p/--prompt` and `cycode -m/--message` must keep plain stdout behavior for scripting and CI.

## User Experience

CyCode opens into a Claude Code-style terminal interface:

- A compact top status bar shows `CyCode`, active model, working directory, token count, and session state.
- The main region is a scrollable chat transcript with distinct user and assistant blocks.
- Tool calls appear inline as compact rows with status, tool name, key arguments, and short result summary.
- Tool calls default to collapsed rows; failed calls expand enough to show the useful error.
- The bottom input area stays anchored and supports normal commands plus multi-line task input.

The interface should avoid dashboard-heavy panels. The primary visual hierarchy is the conversation, with tool work shown as precise operational traces.

## Layout

Default interactive layout:

```text
╭ CyCode · qwen3.6-plus · /repo/CyCode · 12.4k tokens ╮
│                                                       │
│  You                                                  │
│  给 agent.ts 加上 session resume                       │
│                                                       │
│  CyCode                                               │
│  我先检查入口和 session 模块。                          │
│                                                       │
│  ▸ read_file src/cli.ts                 done · 4.2 KB  │
│  ▸ read_file src/session.ts             done · 2.1 KB  │
│  ▸ edit_file src/cli.ts                 done · +18/-2  │
│                                                       │
│  已接入 --resume，并保留 --prompt one-shot 行为。       │
│                                                       │
╰───────────────────────────────────────────────────────╯
  > 输入任务，Enter 发送，/help 查看命令
```

Narrow terminals should drop nonessential status-bar fields first: full working directory becomes basename, then token count hides, then session state hides.

## Interaction

Commands remain compatible with the current REPL:

- `/help`
- `/reset`
- `/model`
- `/model <name>`
- `/tokens`
- `/compact`
- `/diff`
- `/save`
- `/sessions`
- `quit`, `exit`, `/quit`, `/exit`

Input behavior:

- `Enter` submits.
- A trailing backslash continues multi-line input.
- While the agent is running, the input area shows a busy state and does not accept a second task.
- Streaming assistant tokens append into the active assistant block.
- Tool calls update from `running` to `done` or `error`.

## Architecture

Add a new `src/tui/` layer:

- `src/tui/app.tsx`: owns UI state, command handling, and agent event wiring.
- `src/tui/components/status-bar.tsx`: top status line.
- `src/tui/components/message-list.tsx`: transcript rendering.
- `src/tui/components/tool-call-row.tsx`: collapsed tool status rows.
- `src/tui/components/prompt-input.tsx`: bottom input line and multi-line composition.
- `src/tui/events.ts`: typed UI event model.

Keep the existing runtime core:

- `src/cli.ts` decides whether to run one-shot stdout mode or interactive TUI mode.
- `src/agent.ts` remains the owner of LLM/tool execution.
- `src/repl.ts` can either become a small compatibility wrapper around the TUI or remain as a fallback if Ink cannot start.

## Agent Event Model

Extend `Agent.run()` with optional callbacks while preserving the current signature:

- `onToken(token: string)`
- `onToolStart(event)`
- `onToolDone(event)`
- `onToolError(event)`

The existing `onTool(name, args)` compatibility callback remains supported. TUI should use the richer callbacks to render status transitions.

Event fields:

- `id`: tool call id or generated fallback
- `name`: tool name
- `args`: parsed JSON arguments
- `summary`: short human-readable argument summary
- `outputPreview`: first useful output line or truncated error
- `status`: `running`, `done`, or `error`

## Dependencies

Add:

- `ink`
- `react`
- `ink-text-input`

Add dev dependencies if required by TypeScript:

- `@types/react`

No app framework, bundler, or full-screen dashboard library is needed.

## Error Handling

- If Ink rendering fails before the first frame, fall back to the current text REPL with a concise warning.
- If an agent call fails, render an error assistant block and re-enable input.
- If terminal width is too narrow, collapse tool arguments and shorten status bar fields.
- If stdin is not a TTY, `cli.ts` should prefer one-shot usage and avoid launching the TUI.

## Testing

Use focused tests rather than snapshot-heavy terminal rendering:

- Unit test command handling logic for `/tokens`, `/model`, `/diff`, and `/reset`.
- Unit test tool event formatting and truncation.
- Build test must compile `.tsx` files.
- Existing context/session/tool tests must continue to pass.

Manual smoke checks:

- `npm test`
- `npm run build`
- `node dist/cli.js --help`
- `node dist/cli.js -p "..."` still streams plain stdout
- `node dist/cli.js` opens the TUI in a TTY

## Non-Goals

- No side panel or IDE-like dashboard in the first version.
- No mouse support.
- No persistent scrollback storage beyond existing session save/load.
- No markdown renderer beyond readable plain terminal formatting.
- No changes to one-shot output semantics.
