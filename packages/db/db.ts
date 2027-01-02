import { PrismaClient } from "./generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg";
import CONFIG from "@n8n/config";

export type { User, Prisma, PublicLink } from "./generated/prisma/client.js";

const adapter = new PrismaPg({
  connectionString: CONFIG.DATABASE_URL,
});

export const prisma = new PrismaClient({
  adapter,
});


export { encrypt, loadCredential } from "./credentials";
export { getUsage, reserveCall } from "./usage";
