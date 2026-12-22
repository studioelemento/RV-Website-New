import "server-only";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { databaseOptions } from "@/config/database";
import { PrismaClient } from "@/generated/prisma/client";

const globalDatabase = globalThis as typeof globalThis & { rvBrothersPrisma?: PrismaClient };
let productionClient: PrismaClient | undefined;

function createClient() {
  return new PrismaClient({ adapter: new PrismaMariaDb(databaseOptions()) });
}

export function getPrisma(): PrismaClient {
  if (process.env.NODE_ENV === "development") {
    return globalDatabase.rvBrothersPrisma ??= createClient();
  }
  return productionClient ??= createClient();
}
