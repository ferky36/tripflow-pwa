/**
 * Cloudflare Pages Function: POST /api/scan-receipt
 * Multi-tier receipt vision extractor (never persists receipt images):
 *   Tier 1: Gemini 3.5 Flash Lite Vision (Free Tier multimodal)
 *   Tier 2: Groq Vision fallback (qwen/qwen3.8-27b)
 * Client falls back gracefully to manual entry when offline or unreadable.
 */

interface Env {
  GEMINI_API_KEY?: string;
  GROQ_API_KEY?: string;
}

interface ScanRequestBody {
  imageBase64?: string;
  mimeType?: string;
  lang?: 'id' | 'en';
}

export interface ScannedReceiptItem {
  name: string;
  price: number;
  discountAmount?: number;
}

export interface ScannedReceiptData {
  merchantName: string;
  category: 'Akomodasi' | 'Kuliner' | 'Transport' | 'Aktivitas' | 'Belanja' | 'Lainnya';
  items: ScannedReceiptItem[];
  taxPercent: number;
  servicePercent: number;
  discountAmount: number;
  grandTotal: number;
}

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GROQ_VISION_MODELS = ['qwen/qwen3.8-27b'];
const MAX_BASE64_LEN = 2_000_000; // ~1.5 MB binary

const VALID_CATEGORIES = new Set<ScannedReceiptData['category']>([
  'Akomodasi',
  'Kuliner',
  'Transport',
  'Aktivitas',
  'Belanja',
  'Lainnya',
]);

const RECEIPT_PROMPT = [
  'Extract structured receipt data from this photo for a travel expense & split bill app.',
  'Rules:',
  '- All monetary values must be plain integer numbers (no currency symbol, no thousand separators). If Indonesian Rupiah, keep exact integer (e.g. 35000).',
  '- If an item has quantity > 1 and total line price is shown (e.g. "2x Kopi 70.000"), either list each unit or keep the line item with its total line price so the sum matches the receipt subtotal.',
  '- Calculate taxPercent and servicePercent as numbers (e.g. 10 for 10%, 5 for 5%, or 0 if not present).',
  '- discountAmount is the total bill-level discount in currency integer (0 if none).',
  '- Choose category strictly from: "Akomodasi", "Kuliner", "Transport", "Aktivitas", "Belanja", "Lainnya".',
  '- Return ONLY valid JSON (no markdown fences, no commentary) with this exact shape:',
  '{"merchantName":"Store or Restaurant Name","category":"Kuliner","items":[{"name":"Item name","price":35000,"discountAmount":0}],"taxPercent":10,"servicePercent":5,"discountAmount":0,"grandTotal":40425}',
].join('\n');

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const cleaned = rawText
    .replace(/```json\s*/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function sanitizeReceipt(raw: Record<string, unknown> | null): ScannedReceiptData | null {
  if (!raw) return null;

  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: ScannedReceiptItem[] = rawItems
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const obj = entry as Record<string, unknown>;
      const name = typeof obj.name === 'string' ? obj.name.trim() : '';
      const price = Math.max(0, Math.round(Number(obj.price) || 0));
      const discountAmount = Math.max(0, Math.round(Number(obj.discountAmount) || 0));
      if (!name || price <= 0) return null;
      return discountAmount > 0 ? { name, price, discountAmount } : { name, price };
    })
    .filter((x): x is ScannedReceiptItem => x !== null)
    .slice(0, 40);

  const itemsSum = items.reduce((sum, i) => sum + Math.max(0, i.price - (i.discountAmount ?? 0)), 0);
  const grandTotal = Math.max(0, Math.round(Number(raw.grandTotal) || 0)) || itemsSum;

  if (items.length === 0 && grandTotal <= 0) return null;

  const merchantName =
    typeof raw.merchantName === 'string' && raw.merchantName.trim()
      ? raw.merchantName.trim().slice(0, 80)
      : '';

  const rawCat = typeof raw.category === 'string' ? raw.category.trim() : '';
  const category: ScannedReceiptData['category'] = VALID_CATEGORIES.has(
    rawCat as ScannedReceiptData['category']
  )
    ? (rawCat as ScannedReceiptData['category'])
    : 'Kuliner';

  const taxPercent = Math.min(50, Math.max(0, Number(raw.taxPercent) || 0));
  const servicePercent = Math.min(30, Math.max(0, Number(raw.servicePercent) || 0));
  const discountAmount = Math.max(0, Math.round(Number(raw.discountAmount) || 0));

  return {
    merchantName,
    category,
    items,
    taxPercent: Number(taxPercent.toFixed(1)),
    servicePercent: Number(servicePercent.toFixed(1)),
    discountAmount,
    grandTotal,
  };
}

async function scanWithGemini(
  base64: string,
  mimeType: string,
  apiKey: string
): Promise<ScannedReceiptData | null> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { text: RECEIPT_PROMPT },
            { inline_data: { mime_type: mimeType, data: base64 } },
          ],
        },
      ],
      generationConfig: { temperature: 0.1 },
    }),
  });

  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n') ?? '';
  return sanitizeReceipt(extractJsonObject(text));
}

async function scanWithGroq(
  base64: string,
  mimeType: string,
  apiKey: string
): Promise<ScannedReceiptData | null> {
  const dataUrl = `data:${mimeType};base64,${base64}`;
  for (const model of GROQ_VISION_MODELS) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: RECEIPT_PROMPT },
                { type: 'image_url', image_url: { url: dataUrl } },
              ],
            },
          ],
          temperature: 0.1,
        }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content ?? '';
      const parsed = sanitizeReceipt(extractJsonObject(text));
      if (parsed) return parsed;
    } catch {
      // try next model
    }
  }
  return null;
}

export async function onRequestPost(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  try {
    const body = (await context.request.json()) as ScanRequestBody;
    const rawBase64 = (body.imageBase64 ?? '').trim().replace(/^data:[^;]+;base64,/, '');
    const mimeType =
      typeof body.mimeType === 'string' && body.mimeType.startsWith('image/')
        ? body.mimeType
        : 'image/jpeg';

    if (!rawBase64 || rawBase64.length > MAX_BASE64_LEN) {
      return new Response(JSON.stringify({ receipt: null, provider: 'none', error: 'Invalid image' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    let receipt: ScannedReceiptData | null = null;
    let provider: 'gemini' | 'groq' | 'none' = 'none';

    const geminiKey = context.env?.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      try {
        receipt = await scanWithGemini(rawBase64, mimeType, geminiKey);
        if (receipt) provider = 'gemini';
      } catch {
        // fall through to Tier 2 Groq
      }
    }

    const groqKey = context.env?.GROQ_API_KEY?.trim();
    if (!receipt && groqKey) {
      try {
        receipt = await scanWithGroq(rawBase64, mimeType, groqKey);
        if (receipt) provider = 'groq';
      } catch {
        // fall through to manual fallback
      }
    }

    return new Response(JSON.stringify({ receipt, provider }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ receipt: null, provider: 'none' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
