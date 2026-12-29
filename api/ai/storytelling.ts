import { extractHttpError, handleStorytellingGeneration } from "../../server/ai.ts";

export default async function handler(
  req: { method?: string; body?: unknown },
  res: { status: (c: number) => { json: (b: unknown) => void } }
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const result = await handleStorytellingGeneration(
      req.body as Parameters<typeof handleStorytellingGeneration>[0]
    );
    res.status(200).json(result);
  } catch (err) {
    const { status, message } = extractHttpError(err);
    res.status(status).json({ error: message });
  }
}
