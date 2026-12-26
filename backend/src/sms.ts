import crypto from 'node:crypto';
import { config, hasAliyunCredentials } from './config.js';

function percentEncode(value: string): string {
  return encodeURIComponent(value)
    .replace(/!/g, '%21')
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29')
    .replace(/\*/g, '%2A');
}

/**
 * Calls Aliyun dysmsapi SendSms (2017-05-25) using official POP HMAC-SHA1 signature.
 * Never logs raw phone numbers or verification codes.
 */
export async function sendAliyunSmsOtp(phone: string, code: string): Promise<void> {
  if (!hasAliyunCredentials()) {
    throw new Error('短信服务凭据未配置');
  }

  const params: Record<string, string> = {
    AccessKeyId: config.aliyun.accessKeyId,
    Action: 'SendSms',
    Format: 'JSON',
    PhoneNumbers: phone,
    RegionId: config.aliyun.region,
    SignName: config.sms.signName,
    SignatureMethod: 'HMAC-SHA1',
    SignatureNonce: crypto.randomUUID(),
    SignatureVersion: '1.0',
    TemplateCode: config.sms.templateLogin,
    TemplateParam: JSON.stringify({ [config.sms.codeVariable]: code }),
    Timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    Version: '2017-05-25',
  };

  const sortedKeys = Object.keys(params).sort();
  const canonicalQuery = sortedKeys
    .map((k) => `${percentEncode(k)}=${percentEncode(params[k])}`)
    .join('&');

  const stringToSign = `POST&${percentEncode('/')}&${percentEncode(canonicalQuery)}`;
  const signature = crypto
    .createHmac('sha1', `${config.aliyun.accessKeySecret}&`)
    .update(stringToSign)
    .digest('base64');

  const body = `${canonicalQuery}&Signature=${percentEncode(signature)}`;
  const endpointUrl = `https://${config.sms.endpoint}/`;

  const res = await fetch(endpointUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8',
    },
    body,
    signal: AbortSignal.timeout(10_000),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    Code?: string;
    Message?: string;
    RequestId?: string;
  };

  if (!res.ok || payload.Code !== 'OK') {
    // Log only non-sensitive metadata
    console.error(
      '[Lovory SMS] SendSms failed:',
      res.status,
      payload.Code || 'UNKNOWN',
      payload.RequestId || '',
    );
    throw new Error('短信发送失败，请稍后重试');
  }
}
