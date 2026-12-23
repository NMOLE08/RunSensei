import { resolveTextStyle } from '../../src/design/Text';
import { fontFamily, typography } from '../../src/design/tokens';

describe('Be Vietnam Pro', () => {
  it('resolves the final weight without synthesizing a second bold effect', () => {
    expect(resolveTextStyle(undefined)).toEqual({ fontFamily: fontFamily.regular });
    expect(resolveTextStyle(typography.unit).fontFamily).toBe(fontFamily.medium);
    expect(resolveTextStyle(typography.title).fontFamily).toBe(fontFamily.semiBold);
    expect(resolveTextStyle([typography.body, false, [{ fontWeight: '800', color: 'red' }]]))
      .toEqual({ fontFamily: fontFamily.bold, fontSize: 16, lineHeight: 24, color: 'red' });
  });

  it('keeps compact timer overrides and tabular numerals', () => {
    expect(resolveTextStyle([typography.timer, { fontSize: 48, fontVariant: ['tabular-nums'] }]))
      .toMatchObject({ fontFamily: fontFamily.bold, fontSize: 48, fontVariant: ['tabular-nums'] });
  });
});
