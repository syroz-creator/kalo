import express from 'express';
import path from 'node:path';
import { getMealDescription, getMealImage, normalizeMealAnalysis } from '../src/utils/mealAnalysis';
import { descriptionPrompt, photoPrompt, responseJsonSchema } from '../src/utils/mealPrompt';
import { UserFacingError } from '../src/utils/userFacingError';
import { withRequestDeadline } from '../src/services/requestDeadline';
import { createScanUsage } from './scanUsage';

export interface SharedMealOptions {
  apiKey?: string;
  model?: string;
  fetch?: typeof fetch;
  usageFile?: string | null;
  totalLimit?: number;
  dailyLimit?: number;
  timeoutMs?: number;
  now?: () => number;
}

// OpenAI strict schemas require all properties and reject extra properties.
function strictSchema(schema: any): any {
  if (schema.type === 'object') return {
    ...schema, additionalProperties: false, required: Object.keys(schema.properties),
    properties: Object.fromEntries(Object.entries(schema.properties).map(([key, value]) => [key, strictSchema(value)])),
  };
  if (schema.type === 'array') return { ...schema, maxItems: 20, items: strictSchema(schema.items) };
  return schema;
}

function limit(value: unknown, fallback: number) {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid shared scan limit');
  return parsed;
}

export function createSharedMealRouter(options: SharedMealOptions = {}) {
  const router = express.Router();
  const apiKey = (options.apiKey ?? process.env.OPENAI_API_KEY)?.trim();
  const model = options.model ?? process.env.OPENAI_MEAL_MODEL ?? 'gpt-4.1-mini';
  const send = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  const reserve = createScanUsage(options.usageFile === undefined
    ? process.env.SCAN_USAGE_FILE || path.resolve('.kalo-beta/scan-usage.json') : options.usageFile,
  limit(options.totalLimit ?? process.env.SCAN_TOTAL_LIMIT, 100), limit(options.dailyLimit ?? process.env.SCAN_DAILY_IP_LIMIT, 10));
  let active = 0;

  router.use((req, res, next) => {
    const origin = req.get('origin');
    if (origin) {
      let sameHost = false;
      try { sameHost = new URL(origin).host === req.get('host') && /^https?:/.test(origin); } catch { /* Reject below. */ }
      if (!sameHost && !['capacitor://localhost', 'http://localhost', 'https://localhost'].includes(origin)) {
        res.status(403).json({ success: false, code: 'origin' }); return;
      }
      res.set('Access-Control-Allow-Origin', origin).vary('Origin');
      res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') { res.sendStatus(204); return; }
    next();
  });
  router.use(express.json({ limit: '1mb' }));
  router.post('/', async (req, res) => {
    let image: ReturnType<typeof getMealImage> | undefined;
    let description: string | undefined;
    let language: 'en' | 'ar' | 'he';
    try {
      const body = req.body;
      if (!body || Array.isArray(body) || body.consent !== true || body.adult !== true || !['en', 'ar', 'he'].includes(body.language)) throw new Error('Invalid request');
      language = body.language;
      if (body.image !== undefined) {
        if (body.description !== undefined || !body.image || typeof body.image !== 'object') throw new Error('Invalid image');
        image = getMealImage(body.image.data, body.image.mimeType);
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.mimeType) || image.data.length > 900_000
          || image.data.length % 4 !== 0 || Buffer.from(image.data, 'base64').toString('base64') !== image.data) throw new Error('Invalid image');
        if (body.portionDetails !== undefined) description = getMealDescription(body.portionDetails);
      } else {
        if (typeof body.description !== 'string' || body.portionDetails !== undefined) throw new Error('Invalid description');
        description = getMealDescription(body.description);
      }
    } catch { res.status(400).json({ success: false, code: 'invalid' }); return; }
    if (!apiKey) { res.status(503).json({ success: false, code: 'unavailable' }); return; }
    if (active >= 2) { res.set('Retry-After', '15').status(429).json({ success: false, code: 'busy' }); return; }
    active++;
    const controller = new AbortController();
    const disconnect = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', disconnect);
    try {
      const allowance = await reserve(req.ip || req.socket.remoteAddress || 'unknown', now());
      if (allowance) {
        res.set('Retry-After', allowance === 'daily' ? '86400' : '3600').status(429).json({ success: false, code: allowance }); return;
      }
      controller.signal.throwIfAborted();
      const result = await withRequestDeadline(async signal => {
        const response = await send('https://api.openai.com/v1/responses', {
          method: 'POST', signal,
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model, store: false, temperature: 0.2, max_output_tokens: 3000,
            instructions: `${image ? photoPrompt : descriptionPrompt}\nWrite food names, readable portions, notes, and reference tips in ${language === 'ar' ? 'natural conversational Palestinian Arabic (not formal Modern Standard Arabic)' : language === 'he' ? 'Hebrew' : 'English'}. Keep brand names unchanged, JSON field names and portionUnit enum values in English, and nutrition values numeric. Include no more than 20 items. Use 0 for gramsPerPiece when unknown and empty strings for unused reference fields.`,
            input: [{ role: 'user', content: [
              ...(image ? [{ type: 'input_image', image_url: `data:${image.mimeType};base64,${image.data}`, detail: 'auto' }] : []),
              { type: 'input_text', text: description ? `User's description of the meal: ${description}` : 'Estimate this meal.' },
            ] }],
            text: { format: { type: 'json_schema', name: 'meal_estimate', strict: true, schema: strictSchema(responseJsonSchema) } },
          }),
        });
        if (!response.ok) {
          const failure = await response.json().catch(() => ({}));
          const credits = failure?.error?.type === 'insufficient_quota'
            || ['insufficient_quota', 'credit_balance_exhausted', 'billing_hard_limit_reached'].includes(failure?.error?.code);
          res.status(!credits && response.status === 429 ? 429 : 503).json({ success: false, code: credits ? 'credits' : response.status === 429 ? 'provider_limit' : 'unavailable' });
          return;
        }
        const body = await response.json();
        if (body.status !== 'completed' || !Array.isArray(body.output)) throw new Error('Incomplete response');
        const parts = body.output.filter((entry: any) => entry.type === 'message').flatMap((entry: any) => entry.content ?? []);
        if (parts.some((part: any) => part.type === 'refusal')) { res.status(422).json({ success: false, code: 'no_food' }); return; }
        const text = parts.filter((part: any) => part.type === 'output_text' && typeof part.text === 'string').map((part: any) => part.text).join('');
        return normalizeMealAnalysis(JSON.parse(text));
      }, options.timeoutMs ?? 30000, controller.signal);
      if (result) res.json({ success: true, result });
    } catch (error) {
      if (controller.signal.aborted || res.headersSent) return;
      if (error instanceof UserFacingError && error.message.startsWith('No food')) res.status(422).json({ success: false, code: 'no_food' });
      else res.status(error instanceof Error && error.name === 'TimeoutError' ? 504 : 502).json({ success: false, code: 'failed' });
    } finally { active--; res.off('close', disconnect); }
  });
  const parseError: express.ErrorRequestHandler = (error, _req, res, next) => {
    if (error.type === 'entity.too.large') res.status(413).json({ success: false, code: 'invalid' });
    else if (error.type === 'entity.parse.failed') res.status(400).json({ success: false, code: 'invalid' });
    else next(error);
  };
  router.use(parseError);
  return router;
}
