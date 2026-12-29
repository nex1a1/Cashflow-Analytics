# Cashflow Shark

[![Vibe Coding](https://img.shields.io/badge/Vibe_Coding-100%25_AI_Built-ff69b4?style=for-the-badge&logo=probot)](https://github.com/)
[![Platform](https://img.shields.io/badge/Platform-PC--First_/_Desktop-blue?style=for-the-badge&logo=windows)](https://github.com/)
[![Tech Stack](https://img.shields.io/badge/Stack-React_TS_|_Node_TS_|_SQLite-3178C6?style=for-the-badge&logo=typescript)](https://github.com/)
[![Tests](https://img.shields.io/badge/Tests-Vitest-6E9F18?style=for-the-badge&logo=vitest)](https://github.com/)
[![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)

Cashflow Shark เป็นแอปจดรายรับรายจ่ายส่วนตัวที่บันทึกวันทำงานควบคู่ไปด้วย และติดตามพอร์ตลงทุนได้ในตัว ออกแบบมาให้ใช้บนคอมพิวเตอร์เท่านั้น หน้าจอจึงอัดข้อมูลได้แน่นกว่าแอปมือถือ ส่วนหน้าตาใช้ธีมมืดโทน Ferrari (พื้นเกือบดำกับแดง Rosso Corsa) มุมเหลี่ยม

> *"Keep swimming or drown."* ฉลามต้องว่ายน้ำตลอดเวลาถึงจะมีชีวิตรอด เรื่องเงินก็เหมือนกัน ถ้าอยากเป็นอิสระทางการเงินก็ต้องไม่หยุด

## สร้างด้วย AI ทั้งหมด

โค้ดทั้งโปรเจกต์เขียนโดย AI ไม่มีส่วนไหนที่คนพิมพ์เอง เครื่องมือที่ใช้มีสามตัว:

- Antigravity (Google DeepMind) วางโครงสร้างโปรเจกต์ จัดไฟล์ รันคำสั่ง และคุมภาพรวม
- Gemini (Flash / Pro) ทำฝั่งตรรกะ: สูตรการเงิน ฐานข้อมูล และคำสั่ง SQL / analytical views
- Claude (Claude Code) ขัดเกลา UI/UX ทำธีม Ferrari ระบบ motion แบบ CSS ล้วน ฟีเจอร์ใหม่ และชุดเทสต์

ทั้ง SQLite schema, Express API และหน้า React สร้างผ่าน prompt และ agentic workflow

## ฟีเจอร์

แอปมีห้าแท็บ: ภาพรวม, ปฏิทิน, ฐานข้อมูลบัญชี, พอร์ตลงทุน, ตั้งค่าระบบ (แท็บพอร์ตปิดได้ในหน้าตั้งค่า)

### ช่วงเวลาและรอบเงินเดือน
- ดูได้ทั้งเดือนปฏิทินและรอบเงินเดือน (25 ถึง 24 ของเดือนถัดไป) เลือกเดือนเดียว หลายเดือน ทั้งปี หรือทั้งหมด
- ทุกยอดในโหมดรอบเงินเดือนรวมฝั่ง client จากข้อมูลรายวัน ส่วนการส่งออกใช้เดือนปฏิทินเสมอ

### ภาพรวม: สองโหมด
- **Full (Dashboard):** เงินเหลือพร้อมแถบรายรับ/รายจ่ายและคำตอบ "ใช้แบบนี้ สิ้นเดือนพอไหม" (ลองปรับยอดต่อวันได้), Sankey คู่กับเพดาน 50/30/20, หมวดรายจ่ายเทียบยอดปกติพร้อมรายการใหญ่สุดในหมวด, งบที่ลดลงรายวัน (ดูหลายเดือนจะเป็นแนวโน้ม 50/30/20 แทน), กราฟหลักกับค่าใช้จ่ายต่อวัน, ภาพรวมพอร์ต และตารางกระแสเงินสด
- **Lite (Kakeibo):** หน้าเดียวแบบสรุป ทั้งปฏิทินการใช้เงิน ค่าใช้จ่ายคงที่ และบันทึกทบทวนประจำเดือน โหมดนี้ไม่โหลด Chart.js เลย
- พยากรณ์สิ้นเดือนคูณเฉพาะกลุ่มที่ใช้เป็นนิสัยรายวัน (เจออย่างน้อย 25% ของวันที่ใช้เงิน) ส่วนรายการก้อนใหญ่นับครั้งเดียว รายการที่จดล่วงหน้านับเป็นยอดผูกพัน
- กราฟหลักตัดแกน y ให้เองเมื่อมีวันเดียวที่สูงกว่าวันอื่นมาก และการเทียบรายไตรมาส/ครึ่งปี/ปีเทียบเฉพาะเดือนที่มีคู่
- Sankey 5 คอลัมน์ ตั้งแต่กลุ่มรายรับ เงินรวม กลุ่มรายจ่ายและการลงทุน หมวด ไปจนถึงรายการย่อย ตำแหน่ง node ล็อกไว้ ตอนกรองจึงไม่สลับตำแหน่ง

### ปฏิทินและบันทึกวันทำงาน
- บันทึกประเภทวัน (ทำงาน, วันหยุด, ลา, OT ฯลฯ) และโน้ตพร้อมไอคอนคู่กับรายการเงิน
- เดือนเดียว: ปฏิทินด้านซ้าย คอลัมน์ขวาแยก รายรับ / NEED / WANT / SAVE พร้อมชื่อและยอด ซ่อนได้รายหมวด
- หลายเดือน: 2–3 เดือนแสดงเป็นการ์ดพร้อมสรุป 4–12 เดือนเป็น heat grid เกินหนึ่งปีเป็นตารางเดือน × วัน พร้อมยอดรายปี ตั้งแต่ 4 เดือนขึ้นไปสลับเป็นแถบรายสัปดาห์แบบ GitHub ได้
- สลับสีวันได้ระหว่างยอดใช้จ่าย (ขั้นเงินตายตัวต่อวัน) กับสีของประเภทวัน

### ฐานข้อมูลบัญชี (Ledger)
- ตาราง pivot วัน × หมวด ชี้แล้วไฮไลต์แถวกับคอลัมน์ด้วย CSS ล้วน คลิกเพื่อปักหมุด tooltip ได้หลายอันพร้อมกัน
- โหมดรอบเงินเดือนมีแถบต่อรอบ บอกวันที่เหลือ ไฮไลต์วันนี้ และยอดสะสมตั้งแต่วันเงินเดือนเข้า
- ตัวกรองแบบ chip, ค้นหาย้อนหลังด้วย SQLite FTS5 (ภาษาไทยที่ FTS ตัดคำไม่ได้จะค้นด้วย `LIKE` แทน) และแก้ยอดเงินหรือคำอธิบายได้ในตาราง

### พอร์ตลงทุน
- สินทรัพย์ทองคำแท่ง ทองรูปพรรณ หุ้นไทย หุ้น US คริปโต กองทุน และอื่นๆ ซื้อ/ขายบันทึกเป็นรายการในกลุ่มการลงทุน
- ดึงราคาอัตโนมัติ (ราคาทองไทย, Yahoo Finance, CoinGecko) แบบ best-effort ถ้าดึงไม่ได้จะใช้ราคาล่าสุดที่เก็บไว้หรือราคาที่กรอกเองพร้อมวันที่
- จดมูลค่าพอร์ตวันละหนึ่งจุดเพื่อวาดกราฟต้นทุนเทียบมูลค่า

### เพิ่มรายการ
- หน้าต่างของวันและหน้าต่างเพิ่มหลายรายการ แนะนำรายการจากประวัติ (QuickSuggest) จัดกลุ่มตามราคาและกรองด้วย chip
- นำเข้า CSV พร้อมคู่มือและหน้าพรีวิว ส่งออก CSV/JSON โดยดึงจากฐานข้อมูลตรง ตัวกรองบนหน้าจอจึงไม่ทำให้ข้อมูลหาย

### ตั้งค่าระบบ
- จัดการกลุ่ม หมวดหมู่ ประเภทวัน และงบประมาณ สีหมวดตามสีกลุ่มพร้อมปรับความเข้ม ไอคอนเลือกจากชุด Lucide (ไม่ใช้อิโมจิ)
- ลบสิ่งที่ยังมีข้อมูลผูกอยู่จะถูกปฏิเสธจากเซิร์ฟเวอร์พร้อมเหตุผลภาษาไทย ลบรายการแบบ soft delete และมีปุ่ม "เลิกทำ"

### สำรองข้อมูลและ log
- สำรองฐานข้อมูลลง `backend/backups/` ทุกครั้งที่เปิดเซิร์ฟเวอร์ กดปุ่มใน ตั้งค่าระบบ > ข้อมูล กด `[B]` ใน terminal หรือเรียก `POST /api/backup` เพื่อสำรองเมื่อไรก็ได้ (`[Q]` ปิดเซิร์ฟเวอร์) ถ้าการเปิดครั้งนั้นปรับโครงสร้างตาราง จะเก็บสำเนาก่อนปรับไว้เป็น `pre-upgrade-<วันที่>.db` ด้วย
- ทุกการเพิ่ม/แก้ไข/ลบ พิมพ์ log ภาษาไทยหนึ่งบรรทัดลง terminal

## Tech stack

เวอร์ชันที่แน่นอนดูใน `package.json` ของแต่ละฝั่ง

| ชั้น | เทคโนโลยี | หมายเหตุ |
| :--- | :--- | :--- |
| Frontend | React 19, TypeScript 7, Vite 8, React Compiler 1.0 | SPA, compiler ทำ memo ให้ตอน build |
| Styling | Tailwind CSS 4 (`@theme` ใน CSS), Inter + Bai Jamjuree | ตัวเลขใช้ฟอนต์ mono "Shark Digits", `.tabular-nums` |
| กราฟ | Chart.js 4, react-chartjs-2 5, chartjs-chart-sankey 0.19 | Sankey 5 คอลัมน์, กราฟหลายแกน |
| ฟอร์ม | react-hook-form 7, Zod 4, @hookform/resolvers 5 | ตรวจค่าฝั่ง client และแปลงเป็นสตางค์ |
| Backend | Node.js 24, Express 5, tsx | REST API, controller และ service มี type |
| ฐานข้อมูล | better-sqlite3 13 | SQLite แบบ synchronous, FTS5, STRICT mode |
| ความปลอดภัย | helmet 8, cors 2 | security headers, CORS whitelist |
| เทสต์ | Vitest 5 (ทั้งสองฝั่ง), jsdom | ราว 150 ไฟล์ เน้นตัวเลขเงิน ข้อมูลที่บันทึก และการคำนวณวันที่ |

## ฐานข้อมูล

เงินทุกจำนวนเก็บและคำนวณเป็นสตางค์ (จำนวนเต็ม) เพื่อไม่ให้ทศนิยมแบบ floating-point คลาดเคลื่อน แปลงเป็นบาทตอนแสดงบนหน้าจอเท่านั้น

ทุกตารางใช้ SQLite `STRICT` ฐานข้อมูลรุ่นเก่าที่ตารางยังไม่เป็น STRICT เปิดกับรุ่นนี้ไม่ได้ ต้องเปิดด้วยโค้ดที่ commit `2fea233` หนึ่งครั้งก่อน

```
┌──────────────────────────────────────────────────────────────────────┐
│                    SQLite Database Engine (STRICT Mode)              │
│  PRAGMA journal_mode = DELETE  │  PRAGMA foreign_keys = ON          │
│  PRAGMA synchronous = FULL     │  PRAGMA busy_timeout = 5000        │
└───────────────────────────────┬──────────────────────────────────────┘
                                │
       ┌────────────────────────┼────────────────────────┐
       ▼                        ▼                        ▼
┌──────────────┐       ┌──────────────┐         ┌─────────────────┐
│ cashflow_    │ 1   * │ categories   │ 1     * │ transactions    │
│ groups       ├───────┤              ├─────────┤ (Amount Satang) │
└──────────────┘       └──────────────┘         └───┬─────────┬───┘
                                                    │ Triggers│ asset_id
       ┌────────────────────────────────────────────┤         ▼
       ▼                        ▼                   ▼   ┌──────────────┐
┌──────────────┐       ┌──────────────┐  ┌──────────────┐│ assets       │
│ day_types    │ 1   * │calendar_days │  │transactions_ ││ price_cache  │
│              ├───────┤              │  │fts (FTS5)    ││ portfolio_   │
└──────────────┘       └──────────────┘  └──────────────┘│ snapshots    │
                                                         └──────────────┘
```

### ตาราง
- `cashflow_groups`: กลุ่มใหญ่ (`income`, `expense`, `savings`) พร้อมประเภทการจัดสรร (`need`, `want`, `savings`) สี และไอคอน กลุ่ม `savings` หมายถึงการลงทุน ไม่นับเป็นรายจ่าย
- `categories`: หมวดหมู่ย่อยที่ผูกกับกลุ่ม (`order_index`, `icon`, `color`)
- `transactions`: รายการจริง ยอดเงินเป็นสตางค์ (เก็บค่าบวกเสมอ) มี `allocation_type` และลบแบบ soft delete (`is_deleted`) รายการซื้อขายสินทรัพย์มี `asset_id`, `trade_side` (`buy` / `sell`) และ `units`
- `day_types`: ประเภทวัน (ทำงาน, วันหยุด, ลา, OT ฯลฯ) พร้อมสีและไอคอน
- `calendar_days`: ประเภทวัน โน้ต และไอคอนโน้ตของแต่ละวัน (`date` เป็น PK รูปแบบ `YYYY-MM-DD`)
- `assets`, `price_cache`, `portfolio_snapshots`: สินทรัพย์ ราคาล่าสุดที่ดึงมา และมูลค่าพอร์ตรายวัน
- `settings`: ค่าตั้งค่าแบบ key-value
- `transactions_fts`: FTS5 virtual table สำหรับค้นหาคำอธิบายรายการ

### Views และ triggers
- `v_monthly_summary`, `v_daily_burn`, `v_category_monthly`: ยอดรายเดือน รายจ่ายรายวันคู่กับประเภทวัน และยอดของแต่ละหมวดในแต่ละเดือน ยอดกลุ่มการลงทุนใช้ `SIGNED_AMOUNT` ที่พลิกรายการขายเป็นค่าลบ
- triggers: อัปเดต `updated_at` ให้เอง, ซิงค์ดัชนี FTS5 ทุกครั้งที่เพิ่ม/แก้/ลบรายการ และบังคับให้รายการซื้อขายอยู่ในกลุ่มการลงทุนเท่านั้น
- ใช้ `PRAGMA journal_mode = DELETE` เพราะเสถียรกว่าบน Docker bind mount และ filesystem ของ Windows

## เริ่มใช้งาน

### แบบที่ 1: Docker Compose (ใช้งานจริง)

ไม่ต้องลง Node.js บนเครื่อง container เดียวเสิร์ฟทั้ง API และหน้าเว็บที่ build แล้ว เปิดได้เฉพาะเครื่องนี้ (`127.0.0.1`) เพราะ API ไม่มีระบบล็อกอิน

```bash
docker compose up -d              # เริ่ม
docker compose up -d --build prod # อัปเดตหลังแก้โค้ด
docker compose logs -f            # ดู log
```

- หน้าเว็บและ API: [http://localhost:5173](http://localhost:5173)
- ฐานข้อมูลอยู่ที่ `backend/data/cashflow.db` สำรองอยู่ที่ `backend/backups/`

### แบบที่ 2: Docker สำหรับพัฒนา (hot reload)

container `expense_dev` รัน Backend (`tsx watch`) และ Frontend (Vite HMR) ด้วยกัน log ขึ้นต้นด้วย `[api]` / `[web]` และ**ใช้ฐานข้อมูลเดียวกับแบบที่ 1**

```bash
docker compose up -d dev
docker logs -f expense_dev
docker compose stop dev   # อย่าใช้ docker compose --profile dev down เพราะจะลบ prod ไปด้วย
```

- Frontend: [http://localhost:5172](http://localhost:5172)
- Backend API: [http://localhost:3000](http://localhost:3000)

### แบบที่ 3: Local development

ต้องมี [Node.js 24](https://nodejs.org/) และ `npm`

```bash
# Terminal 1: Backend API (port 3000)
cd backend
npm install
npm run dev

# Terminal 2: Frontend (port 5173, ส่ง /api ต่อไปที่ backend)
cd frontend
npm install
npm run dev
```

### ข้อมูลตัวอย่าง

```bash
cd backend
npm run seed:demo   # สร้าง cashflow_demo.db ข้างฐานข้อมูลจริง ไม่แตะข้อมูลจริง
```

ตั้ง `USE_DEMO_DB=true` ให้ API เปิดฐานข้อมูลตัวอย่าง และ `VITE_DEMO_MODE=true` เพื่อขึ้นป้ายโหมดสาธิต

## เทสต์

ใช้ Vitest ทั้ง frontend และ backend เทสต์คุมตัวเลขเงิน ข้อมูลที่บันทึก และการคำนวณวันที่ ไม่ได้คุมรายละเอียด UI ชุด frontend รันบน pool `vmThreads` จบในไม่ถึง 10 วินาที

```bash
# Backend: ใช้ DB_PATH ของแอป จึงต้องชี้ไปที่ไฟล์ชั่วคราวเสมอ
cd backend
DB_PATH=/tmp/test.db npm test

# Frontend
cd frontend
npm test
```

`frontend/src/__tests__/App.smoke.test.tsx` และ `App.lite.smoke.test.tsx` เปิดทุกแท็บในแต่ละโหมดภาพรวมกับ API จำลอง

## ความปลอดภัย

| ชั้น | ใช้อะไร | รายละเอียด |
| :--- | :--- | :--- |
| เครือข่าย | bind `127.0.0.1` | API ไม่มีล็อกอิน จึงเปิดได้เฉพาะเครื่องนี้ |
| HTTP headers | helmet | กัน XSS, clickjacking, MIME sniffing (ปิด CSP ไว้เพราะกราฟใช้ inline) |
| CORS | Origin whitelist | เฉพาะ `localhost` / `127.0.0.1` พอร์ต 5173, 5172 และ `localhost:3000` override ได้ด้วย env `ALLOWED_ORIGINS` |
| ตรวจ input | Zod | ทั้ง mutation payload และ query parameter ผ่าน schema |
| SQL injection | Parameterized queries | ทุก query ใช้ `db.prepare()` ไม่ต่อ string |
| ความถูกต้องของข้อมูล | SQLite STRICT, foreign keys, triggers | บังคับชนิดข้อมูลที่ระดับ storage และปฏิเสธการลบที่ทำให้ข้อมูลกำพร้า (409) |
| การปิดเซิร์ฟเวอร์ | Graceful shutdown | ปิด HTTP → รอ request ค้าง → ปิด SQLite → ออก (timeout 5 วินาที) |

## License

MIT License ดูรายละเอียดที่ [LICENSE](LICENSE)

> สร้างโดย Cashflow Shark ร่วมกับ Antigravity, Gemini และ Claude
