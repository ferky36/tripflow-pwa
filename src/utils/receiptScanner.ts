import type { ExpenseCategory, LangCode } from '../types/models';

export interface ScannedReceiptItem {
  name: string;
  price: number;
  discountAmount?: number;
}

export interface ScannedReceiptData {
  merchantName: string;
  category: ExpenseCategory;
  items: ScannedReceiptItem[];
  taxPercent: number;
  servicePercent: number;
  discountAmount: number;
  grandTotal: number;
}

export interface ReceiptScanResult {
  receipt: ScannedReceiptData | null;
  provider: 'gemini' | 'groq' | 'none';
  offline?: boolean;
  error?: boolean;
}

/**
 * Compresses a receipt image file client-side via Canvas to keep payload small (< 250 KB)
 * for fast mobile uploads while preserving text legibility.
 */
export async function compressReceiptImage(
  file: File,
  maxWidth = 1280,
  quality = 0.78
): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  const previewUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image'));
      el.src = previewUrl;
    });

    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unsupported');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
    return { base64, mimeType: 'image/jpeg', previewUrl };
  } catch {
    // Fallback to raw FileReader base64 if canvas fails
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        resolve(res.replace(/^data:[^;]+;base64,/, ''));
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
    return { base64, mimeType: file.type || 'image/jpeg', previewUrl };
  }
}

/**
 * Sends a compressed receipt image to TripFlow's multi-tier /api/scan-receipt endpoint
 * (Tier 1: Gemini 3.5 Flash Lite Vision -> Tier 2: Groq Vision).
 */
export async function scanReceiptFile(
  file: File,
  lang: LangCode
): Promise<{ result: ReceiptScanResult; previewUrl: string }> {
  const { base64, mimeType, previewUrl } = await compressReceiptImage(file);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      result: { receipt: null, provider: 'none', offline: true },
      previewUrl,
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 22000);

  try {
    const res = await fetch('/api/scan-receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ imageBase64: base64, mimeType, lang }),
    });

    if (!res.ok) {
      return {
        result: { receipt: null, provider: 'none', error: true },
        previewUrl,
      };
    }

    const data = (await res.json()) as {
      receipt?: ScannedReceiptData | null;
      provider?: 'gemini' | 'groq' | 'none';
    };

    return {
      result: {
        receipt: data.receipt ?? null,
        provider: data.provider ?? 'none',
      },
      previewUrl,
    };
  } catch {
    return {
      result: { receipt: null, provider: 'none', error: true },
      previewUrl,
    };
  } finally {
    window.clearTimeout(timer);
  }
}
