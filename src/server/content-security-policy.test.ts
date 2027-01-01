import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy } from './content-security-policy';

const policy = (liveKitUrl: string, development = false) => contentSecurityPolicy({ nonce: 'abc', liveKitUrl, development });

describe('contentSecurityPolicy', () => {
  it('runs only scripts with the nonce, and never eval in production', () => {
    expect(policy('wss://live.example.com')).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic' 'wasm-unsafe-eval';");
  });

  it('allows the media server over both of its schemes, and nothing else', () => {
    expect(policy('wss://live.example.com')).toContain("connect-src 'self' wss://live.example.com https://live.example.com;");
  });

  it('allows the regional hosts of LiveKit Cloud', () => {
    expect(policy('wss://demo.livekit.cloud')).toContain('wss://*.livekit.cloud');
    expect(policy('wss://livekit.cloud.evil.example')).not.toContain('*');
  });
});
