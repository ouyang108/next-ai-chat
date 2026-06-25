"use client";

import {
  type AppendMessage,
  AssistantRuntimeProvider,
  type ThreadAssistantMessage,
  type ThreadMessage,
  type ThreadUserMessage,
  useExternalStoreRuntime,
} from "@assistant-ui/react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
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

const LoadOlderMessagesContext = createContext<(() => void) | null>(null);

export const useLoadOlderMessages = () => {
  const loadOlderMessages = useContext(LoadOlderMessagesContext);

  if (!loadOlderMessages) {
    throw new Error(
      "useLoadOlderMessages must be used within CustomChatRuntimeProvider.",
    );
  }

  return loadOlderMessages;
};

const createMockMessage = (turn: number, createdAt: Date): ThreadMessage => {
  const isUser = turn % 2 === 0;
  const label = turn > 0 ? `第 ${turn} 条测试消息` : `更早的测试消息 ${Math.abs(turn)}`;
  const text =
    turn % 3 === 0
      ? `${label}。\n\n这是一段更长的内容，用来制造不同高度的消息气泡，方便测试虚拟列表在快速滚动时的表现。`
      : `${label}。`;

  return {
    id: `mock-${turn}`,
    role: isUser ? "user" : "assistant",
    createdAt,
    content: [{ type: "text", text }],
    metadata,
    ...(isUser
      ? { attachments: [] }
      : { status: { type: "complete", reason: "stop" as const } }),
  } as ThreadMessage;
};

const createMockMessages = (): ThreadMessage[] =>
  Array.from({ length: 48 }, (_, index) => {
    const turn = index + 1;
    return createMockMessage(
      turn,
      new Date(Date.now() - (48 - turn) * 60_000),
    );
  });

const createOlderMockMessages = (
  oldestTurn: number,
  oldestCreatedAt: Date,
): ThreadMessage[] =>
  Array.from({ length: 5 }, (_, index) => {
    const turn = oldestTurn - 5 + index;

    return createMockMessage(
      turn,
      new Date(oldestCreatedAt.getTime() - (5 - index) * 60_000),
    );
  });

// 发给 /api/chat 的附件结构，只携带文件引用，不携带原始文件内容或 base64。
type ChatAttachment = {
  name?: string;
  type?: string;
  contentType?: string;
  fileId?: string;
  url?: string;
  size?: string;
};

const isUserAppendMessage = (
  message: AppendMessage,
): message is UserAppendMessage => message.role === "user";

const createUserMessage = (message: UserAppendMessage): ThreadUserMessage => ({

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

// 附件引用会存进 assistant-ui 的消息内容里用于 UI 状态管理，
// 但不能混进发给模型的自然语言提示词里。
const attachmentReferencePattern = /<attachment\s+[^>]*\/>/g;

const stripAttachmentReferences = (text: string) =>
  text.replace(attachmentReferencePattern, "").trim();

// 提取 CustomAttachmentAdapter 写入的服务端上传引用。
const getAttribute = (text: string, name: string) =>
  text.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

const getAttachmentReference = (attachment: ThreadUserMessage["attachments"][number]) => {
  const text = attachment.content
    ?.filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("\n");

  if (!text) return {};

  return {
    fileId: getAttribute(text, "fileId"),
    url: getAttribute(text, "url"),
    size: getAttribute(text, "size"),
  };
};

const getPlainText = (message: ThreadUserMessage) => {
  // 用户可见文本发给 LLM；附件标记改由 getChatAttachments 单独处理。
  return stripAttachmentReferences(
    message.content
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n"),
  );
};

const getMessageText = (message: ThreadMessage) => {
  // 聊天历史只保留对话文本，不把上传元数据塞进上下文。
  return stripAttachmentReferences(
    message.content
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n"),
  );
};

const getChatAttachments = (
  attachments: ThreadUserMessage["attachments"],
): ChatAttachment[] =>
  // 附件元数据单独发送，后端可以自行决定读取、摘要、索引或忽略文件。
  attachments.map((attachment) => ({
    name: attachment.name,
    type: attachment.type,
    contentType: attachment.contentType,
    ...getAttachmentReference(attachment),
  }));

// 从当前本地消息状态构造 DeepSeek 上下文。
// 系统提示词只放在服务端，不放进浏览器状态。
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
  const [messages, setMessages] = useState<ThreadMessage[]>(() =>
    createMockMessages(),
  );
  const [isRunning, setIsRunning] = useState(false);
  const oldestMockTurnRef = useRef(1);

  const loadOlderMessages = useCallback(() => {
    setMessages((current) => {
      const oldestMessage = current[0];
      const oldestCreatedAt = oldestMessage?.createdAt ?? new Date();
      const olderMessages = createOlderMockMessages(
        oldestMockTurnRef.current,
        oldestCreatedAt,
      );

      oldestMockTurnRef.current -= olderMessages.length;

      return [...olderMessages, ...current];
    });
  }, []);

  const onNew = useCallback(
    async (appendMessage: AppendMessage) => {
      if (!isUserAppendMessage(appendMessage)) return;

      const userMessage = createUserMessage(appendMessage);
      const assistantMessageId = crypto.randomUUID();

      // 先插入一条空 assistant 消息，后续流式片段可以用稳定 id 原地更新。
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
            attachments: getChatAttachments(userMessage.attachments),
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

        // 读取 /api/chat 的 text/plain 流，并逐步更新 assistant 消息。
        // Streamdown 会渲染这些尚未完成的 markdown。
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

  // useExternalStoreRuntime 把我们自己维护的 messages/isRunning/onNew
  // 适配成 assistant-ui 可以消费的 runtime。
  const runtime = useExternalStoreRuntime({
    messages,
    isRunning,
    setMessages: (nextMessages) => setMessages([...nextMessages]),
    onNew,
    adapters: {
      // attachments adapter 定义 composer 添加/发送/移除附件时的处理方式。
      attachments: useMemo(() => new CustomAttachmentAdapter(), []),
    },
  });

  return (
    // AssistantRuntimeProvider 把 runtime 放进 React 上下文，Thread/Composer primitives 都从这里读取状态。
    <LoadOlderMessagesContext.Provider value={loadOlderMessages}>
      <AssistantRuntimeProvider runtime={runtime}>
        {children}
      </AssistantRuntimeProvider>
    </LoadOlderMessagesContext.Provider>
  );
}
