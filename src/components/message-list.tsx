"use client";

import { ThreadPrimitive, useAuiState } from "@assistant-ui/react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useMemo, useRef } from "react";
import { useShallow } from "zustand/shallow";
import { ChatMessage } from "@/components/chat-message";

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
  const scrollParentRef = useRef<HTMLDivElement | null>(null);
  // useAuiState 从 assistant-ui thread 状态里取消息 id，列表虚拟化只关心 id 数组变化。
  const messageIds = useAuiState(
    useShallow((state) => state.thread.messages.map((message) => message.id)),
  );
  const messageComponents = useMemo(() => ({ Message: ChatMessage }), []);

  const virtualizer = useVirtualizer({
    count: messageIds.length,
    getScrollElement: () => scrollParentRef.current,
    getItemKey: (index) => messageIds[index] ?? index,
    estimateSize: () => 132,
    overscan: 8,
  });

  useEffect(() => {
    if (messageIds.length === 0) return;

    requestAnimationFrame(() => {
      virtualizer.scrollToIndex(messageIds.length - 1, {
        align: "end",
        behavior: "auto",
      });
    });
  }, [messageIds.length, virtualizer]);

  return (
    // ThreadPrimitive.Viewport 注册聊天滚动区域，ScrollToBottom 和底部 footer 会依赖这个 viewport。
    <ThreadPrimitive.Viewport
      className="flex min-h-0 flex-1 flex-col overflow-y-auto"
      ref={scrollParentRef}
    >
      <EmptyState />
      <div className="mx-auto w-full max-w-3xl px-4 py-6">
        <div
          className="relative w-full"
          style={{ height: `${virtualizer.getTotalSize()}px` }}
        >
          {virtualizer.getVirtualItems().map((virtualItem) => (
            <div
              className="absolute left-0 top-0 w-full pb-5"
              data-index={virtualItem.index}
              key={virtualItem.key}
              ref={virtualizer.measureElement}
              style={{
                transform: `translateY(${virtualItem.start}px)`,
              }}
            >
              {/* MessageByIndex 按 index 读取 assistant-ui 当前消息，并给 ChatMessage 提供 message 上下文。 */}
              <ThreadPrimitive.MessageByIndex
                components={messageComponents}
                index={virtualItem.index}
              />
            </div>
          ))}
        </div>
      </div>
    </ThreadPrimitive.Viewport>
  );
};
