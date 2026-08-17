import { createHash, createHmac, randomUUID } from 'crypto';

export interface UploadFileInput {
  dataUrl: string;
  originalName: string;
  purpose: 'profile-picture' | 'nid-document';
  keyPrefix?: string;
}

export interface StoredFile {
  key: string;
  originalName: string;
  contentType: string;
  size: number;
}

const endpoint = process.env.MINIO_ENDPOINT || '';
const accessKey = process.env.MINIO_ACCESS_KEY || '';
const secretKey = process.env.MINIO_SECRET_KEY || '';
const bucket = process.env.MINIO_BUCKET || 'medivault-private';
const region = process.env.MINIO_REGION || 'us-east-1';
const enabled = Boolean(endpoint && accessKey && secretKey);

const profileTypes = new Set(['image/jpeg', 'image/png']);
const documentTypes = new Set(['image/jpeg', 'image/png', 'application/pdf']);
const maxProfileSize = 2 * 1024 * 1024;
const maxDocumentSize = 5 * 1024 * 1024;

function hmac(key: Buffer | string, value: string) {
  return createHmac('sha256', key).update(value).digest();
}

function sha256(value: Buffer | string) {
  return createHash('sha256').update(value).digest('hex');
}

function signingKey(date: string) {
  const kDate = hmac(`AWS4${secretKey}`, date);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 's3');
  return hmac(kService, 'aws4_request');
}

function parseDataUrl(dataUrl: string) {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new Error('Invalid file upload payload.');
  return { contentType: match[1], buffer: Buffer.from(match[2], 'base64') };
}

function extensionFor(contentType: string) {
  if (contentType === 'image/jpeg') return 'jpg';
  if (contentType === 'image/png') return 'png';
  if (contentType === 'application/pdf') return 'pdf';
  return 'bin';
}

function safeOriginalName(name: string) {
  return name.replace(/[^\w.\- ]+/g, '').trim().slice(0, 180) || 'uploaded-file';
}

function safeKeyPrefix(prefix?: string) {
  return (prefix || 'uploads')
    .split('/')
    .map((part) => part.replace(/[^\w\-]+/g, '').trim())
    .filter(Boolean)
    .join('/');
}

function objectUrl(key: string) {
  const base = endpoint.replace(/\/$/, '');
  return `${base}/${bucket}/${key.split('/').map(encodeURIComponent).join('/')}`;
}

async function signedFetch(method: string, key: string, body?: Buffer, contentType = 'application/octet-stream') {
  if (!enabled) throw new Error('Private file storage is not configured.');

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256(body || '');
  const url = new URL(objectUrl(key));
  const canonicalUri = url.pathname.split('/').map((part) => encodeURIComponent(decodeURIComponent(part))).join('/');
  const canonicalHeaders = `host:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = [method, canonicalUri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256(canonicalRequest)].join('\n');
  const signature = createHmac('sha256', signingKey(dateStamp)).update(stringToSign).digest('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const response = await fetch(url, {
    method,
    headers: {
      Authorization: authorization,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      'content-type': contentType,
    },
    body,
  });

  if (!response.ok && response.status !== 404) {
    throw new Error(`File storage request failed with status ${response.status}.`);
  }

  return response;
}

export async function ensureStorageBucket() {
  if (!enabled) return;
  const response = await signedFetch('GET', '');
  if (response.status === 404) {
    await signedFetch('PUT', '');
  }
}

export function validateUpload(input: UploadFileInput): StoredFile & { buffer: Buffer } {
  const { contentType, buffer } = parseDataUrl(input.dataUrl);
  const allowedTypes = input.purpose === 'profile-picture' ? profileTypes : documentTypes;
  const maxSize = input.purpose === 'profile-picture' ? maxProfileSize : maxDocumentSize;

  if (!allowedTypes.has(contentType)) {
    throw new Error(input.purpose === 'profile-picture' ? 'Profile picture must be a JPG or PNG image.' : 'NID document must be a JPG, PNG, or PDF file.');
  }
  if (buffer.length > maxSize) {
    throw new Error(input.purpose === 'profile-picture' ? 'Profile picture must be 2 MB or smaller.' : 'NID document must be 5 MB or smaller.');
  }

  const key = `${safeKeyPrefix(input.keyPrefix)}/${randomUUID()}.${extensionFor(contentType)}`;
  return { key, originalName: safeOriginalName(input.originalName), contentType, size: buffer.length, buffer };
}

export async function uploadPrivateFile(input: UploadFileInput): Promise<StoredFile> {
  const file = validateUpload(input);
  await signedFetch('PUT', file.key, file.buffer, file.contentType);
  return {
    key: file.key,
    originalName: file.originalName,
    contentType: file.contentType,
    size: file.size,
  };
}

export async function deletePrivateFile(key?: string | null) {
  if (!key || !enabled) return;
  await signedFetch('DELETE', key);
}

export async function readPrivateFile(key: string) {
  const response = await signedFetch('GET', key);
  if (response.status === 404) return null;
  return Buffer.from(await response.arrayBuffer());
}

export const storageEnabled = enabled;
