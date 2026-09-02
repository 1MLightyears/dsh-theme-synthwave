// 请求体读取工具：把 HTTP 请求体安全地读成 Buffer 或 JSON，供上传与配置接口复用。

/** 请求体读取结果：失败时区分「超过上限」与「流错误（最常见是客户端中断连接）」两种失效模式。 */
export type BodyRead = { ok: true; bytes: Buffer } | { ok: false; reason: 'too-large' | 'stream-error' }

/** 把请求体流式读入单个 Buffer；超过 maxBytes 与流出错是两种失效，分别返回原因，不合并成一个 null。 */
export async function readBody(req: any, maxBytes: number): Promise<BodyRead> {
  const chunks: Buffer[] = []
  let total = 0
  try {
    for await (const chunk of req as AsyncIterable<Buffer | string>) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))
      total += buf.length
      if (total > maxBytes) return { ok: false, reason: 'too-large' }
      chunks.push(buf)
    }
  } catch {
    // 流中途出错（客户端断开/连接重置）：不是"文件太大"，调用方不应报 413。
    return { ok: false, reason: 'stream-error' }
  }
  return { ok: true, bytes: Buffer.concat(chunks) }
}

/** 读取并解析 JSON 请求体（上限 1MB）；超限/流错误/非法 JSON 对 JSON 接口都落在 400 invalid body，故合并返回 null。 */
export async function readJsonBody(req: any): Promise<any | null> {
  const r = await readBody(req, 1024 * 1024)
  if (!r.ok) return null
  try { return JSON.parse(r.bytes.toString('utf8')) } catch { return null }
}
