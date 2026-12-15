import crypto from 'node:crypto';

export class TokenService {
  private token: string;
  private tokenDigest: Buffer;

  constructor(initialToken: string) {
    const trimmed = initialToken.trim();
    if (!trimmed) {
      throw new Error('Initial token cannot be empty');
    }
    this.token = trimmed;
    this.tokenDigest = TokenService.sha256(trimmed);
  }

  public getToken(): string {
    return this.token;
  }

  public setToken(nextToken: string, minLength = 1): void {
    const trimmed = nextToken.trim();
    if (!trimmed || trimmed.length < minLength) {
      throw new Error(
        minLength > 1
          ? `Token must be at least ${minLength} characters long.`
          : 'Token cannot be empty',
      );
    }
    this.token = trimmed;
    this.tokenDigest = TokenService.sha256(trimmed);
  }

  /**
   * Constant-time verification using fixed-length SHA-256 digests.
   * Safe against timing attacks AND immune to UTF-8 multi-byte length RangeErrors.
   */
  public verify(provided: string): boolean {
    if (typeof provided !== 'string' || provided.length === 0) return false;
    const providedDigest = TokenService.sha256(provided);
    return crypto.timingSafeEqual(providedDigest, this.tokenDigest);
  }

  private static sha256(value: string): Buffer {
    return crypto.createHash('sha256').update(value, 'utf8').digest();
  }
}
