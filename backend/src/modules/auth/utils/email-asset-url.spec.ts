import { EMAIL_ASSET_FILES } from '../constants/mail.constants';
import { buildEmailAssetUrl, resolvePublicEmailAssetBaseUrl } from './email-asset-url';

describe('email-asset-url', () => {
  it('should return an absolute https /email base URL for public HTTPS APP_URL values', () => {
    expect(resolvePublicEmailAssetBaseUrl('https://swiftdrop.example')).toBe(
      'https://swiftdrop.example/email',
    );
    expect(resolvePublicEmailAssetBaseUrl('https://app.swiftdrop.by/orders')).toBe(
      'https://app.swiftdrop.by/email',
    );
  });

  it('should reject localhost, non-HTTPS, loopback, and invalid URLs for real email assets', () => {
    expect(resolvePublicEmailAssetBaseUrl('http://localhost:5173')).toBeUndefined();
    expect(resolvePublicEmailAssetBaseUrl('https://localhost:5173')).toBeUndefined();
    expect(resolvePublicEmailAssetBaseUrl('http://127.0.0.1:5173')).toBeUndefined();
    expect(resolvePublicEmailAssetBaseUrl('https://127.0.0.1:8443')).toBeUndefined();
    expect(resolvePublicEmailAssetBaseUrl('https://app.swiftdrop.local')).toBeUndefined();
    expect(resolvePublicEmailAssetBaseUrl('http://swiftdrop.example')).toBeUndefined();
    expect(resolvePublicEmailAssetBaseUrl('javascript:alert(1)')).toBeUndefined();
    expect(resolvePublicEmailAssetBaseUrl(undefined)).toBeUndefined();
  });

  it('should join the asset filename when a valid base URL exists', () => {
    expect(buildEmailAssetUrl('https://swiftdrop.example/email', EMAIL_ASSET_FILES.LOGO_MARK)).toBe(
      'https://swiftdrop.example/email/swiftdrop-logo-mark.png',
    );
    expect(buildEmailAssetUrl(undefined, EMAIL_ASSET_FILES.LOGO_MARK)).toBeUndefined();
  });
});
