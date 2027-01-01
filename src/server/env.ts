import { z } from 'zod';

type EnvironmentInput = Record<string, string | undefined>;

const secret = (name: string) =>
  z.string().min(32, `${name} must contain at least 32 characters`);

function usesProtocol(value: string, protocols: readonly string[]) {
  try {
    return protocols.includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

const urlWithProtocols = (name: string, protocols: readonly string[]) =>
  z.string().url(`${name} must be a valid URL`).refine(
    (value) => usesProtocol(value, protocols),
    `${name} must use ${protocols.join(' or ')}`,
  );

const authEnvironmentSchema = z.object({
  BETTER_AUTH_SECRET: secret('BETTER_AUTH_SECRET'),
  BETTER_AUTH_URL: urlWithProtocols('BETTER_AUTH_URL', ['http:', 'https:']),
});

/** An empty value in a Compose file means the same as leaving it out. */
const optional = <T extends z.ZodType>(schema: T) => z.preprocess((value) => value || undefined, schema.optional());

const mailEnvironmentSchema = z.object({
  SMTP_URL: optional(urlWithProtocols('SMTP_URL', ['smtp:', 'smtps:'])),
  MAIL_FROM: optional(z.string()),
});

const productionEnvironmentSchema = authEnvironmentSchema.extend({
  ...mailEnvironmentSchema.shape,
  NODE_ENV: z.literal('production'),
  DATABASE_URL: urlWithProtocols('DATABASE_URL', ['postgres:', 'postgresql:']),
  GUEST_SESSION_SECRET: secret('GUEST_SESSION_SECRET'),
  LIVEKIT_API_KEY: z.string().min(1, 'LIVEKIT_API_KEY is required'),
  LIVEKIT_API_SECRET: secret('LIVEKIT_API_SECRET'),
  LIVEKIT_URL: urlWithProtocols('LIVEKIT_URL', ['http:', 'https:']),
  NEXT_PUBLIC_LIVEKIT_URL: urlWithProtocols('NEXT_PUBLIC_LIVEKIT_URL', ['ws:', 'wss:']),
}).refine(({ SMTP_URL, MAIL_FROM }) => !SMTP_URL || MAIL_FROM, {
  path: ['MAIL_FROM'],
  message: 'MAIL_FROM is required with SMTP_URL',
});

const liveKitEnvironmentSchema = z.object({
  LIVEKIT_API_KEY: productionEnvironmentSchema.shape.LIVEKIT_API_KEY,
  LIVEKIT_API_SECRET: productionEnvironmentSchema.shape.LIVEKIT_API_SECRET,
  LIVEKIT_URL: productionEnvironmentSchema.shape.LIVEKIT_URL,
});

export type ProductionEnvironment = z.infer<typeof productionEnvironmentSchema>;

export class EnvironmentConfigurationError extends Error {
  constructor(issues: z.core.$ZodIssue[]) {
    const details = issues
      .map((issue) => `${issue.path.join('.') || 'environment'}: ${issue.message}`)
      .sort()
      .join('; ');
    super(`Invalid environment configuration: ${details}`);
    this.name = 'EnvironmentConfigurationError';
  }
}

function parseEnvironment<T>(schema: z.ZodType<T>, environment: EnvironmentInput): T {
  const result = schema.safeParse(environment);
  if (!result.success) {
    throw new EnvironmentConfigurationError(result.error.issues);
  }
  return result.data;
}

export function validateProductionEnvironment(
  environment: EnvironmentInput,
): ProductionEnvironment {
  return parseEnvironment(productionEnvironmentSchema, environment);
}

export function getAuthEnvironment(environment: EnvironmentInput = process.env) {
  // Nothing is configured while an image is built, so that one image can run anywhere.
  if (environment.NEXT_PHASE === 'phase-production-build') {
    return { BETTER_AUTH_SECRET: 'only-used-while-building-the-application', BETTER_AUTH_URL: 'http://localhost:3000' };
  }
  if (environment.NODE_ENV !== 'production') {
    return {
      BETTER_AUTH_SECRET: environment.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: environment.BETTER_AUTH_URL,
    };
  }
  return parseEnvironment(authEnvironmentSchema, environment);
}

/**
 * Where browsers connect for media. Taken from an argument because Next.js
 * replaces a literal `process.env.NEXT_PUBLIC_…` with its value at build time.
 */
export function getPublicLiveKitUrl(environment: EnvironmentInput = process.env) {
  return parseEnvironment(
    z.object({ NEXT_PUBLIC_LIVEKIT_URL: productionEnvironmentSchema.shape.NEXT_PUBLIC_LIVEKIT_URL }),
    environment,
  ).NEXT_PUBLIC_LIVEKIT_URL;
}

/** Null when this server has no way to send email. */
export function getMailEnvironment(environment: EnvironmentInput = process.env) {
  const { SMTP_URL, MAIL_FROM } = parseEnvironment(mailEnvironmentSchema, environment);
  return SMTP_URL && MAIL_FROM ? { smtpUrl: SMTP_URL, from: MAIL_FROM } : null;
}

export function getGuestSessionSecret(environment: EnvironmentInput = process.env) {
  const configured = environment.GUEST_SESSION_SECRET || environment.BETTER_AUTH_SECRET;
  return parseEnvironment(
    z.object({ secret: secret('GUEST_SESSION_SECRET or BETTER_AUTH_SECRET') }),
    { secret: configured },
  ).secret;
}

export function getLiveKitEnvironment(environment: EnvironmentInput = process.env) {
  return parseEnvironment(liveKitEnvironmentSchema, environment);
}
