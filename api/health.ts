export default function handler(_req: unknown, res: { status: (c: number) => { json: (b: unknown) => void } }) {
  const aiConfigured =
    Boolean(process.env.GEMINI_API_KEY) &&
    process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY";
  res.status(200).json({ ok: true, aiConfigured, timestamp: new Date().toISOString() });
}
