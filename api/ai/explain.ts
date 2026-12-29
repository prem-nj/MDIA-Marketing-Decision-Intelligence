import { extractHttpError, handleAnalystExplain } from "../../server/ai.ts";

export default async function handler(
  req: { method?: string; body?: unknown },
  res: { status: (c: number) => { json: (b: unknown) => void } }
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const explanation = await handleAnalystExplain(req.body as Parameters<typeof handleAnalystExplain>[0]);
    res.status(200).json({ explanation });
  } catch (err) {
    const { status, message } = extractHttpError(err);
    res.status(status).json({ error: message });
  }
}
