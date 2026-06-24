import OpenAI from "openai";

type ChatRequest = {
  message?: string;
  messages?: Array<{
    role?: "user" | "assistant";
    content?: string;
  }>;
};

const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL ?? "deepseek-v4-pro";

const SYSTEM_PROMPT = [
  "你是一个 helpful assistant。",
  "当回答中包含数学公式时，必须使用 Markdown LaTeX 块公式写法。",
  "块公式必须写成单独段落，格式如下：",
  "$$",
  "\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}",
  "$$",
  "不要使用 \\[...\\] 或 \\(...\\) 作为公式分隔符。",
  "行内公式也尽量改成独立的 $$...$$ 块公式，方便 Markdown 渲染器解析。",
].join("\n");

const openai = new OpenAI({
  baseURL: "https://api.deepseek.com",
  apiKey: process.env.DEEPSEEK_API_KEY,
});

async function* getResponseImageUrlChunks() {
  const imageUrl =
    "https://hao123-static.cdn.bcebos.com/cms/2026-3/1773384891172/bb4b8226130a.png";

  if (!imageUrl) return;

  yield imageUrl;
}

// 音频
async function* getResponseAudioUrl() {
  const audioUrl =
    "https://hao123-static.cdn.bcebos.com/cms/2026-3/1773384891172/1.mp3";

  if (!audioUrl) return;

  yield audioUrl;
}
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
  } as any);

  const encoder = new TextEncoder();
  const readable = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const chunk of stream as unknown as AsyncIterable<{
          choices?: Array<{ delta?: { content?: string } }>;
        }>) {
          const text = chunk.choices?.[0]?.delta?.content;
          if (text) {
            controller.enqueue(encoder.encode(text));
          }
        }
        let hasImageUrl = false;

        for await (const imageUrlChunk of getResponseImageUrlChunks()) {
          if (!hasImageUrl) {
            hasImageUrl = true;
            controller.enqueue(encoder.encode("\n\n![图片]("));
          }

          controller.enqueue(encoder.encode(imageUrlChunk));
        }

        // let hasAudioUrl = false;

        // for await (const audioUrlChunk of getResponseAudioUrl()) {
        //   if (!hasAudioUrl) {
        //     hasAudioUrl = true;
        //     controller.enqueue(encoder.encode("\n\n![音频]("));
        //   }

        //   controller.enqueue(encoder.encode(audioUrlChunk));
        // }

        // if (hasAudioUrl) {
        //   controller.enqueue(encoder.encode(")"));
        // }

        if (hasImageUrl) {
          controller.enqueue(encoder.encode(")"));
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
