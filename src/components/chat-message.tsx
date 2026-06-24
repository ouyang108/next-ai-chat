"use client";

import { useAuiState } from "@assistant-ui/react";
import {
  Message,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import { UserMessageAttachments } from "@/components/attachment";

const MessageText = () => {
  // useAuiState 读取当前 MessageByIndex 注入的 message 内容。
  const text = useAuiState((state) =>
    state.message.content
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n"),
  );

  if (!text) return null;

  return <MessageResponse>{text}</MessageResponse>;
};

export const ChatMessage = () => {
  // role 决定消息气泡靠左还是靠右，以及是否渲染用户附件。
  const role = useAuiState((state) => state.message.role);

  return (
    <Message from={role === "user" ? "user" : "assistant"}>
      {role === "user" && <UserMessageAttachments />}
      <MessageContent>
        <MessageText />
      </MessageContent>
    </Message>
  );
};
