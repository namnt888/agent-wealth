# Hướng Dẫn Xem Live DB VPS `sqld` (`https://db.reiwarden.io.vn`)

Hệ thống chạy **self-hosted VPS `sqld` (libSQL qua HTTPS)** làm Live Production DB duy nhất. Turso Cloud chỉ là bản backup đêm (warm-standby), **không** dùng làm DB chính.

---

## Cách 1: DBeaver Community (Native LibSQL Driver — miễn phí 100%)

DBeaver Community bản mới đã tích hợp sẵn **LibSQL JDBC driver**, không cần mua bản Pro/Ultimate.

1. Mở **DBeaver** → bấm **New Database Connection** (biểu tượng phích cắm `+`).
2. Gõ tìm **`LibSQL`** → chọn **LibSQL** → bấm **Next**.
3. Điền thông tin kết nối:
   - **Connect by:** chọn `URL`
   - **JDBC URL:**
     ```text
     jdbc:dbeaver:libsql:https://db.reiwarden.io.vn
     ```
   - *(Nếu dùng ô Host/Server thay vì URL: điền `https://db.reiwarden.io.vn`)*
4. Mục **Authentication (LibSQL Authentication)**:
   - Ô **`Token:`** → dán giá trị **`VPS_SQLD_AUTH_TOKEN`** (hoặc `TURSO_AUTH_TOKEN` của VPS `https://db.reiwarden.io.vn` — **KHÔNG** dán `TURSO_BACKUP_TOKEN`)
   - Tick **`Save password`** (để không phải dán lại lần sau).
5. Bấm **Test Connection** (nếu DBeaver hỏi tải LibSQL JDBC driver thì bấm **Download**).
6. Thành công → bấm **Finish**.

> **Lưu ý:** Nếu đặt tên kết nối, đặt rõ là **`VPS-sqld-LIVE (db.reiwarden.io.vn)`** và bật màu tag đỏ trong *Connection Settings → General → Connection type: Production* để tránh sửa nhầm dữ liệu live.

---

## Cách 2: DBeaver mở file snapshot SQLite Read-Only từ VPS (an toàn 100%)

Nếu chỉ cần soi dữ liệu / chạy báo cáo mà không muốn cài driver hoặc không muốn chạm live DB:

```bash
# Tải bản copy snapshot SQLite mới nhất từ VPS về thư mục tmp/ (gitignored)
scp <user>@<vps-host>:/path/to/latest-backup.db ./tmp/vps-readonly.db
```

1. Mở **DBeaver** → **New Database Connection** → chọn **SQLite**.
2. Browse tới `agent-wealth/tmp/vps-readonly.db` → bấm **Finish**.

> **Cảnh báo:** Tuyệt đối **không** mở write trực tiếp vào file `.db` / `-wal` của process `sqld` đang chạy trên VPS.

---

## Cách 3: Outerbase Studio (tên cũ LibSQL Studio — miễn phí, gọn nhẹ)

Nếu bạn muốn giao diện nhẹ hơn DBeaver chuyên cho SQLite/libSQL:
- **Bản macOS / Web miễn phí (AGPL-3.0):** tải tại `https://outerbase.com` hoặc mở bản web `https://libsqlstudio.com`.
- Chọn loại **LibSQL / Turso** → dán `https://db.reiwarden.io.vn` + token VPS (`VPS_SQLD_AUTH_TOKEN` / `TURSO_AUTH_TOKEN`).

---

## Phân biệt rõ VPS Primary vs Turso Cloud Backup (hết nhầm lẫn)

| Mục | Live Production Primary (**DÙNG** ở app/Vercel/DBeaver) | Nightly Warm-Standby Backup (**KHÔNG** dùng ở app) |
|---|---|---|
| **Tên biến khuyên dùng** | **`VPS_SQLD_URL`** / **`VPS_SQLD_AUTH_TOKEN`** *(vẫn nhận tên cũ `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN`)* | `TURSO_BACKUP_URL` / `TURSO_BACKUP_TOKEN` |
| **Định dạng URL** | `https://db.reiwarden.io.vn` | `libsql://...turso.io` |
| **Nơi lưu** | `.env.local` & Vercel Production Env | **Chỉ** đặt trên VPS backup cron (`infra/vps-sqld/backup.sh`) |

*Mẹo:* Trong `.env.local` và Vercel bạn có thể đổi hẳn tên `TURSO_DATABASE_URL` → **`VPS_SQLD_URL`** và `TURSO_AUTH_TOKEN` → **`VPS_SQLD_AUTH_TOKEN`**. Code `agent-wealth` ưu tiên đọc `VPS_SQLD_*` trước tiên nên nhìn phát biết ngay đâu là VPS live, đâu là Turso backup.
