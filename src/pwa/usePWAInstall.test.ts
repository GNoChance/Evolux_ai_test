import { describe, expect, it } from 'vitest';
import { estIOS, estSafariIOS, plateformeIOS, type InfosNavigateur } from './usePWAInstall';

const SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const CHROME_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1';
const FIREFOX_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/120.0 Mobile/15E148 Safari/605.1.15';
const SAFARI_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

const info = (o: Partial<InfosNavigateur>): InfosNavigateur => ({
  userAgent: SAFARI_IPHONE, platform: 'iPhone', maxTouchPoints: 5, standalone: false, ...o,
});

describe('estIOS', () => {
  it('iPhone', () => expect(estIOS(info({}))).toBe(true));
  it('iPadOS 13+ (MacIntel tactile)', () => {
    expect(estIOS({ userAgent: SAFARI_MAC, platform: 'MacIntel', maxTouchPoints: 5 })).toBe(true);
  });
  it('vrai Mac non tactile', () => {
    expect(estIOS({ userAgent: SAFARI_MAC, platform: 'MacIntel', maxTouchPoints: 0 })).toBe(false);
  });
  it('Android', () => {
    expect(estIOS({ userAgent: CHROME_ANDROID, platform: 'Linux armv8l', maxTouchPoints: 5 })).toBe(false);
  });
});

describe('estSafariIOS', () => {
  it('Safari', () => expect(estSafariIOS(SAFARI_IPHONE)).toBe(true));
  it('Chrome (CriOS)', () => expect(estSafariIOS(CHROME_IPHONE)).toBe(false));
  it('Firefox (FxiOS)', () => expect(estSafariIOS(FIREFOX_IPHONE)).toBe(false));
});

describe('plateformeIOS', () => {
  it('iPhone Safari', () => expect(plateformeIOS(info({}))).toBe('ios-safari'));
  it('iPhone Chrome', () => expect(plateformeIOS(info({ userAgent: CHROME_IPHONE }))).toBe('ios-autre'));
  it('iPhone Firefox', () => expect(plateformeIOS(info({ userAgent: FIREFOX_IPHONE }))).toBe('ios-autre'));
  it('iPadOS en MacIntel tactile', () => {
    expect(plateformeIOS(info({ userAgent: SAFARI_MAC, platform: 'MacIntel', maxTouchPoints: 5 }))).toBe('ios-safari');
  });
  it('vrai Mac : aucune', () => {
    expect(plateformeIOS(info({ userAgent: SAFARI_MAC, platform: 'MacIntel', maxTouchPoints: 0 }))).toBe('aucune');
  });
  it('Android : aucune', () => {
    expect(plateformeIOS(info({ userAgent: CHROME_ANDROID, platform: 'Linux armv8l' }))).toBe('aucune');
  });
  it('standalone : aucune', () => expect(plateformeIOS(info({ standalone: true }))).toBe('aucune'));
});
