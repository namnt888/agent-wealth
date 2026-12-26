import { createHmac } from "node:crypto";
import { createRepositories } from "@agent-wealth/db";
import { createMigratedTestDb } from "@agent-wealth/db/testing";
import { createFinanceServices } from "@agent-wealth/domain";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  resetServerContextForTesting,
  setServerContextForTesting,
} from "../../../../lib/db";
import { resetRateLimiterForTesting } from "../../../../lib/rateLimit";
import { POST as discordPost } from "../discord/route";
import { POST as telegramPost } from "../telegram/route";

const TG_SECRET = "test-telegram-webhook-secret";

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

async function generateEd25519Keypair() {
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const rawPub = new Uint8Array(
    await crypto.subtle.exportKey("raw", pair.publicKey),
  );
  return {
    publicKeyHex: Buffer.from(rawPub).toString("hex"),
    privateKey: pair.privateKey,
  };
}

async function signDiscord(
  privateKey: CryptoKey,
  timestamp: string,
  rawBody: string,
): Promise<string> {
  const message = Buffer.concat([
    Buffer.from(timestamp, "utf8"),
    Buffer.from(rawBody, "utf8"),
  ]);
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: "Ed25519" }, privateKey, message),
  );
  return Buffer.from(sig).toString("hex");
}

describe("Telegram & Discord webhook routes", () => {
  let closeDb: (() => void) | null = null;
  let discordPubHex = "";
  let discordPrivKey: CryptoKey;
  let origTgSecret: string | undefined;
  let origDiscordPub: string | undefined;

  beforeEach(async () => {
    origTgSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    origDiscordPub = process.env.DISCORD_PUBLIC_KEY;
    const pair = await generateEd25519Keypair();
    discordPubHex = pair.publicKeyHex;
    discordPrivKey = pair.privateKey;
    process.env.TELEGRAM_WEBHOOK_SECRET = TG_SECRET;
    process.env.DISCORD_PUBLIC_KEY = discordPubHex;
    resetRateLimiterForTesting();

    const testDb = await createMigratedTestDb();
    closeDb = () => testDb.close();
    const repos = createRepositories(testDb.client);
    const services = createFinanceServices(repos);
    await repos.accounts.create({
      name: "VCB Salad",
      type: "bank",
      initialBalance: 15_000_000,
    });
    await repos.people.create({ name: "Tuan", label: "Tuấn" });
    setServerContextForTesting({ client: testDb.client, repos, services });
  });

  afterEach(() => {
    if (origTgSecret === undefined) delete process.env.TELEGRAM_WEBHOOK_SECRET;
    else process.env.TELEGRAM_WEBHOOK_SECRET = origTgSecret;
    if (origDiscordPub === undefined) delete process.env.DISCORD_PUBLIC_KEY;
    else process.env.DISCORD_PUBLIC_KEY = origDiscordPub;
    resetServerContextForTesting();
    resetRateLimiterForTesting();
    closeDb?.();
    closeDb = null;
  });

  it("rejects unauthorized, bad-HMAC, and stale Telegram webhook requests with 401", async () => {
    const body = JSON.stringify({
      update_id: 1001,
      message: { chat: { id: 1 }, date: nowSec(), text: "số dư tất cả" },
    });

    // Missing auth headers
    expect(
      (
        await telegramPost(
          new Request("http://localhost:3000/api/webhooks/telegram", {
            method: "POST",
            body,
          }),
        )
      ).status,
    ).toBe(401);

    // Wrong secret token
    expect(
      (
        await telegramPost(
          new Request("http://localhost:3000/api/webhooks/telegram", {
            method: "POST",
            headers: { "x-telegram-bot-api-secret-token": "wrong" },
            body,
          }),
        )
      ).status,
    ).toBe(401);

    // Stale header timestamp
    const staleTs = String(nowSec() - 600);
    const staleSig = createHmac("sha256", TG_SECRET)
      .update(`${staleTs}.${body}`)
      .digest("hex");
    expect(
      (
        await telegramPost(
          new Request("http://localhost:3000/api/webhooks/telegram", {
            method: "POST",
            headers: {
              "x-webhook-timestamp": staleTs,
              "x-webhook-signature": `sha256=${staleSig}`,
            },
            body,
          }),
        )
      ).status,
    ).toBe(401);

    // Stale message.date when header timestamp absent
    const staleBody = JSON.stringify({
      update_id: 1002,
      message: { chat: { id: 1 }, date: nowSec() - 600, text: "số dư tất cả" },
    });
    expect(
      (
        await telegramPost(
          new Request("http://localhost:3000/api/webhooks/telegram", {
            method: "POST",
            headers: { "x-telegram-bot-api-secret-token": TG_SECRET },
            body: staleBody,
          }),
        )
      ).status,
    ).toBe(401);
  });

  it("handles valid HMAC Telegram balance query, dry-run write preview, and update_id dedupe", async () => {
    const ts = String(nowSec());
    const body = JSON.stringify({
      update_id: 2001,
      message: { chat: { id: 99 }, date: Number(ts), text: "số dư tất cả" },
    });
    const sig = createHmac("sha256", TG_SECRET)
      .update(`${ts}.${body}`)
      .digest("hex");

    const res = await telegramPost(
      new Request("http://localhost:3000/api/webhooks/telegram", {
        method: "POST",
        headers: {
          "x-webhook-timestamp": ts,
          "x-webhook-signature": `sha256=${sig}`,
        },
        body,
      }),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.idempotentReplay).toBe(false);
    expect(json.data.reply).toContain("VCB Salad");
    expect(json.data.reply).toContain("15.000.000");

    // Duplicate update_id replays stored response
    const replayRes = await telegramPost(
      new Request("http://localhost:3000/api/webhooks/telegram", {
        method: "POST",
        headers: {
          "x-webhook-timestamp": ts,
          "x-webhook-signature": `sha256=${sig}`,
        },
        body,
      }),
    );
    const replay = await replayRes.json();
    expect(replay.data.idempotentReplay).toBe(true);

    // Mutating prompt runs in dryRun preview mode (zero DB writes)
    const writeBody = JSON.stringify({
      update_id: 2002,
      message: {
        chat: { id: 99 },
        date: nowSec(),
        text: "chi 50k ăn trưa bằng VCB Salad",
      },
    });
    const writeRes = await telegramPost(
      new Request("http://localhost:3000/api/webhooks/telegram", {
        method: "POST",
        headers: { "x-telegram-bot-api-secret-token": TG_SECRET },
        body: writeBody,
      }),
    );
    const writeJson = await writeRes.json();
    expect(writeJson.data.commandResult.executed).toBe(false);
    expect(writeJson.data.reply).toContain("Preview");
  });

  it("rejects bad Ed25519 signature, tampered body, and stale timestamp on Discord webhook with 401", async () => {
    const ts = String(nowSec());
    const body = JSON.stringify({ id: "int-bad", type: 1 });
    const sig = await signDiscord(discordPrivKey, ts, body);

    // Missing headers
    expect(
      (
        await discordPost(
          new Request("http://localhost:3000/api/webhooks/discord", {
            method: "POST",
            body,
          }),
        )
      ).status,
    ).toBe(401);

    // Tampered body
    expect(
      (
        await discordPost(
          new Request("http://localhost:3000/api/webhooks/discord", {
            method: "POST",
            headers: {
              "x-signature-ed25519": sig,
              "x-signature-timestamp": ts,
            },
            body: JSON.stringify({ id: "int-tampered", type: 1 }),
          }),
        )
      ).status,
    ).toBe(401);

    // Stale timestamp with valid signature
    const staleTs = String(nowSec() - 600);
    const staleSig = await signDiscord(discordPrivKey, staleTs, body);
    expect(
      (
        await discordPost(
          new Request("http://localhost:3000/api/webhooks/discord", {
            method: "POST",
            headers: {
              "x-signature-ed25519": staleSig,
              "x-signature-timestamp": staleTs,
            },
            body,
          }),
        )
      ).status,
    ).toBe(401);
  });

  it("handles valid Ed25519 Discord PING and APPLICATION_COMMAND with deduplication", async () => {
    const ts = String(nowSec());
    const pingBody = JSON.stringify({ id: "int-ping", type: 1 });
    const pingSig = await signDiscord(discordPrivKey, ts, pingBody);

    const pingRes = await discordPost(
      new Request("http://localhost:3000/api/webhooks/discord", {
        method: "POST",
        headers: {
          "x-signature-ed25519": pingSig,
          "x-signature-timestamp": ts,
        },
        body: pingBody,
      }),
    );
    expect(pingRes.status).toBe(200);
    expect(await pingRes.json()).toEqual({ type: 1 });

    const cmdBody = JSON.stringify({
      id: "int-cmd-1",
      type: 2,
      data: {
        name: "balance",
        options: [{ name: "account", value: "VCB Salad" }],
      },
    });
    const cmdSig = await signDiscord(discordPrivKey, ts, cmdBody);
    const cmdRes = await discordPost(
      new Request("http://localhost:3000/api/webhooks/discord", {
        method: "POST",
        headers: {
          "x-signature-ed25519": cmdSig,
          "x-signature-timestamp": ts,
        },
        body: cmdBody,
      }),
    );
    expect(cmdRes.status).toBe(200);
    const cmdJson = await cmdRes.json();
    expect(cmdJson.type).toBe(4);
    expect(cmdJson.data.content).toContain("VCB Salad");
    expect(cmdJson.data.content).toContain("15.000.000");

    // Duplicate interaction.id replays same response
    const dupRes = await discordPost(
      new Request("http://localhost:3000/api/webhooks/discord", {
        method: "POST",
        headers: {
          "x-signature-ed25519": cmdSig,
          "x-signature-timestamp": ts,
        },
        body: cmdBody,
      }),
    );
    expect(await dupRes.json()).toEqual(cmdJson);
  });
});
