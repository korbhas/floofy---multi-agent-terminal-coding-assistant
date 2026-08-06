import { Box, Text, useApp, useInput } from "ink";
import React, { useCallback, useEffect, useRef, useState } from "react";
import type { RoleName } from "../agents/roles.js";
import type { AgentConfig } from "../config.js";
import type { PermissionRequest } from "../permissions.js";
import { createSession, type Session } from "../session.js";

type HistoryItem =
  | { kind: "user"; text: string }
  | { kind: "assistant"; text: string }
  | { kind: "tool"; toolName: string }
  | { kind: "subagent"; role: RoleName; brief: string; summary?: string }
  | { kind: "error"; text: string };

export function App({ config }: { config: AgentConfig }) {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState("");
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<PermissionRequest | null>(null);
  const resolverRef = useRef<((approved: boolean) => void) | null>(null);
  const { exit } = useApp();

  const approvalPrompt = useCallback((request: PermissionRequest) => {
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setConfirmRequest(request);
    });
  }, []);

  useEffect(() => {
    createSession(config, approvalPrompt)
      .then(setSession)
      .catch((err) => setInitError(err instanceof Error ? err.message : String(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = useCallback(
    async (message: string) => {
      if (!session) return;
      setHistory((h) => [...h, { kind: "user", text: message }]);
      setBusy(true);
      setStreaming("");
      let assistantText = "";

      try {
        await session.runTurn(message, {
          onTextDelta: (delta) => {
            assistantText += delta;
            setStreaming(assistantText);
          },
          onToolCall: (toolName) => {
            setHistory((h) => [...h, { kind: "tool", toolName }]);
          },
          onSubagentStart: (role, brief) => {
            setHistory((h) => [...h, { kind: "subagent", role, brief }]);
          },
          onSubagentEnd: (role, summary) => {
            setHistory((h) => {
              const next = [...h];
              for (let i = next.length - 1; i >= 0; i--) {
                const item = next[i];
                if (item.kind === "subagent" && item.role === role && !item.summary) {
                  next[i] = { ...item, summary };
                  break;
                }
              }
              return next;
            });
          },
        });
        if (assistantText) {
          setHistory((h) => [...h, { kind: "assistant", text: assistantText }]);
        }
      } catch (err) {
        setHistory((h) => [
          ...h,
          { kind: "error", text: err instanceof Error ? err.message : String(err) },
        ]);
      } finally {
        setStreaming("");
        setBusy(false);
      }
    },
    [session]
  );

  useInput((char, key) => {
    if (confirmRequest) {
      if (char.toLowerCase() === "y") {
        setConfirmRequest(null);
        resolverRef.current?.(true);
        resolverRef.current = null;
      } else if (char.toLowerCase() === "n" || key.return) {
        setConfirmRequest(null);
        resolverRef.current?.(false);
        resolverRef.current = null;
      }
      return;
    }

    if (key.ctrl && char === "c") {
      exit();
      return;
    }

    if (busy || !session) return;

    if (key.return) {
      const message = input.trim();
      if (!message) return;
      setInput("");
      void submit(message);
      return;
    }
    if (key.backspace || key.delete) {
      setInput((s) => s.slice(0, -1));
      return;
    }
    if (!key.ctrl && !key.meta && !key.upArrow && !key.downArrow && char) {
      setInput((s) => s + char);
    }
  });

  return (
    <Box flexDirection="column">
      <Text color="cyan" bold>
        floofy — multi-agent terminal coding assistant
      </Text>
      {initError && <Text color="red">Failed to start: {initError}</Text>}
      {!session && !initError && <Text color="gray">Starting session…</Text>}
      {history.map((item, i) => (
        <HistoryLine key={i} item={item} />
      ))}
      {streaming && <Text>{streaming}</Text>}
      {confirmRequest && (
        <Box borderStyle="round" borderColor="yellow" paddingX={1}>
          <Text color="yellow">
            {confirmRequest.toolName}: {confirmRequest.description} — allow? [y/N]
          </Text>
        </Box>
      )}
      {!confirmRequest && (
        <Box>
          <Text color={busy ? "gray" : "cyan"}>{"> "}</Text>
          <Text>{input}</Text>
          {!busy && <Text color="gray">█</Text>}
          {busy && <Text color="gray"> working…</Text>}
        </Box>
      )}
    </Box>
  );
}

function HistoryLine({ item }: { item: HistoryItem }) {
  switch (item.kind) {
    case "user":
      return (
        <Text>
          <Text color="cyan" bold>
            {"> "}
          </Text>
          {item.text}
        </Text>
      );
    case "assistant":
      return <Text>{item.text}</Text>;
    case "tool":
      return <Text color="gray">{`  ↳ ${item.toolName}`}</Text>;
    case "subagent":
      return (
        <Box flexDirection="column">
          <Text color="magenta">{`  ↳ task(${item.role}): ${truncate(item.brief, 80)}`}</Text>
          {item.summary && <Text color="gray">{`    ${truncate(item.summary, 200)}`}</Text>}
        </Box>
      );
    case "error":
      return <Text color="red">{`Error: ${item.text}`}</Text>;
  }
}

function truncate(text: string, max: number): string {
  const singleLine = text.replace(/\s+/g, " ").trim();
  return singleLine.length > max ? `${singleLine.slice(0, max)}…` : singleLine;
}
