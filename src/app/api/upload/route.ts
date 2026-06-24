import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

const UPLOAD_DIR = path.join(process.cwd(), "uploads");

// 清理文件名，尽量保留扩展名，同时避免不适合落盘的字符。
const sanitizeFileName = (fileName: string) =>
  fileName.replace(/[^\w.-]/g, "_");

export async function POST(request: Request) {
  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file is required" }, { status: 400 });
  }

  await mkdir(UPLOAD_DIR, { recursive: true });

  // 使用 UUID 前缀，避免相同原始文件名互相覆盖。
  const fileId = crypto.randomUUID();
  const safeName = sanitizeFileName(file.name || "attachment");
  const storedFileName = `${fileId}-${safeName}`;
  const filePath = path.join(UPLOAD_DIR, storedFileName);
  const bytes = await file.arrayBuffer();

  await writeFile(filePath, Buffer.from(bytes));

  // 只返回元数据。聊天请求通过 fileId/url 引用文件，不重复发送原始内容。
  return NextResponse.json({
    fileId,
    url: `/api/upload/${storedFileName}`,
    name: file.name,
    contentType: file.type || "application/octet-stream",
    size: file.size,
  });
}
