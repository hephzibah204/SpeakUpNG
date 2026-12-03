import { generateContent } from '@/lib/ai';
import { queryRun } from '@/lib/db';

/**
 * Evote news briefs: original write-ups of stories from Nigerian outlets,
 * produced from the facts in each outlet's own RSS feed (the summary, plus
 * the full text when the feed itself carries it in <content:encoded>).
 *
 * The rules baked into the prompt are the product's legal and editorial
 * line: rewrite entirely in our own words, use only facts present in the
 * source material, invent nothing, attribute the outlet in the opening,
 * and always link readers to the original story. The brief is stored as
 * JSON in news_items.content_text and rendered by /news/[id].
 */

export interface NewsBrief {
  headline: string;
  dek: string;
  paragraphs: string[];
  key_points: string[];
}

export interface BriefSourceRow {
  id: string;
  title: string;
  summary?: string | null;
  site_name?: string | null;
  url: string;
  content_text?: string | null;
  raw_json?: unknown;
}

export function parseBrief(raw: string | null | undefined): NewsBrief | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const obj = JSON.parse(raw);
    if (
      obj &&
      typeof obj.headline === 'string' &&
      Array.isArray(obj.paragraphs) &&
      obj.paragraphs.length > 0 &&
      obj.paragraphs.every((p: unknown) => typeof p === 'string')
    ) {
      return {
        headline: obj.headline,
        dek: typeof obj.dek === 'string' ? obj.dek : '',
        paragraphs: obj.paragraphs,
        key_points: Array.isArray(obj.key_points)
          ? obj.key_points.filter((k: unknown) => typeof k === 'string')
          : [],
      };
    }
  } catch {
    // Not a brief JSON (legacy/plain content) — treat as no brief.
  }
  return null;
}

function fullTextFromRaw(rawJson: unknown): string | null {
  try {
    const obj = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    const ft = (obj as { full_text?: unknown })?.full_text;
    return typeof ft === 'string' && ft.length > 0 ? ft : null;
  } catch {
    return null;
  }
}

const SYSTEM_INSTRUCTION = `You are the news desk of Evote.ng, a Nigerian civic platform. You write ORIGINAL briefs of news stories.

Hard rules:
- Rewrite completely in your own words. Never copy a sentence or phrase sequence from the source.
- Use ONLY facts present in the source material given to you. Invent nothing: no extra numbers, names, dates, reactions or background that are not in the source.
- Do not fabricate quotations. Paraphrase what people said instead of quoting, unless a quote of under 12 words appears verbatim in the source.
- Name the source outlet in the first paragraph ("According to Punch, ...").
- Neutral, factual tone. No opinion, no hype, no clickbait.
- Plain Nigerian English.

Return ONLY a JSON object, no markdown fences, with this exact shape:
{"headline": "your rewritten headline, max 95 characters", "dek": "one-sentence summary of the story", "paragraphs": ["3 to 4 short paragraphs, about 180-260 words in total; the first must attribute the outlet"], "key_points": ["3 short bullet facts taken only from the source"]}`;

export async function generateBrief(row: BriefSourceRow): Promise<NewsBrief | null> {
  const sourceName = row.site_name || 'the outlet';
  const fullText = fullTextFromRaw(row.raw_json);
  const material = (fullText || row.summary || '').trim();
  if (!material) return null;

  const prompt = `Source outlet: ${sourceName}
Original headline: ${row.title}
Story link: ${row.url}

Source material (the only facts you may use):
"""
${material.slice(0, 9000)}
"""

Write the Evote brief for this story as the JSON object described.`;

  try {
    const text = await generateContent({
      prompt,
      systemInstruction: SYSTEM_INSTRUCTION,
      temperature: 0.35,
      maxTokens: 1100,
    });
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    return parseBrief(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * Return the stored brief for a news item, generating and caching it on
 * first use. Returns null when generation is unavailable (e.g. no AI key
 * configured) — callers fall back to the feed summary, still in-app.
 */
export async function ensureBrief(row: BriefSourceRow): Promise<NewsBrief | null> {
  const existing = parseBrief(row.content_text);
  if (existing) return existing;

  const brief = await generateBrief(row);
  if (!brief) return null;

  try {
    await queryRun(
      'UPDATE news_items SET content_text = ?, content_extracted_at = CURRENT_TIMESTAMP WHERE id = ?',
      [JSON.stringify(brief), row.id]
    );
  } catch {
    // Caching is best-effort; the brief still renders for this request.
  }
  return brief;
}
