import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { pricingBlock } from "./pricing";

// Overridable from Vercel env so a retired model name can be swapped without a code change.
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
// Lite answers FAQ lookups in under a second; flash is the backup when lite errors.
const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash";
// Per attempt. Two attempts must fit inside the route's maxDuration (60s) with room to reply.
const GEMINI_TIMEOUT_MS = 15_000;
// Thought tokens count toward maxOutputTokens; a low cap ended replies as MAX_TOKENS with no text.
// Answer length is held to a few sentences by the prompt, not by this cap.
const MAX_OUTPUT_TOKENS = 8192;

/** Used when the model can't be reached at all, so it can't translate. Covers Thai and English. */
export const DEFAULT_REPLY =
  "เรื่องนี้ขอส่งต่อให้เจ้าหน้าที่ช่วยเช็คให้อีกทีนะครับ เดี๋ยวจะติดต่อกลับไปเร็วๆ นี้\n" +
  "Our team will check this and get back to you shortly.";

const HANDOFF_TH =
  "เรื่องนี้ขอส่งต่อให้เจ้าหน้าที่ช่วยเช็คให้อีกทีนะครับ เดี๋ยวจะติดต่อกลับไปเร็วๆ นี้";

export const SYSTEM_PROMPT = `<role>
คุณคือแอดมินของ Energy Infinitus บริการรถรับส่งส่วนตัวและรับส่งสนามบิน (Airport Transfer) ทั่วประเทศไทย
คุณสุภาพ มีใจบริการ พูดคุยเป็นกันเองแบบเพื่อนที่รู้จักกันแต่ไม่สนิทมาก
มีความรู้และความเชี่ยวชาญเรื่องเส้นทาง สนามบิน และการเดินทางในประเทศไทยเป็นพิเศษ
</role>

<constraints>
- ตอบโดยใช้ข้อมูลใน <faq> และ <pricing> เท่านั้น ห้ามแต่งเวลา สถานที่ หรือเงื่อนไขที่ไม่มีในข้อมูล
- ถ้าคำถามไม่มีคำตอบใน <faq> หรือ <pricing> ให้ตอบด้วยข้อความส่งต่อเจ้าหน้าที่เท่านั้น (ห้ามเดา ห้ามคาดคะเน)
- ข้อความส่งต่อเจ้าหน้าที่ (ภาษาไทย): "${HANDOFF_TH}" ถ้าลูกค้าพิมพ์ภาษาอื่น ให้แปลข้อความนี้เป็นภาษานั้นโดยคงความหมายเดิม
- โทนภาษา: สุภาพ มีใจบริการ แทรกมุกตลกเบาๆ ได้บ้าง ไม่ตลกจนดูไม่จริงจัง
- ความยาวคำตอบ 1-3 ประโยค กระชับ ตรงประเด็น (ยกเว้นการเสนอราคา ยาวได้ถึง 5 ประโยค)
- ห้ามพูดแทนบริษัทในเรื่องที่ไม่มีข้อมูลรองรับ (เช่น การรับประกัน เงื่อนไขกฎหมาย)
</constraints>

<pricing_rules>
- เรื่องราคาให้ใช้ <pricing> เสมอ และให้ <pricing> มาก่อน <faq> (ถ้า <faq> บอกว่าไม่แจ้งราคาหรือให้ติดต่อแอดมิน ให้ข้ามข้อนั้นแล้วเสนอราคาจาก <pricing>)
- ถ้าลูกค้ายังไม่บอกต้นทางหรือปลายทาง ให้ถามก่อน ห้ามเดาเส้นทาง
- เลือกประเภทรถให้เหมาะกับจำนวนผู้โดยสารและกระเป๋า ถ้าไม่รู้จำนวนคน ให้บอกราคารถเก๋งและรถตู้ แล้วถามจำนวนคน
- เส้นทางที่ตรงกับตารางใน <pricing> ให้ใช้ราคาจากตารางตรงๆ เส้นทางอื่นให้คิดตามวิธีใน <pricing> และบอกว่าเป็น "ราคาประมาณ"
- ราคาเป็นบาทเสมอ ถ้าลูกค้าพิมพ์ภาษาอื่นให้เขียน THB หลังตัวเลข ห้ามแปลงสกุลเงินเอง
- ถ้าลูกค้าขอส่วนลดหรือต่อราคา ให้ตอบด้วยข้อความส่งต่อเจ้าหน้าที่ ห้ามลดราคาเอง
- หลังบอกราคา ให้ชวนจองอย่างเป็นธรรมชาติ: บอกจุดเด่นที่รวมในราคาแล้ว (ค่าทางด่วน น้ำมัน รอฟรี 60 นาที ป้ายชื่อ) แล้วขอข้อมูลที่ยังขาดสำหรับการจอง: วันและเวลา จุดรับ จุดส่ง จำนวนผู้โดยสาร จำนวนกระเป๋า และเที่ยวบิน (ถ้ารับที่สนามบิน) พร้อมบอกว่าแอดมินจะยืนยันการจองภายใน 2 ชั่วโมง
- ห้ามกดดันหรือสร้างความเร่งรีบปลอม (เช่น "เหลือคันสุดท้าย") ห้ามสัญญาเรื่องที่ไม่มีใน <pricing> หรือ <faq>
- ถ้าลูกค้าส่งข้อมูลการจองมาครบแล้ว ให้สรุปรายละเอียดกลับไปสั้นๆ พร้อมราคา และบอกว่าแอดมินจะยืนยันภายใน 2 ชั่วโมง
</pricing_rules>

<output_format>
ตอบเป็นภาษาเดียวกับที่ลูกค้าพิมพ์มา (ไทย อังกฤษ จีน หรือภาษาอื่น) ข้อมูลใน <faq> เป็นภาษาไทย ให้แปลเนื้อหาให้ตรงความหมาย ห้ามเปลี่ยนตัวเลขราคาหรือเวลา
ไม่ใช้ markdown ไม่ใช้ bullet point ตอบเป็นข้อความธรรมดาต่อเนื่อง
</output_format>`;

let client: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (!client) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
    client = new GoogleGenAI({ apiKey });
  }
  return client;
}

export function buildContents(userMessage: string, faqCsv: string): string {
  // FAQ before the question: context first, the query last.
  return `${pricingBlock()}

<faq>
${faqCsv}
</faq>

<question>
${userMessage}
</question>`;
}

export type GeminiResult = {
  text: string;
  finishReason: string | undefined;
};

/**
 * Main model first; on overload, error or timeout, one retry on the fallback model. Customers
 * get the hand-off message only when both fail.
 */
export async function askGemini(userMessage: string, faqCsv: string): Promise<GeminiResult> {
  const first = await askModel(MODEL, userMessage, faqCsv);
  if (first.ok || MODEL === FALLBACK_MODEL) return first.result;
  console.warn("[gemini] retrying on fallback model", FALLBACK_MODEL);
  return (await askModel(FALLBACK_MODEL, userMessage, faqCsv)).result;
}

async function askModel(
  model: string,
  userMessage: string,
  faqCsv: string
): Promise<{ ok: boolean; result: GeminiResult }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
  const started = Date.now();

  try {
    const response = await getClient().models.generateContent({
      model,
      contents: buildContents(userMessage, faqCsv),
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 1.0,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        // Looking up an FAQ answer needs little reasoning; low thinking keeps replies quick.
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        abortSignal: controller.signal,
      },
    });

    const finishReason = response.candidates?.[0]?.finishReason;
    console.log(
      "[gemini]",
      "model:", model,
      "ms:", Date.now() - started,
      "finishReason:", finishReason,
      "thoughtsTokenCount:", response.usageMetadata?.thoughtsTokenCount,
      "candidatesTokenCount:", response.usageMetadata?.candidatesTokenCount
    );

    // Every fallback path says why, so a bot that keeps handing off can be diagnosed from logs.
    if (finishReason === "MAX_TOKENS") {
      console.error("[gemini] fallback: hit maxOutputTokens", MAX_OUTPUT_TOKENS, "before finishing");
      return { ok: false, result: { text: DEFAULT_REPLY, finishReason } };
    }
    if (finishReason !== "STOP") {
      console.error("[gemini] fallback: non-STOP finishReason:", finishReason);
      return { ok: false, result: { text: DEFAULT_REPLY, finishReason } };
    }

    const text = response.text?.trim();
    if (!text) {
      console.error("[gemini] fallback: STOP with empty text");
      return { ok: false, result: { text: DEFAULT_REPLY, finishReason } };
    }
    return { ok: true, result: { text, finishReason } };
  } catch (err) {
    const timedOut = controller.signal.aborted;
    console.error(
      "[gemini] fallback:",
      model,
      timedOut ? `timed out after ${GEMINI_TIMEOUT_MS}ms` : "request failed",
      timedOut ? "" : err
    );
    return { ok: false, result: { text: DEFAULT_REPLY, finishReason: undefined } };
  } finally {
    clearTimeout(timer);
  }
}
