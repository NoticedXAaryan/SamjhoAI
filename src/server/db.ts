import 'server-only';
import { PrismaClient } from '@prisma/client';

declare global {
  var prisma: PrismaClient | undefined;
}

export const db = globalThis.prisma ?? new PrismaClient();

// Next.js reloads modules in development; reuse one connection pool.
if (process.env.NODE_ENV !== 'production') globalThis.prisma = db;
