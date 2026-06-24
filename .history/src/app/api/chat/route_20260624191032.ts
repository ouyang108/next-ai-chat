import OpenAI from "openai";

type ChatRequest = {
  message?: string;
  messages?: Array<{
    role?: string;
    content?: unknown;
  }>;
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL ?? "deepseek-v4-pro";

const openai = new OpenAI({
  baseURL: "https://api.deepseek.com",
  apiKey: process.env.DEEPSEEK_API_KEY,
});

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

const toMessages = (messages: ChatRequest["messages"]): ChatMessage[] => {
  if (!messages?.length) return [];

  return messages
    .map((message): ChatMessage | null => {
      if (!message?.role) return null;
      if (message.role !== "user" && message.role !== "assistant") return null;

      const content = toText(message.content);
      if (!content) return null;

      return {
        role: message.role,
        content,
      };
    })
    .filter((message): message is ChatMessage => message !== null);
};

export async function POST(request: Request) {
  if (!process.env.DEEPSEEK_API_KEY) {
    return new Response("请先配置 DEEPSEEK_API_KEY。", { status: 500 });
  }

  const body = (await request.json()) as ChatRequest;
  const inputMessages = toMessages(body.messages);
  const userText = body.message?.trim();

  if (userText) {
    inputMessages.push({
      role: "user",
      content: userText,
    });
  }

  const stream = await openai.chat.completions.create({
    model: DEEPSEEK_MODEL,
    messages: inputMessages,
    stream: true,
  } as any);

  const encoder = new TextEncoder();
  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const chunk of stream as AsyncIterable<{
          choices?: Array<{ delta?: { content?: string } }>;
        }>) {
          const text = chunk.choices[0]?.delta?.content;
          if (text) {
            controller.enqueue(encoder.encode(text));
          }
        }
      } catch (error) {
        const text =
          error instanceof Error ? error.message : "DeepSeek 请求失败。";
        controller.enqueue(encoder.encode(`\n[ERROR] ${text}`));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
