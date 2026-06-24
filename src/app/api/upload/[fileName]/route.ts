import { readFile } from "node:fs/promises";
import path from "node:path";

const UPLOAD_DIR = path.join(process.cwd(), "uploads");

// 提供 POST /api/upload 保存的本地文件。
// 这是开发阶段的本地存储实现，生产环境可替换成 OSS/S3/MinIO。
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ fileName: string }> },
) {
  const { fileName } = await params;
  const filePath = path.join(UPLOAD_DIR, fileName);

  // 防止路径穿越，即使这个动态路由理论上只捕获单段文件名。
  if (!filePath.startsWith(UPLOAD_DIR)) {
    return new Response("Invalid file path", { status: 400 });
  }

  try {
    const file = await readFile(filePath);
    return new Response(file);
  } catch {
    return new Response("File not found", { status: 404 });
  }
}
