"use client";

import { ThreadPrimitive, useAuiState } from "@assistant-ui/react";
import { useMemo, useRef, useState } from "react";
import { Virtuoso } from "react-virtuoso";
import { useShallow } from "zustand/shallow";
import { ChatMessage } from "@/components/chat-message";
import { useLoadOlderMessages } from "@/lib/custom-chat-runtime";
const EmptyState = () => (
  // ThreadPrimitive.Empty 只在当前 thread 没有消息时渲染空状态。
  <ThreadPrimitive.Empty>
    <div className="mx-auto flex max-w-xl flex-1 flex-col justify-center gap-3 px-4 text-center">
      <h1 className="text-3xl font-semibold tracking-normal">
        Streamdown Chat
      </h1>
      <p className="text-muted-foreground text-sm">
        自定义 runtime 已接好，支持图片和文本类附件，不依赖官方 AI SDK。
      </p>
    </div>
  </ThreadPrimitive.Empty>
);

export const MessageList = () => {
  const [scrollParent, setScrollParent] = useState<HTMLDivElement | null>(null);
  // useAuiState 从 assistant-ui thread 状态里取消息 id，列表虚拟化只关心 id 数组变化。
  const messages = useAuiState(useShallow((state) => state.thread.messages));
  const messageComponents = useMemo(() => ({ Message: ChatMessage }), []);
  const loadOlderMessages = useLoadOlderMessages();
  const canLoadOlderRef = useRef(true);
  return (
    // ThreadPrimitive.Viewport 注册聊天滚动区域，ScrollToBottom 和底部 footer 会依赖这个 viewport。
    <ThreadPrimitive.Viewport
      className="flex min-h-0 flex-1 flex-col overflow-y-auto"
      ref={setScrollParent}
    >
      <EmptyState />
      <div className="mx-auto w-full max-w-3xl px-4 py-6">
        <Virtuoso
          className="w-full"
          data={messages}
          customScrollParent={scrollParent ?? undefined}
          computeItemKey={(_, message) => message.id}
          followOutput="auto"
          atTopStateChange={(atTop) => {
            if (!atTop) {
              canLoadOlderRef.current = true;
            }
          }}
          startReached={() => {
            // 这里先留给历史消息分页；接入后在这里拉取更老的消息并 prepend。
            console.log("startReached");
            // 模拟拉取更老的消息
            if (!canLoadOlderRef.current) return;
            canLoadOlderRef.current = false;
            loadOlderMessages();
          }}
          itemContent={(index) => (
            <div className="min-h-px pb-5">
              <ThreadPrimitive.MessageByIndex
                components={messageComponents}
                index={index}
              />
            </div>
          )}
        />
      </div>
    </ThreadPrimitive.Viewport>
  );
};
