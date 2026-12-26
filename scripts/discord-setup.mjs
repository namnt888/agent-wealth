#!/usr/bin/env node
/**
 * Register all 10 Finance OS Discord Slash Commands against a Guild.
 * Usage:
 *   node scripts/discord-setup.mjs --dry-run
 *   DISCORD_APPLICATION_ID=... DISCORD_GUILD_ID=... DISCORD_BOT_TOKEN=... node scripts/discord-setup.mjs
 */
const dryRun = process.argv.includes("--dry-run");

const SLASH_COMMANDS = [
  {
    name: "balance",
    description: "Xem số dư tài khoản ngân hàng hoặc thẻ tín dụng từ Live DB",
    options: [
      {
        name: "account",
        description: "Tên hoặc viết tắt (vd: vcb sig, VPBank, all)",
        type: 3,
        required: false,
      },
    ],
  },
  {
    name: "debts",
    description: "Xem công nợ đang mở theo người và kỳ",
    options: [
      { name: "person", description: "Tên người", type: 3, required: false },
    ],
  },
  {
    name: "cashback",
    description: "Xem tiến độ cashback thẻ tín dụng kỳ hiện tại",
    options: [
      { name: "card", description: "Tên thẻ", type: 3, required: false },
    ],
  },
  {
    name: "autopay",
    description: "Xem tổng quan cụm thẻ Auto-Pay sắp đến hạn",
    options: [
      { name: "cycle", description: "YYYY-MM", type: 3, required: false },
      { name: "cluster", description: "Tên cụm thẻ", type: 3, required: false },
    ],
  },
  {
    name: "txn",
    description: "Xem preview ghi giao dịch nhanh (text hoặc ảnh bill/bank)",
    options: [
      {
        name: "prompt",
        description: "Mô tả giao dịch (tuỳ chọn nếu gửi ảnh)",
        type: 3,
        required: false,
      },
      {
        name: "image",
        description: "Ảnh chụp bill / thông báo ngân hàng",
        type: 11,
        required: false,
      },
    ],
  },
  {
    name: "txns",
    description: "Xem danh sách giao dịch gần đây",
    options: [
      {
        name: "account",
        description: "Lọc tài khoản",
        type: 3,
        required: false,
      },
    ],
  },
  {
    name: "ask",
    description: "Hỏi trợ lý tài chính bằng tiếng Việt tự nhiên",
    options: [
      { name: "prompt", description: "Câu hỏi", type: 3, required: true },
    ],
  },
  {
    name: "butler",
    description: "Báo cáo tổng quan tài chính & gợi ý hành động",
    options: [
      {
        name: "prompt",
        description: "Yêu cầu tuỳ chọn",
        type: 3,
        required: false,
      },
    ],
  },
  {
    name: "wealth",
    description: "Xem tài sản đầu tư, vàng, chứng chỉ quỹ",
    options: [
      {
        name: "prompt",
        description: "Chi tiết tuỳ chọn",
        type: 3,
        required: false,
      },
    ],
  },
  {
    name: "insurance",
    description: "Tra cứu hợp đồng bảo hiểm",
    options: [
      {
        name: "prompt",
        description: "Chi tiết tuỳ chọn",
        type: 3,
        required: false,
      },
    ],
  },
];

const appId = process.env.DISCORD_APPLICATION_ID?.trim() ?? "";
const guildId = process.env.DISCORD_GUILD_ID?.trim() ?? "";
const botToken = process.env.DISCORD_BOT_TOKEN?.trim() ?? "";

if (dryRun) {
  console.log(
    `[DRY-RUN] ${SLASH_COMMANDS.length} slash commands: ${SLASH_COMMANDS.map((c) => `/${c.name}`).join(", ")}`,
  );
  console.log(
    `Env status: DISCORD_APPLICATION_ID=${appId ? "set" : "missing"}, DISCORD_GUILD_ID=${guildId ? "set" : "missing"}, DISCORD_BOT_TOKEN=${botToken ? "set" : "missing"}`,
  );
  process.exit(0);
}

if (!appId || !guildId || !botToken) {
  console.error(
    "Missing DISCORD_APPLICATION_ID, DISCORD_GUILD_ID, or DISCORD_BOT_TOKEN.",
  );
  process.exit(1);
}

const url = `https://discord.com/api/v10/applications/${encodeURIComponent(appId)}/guilds/${encodeURIComponent(guildId)}/commands`;
const res = await fetch(url, {
  method: "PUT",
  headers: {
    "content-type": "application/json",
    authorization: `Bot ${botToken}`,
  },
  body: JSON.stringify(SLASH_COMMANDS),
});

if (!res.ok) {
  console.error(`Discord API error HTTP ${res.status}: ${await res.text()}`);
  process.exit(1);
}
const created = await res.json();
console.log(
  `Registered ${Array.isArray(created) ? created.length : 0} Discord slash commands.`,
);
