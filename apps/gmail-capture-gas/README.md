# Track 3A — Gmail Bank Email Auto-Capture (Free GAS Poller)

Thay thế MacroDroid trả phí bằng bộ lọc Gmail + Google Apps Script miễn phí, chạy 5 phút/lần.

## Cài đặt nhanh
1. Trong Gmail, tạo Filter cho email biến động số dư từ VCB, VIB, Shinhan, VPBank, MBB → gắn nhãn `finance-bank-alert`.
2. Tạo project Apps Script mới, dán 3 file: `appsscript.json`, `BankParsers.js`, `Code.js`.
3. Vào **Project Settings → Script Properties**, thêm:
   - `AGENT_WEALTH_API_URL`: `https://agent-wealth.vercel.app`
   - `API_WRITE_TOKEN`: *(token ghi trên Vercel — không bao giờ commit)*
4. Vào **Triggers → Add Trigger**: hàm `pollBankAlertEmails`, Time-driven → Every 5 minutes.

Mọi email chứa `OTP`, `mã xác thực`, `CVV`, `CVC`, `PIN`, `mật khẩu` đều bị loại bỏ ngay tại GAS trước khi gọi API.
