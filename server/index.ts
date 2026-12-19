import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { triageReportWithGemini } from './gemini.js';
import type { TriageRequestPayload } from '../src/types/flood.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    model: 'gemini-2.5-flash',
  });
});

app.post('/api/triage', async (req, res) => {
  try {
    const body = req.body as Partial<TriageRequestPayload>;
    if (!body?.text || typeof body.text !== 'string' || !body.text.trim()) {
      res.status(400).json({ error: 'Report text is required.' });
      return;
    }

    const validCoords =
      body.submittedCoords &&
      typeof body.submittedCoords.lat === 'number' &&
      typeof body.submittedCoords.lng === 'number' &&
      Number.isFinite(body.submittedCoords.lat) &&
      Number.isFinite(body.submittedCoords.lng)
        ? { lat: body.submittedCoords.lat, lng: body.submittedCoords.lng }
        : undefined;

    const payload: TriageRequestPayload = {
      channel: body.channel ?? 'WhatsApp',
      text: body.text.trim(),
      reporterLabel: body.reporterLabel,
      locationHint: typeof body.locationHint === 'string' ? body.locationHint.trim() : undefined,
      submittedCoords: validCoords,
      hasEvidenceImage: Boolean(body.hasEvidenceImage),
      existingClusters: Array.isArray(body.existingClusters) ? body.existingClusters : [],
    };

    const result = await triageReportWithGemini(payload);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    res.status(500).json({ error: message });
  }
});

// Serve built Vite static bundle in production when running `npm start`
if (process.env.NODE_ENV === 'production') {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const distDir = path.resolve(__dirname, '../dist');
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`[Flood Night API] listening on http://localhost:${PORT}`);
});
