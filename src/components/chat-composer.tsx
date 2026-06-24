"use client";

import { ComposerPrimitive, ThreadPrimitive } from "@assistant-ui/react";
import { ArrowDownIcon, SendIcon, SquareIcon } from "lucide-react";
import {
  ComposerAddAttachment,
  ComposerAttachments,
} from "@/components/attachment";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const Composer = () => (
  // ComposerPrimitive.Root 管理输入框表单状态，并把发送事件交给 runtime.onNew。
  <ComposerPrimitive.Root className="mx-auto w-full max-w-3xl px-4 pb-4">
    <div className="border-input bg-background flex min-h-24 flex-col gap-3 rounded-lg border p-3 shadow-sm">
      <ComposerAttachments />
      <div className="flex items-end gap-2">
        <ComposerAddAttachment />
        {/* ComposerPrimitive.Input 绑定 assistant-ui 的当前输入草稿。 */}
        <ComposerPrimitive.Input
          className="max-h-48 min-h-10 flex-1 resize-none bg-transparent px-1 py-2 text-sm outline-none placeholder:text-muted-foreground"
          placeholder="输入消息，或添加图片/文本附件..."
          rows={1}
        />
        {/* ComposerPrimitive.Cancel 在模型运行时触发取消/停止动作。 */}
        <ComposerPrimitive.Cancel asChild>
          <Button aria-label="Stop" size="icon" type="button" variant="ghost">
            <SquareIcon className="size-4" />
          </Button>
        </ComposerPrimitive.Cancel>
        {/* ComposerPrimitive.Send 触发发送，把输入内容提交给 runtime.onNew。 */}
        <ComposerPrimitive.Send asChild>
          <Button aria-label="Send" size="icon" type="submit">
            <SendIcon className="size-4" />
          </Button>
        </ComposerPrimitive.Send>
      </div>
    </div>
  </ComposerPrimitive.Root>
);

export const ChatComposerDock = () => (
  // ViewportFooter 关联 ThreadPrimitive.Viewport，承载底部输入区和滚动到底部按钮。
  <ThreadPrimitive.ViewportFooter className="relative z-10 bg-background/95 pt-2 backdrop-blur">
    {/* ScrollToBottom 根据 viewport 滚动状态显示并执行回到底部。 */}
    <ThreadPrimitive.ScrollToBottom asChild>
      <Button
        className={cn(
          "absolute -top-11 left-1/2 z-20 size-8 -translate-x-1/2 rounded-full shadow-md",
        )}
        aria-label="Scroll to bottom"
        size="icon"
        type="button"
        variant="outline"
      >
        <ArrowDownIcon className="size-4" />
      </Button>
    </ThreadPrimitive.ScrollToBottom>
    <Composer />
  </ThreadPrimitive.ViewportFooter>
);
