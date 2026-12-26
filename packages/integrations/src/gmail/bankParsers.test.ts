import { describe, expect, it } from "vitest";
import { parseBankEmailAlert } from "./bankParsers";

describe("parseBankEmailAlert (Track 3A Gmail GAS parity)", () => {
  it("drops OTP and CVV emails before leaving GAS", () => {
    const res = parseBankEmailAlert({
      messageId: "msg-otp-1",
      sender: "alerts@vietcombank.com.vn",
      subject: "VCB Smart OTP",
      body: "Mã xác thực OTP của bạn là 123456. Không chia sẻ CVV.",
    });
    expect(res.dropped).toBe(true);
    expect(res.reason).toBe("SENSITIVE_CODE_FILTERED");
    expect(res.idempotencyKey).toBe("gmail:msg-otp-1");
  });

  it("parses VCB expense alert", () => {
    const res = parseBankEmailAlert({
      messageId: "msg-vcb-1",
      sender: "noreply@vietcombank.com.vn",
      subject: "Thông báo giao dịch thẻ VCB",
      body: "Giao dịch -242,064 VND tại Lazada ngày 14/12/2026.",
    });
    expect(res).toEqual({
      dropped: false,
      bank: "VCB",
      direction: "expense",
      amountVnd: 242064,
      merchant: "Lazada",
      occurredAt: "2026-12-14",
      idempotencyKey: "gmail:msg-vcb-1",
    });
  });

  it("parses VIB income refund alert", () => {
    const res = parseBankEmailAlert({
      messageId: "msg-vib-1",
      sender: "no-reply@vib.com.vn",
      subject: "VIB Card Notification",
      body: "Bạn được hoàn tiền +1,500,000 VNĐ tại Shopee ngày 2026-12-20.",
    });
    expect(res.dropped).toBe(false);
    expect(res.bank).toBe("VIB");
    expect(res.direction).toBe("income");
    expect(res.amountVnd).toBe(1500000);
    expect(res.merchant).toBe("Shopee");
    expect(res.occurredAt).toBe("2026-12-20");
  });

  it("parses Shinhan, VPBank, and MBB anonymized alerts", () => {
    const shinhan = parseBankEmailAlert({
      messageId: "msg-sh-1",
      sender: "ebanking@shinhan.com",
      subject: "Shinhan Card Alert",
      body: "Thanh toan 350.000 VND tai Highlands Coffee ngay 25/12/2026.",
    });
    expect(shinhan.bank).toBe("Shinhan");
    expect(shinhan.amountVnd).toBe(350000);

    const vp = parseBankEmailAlert({
      messageId: "msg-vp-1",
      sender: "info@vpbank.com.vn",
      subject: "VPBank thông báo biến động số dư",
      body: "Ghi nợ 1.250.000 VND tại Grab ngay 26/12/2026.",
    });
    expect(vp.bank).toBe("VPBank");
    expect(vp.amountVnd).toBe(1250000);

    const mbb = parseBankEmailAlert({
      messageId: "msg-mb-1",
      sender: "no-reply@mbbank.com.vn",
      subject: "MBBank Alert",
      body: "Chi tiêu 90.000 VND tại Circle K ngày 26/12/2026.",
    });
    expect(mbb.bank).toBe("MBB");
    expect(mbb.amountVnd).toBe(90000);
  });

  it("drops unrecognized non-financial email", () => {
    const res = parseBankEmailAlert({
      messageId: "msg-promo-1",
      sender: "news@example.com",
      subject: "Newsletter",
      body: "Weekly digest with no transaction amount.",
    });
    expect(res.dropped).toBe(true);
    expect(res.reason).toBe("UNRECOGNIZED_FORMAT");
  });
});
