import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().default(5000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  // Empty = run the model in-process (ONNX). Set it to use the separate Python ai-service.
  AI_SERVICE_URL: z.string().default(''),
  AI_SERVICE_KEY: z.string().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().default(''),
  CLOUDINARY_API_KEY: z.string().default(''),
  CLOUDINARY_API_SECRET: z.string().default(''),
  GEMINI_API_KEY: z.string().default(''),
  ADMIN_EMAIL: z.string().default('admin@seenascan.pk'),
  ADMIN_PASSWORD: z.string().default(''),
  NOMINATIM_USER_AGENT: z.string().default('SeenaScan/1.0'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) console.error(`  ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
export const clientOrigins = env.CLIENT_URL.split(',').map((s) => s.trim()).filter(Boolean);
export const useRemoteAi = Boolean(env.AI_SERVICE_URL.trim());
