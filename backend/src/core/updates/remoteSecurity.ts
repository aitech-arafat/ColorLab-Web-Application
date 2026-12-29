import dns from 'node:dns/promises';
import net from 'node:net';
import { UpdateEngineError } from './types.js';

export interface RemoteFetchPolicy {
  allowedHosts: ReadonlyArray<string>;
  isProduction: boolean;
  timeoutMs: number;
  maxResponseBytes: number;
  maxRedirects: number;
  allowedContentTypes?: ReadonlyArray<string>;
}

/**
 * Returns true if the given IPv4 or IPv6 address belongs to loopback, private,
 * link-local, multicast, reserved, or cloud-metadata ranges.
 */
export function isPrivateOrReservedIp(ipRaw: string): boolean {
  const ip = ipRaw.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const version = net.isIP(ip);
  if (version === 0) return true; // Fail-closed on unparseable address

  if (version === 4) {
    const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 127) return true; // Loopback 127.0.0.0/8
    if (a === 169 && b === 254) return true; // Link-local & cloud metadata 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918 172.16.0.0/12
    if (a === 192 && b === 168) return true; // RFC1918 192.168.0.0/16
    if (a === 192 && b === 0 && parts[2] === 2) return true; // TEST-NET-1
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmark
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }

  // IPv6
  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(ip.slice('::ffff:'.length));
  }
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // ULA fc00::/7
  if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) {
    return true; // Link-local fe80::/10
  }
  if (ip.startsWith('ff')) return true; // Multicast
  return false;
}

export function isHostInAllowlist(hostname: string, allowlist: ReadonlyArray<string>): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return false;
  for (const rawEntry of allowlist) {
    const entry = rawEntry.trim().toLowerCase();
    if (!entry) continue;
    if (entry.startsWith('*.')) {
      const suffix = entry.slice(1); // ".example.com"
      if (host.endsWith(suffix) && host.length > suffix.length) {
        return true;
      }
    } else if (host === entry) {
      return true;
    }
  }
  return false;
}

export function validateRemoteRepositoryUrl(
  rawUrl: string,
  policy: Pick<RemoteFetchPolicy, 'allowedHosts' | 'isProduction'>,
): { valid: boolean; url?: URL; error?: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, error: 'Remote URL is malformed.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Embedded credentials in remote URLs are forbidden.' };
  }

  if (parsed.protocol !== 'https:') {
    if (policy.isProduction || parsed.protocol !== 'http:') {
      return { valid: false, error: 'Only HTTPS remote update repositories are allowed.' };
    }
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { valid: false, error: 'Local or internal hostnames are blocked.' };
  }

  if (net.isIP(host.replace(/^\[|\]$/g, '')) && isPrivateOrReservedIp(host)) {
    return { valid: false, error: 'Private, loopback, or reserved IP addresses are blocked.' };
  }

  if (policy.allowedHosts.length === 0) {
    return {
      valid: false,
      error:
        'No remote update repository hosts are allowlisted. Configure UPDATE_ALLOWED_REMOTE_HOSTS before connecting a remote provider.',
    };
  }

  if (!isHostInAllowlist(host, policy.allowedHosts)) {
    return {
      valid: false,
      error: `Host "${host}" is not in the configured trusted update host allowlist.`,
    };
  }

  return { valid: true, url: parsed };
}

async function assertHostnameResolvesPublic(hostname: string): Promise<void> {
  const cleanHost = hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(cleanHost)) {
    if (isPrivateOrReservedIp(cleanHost)) {
      throw new UpdateEngineError(
        'UPDATE_REMOTE_BLOCKED',
        `Target IP ${cleanHost} is blocked by network policy.`,
        403,
      );
    }
    return;
  }

  let records: Array<{ address: string }>;
  try {
    records = await dns.lookup(cleanHost, { all: true, verbatim: true });
  } catch {
    throw new UpdateEngineError(
      'UPDATE_REMOTE_BLOCKED',
      `Failed to resolve remote repository host "${cleanHost}".`,
      502,
    );
  }

  if (records.length === 0) {
    throw new UpdateEngineError(
      'UPDATE_REMOTE_BLOCKED',
      `Remote repository host "${cleanHost}" did not resolve to any address.`,
      502,
    );
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new UpdateEngineError(
        'UPDATE_REMOTE_BLOCKED',
        `Remote repository host "${cleanHost}" resolved to a forbidden private or reserved address.`,
        403,
      );
    }
  }
}

/**
 * Performs an SSRF-hardened remote fetch with manual redirect re-validation,
 * DNS private-IP rejection, strict timeouts, content-type checks, and byte caps.
 */
export async function safeRemoteFetchBuffer(
  rawUrl: string,
  policy: RemoteFetchPolicy,
  options?: {
    fetchImpl?: typeof fetch;
    skipDnsCheck?: boolean;
  },
): Promise<{ buffer: Buffer; contentType: string; finalUrl: string; status: number }> {
  const fetchFn = options?.fetchImpl ?? globalThis.fetch;
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= policy.maxRedirects; hop += 1) {
    const check = validateRemoteRepositoryUrl(currentUrl, policy);
    if (!check.valid || !check.url) {
      throw new UpdateEngineError(
        'UPDATE_REMOTE_BLOCKED',
        check.error ?? 'Remote URL rejected by security policy.',
        403,
      );
    }

    if (!options?.skipDnsCheck) {
      await assertHostnameResolvesPublic(check.url.hostname);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), policy.timeoutMs);

    let response: Response;
    try {
      response = await fetchFn(check.url.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'application/json, application/zip, application/octet-stream',
          'User-Agent': 'ColorLab-Printers-Updater/2.0',
        },
      });
    } catch (err) {
      clearTimeout(timer);
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      throw new UpdateEngineError(
        'UPDATE_REMOTE_BLOCKED',
        isTimeout
          ? 'Remote update repository request timed out.'
          : 'Unable to reach remote update repository.',
        isTimeout ? 504 : 502,
      );
    }
    clearTimeout(timer);

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new UpdateEngineError(
          'UPDATE_REMOTE_BLOCKED',
          'Remote repository returned a redirect without a Location header.',
          502,
        );
      }
      if (hop >= policy.maxRedirects) {
        throw new UpdateEngineError(
          'UPDATE_REMOTE_BLOCKED',
          'Remote repository exceeded maximum allowed redirects.',
          502,
        );
      }
      currentUrl = new URL(location, check.url).toString();
      continue;
    }

    if (!response.ok) {
      throw new UpdateEngineError(
        'UPDATE_REMOTE_BLOCKED',
        `Remote update repository responded with HTTP ${response.status}.`,
        502,
      );
    }

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    if (policy.allowedContentTypes && policy.allowedContentTypes.length > 0) {
      const matches = policy.allowedContentTypes.some((allowed) => contentType.includes(allowed));
      if (!matches) {
        throw new UpdateEngineError(
          'UPDATE_REMOTE_BLOCKED',
          `Unexpected Content-Type "${contentType || 'unknown'}" from remote repository.`,
          502,
        );
      }
    }

    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader) {
      const declared = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declared) && declared > policy.maxResponseBytes) {
        throw new UpdateEngineError(
          'UPDATE_REMOTE_BLOCKED',
          `Remote payload (${declared} bytes) exceeds maximum allowed limit (${policy.maxResponseBytes} bytes).`,
          413,
        );
      }
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;
    if (response.body) {
      const reader = response.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > policy.maxResponseBytes) {
          await reader.cancel();
          throw new UpdateEngineError(
            'UPDATE_REMOTE_BLOCKED',
            `Remote payload exceeded maximum allowed limit (${policy.maxResponseBytes} bytes).`,
            413,
          );
        }
        chunks.push(Buffer.from(value));
      }
    } else {
      const ab = await response.arrayBuffer();
      if (ab.byteLength > policy.maxResponseBytes) {
        throw new UpdateEngineError(
          'UPDATE_REMOTE_BLOCKED',
          `Remote payload exceeded maximum allowed limit (${policy.maxResponseBytes} bytes).`,
          413,
        );
      }
      chunks.push(Buffer.from(ab));
    }

    return {
      buffer: Buffer.concat(chunks),
      contentType,
      finalUrl: check.url.toString(),
      status: response.status,
    };
  }

  throw new UpdateEngineError(
    'UPDATE_REMOTE_BLOCKED',
    'Remote update request failed after redirect validation.',
    502,
  );
}
