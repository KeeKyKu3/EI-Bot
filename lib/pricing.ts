/**
 * Customer price list for the bot.
 *
 * Source: the i'way wholesale rate table "Bangkok_CDMMinibus.xlsx" (USD), converted at 33 THB/USD
 * and marked up 15% for direct customers (Kie, Dec 2026). Per-km rates are the average THB/km of
 * that table's intercity routes over approximate road distances, with the same 15% on top.
 * Change MARKUP or the tables here and every channel quotes the new price after the next deploy.
 */

const USD_TO_THB = 33;
const MARKUP = 1.15;

type ClassKey = "sedan" | "premium" | "mpv" | "van6" | "van";

const CLASSES: Record<ClassKey, { label: string; models: string; seats: string }> = {
  sedan: { label: "รถเก๋ง / Sedan", models: "Toyota Corolla หรือเทียบเท่า", seats: "1-3 ท่าน" },
  premium: { label: "รถเก๋งพรีเมียม / Premium sedan", models: "Toyota Camry หรือเทียบเท่า", seats: "1-3 ท่าน" },
  mpv: { label: "SUV/MPV", models: "Toyota Innova หรือเทียบเท่า", seats: "1-4 ท่าน" },
  van6: { label: "รถตู้เล็ก / Small van", models: "รถตู้ 6 ที่นั่ง", seats: "5-6 ท่าน" },
  van: { label: "รถตู้ / Van", models: "Toyota Hiace หรือเทียบเท่า", seats: "7-8 ท่าน" },
};
const ORDER: ClassKey[] = ["sedan", "premium", "mpv", "van6", "van"];

/** Average wholesale THB/km from the i'way table, before markup. */
const WHOLESALE_PER_KM: Record<ClassKey, number> = { sedan: 10, premium: 11, mpv: 12, van6: 14, van: 16 };

/** Wholesale USD for the airport → Bangkok city trip, used as the minimum fare. */
const MIN_FARE_USD: Record<ClassKey, number> = { sedan: 20, premium: 22, mpv: 24, van6: 28, van: 32 };

/** i'way table routes, USD per vehicle one way, either direction: [sedan, premium, mpv, van6, van]. */
const ROUTES_USD: [string, string, number[]][] = [
  ["ดอนเมือง (DMK)", "สุวรรณภูมิ (BKK)", [25, 27, 30, 30, 40]],
  ["ดอนเมือง (DMK)", "กรุงเทพฯ ในเมือง", [20, 22, 24, 28, 32]],
  ["ดอนเมือง (DMK)", "พัทยาเหนือ", [45, 49, 51, 62, 64]],
  ["ดอนเมือง (DMK)", "พัทยากลาง", [45, 50, 54, 65, 64]],
  ["ดอนเมือง (DMK)", "พัทยาใต้ / จอมเทียน", [45, 50, 55, 65, 64]],
  ["สุวรรณภูมิ (BKK)", "หัวหิน", [60, 70, 72, 78, 80]],
  ["สุวรรณภูมิ (BKK)", "กรุงเทพฯ ในเมือง", [20, 22, 24, 26, 30]],
  ["สุวรรณภูมิ (BKK)", "พัทยาเหนือ", [30, 38, 38, 45, 59]],
  ["สุวรรณภูมิ (BKK)", "พัทยากลาง", [30, 38, 38, 45, 59]],
  ["สุวรรณภูมิ (BKK)", "พัทยาใต้ / จอมเทียน", [35, 38, 38, 45, 59]],
  ["กรุงเทพฯ ในเมือง", "กรุงเทพฯ ในเมือง", [16, 20, 20, 26, 26]],
  ["กรุงเทพฯ ในเมือง", "พัทยาเหนือ", [45, 48, 52, 62, 64]],
  ["กรุงเทพฯ ในเมือง", "พัทยากลาง", [45, 48, 52, 62, 64]],
  ["กรุงเทพฯ ในเมือง", "พัทยาใต้ / จอมเทียน", [45, 52, 52, 64, 64]],
];

/** Customer price: wholesale × 15%, rounded up to the next 10 baht. */
const toCustomerThb = (usd: number) => Math.ceil((usd * USD_TO_THB * MARKUP) / 10) * 10;
const perKm = (k: ClassKey) => Math.round(WHOLESALE_PER_KM[k] * MARKUP * 10) / 10;

export function pricingBlock(): string {
  const classes = ORDER.map(
    (k) =>
      `- ${CLASSES[k].label}: ${CLASSES[k].models}, ${CLASSES[k].seats}, ` +
      `${perKm(k)} บาท/กม., ขั้นต่ำ ${toCustomerThb(MIN_FARE_USD[k]).toLocaleString("en-US")} บาท`
  ).join("\n");

  const header = `เส้นทาง | ${ORDER.map((k) => CLASSES[k].label).join(" | ")}`;
  const rows = ROUTES_USD.map(
    ([a, b, usd]) => `${a} ↔ ${b} | ${usd.map((u) => toCustomerThb(u).toLocaleString("en-US")).join(" | ")}`
  ).join("\n");

  return `<pricing>
ราคาเป็นบาท ต่อคัน ต่อเที่ยว (เที่ยวเดียว) รวมค่าน้ำมัน ค่าทางด่วน คนขับ รับที่สนามบินพร้อมป้ายชื่อ และรอฟรี 60 นาทีหลังเครื่องลง

ประเภทรถ (อัตราต่อกิโลเมตรและราคาขั้นต่ำ):
${classes}

ราคาตายตัวของเส้นทางยอดนิยม (ใช้ตารางนี้ก่อนเสมอ ถ้าเส้นทางตรงกัน ไป-กลับคิดเท่ากัน):
${header}
${rows}

วิธีคิดราคาเส้นทางที่ไม่มีในตาราง:
1. ประมาณระยะทางขับรถจริงจากต้นทางถึงปลายทางเป็นกิโลเมตร (ทางถนน ไม่ใช่เส้นตรง)
2. ราคา = ระยะทาง × บาท/กม. ของประเภทรถ ถ้าได้น้อยกว่าราคาขั้นต่ำ ให้ใช้ราคาขั้นต่ำ
3. ปัดขึ้นเป็นหลักร้อย
4. บอกลูกค้าว่าเป็น "ราคาประมาณ" และแอดมินจะยืนยันราคาสุดท้ายภายใน 2 ชั่วโมง
</pricing>`;
}
