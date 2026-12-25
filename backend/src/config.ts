import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envFile = process.env.ENV_FILE || path.resolve(__dirname, '../.env');
dotenv.config({ path: envFile });

export const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  host: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT || 32959),
  appOrigin: process.env.APP_ORIGIN || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'lovory-change-this-secret-in-production',
  dataDir: path.resolve(
    process.cwd(),
    process.env.DATA_DIR || path.resolve(__dirname, '../data'),
  ),
  staticDir: path.resolve(
    process.cwd(),
    process.env.STATIC_DIR || path.resolve(__dirname, '../../frontend/dist'),
  ),
  aliyun: {
    accessKeyId: process.env.ALIYUN_ACCESS_KEY_ID || '',
    accessKeySecret: process.env.ALIYUN_ACCESS_KEY_SECRET || '',
    region: process.env.ALIYUN_REGION || 'cn-hangzhou',
  },
  oss: {
    bucket: process.env.OSS_BUCKET || 'rcc-lovory',
    region: process.env.OSS_REGION || 'cn-hangzhou',
    endpoint: process.env.OSS_ENDPOINT || 'https://oss-cn-hangzhou.aliyuncs.com',
    uploadTtlSeconds: Number(process.env.OSS_UPLOAD_URL_TTL_SECONDS || 600),
    downloadTtlSeconds: Number(process.env.OSS_DOWNLOAD_URL_TTL_SECONDS || 3600),
  },
  sms: {
    endpoint: process.env.ALIYUN_SMS_ENDPOINT || 'dysmsapi.aliyuncs.com',
    signName: process.env.ALIYUN_SMS_SIGN_NAME || '武汉极迭科技',
    templateLogin: process.env.ALIYUN_SMS_TEMPLATE_LOGIN || 'SMS_338180317',
    codeVariable: process.env.ALIYUN_SMS_CODE_VARIABLE || 'code',
  },
};

export function hasAliyunCredentials(): boolean {
  return Boolean(config.aliyun.accessKeyId && config.aliyun.accessKeySecret);
}
