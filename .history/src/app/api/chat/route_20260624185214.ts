import { NextResponse } from "next/server";

type ChatRequest = {
  message?: string;
  messages?: Array<{
    role?: string;
    content?: unknown;
  }>;
};

type DeepSeekMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type DeepSeekResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message?: string;
  };
};

const DEEPSEEK_API_URL = "	https://api.deepseek.com";
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL ?? "deepseek-chat";

const toText = (content: unknown) => {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";

  return content
    .map((part) => {
      if (!part || typeof part !== "object") return "";
      const item = part as { type?: string; text?: string };
      return item.type === "text" ? (item.text ?? "") : "";
    })
    .join("\n");
};

const toDeepSeekMessages = (
  messages: ChatRequest["messages"],
): DeepSeekMessage[] => {
  if (!messages?.length) {
    return [];
  }

  return messages
    .map((message): DeepSeekMessage | null => {
      if (!message?.role) return null;
      if (message.role !== "user" && message.role !== "assistant") return null;

      const content = toText(message.content);
      if (!content) return null;

      return {
        role: message.role,
        content,
      };
    })
    .filter((message): message is DeepSeekMessage => message !== null);
};

export async function POST(request: Request) {
  const apiKey = process.env.DEEPSEEK_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      {
        text: "请先在环境变量里配置 DEEPSEEK_API_KEY。",
      },
      { status: 500 },
    );
  }

  const body = (await request.json()) as ChatRequest;
  const inputMessages = toDeepSeekMessages(body.messages);
  const userText = body.message?.trim();

  if (userText) {
    inputMessages.push({
      role: "user",
      content: userText,
    });
  }

  const response = await fetch(DEEPSEEK_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      messages: inputMessages,
      stream: false,
    }),
  });

  const data = (await response.json()) as DeepSeekResponse;

  if (!response.ok) {
    return NextResponse.json(
      {
        text:
          data.error?.message ||
          `DeepSeek 请求失败，状态码 ${response.status}。`,
      },
      { status: response.status },
    );
  }
  console.log(data, "data");
  return NextResponse.json({
    text: data.choices?.[0]?.message?.content ?? "",
  });
}
