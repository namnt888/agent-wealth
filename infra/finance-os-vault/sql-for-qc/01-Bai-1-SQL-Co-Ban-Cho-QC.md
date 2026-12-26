# Bài 1 — SQL Cơ Bản Cho QC (DBeaver + `agent-wealth`)

> **Mục tiêu bài 1:** Hiểu đúng thứ tự SQL chạy trong DB, đọc được sơ đồ bảng thật (`accounts`, `transactions`, `people`), nắm chắc nhóm lệnh lọc + hàm tổng hợp cơ bản, và chạy được **6 query tìm bug thật** trên DBeaver.

---

## 1. Mind Map: Bức tranh lớn về SQL cho QC

```mermaid
flowchart TD
    SQL["SQL cho QC / QA"]
    SQL --> DQL["Đọc & Kiểm chứng (DQL)"]
    SQL --> RULE["Kiểm tra Logic Nghiệp vụ"]
    SQL --> PERF["Hiệu năng & Toàn vẹn"]

    DQL --> S1["SELECT / FROM / WHERE"]
    DQL --> S2["ORDER BY / LIMIT"]
    DQL --> S3["COUNT / SUM / MIN / MAX"]

    RULE --> R1["Tìm NULL / giá trị sai"]
    RULE --> R2["Tìm trùng (Duplicate)"]
    RULE --> R3["Đối chiếu UI vs DB thật"]

    PERF --> P1["View & Index"]
    PERF --> P2["EXPLAIN QUERY PLAN"]
```

---

## 2. Thứ tự chạy thật của một câu SQL (RẤT quan trọng khi debug!)

Người mới hay nghĩ SQL chạy từ trên xuống (`SELECT` trước), nhưng **DB thực thi theo thứ tự sau**:

```mermaid
flowchart LR
    F["1. FROM<br/>(Chọn bảng)"] --> W["2. WHERE<br/>(Lọc từng dòng)"]
    W --> G["3. GROUP BY<br/>(Gom nhóm)"]
    G --> H["4. HAVING<br/>(Lọc sau gom nhóm)"]
    H --> S["5. SELECT<br/>(Chọn cột & tính hàm)"]
    S --> O["6. ORDER BY<br/>(Sắp xếp)"]
    O --> L["7. LIMIT<br/>(Cắt số dòng)"]
```

> **Mẹo QC:** Vì `WHERE` chạy **trước** `SELECT`, bạn **không thể** dùng alias vừa đặt ở `SELECT` bên trong `WHERE`. Ví dụ `SELECT amount AS amt ... WHERE amt > 0` sẽ báo lỗi!

---

## 3. Sơ đồ 3 bảng cốt lõi trong `db.reiwarden.io.vn` (ER Diagram)

```mermaid
erDiagram
    ACCOUNTS ||--o{ TRANSACTIONS : "account_id (FK)"
    PEOPLE ||--o{ TRANSACTIONS : "person_id (FK)"

    ACCOUNTS {
        TEXT id PK
        TEXT name
        TEXT type "bank | credit_card | investment"
        REAL initial_balance
        REAL credit_limit
        INTEGER is_active "1 = active, 0 = off"
    }

    PEOPLE {
        TEXT id PK
        TEXT name
        TEXT sheet_url
        INTEGER is_active
    }

    TRANSACTIONS {
        TEXT id PK
        TEXT account_id FK
        TEXT person_id FK
        TEXT category_id FK
        TEXT type "expense | income | transfer"
        REAL amount
        TEXT status "posted | ..."
        TEXT subtype "refunded | waiting_refund | ..."
        TEXT recon "refunded | ..."
        TEXT occurred_at
        REAL cashback_share_percent
        REAL cashback_share_fixed
    }
```

- **PK (Primary Key):** mã định danh duy nhất của mỗi dòng (ví dụ `id` là UUID).
- **FK (Foreign Key):** cột nối sang bảng khác (ví dụ `transactions.account_id` nối về `accounts.id`).

---

## 4. Từ điển Toán tử & Hàm cơ bản hay dùng nhất

### Toán tử lọc trong `WHERE`
| Toán tử | Ý nghĩa | Ví dụ |
|---|---|---|
| `=` / `!=` | Bằng / Khác | `type = 'expense'` |
| `>`, `<`, `>=`, `<=` | So sánh số hoặc ngày | `amount <= 0` |
| `AND` / `OR` | Kết hợp điều kiện | `status = 'posted' AND amount > 100000` |
| `IN (...)` | Nằm trong danh sách | `subtype IN ('refunded', 'waiting_refund')` |
| `BETWEEN a AND b` | Trong khoảng `[a, b]` | `amount BETWEEN 10000 AND 500000` |
| `LIKE '%abc%'` | Chứa chuỗi (không phân biệt hoa/thường trên ASCII) | `LOWER(notes) LIKE '%shopee%'` |
| `IS NULL` / `IS NOT NULL` | Kiểm tra trống (CẤM dùng `= NULL`!) | `category_id IS NULL` |

### Hàm tổng hợp & xử lý chuỗi
| Hàm | Công dụng | Ghi chú cho QC |
|---|---|---|
| `COUNT(*)` | Đếm số dòng | Kiểm tra có bị tạo thừa/thiếu bản ghi sau API call không |
| `SUM(amount)` | Tính tổng | Đối soát tổng tiền giữa UI và DB |
| `MIN(amount)` / `MAX(amount)` | Nhỏ nhất / Lớn nhất | Phát hiện nhanh giá trị bất thường (outlier) |
| `AVG(amount)` | Trung bình | Thống kê nhanh |
| `LOWER(col)` / `TRIM(col)` | Chữ thường / cắt khoảng trắng | Phát hiện bug khoảng trắng ẩn (`'VCB '` != `'VCB'`) |
| `COALESCE(col, 0)` | Nếu `NULL` thì thay bằng `0` | Tránh phép cộng bị biến thành `NULL` |

---

## 5. Thực hành ngay: 6 Query QC chạy trực tiếp trên DBeaver

> Mở DBeaver → kết nối `VPS-sqld-LIVE` → bấm **`SQL Editor`** (`Cmd + ]` / `Ctrl + ]`) → bôi đen từng câu → bấm `Cmd + Enter` (`Ctrl + Enter`).

### Query 1: Kiểm tra danh sách tài khoản đang hoạt động
```sql
SELECT id, name, type, credit_limit, is_active
FROM accounts
WHERE is_active = 1
ORDER BY type, name;
```
*Kỳ vọng QC:* Thấy đủ các bank (`type = 'bank'`) và thẻ (`type = 'credit_card'`).

### Query 2: Bắt bug dữ liệu thiếu `category_id` (NULL check)
```sql
SELECT id, occurred_at, type, amount, notes
FROM transactions
WHERE status = 'posted'
  AND category_id IS NULL
LIMIT 20;
```
*Kỳ vọng QC:* **0 dòng.** Nếu có dòng trả về → giao dịch bị lọt rule bắt buộc `category_id`!

### Query 3: Bắt bug giao dịch hủy/hoàn tiền nhưng vẫn còn cashback
```sql
SELECT id, occurred_at, amount, subtype, recon,
       cashback_share_percent, cashback_share_fixed
FROM transactions
WHERE LOWER(COALESCE(subtype, '')) IN ('waiting_refund', 'refunded', 'cancelled', 'canceled')
  AND (COALESCE(cashback_share_percent, 0) > 0
       OR COALESCE(cashback_share_fixed, 0) > 0);
```
*Kỳ vọng QC:* **0 dòng.** Mọi đơn hủy/hoàn tiền phải có cashback = `0`!

### Query 4: Bắt bug số tiền âm hoặc bằng 0
```sql
SELECT id, occurred_at, type, amount, notes
FROM transactions
WHERE amount <= 0
LIMIT 20;
```
*Kỳ vọng QC:* Kiểm tra xem có bản ghi lỗi validation số tiền hay không.

### Query 5: Xem 10 giao dịch mới nhất vừa ghi (Verify sau khi gọi API/Chatbot)
```sql
SELECT id, occurred_at, type, amount, shop_source, status, notes
FROM transactions
ORDER BY created_at DESC
LIMIT 10;
```
*Mẹo QC:* Ngay sau khi nhờ OpenClaw/Discord tạo giao dịch test, chạy câu này để lấy UUID thật đối chiếu.

### Query 6: Tổng hợp số dòng & tổng tiền cơ bản
```sql
SELECT
  COUNT(*) AS total_txns,
  COALESCE(SUM(amount), 0) AS sum_amount,
  MIN(amount) AS min_amount,
  MAX(amount) AS max_amount
FROM transactions
WHERE status = 'posted';
```

---

## 6. Bài tập tự luyện trước khi sang Bài 2
1. Sửa **Query 5** để chỉ hiện các giao dịch có `shop_source = 'Shopee'`, mới nhất lên trước, tối đa `5` dòng.
2. Viết 1 query tìm các giao dịch có `notes` chứa chữ `'lazada'` (không phân biệt hoa/thường bằng `LOWER(notes)`).
3. Kiểm tra xem có tài khoản nào trong `accounts` đang bị `is_active = 0` không.

→ Khi xong, quay lại báo mình chấm bài và mở tiếp **Bài 2: Lọc nâng cao (`IN`, `BETWEEN`, `LIKE`, `CASE WHEN`)**!
