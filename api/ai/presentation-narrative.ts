import { extractHttpError, handlePresentationNarrative } from "../../server/ai.ts";

export default async function handler(
  req: { method?: string; body?: unknown },
  res: { status: (c: number) => { json: (b: unknown) => void } }
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const narrative = await handlePresentationNarrative(
      req.body as Parameters<typeof handlePresentationNarrative>[0]
    );
    res.status(200).json({ narrative });
  } catch (err) {
    const { status, message } = extractHttpError(err);
    res.status(status).json({ error: message });
  }
}
