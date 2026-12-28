import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import type { PrismaClient } from "../src/generated/prisma/client";
import { sendEmailViaConfiguredTransport } from "../src/services/integrations/smtp";
import { DEFAULT_EMAIL_TEMPLATES, renderSafeEmailTemplate } from "../src/services/notifications/templates";

// Exercise the real mail composer and service boundary without opening a socket,
// using a real database, sending a message, or loading private environment files.
async function main() {
  const settings = {
    NODE_ENV: "production",
    SMTP_HOST: "smtp.example.invalid",
    SMTP_PORT: "587",
    SMTP_TLS_MODE: "STARTTLS",
    SMTP_USERNAME: "synthetic-user",
    SMTP_PASSWORD: "synthetic-not-a-credential",
    SMTP_FROM_NAME: "RV Brothers",
    SMTP_FROM_EMAIL: "sender@example.invalid",
    SMTP_REPLY_TO: "reply@example.invalid",
  };
  const previous = new Map(Object.keys(settings).map(key => [key, process.env[key]]));
  const createTransport = nodemailer.createTransport;
  const messages: string[] = [];
  let tlsMode: "STARTTLS" | "TLS" = "STARTTLS";
  const db = { serviceIntegration: { findUnique: async () => null } } as unknown as PrismaClient;

  Object.assign(process.env, settings);
  nodemailer.createTransport = ((options: Record<string, unknown>) => {
    assert.equal(options.host, settings.SMTP_HOST);
    assert.equal(options.port, tlsMode === "TLS" ? 465 : 587);
    assert.equal(options.secure, tlsMode === "TLS");
    assert.equal(options.requireTLS, true);
    assert.deepEqual(options.tls, { rejectUnauthorized: true });
    const composer = createTransport({ streamTransport: true, buffer: true });
    return {
      async sendMail(mail: Parameters<typeof composer.sendMail>[0]) {
        const result = await composer.sendMail(mail);
        assert.equal(result.envelope.from, settings.SMTP_FROM_EMAIL);
        assert.deepEqual(result.envelope.to, ["recipient@example.invalid"]);
        messages.push(result.message.toString());
        assert.match(messages.at(-1)!, /Reply-To: reply@example\.invalid/i);
        return result;
      },
    };
  }) as typeof nodemailer.createTransport;

  try {
    for (const key of ["ADMIN_PASSWORD_RESET", "ORDER_CONFIRMED", "ENQUIRY_REPLY"] as const) {
      const template = DEFAULT_EMAIL_TEMPLATES.find(item => item.key === key)!;
      const values = Object.fromEntries(template.allowedPlaceholders.map(name => [name,
        name.endsWith("Url") ? "https://admin.example.invalid/reset-password?token=synthetic-only" : "Synthetic test",
      ]));
      const rendered = renderSafeEmailTemplate(key, template.subject, template.bodyHtml, values);
      const result = await sendEmailViaConfiguredTransport({ to: "recipient@example.invalid", ...rendered }, db);
      assert(result.ok && result.transportMode === "LIVE_SMTP");
      assert(messages.at(-1)?.includes("MIME-Version: 1.0"));
    }
    tlsMode = "TLS";
    Object.assign(process.env, { SMTP_PORT: "465", SMTP_TLS_MODE: "TLS" });
    assert((await sendEmailViaConfiguredTransport({ to: "recipient@example.invalid", subject: "TLS configuration", html: "<p>Test</p>" }, db)).ok);
    const rejected = await sendEmailViaConfiguredTransport({ to: "not-an-email", subject: "Invalid recipient", html: "<p>Test</p>" }, db);
    assert(!rejected.ok && rejected.code === "SMTP_SEND_FAILED");
    assert.equal(messages.length, 4);
    console.log("PASS: reset/order/enquiry MIME composition, envelope/reply address, STARTTLS/TLS security options and invalid-recipient failure. No network, database or email delivery.");
  } finally {
    nodemailer.createTransport = createTransport;
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
}

main().catch(() => {
  console.error("Mailer upgrade verification failed; no credentials or message bodies logged.");
  process.exitCode = 1;
});
