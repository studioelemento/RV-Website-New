import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { loadEnvFile } from "node:process";
import readline from "node:readline";
import { normalizeAdminEmail, validateAdminPasswordStrength } from "@shared/admin";
import { getPrisma } from "../src/db/client";
import { provisionAdminAccount } from "../src/services/admin/accounts";

function hasCliFlag(flagName: string): boolean {
  if (process.argv.includes(flagName)) {
    return true;
  }
  const npmEnvKey = `npm_config_${flagName.replace(/^--/, "").replace(/-/g, "_")}`;
  return process.env[npmEnvKey] === "true";
}

function loadBackendEnvIfNeeded(): void {
  if (process.env.DATABASE_URL) return;
  const candidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "backend/.env"),
  ];
  const envFile = candidates.find((candidate) => existsSync(candidate));
  if (envFile) {
    loadEnvFile(envFile);
  }
}

function promptLine(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}

function promptHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    stdout.write(question);

    const onData = (chunk: Buffer) => {
      const char = chunk.toString("utf8");
      if (char === "\r" || char === "\n" || char === "\u0004") {
        stdin.setRawMode?.(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        stdout.write("\n");
        resolve(buffer);
      } else if (char === "\u0003") {
        stdout.write("\nAborted.\n");
        process.exit(1);
      } else if (char === "\u007f" || char === "\b") {
        if (buffer.length > 0) {
          buffer = buffer.slice(0, -1);
          stdout.write("\b \b");
        }
      } else {
        buffer += char;
        stdout.write("*");
      }
    };

    let buffer = "";
    if (stdin.isTTY) {
      stdin.setRawMode(true);
    }
    stdin.resume();
    stdin.on("data", onData);
  });
}

async function main() {
  loadBackendEnvIfNeeded();
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert(
    url.protocol === "mysql:" && ["localhost", "127.0.0.1"].includes(url.hostname),
    "admin:provision requires local MySQL connectivity.",
  );

  if (!hasCliFlag("--confirm-super-admin")) {
    throw new Error(
      "Refusing unconfirmed Super Admin provisioning. Pass --confirm-super-admin to run interactively.",
    );
  }

  console.log("RV Brothers — Owner-Controlled Super Admin Provisioning");
  console.log("--------------------------------------------------------");

  const fullName = (await promptLine("Administrator full name: ")).trim();
  const rawEmail = await promptLine("Administrator email address: ");
  const email = normalizeAdminEmail(rawEmail);

  if (!email || !email.includes("@")) {
    throw new Error("A valid administrator email address is required.");
  }

  const password = await promptHidden("Set initial strong password (hidden): ");
  const confirm = await promptHidden("Confirm password (hidden): ");
  if (password !== confirm) {
    throw new Error("Entered passwords do not match.");
  }
  const strengthErr = validateAdminPasswordStrength(password);
  if (strengthErr) {
    throw new Error(strengthErr);
  }

  const db = getPrisma();
  try {
    const existingSuper = await db.adminUser.count({
      where: {
        isPreviewFixture: false,
        roles: { some: { role: { key: "SUPER_ADMIN" } } },
      },
    });
    if (existingSuper > 0 && !hasCliFlag("--allow-additional")) {
      throw new Error(
        "A permanent Super Admin already exists. Pass --allow-additional only if an additional Super Admin is intentionally required.",
      );
    }

    const res = await provisionAdminAccount(
      {
        email,
        fullName,
        password,
        roleKeys: ["SUPER_ADMIN"],
        activateImmediately: true,
        isPreviewFixture: false,
      },
      db,
    );

    console.log("");
    console.log(`Provisioned SUPER_ADMIN account: ${res.admin.email} (id: ${res.admin.id})`);
    console.log("Next step: Sign in at your Admin URL (/login) to complete mandatory authenticator-app MFA enrolment.");
  } finally {
    await db.$disconnect();
  }
}

void main();
