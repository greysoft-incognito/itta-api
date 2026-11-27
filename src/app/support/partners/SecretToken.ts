import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'

/**
 * High-entropy bearer values (partner secrets, grant tokens) and their stored
 * SHA-256 digests. Only the digest is persisted; the plain value is shown once.
 */
export class SecretToken {
  static generate(prefix: string, bytes = 32): string {
    return `${prefix}_${randomBytes(bytes).toString('base64url')}`
  }

  static hash(value: string): string {
    return createHash('sha256').update(value).digest('hex')
  }

  static matches(value: string, digest: string): boolean {
    const candidate = Buffer.from(SecretToken.hash(value), 'hex')
    const stored = Buffer.from(digest, 'hex')

    return candidate.length === stored.length && timingSafeEqual(candidate, stored)
  }
}
