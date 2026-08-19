// ============================================================
// Private File Storage (MinIO / S3-compatible)
// ============================================================
// This module provides signed-request file storage for:
//   - User profile pictures (JPG/PNG, max 2 MB)
//   - NID (National ID) documents (JPG/PNG/PDF, max 5 MB)
//
// Files are uploaded as base64 data URLs from the frontend,
// then stored in a private MinIO bucket using AWS Signature V4
// signed requests — no AWS SDK dependency required.
//
// If MinIO env vars are not configured, all storage operations
// are silently disabled (the app still works, just without
// file upload support).
// ============================================================

import { createHash, createHmac, randomUUID } from 'crypto';

/** Input format expected from the frontend: base64 data URL + metadata */
export interface UploadFileInput {
  dataUrl: string;       // e.g. "data:image/jpeg;base64,/9j/4AAQ..."
  originalName: string;  // Original filename for display
  purpose: 'profile-picture' | 'nid-document';
  keyPrefix?: string;    // Optional folder prefix in the bucket
}

/** Metadata returned after successful upload */
export interface StoredFile {
  key: string;           // Object key in the bucket (used for retrieval)
  originalName: string;  // Sanitized original filename
  contentType: string;   // MIME type
  size: number;          // File size in bytes
}

// --------------------------------------------------------------
// Configuration (from environment variables)
// --------------------------------------------------------------
const endpoint = process.env.MINIO_ENDPOINT || '';
const accessKey = process.env.MINIO_ACCESS_KEY || '';
const secretKey = process.env.MINIO_SECRET_KEY || '';
const bucket = process.env.MINIO_BUCKET || 'medivault-private';
const region = process.env.MINIO_REGION || 'us-east-1';
// Storage is only enabled if all required env vars are set
const enabled = Boolean(endpoint && accessKey && secretKey);

// File type and size restrictions per upload purpose
const profileTypes = new Set(['image/jpeg', 'image/png']);       // Only JPG/PNG for avatars
const documentTypes = new Set(['image/jpeg', 'image/png', 'application/pdf']); // +PDF for NID
const maxProfileSize = 2 * 1024 * 1024;  // 2 MB
const maxDocumentSize = 5 * 1024 * 1024;  // 5 MB

// --------------------------------------------------------------
// AWS Signature V4 Helpers
// --------------------------------------------------------------
// MinIO supports the S3 API, so we sign requests manually
// using HMAC-SHA256 without needing the AWS SDK.

/** HMAC-SHA256 helper */
function hmac(key: Buffer | string, value: string) {
  return createHmac('sha256', key).update(value).digest();
}

/** SHA-256 hash as hex string (used for payload hashing) */
function sha256(value: Buffer | string) {
  return createHash('sha256').update(value).digest('hex');
}

/** Derives the AWS Signature V4 signing key from the secret key and date */
function signingKey(date: string) {
  const kDate = hmac(`AWS4${secretKey}`, date);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, 's3');
  return hmac(kService, 'aws4_request');
}

// --------------------------------------------------------------
// Data URL & Filename Helpers
// --------------------------------------------------------------

/** Parses a base64 data URL into its content type and raw buffer */
function parseDataUrl(dataUrl: string) {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new Error('Invalid file upload payload.');
  return { contentType: match[1], buffer: Buffer.from(match[2], 'base64') };
}

/** Maps MIME type to a file extension */
function extensionFor(contentType: string) {
  if (contentType === 'image/jpeg') return 'jpg';
  if (contentType === 'image/png') return 'png';
  if (contentType === 'application/pdf') return 'pdf';
  return 'bin';
}

/** Sanitizes a filename for safe storage (removes special characters, limits length) */
function safeOriginalName(name: string) {
  return name.replace(/[^\w.\- ]+/g, '').trim().slice(0, 180) || 'uploaded-file';
}

/** Sanitizes a key prefix to prevent path traversal (e.g. "profile-pictures" stays clean) */
function safeKeyPrefix(prefix?: string) {
  return (prefix || 'uploads')
    .split('/')
    .map((part) => part.replace(/[^\w\-]+/g, '').trim())
    .filter(Boolean)
    .join('/');
}

/** Builds the full S3 object URL from a bucket key */
function objectUrl(key: string) {
  const base = endpoint.replace(/\/$/, '');
  return `${base}/${bucket}/${key.split('/').map(encodeURIComponent).join('/')}`;
}

/**
 * Core function: Makes an AWS Signature V4 signed request to S3/MinIO.
 * Supports GET, PUT, and DELETE operations on the configured bucket.
 *
 * @param method    - HTTP method (GET, PUT, DELETE)
 * @param key       - Object key in the bucket
 * @param body      - Optional buffer to upload
 * @param contentType - MIME type of the upload
 * @returns The raw fetch Response
 */
async function signedFetch(method: string, key: string, body?: Buffer, contentType = 'application/octet-stream') {
  if (!enabled) throw new Error('Private file storage is not configured.');

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');  // ISO 8601 basic format
  const dateStamp = amzDate.slice(0, 8);                            // YYYYMMDD for credential scope
  const payloadHash = sha256(body || '');                           // Hash of request body
  const url = new URL(objectUrl(key));

  // Build the canonical request per AWS Signature V4 spec
  const canonicalUri = url.pathname.split('/').map((part) => encodeURIComponent(decodeURIComponent(part))).join('/');
  const canonicalHeaders = `host:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = [method, canonicalUri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');

  // Create the string to sign
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256(canonicalRequest)].join('\n');
  const signature = createHmac('sha256', signingKey(dateStamp)).update(stringToSign).digest('hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  // Execute the signed request to MinIO/S3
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

  // 404 is acceptable for GET (file not found) and DELETE (already gone)
  if (!response.ok && response.status !== 404) {
    throw new Error(`File storage request failed with status ${response.status}.`);
  }

  return response;
}

/**
 * Ensures the storage bucket exists in MinIO.
 * Called once at server startup. Creates the bucket if it doesn't exist.
 */
export async function ensureStorageBucket() {
  if (!enabled) return;
  const response = await signedFetch('GET', '');
  if (response.status === 404) {
    await signedFetch('PUT', '');
  }
}

/**
 * Validates a file upload against type and size restrictions.
 * Returns the validated file metadata and raw buffer.
 * Throws descriptive errors if the file is invalid.
 */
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

  // Generate a unique object key: uploads/<uuid>.<ext>
  const key = `${safeKeyPrefix(input.keyPrefix)}/${randomUUID()}.${extensionFor(contentType)}`;
  return { key, originalName: safeOriginalName(input.originalName), contentType, size: buffer.length, buffer };
}

/**
 * Uploads a validated file to MinIO/S3.
 * @param input - File data URL and metadata from the frontend
 * @returns StoredFile with the object key (used to retrieve the file later)
 */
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

/**
 * Deletes a file from MinIO/S3 by its object key.
 * Silently no-ops if key is null/undefined or storage is disabled.
 */
export async function deletePrivateFile(key?: string | null) {
  if (!key || !enabled) return;
  await signedFetch('DELETE', key);
}

/**
 * Reads a file from MinIO/S3 by its object key.
 * @returns Buffer of the file contents, or null if not found
 */
export async function readPrivateFile(key: string) {
  const response = await signedFetch('GET', key);
  if (response.status === 404) return null;
  return Buffer.from(await response.arrayBuffer());
}

/** Whether MinIO storage is configured and available */
export const storageEnabled = enabled;
