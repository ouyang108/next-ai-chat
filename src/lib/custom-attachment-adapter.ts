"use client";

import type {
  Attachment,
  AttachmentAdapter,
  CompleteAttachment,
  PendingAttachment,
  ThreadUserMessagePart,
} from "@assistant-ui/react";

type UploadResponse = {
  fileId: string;
  url: string;
  name: string;
  contentType: string;
  size: number;
};

// 把原始 File 上传到后端，assistant-ui 状态里只保留轻量引用。
// 这样可以避免把大段文件文本或 base64 塞进聊天历史。
const uploadFile = async (file: File): Promise<UploadResponse> => {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch("/api/upload", {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`Upload failed: ${response.status}`);
  }

  return (await response.json()) as UploadResponse;
};

// assistant-ui 的附件需要 content 字段，这里只放一个紧凑的引用标记。
// runtime 在发送普通聊天文本前会把这个类 XML 标记剥离。
const toAttachmentReference = (
  file: UploadResponse,
): ThreadUserMessagePart[] => [
  {
    type: "text",
    text: `<attachment name="${file.name}" contentType="${file.contentType}" size="${file.size}" fileId="${file.fileId}" url="${file.url}" />`,
  },
];

export class CustomAttachmentAdapter implements AttachmentAdapter {
  // 文件类型先放宽，后续由服务端决定如何解析或处理这些文件。
  accept =
    "image/*,text/*,application/json,application/xml,.md,.csv,.pdf,.doc,.docx,.xls,.xlsx,.ts,.tsx,.js,.jsx";

  // add 是用户刚选择文件时调用的阶段，用来创建待发送附件。
  async add({ file }: { file: File }): Promise<PendingAttachment> {
    return {
      id: crypto.randomUUID(),
      type: file.type.startsWith("image/") ? "image" : "document",
      name: file.name,
      contentType: file.type,
      file,
      status: {
        type: "requires-action",
        reason: "composer-send",
      },
    };
  }

  async send(attachment: PendingAttachment): Promise<CompleteAttachment> {
    // send 阶段是 assistant-ui 要求我们把待发送附件最终落地的时机。
    const uploadedFile = await uploadFile(attachment.file);

    return {
      ...attachment,
      name: uploadedFile.name,
      contentType: uploadedFile.contentType,
      status: { type: "complete" },
      content: toAttachmentReference(uploadedFile),
    };
  }

  // remove 是用户从 composer 里删除附件时调用的阶段，目前不需要清理后端资源。
  async remove(_attachment: Attachment): Promise<void> {
    return undefined;
  }
}
