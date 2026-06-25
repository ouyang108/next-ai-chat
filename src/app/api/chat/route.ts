import OpenAI from "openai";

type ChatRequest = {
  message?: string;
  messages?: Array<{
    role?: "user" | "assistant";
    content?: string;
  }>;
};

const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL ?? "deepseek-v4-pro";

// 让模型输出尽量兼容 @streamdown/math。
// 渲染器能稳定处理 $$...$$，但模型默认经常输出 \[...\] 或 \(...\)。
const SYSTEM_PROMPT = [
  "你是一个 helpful assistant。",
  "当回答中包含数学公式时，必须使用 Markdown LaTeX 块公式写法。",
  "块公式必须写成单独段落，格式如下：",
  "$$",
  "\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}",
  "$$",
  "不要使用 \\[...\\] 或 \\(...\\) 作为公式分隔符。",
  "行内公式也尽量改成独立的 $$...$$ 块公式，方便 Markdown 渲染器解析。",
  "当需要返回图片 Markdown 时，必须直接输出 ![描述](图片地址)。",
  "不要把图片 Markdown 包裹在 ```markdown 或任何代码块中。",
].join("\n");

const openai = new OpenAI({
  baseURL: "https://api.deepseek.com",
  apiKey: process.env.DEEPSEEK_API_KEY,
});

// 音频 URL 生成占位。这里用 async generator，是为了同时支持一次性 URL
// 和从其他服务流式返回的 URL 片段。
async function* getResponseAudioUrl() {
  const audioUrl = "http://localhost:3000/video.mp3";

  if (!audioUrl) return;

  yield audioUrl;
}

async function* getResponseVideoUrl() {
  const videoUrl = "http://localhost:3000/video.mp4";

  if (!videoUrl) return;

  yield videoUrl;
}
const responseProductCard =
  '<product-card title="MacBook Pro" price="12999" url="https://example.com" />';

export async function POST(request: Request) {
  if (!process.env.DEEPSEEK_API_KEY) {
    return new Response("请先配置 DEEPSEEK_API_KEY。", { status: 500 });
  }

  const body = (await request.json()) as ChatRequest;
  const userText = body.message?.trim();
  const inputMessages =
    body.messages
      ?.filter((message) => message.role && message.content?.trim())
      .map((message) => ({
        role: message.role as "user" | "assistant",
        content: message.content?.trim() ?? "",
      })) ?? [];

  if (!userText && inputMessages.length === 0) {
    return new Response("message 不能为空。", { status: 400 });
  }

  // 发送浏览器提供的对话上下文，并在服务端加上系统提示词。
  // 隐藏模型指令不放在前端状态里。
  const stream = await openai.chat.completions.create({
    model: DEEPSEEK_MODEL,
    messages: [
      {
        role: "system",
        content: SYSTEM_PROMPT,
      },
      ...(inputMessages.length > 0
        ? inputMessages
        : [{ role: "user" as const, content: userText ?? "" }]),
    ],
    stream: true,
  });

  const encoder = new TextEncoder();
  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        // 把 DeepSeek 的增量片段转发成纯文本流。
        // 前端收到后会追加到同一条 assistant 消息。
        for await (const chunk of stream as unknown as AsyncIterable<{
          choices?: Array<{ delta?: { content?: string } }>;
        }>) {
          const text = chunk.choices?.[0]?.delta?.content;
          if (text) {
            controller.enqueue(encoder.encode(text));
          }
        }

        let hasAudioUrl = false;

        // 增量追加音频链接，支持 URL 片段被流式拼到最终回复里。
        for await (const audioUrlChunk of getResponseAudioUrl()) {
          if (!hasAudioUrl) {
            hasAudioUrl = true;
            controller.enqueue(encoder.encode("\n\n[音频]("));
          }

          controller.enqueue(encoder.encode(audioUrlChunk));
        }

        if (hasAudioUrl) {
          controller.enqueue(encoder.encode(")"));
        }
        // 增量追加视频链接，支持 URL 片段被流式拼到最终回复里。
        for await (const videoUrlChunk of getResponseVideoUrl()) {
          controller.enqueue(encoder.encode("\n\n[视频]("));
          controller.enqueue(encoder.encode(videoUrlChunk));
          controller.enqueue(encoder.encode(")"));
        }
        controller.enqueue(encoder.encode(`\n\n${responseProductCard}`));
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
