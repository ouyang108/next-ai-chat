"use client";

import {
  type AppendMessage,
  AssistantRuntimeProvider,
  type ThreadAssistantMessage,
  type ThreadMessage,
  type ThreadUserMessage,
  useExternalStoreRuntime,
} from "@assistant-ui/react";
import { useCallback, useMemo, useState } from "react";
import { CustomAttachmentAdapter } from "@/lib/custom-attachment-adapter";

type CustomChatRuntimeProviderProps = {
  children: React.ReactNode;
};

type UserAppendMessage = AppendMessage & {
  role: "user";
  content: ThreadUserMessage["content"];
  attachments?: ThreadUserMessage["attachments"];
};

const metadata = {
  custom: {},
};

const isUserAppendMessage = (
  message: AppendMessage,
): message is UserAppendMessage => message.role === "user";

const createUserMessage = (message: UserAppendMessage): ThreadUserMessage => (
  console.log(message);
return {

  id: crypto.randomUUID(),
  role: "user",
  createdAt: new Date(),
  content: message.content,
  attachments: message.attachments ?? [],
  metadata,
});

const createAssistantMessage = (text: string): ThreadAssistantMessage => ({
  id: crypto.randomUUID(),
  role: "assistant",
  createdAt: new Date(),
  content: [{ type: "text", text }],
  status: { type: "complete", reason: "stop" },
  metadata: {
    ...metadata,
    unstable_state: null,
    unstable_annotations: [],
    unstable_data: [],
    steps: [],
  },
});

const createStreamingAssistantMessage = (
  id: string,
): ThreadAssistantMessage => ({
  id,
  role: "assistant",
  createdAt: new Date(),
  content: [{ type: "text", text: "" }],
  status: { type: "running" },
  metadata: {
    ...metadata,
    unstable_state: null,
    unstable_annotations: [],
    unstable_data: [],
    steps: [],
  },
});

const getPlainText = (message: ThreadUserMessage) => {
  return message.content
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("\n");
};

const getMessageText = (message: ThreadMessage) => {
  return message.content
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("\n");
};

const toChatContext = (messages: ThreadMessage[], userMessage: ThreadUserMessage) =>
  [...messages, userMessage]
    .map((message) => {
      if (message.role !== "user" && message.role !== "assistant") return null;

      const content = getMessageText(message);
      if (!content) return null;

      return {
        role: message.role,
        content,
      };
    })
    .filter((message): message is { role: "user" | "assistant"; content: string } =>
      message !== null,
    );

export function CustomChatRuntimeProvider({
  children,
}: CustomChatRuntimeProviderProps) {
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [isRunning, setIsRunning] = useState(false);

  const onNew = useCallback(
    async (appendMessage: AppendMessage) => {
      if (!isUserAppendMessage(appendMessage)) return;

      const userMessage = createUserMessage(appendMessage);
      const assistantMessageId = crypto.randomUUID();

      setMessages((current) => [
        ...current,
        userMessage,
        createStreamingAssistantMessage(assistantMessageId),
      ]);
      setIsRunning(true);

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: getPlainText(userMessage),
            messages: toChatContext(messages, userMessage),
            attachments: userMessage.attachments.map((attachment) => ({
              name: attachment.name,
              type: attachment.type,
              contentType: attachment.contentType,
              content: attachment.content,
            })),
          }),
        });

        if (!response.ok) {
          throw new Error(`Chat request failed: ${response.status}`);
        }

        if (!response.body) {
          throw new Error("响应没有可读流。");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let assistantText = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          assistantText += decoder.decode(value, { stream: true });
          setMessages((current) =>
            current.map((message) =>
              message.id === assistantMessageId
                ? {
                  ...message,
                  content: [{ type: "text", text: assistantText }],
                }
                : message,
            ),
          );
        }

        assistantText += decoder.decode();
        setMessages((current) =>
          current.map((message) =>
            message.id === assistantMessageId
              ? {
                ...message,
                content: [
                  {
                    type: "text",
                    text: assistantText || "接口没有返回 text 字段。",
                  },
                ],
              }
              : message,
          ),
        );
      } catch (error) {
        const text =
          error instanceof Error ? error.message : "发送失败，发生未知错误。";
        setMessages((current) =>
          current.map((message) =>
            message.id === assistantMessageId
              ? createAssistantMessage(`请求失败：${text}`)
              : message,
          ),
        );
      } finally {
        setIsRunning(false);
      }
    },
    [messages],
  );

  const runtime = useExternalStoreRuntime({
    messages,
    isRunning,
    setMessages: (nextMessages) => setMessages([...nextMessages]),
    onNew,
    adapters: {
      attachments: useMemo(() => new CustomAttachmentAdapter(), []),
    },
  });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      {children}
    </AssistantRuntimeProvider>
  );
}
