"use client";

import { ThreadPrimitive } from "@assistant-ui/react";
import { ChatComposerDock } from "@/components/chat-composer";
import { MessageList } from "@/components/message-list";
import { TooltipProvider } from "@/components/ui/tooltip";

export function Chat() {
  return (
    <TooltipProvider>
      {/* ThreadPrimitive.Root 提供 assistant-ui 的 thread 上下文，内部列表、输入框、滚动控件都依赖它。 */}
      <ThreadPrimitive.Root className="bg-background flex h-dvh flex-col">
        <MessageList />
        <ChatComposerDock />
      </ThreadPrimitive.Root>
    </TooltipProvider>
  );
}
