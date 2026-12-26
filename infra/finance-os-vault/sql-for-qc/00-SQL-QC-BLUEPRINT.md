# 00 — Lộ Trình Học SQL Thực Chiến Cho QC / QA (DBeaver + VPS `sqld`)

> **Môi trường thực hành:** DBeaver kết nối `VPS-sqld-LIVE (db.reiwarden.io.vn)` (dialect **SQLite / libSQL**).
> **Nguyên tắc an toàn cho QC:** Trong 7 bài đầu, **CHỈ chạy `SELECT`** (đọc dữ liệu) — không chạy `UPDATE` / `DELETE` trực tiếp lên dữ liệu Live.

---

## Bản đồ 8 bài học (Từ Cơ Bản → Nâng Cao)

```mermaid
flowchart LR
    B1["Bài 1: Tư duy SQL & SELECT cơ bản"] --> B2["Bài 2: Lọc nâng cao (NULL, LIKE, CASE)"]
    B2 --> B3["Bài 3: Gom nhóm & tìm trùng (GROUP BY / HAVING)"]
    B3 --> B4["Bài 4: Nối bảng & tìm orphan (JOIN)"]
    B4 --> B5["Bài 5: Subquery & CTE (WITH ... AS)"]
    B5 --> B6["Bài 6: Window Functions (Running Balance)"]
    B6 --> B7["Bài 7: Views, Indexes & EXPLAIN"]
    B7 --> B8["Bài 8: Checklist SQL Test Patterns cho QC"]
```

---

## Chi tiết từng bài & kỹ năng QC đạt được

| Bài | Chủ đề chính | Câu lệnh / Function trọng tâm | Tình huống QC thực chiến áp dụng |
|---|---|---|---|
| **[[01-Bai-1-SQL-Co-Ban-Cho-QC\|Bài 1]]** | Tư duy SQL & truy vấn cơ bản | `SELECT`, `FROM`, `WHERE`, `ORDER BY`, `LIMIT`, `COUNT`, `SUM`, `AVG`, `MIN`, `MAX`, `LOWER`, `TRIM`, `COALESCE` | Đếm số lượng, kiểm tra âm/0, phát hiện NULL, kiểm tra giao dịch mới nhất |
| **Bài 2** | Lọc nâng cao & chuẩn hóa | `IN`, `BETWEEN`, `LIKE`, `IS NULL`, `IS NOT NULL`, `CASE WHEN ... THEN ... ELSE ... END` | Kiểm tra sai định dạng ngày, kiểm tra phân loại merchant (`Shopee`/`Lazada`) |
| **Bài 3** | Gom nhóm & phát hiện trùng | `GROUP BY`, `HAVING`, `COUNT(DISTINCT ...)` | Tìm duplicate transactions, đối soát tổng chi theo tháng/thẻ |
| **Bài 4** | Nối bảng & toàn vẹn dữ liệu | `INNER JOIN`, `LEFT JOIN`, anti-join (`WHERE right.id IS NULL`) | Tìm giao dịch mồ côi (`account_id` không tồn tại), đối chiếu nợ người & cashback |
| **Bài 5** | Truy vấn nhiều bước dễ đọc | Subquery (`IN (SELECT ...)`), CTE (`WITH step1 AS (...)`) | Viết SQL đối soát phức tạp rõ từng bước để dán vào Jira/PR bug report |
| **Bài 6** | Window Functions | `ROW_NUMBER()`, `RANK()`, `SUM() OVER (...)`, `LAG()` / `LEAD()` | Tính số dư lũy kế (running balance) từng dòng sao kê, bắt dòng lệch đầu tiên |
| **Bài 7** | Views, Indexes & Hiệu năng | `CREATE VIEW`, `v_account_available_balance`, `EXPLAIN QUERY PLAN` | Kiểm tra công thức view, xác minh query có dùng index thay vì full table scan |
| **Bài 8** | Playbook SQL cho QC | `SELECT` before/after CRUD, idempotency check, zero-residual (`delta = 0 ₫`) | Verify tự động sau mỗi lần release API / chatbot / batch Excel |

---

## Bắt đầu ngay
- Mở **[[01-Bai-1-SQL-Co-Ban-Cho-QC|Bài 1 — SQL Cơ Bản Cho QC (Có Mind Map, Sơ Đồ ER & 6 Query Thực Hành)]]** và copy chạy trực tiếp trong DBeaver!
