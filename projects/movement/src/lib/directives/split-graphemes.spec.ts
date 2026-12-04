import { splitGraphemes } from './split-graphemes';

describe('splitGraphemes', () => {
  const cases: [string, string, string[]][] = [
    ['basic Latin', 'abc', ['a', 'b', 'c']],
    ['precomposed accents', 'é', ['é']],
    ['combining marks', 'éa', ['é', 'a']],
    ['joined family emoji', '👨‍👩‍👧‍👦', ['👨‍👩‍👧‍👦']],
    ['skin tones', '👍🏽👋🏿', ['👍🏽', '👋🏿']],
    ['flags', '🇪🇸🇺🇦', ['🇪🇸', '🇺🇦']],
    ['CJK', '東京', ['東', '京']],
    ['Hindi clusters', 'नि', ['नि']],
    ['mixed with whitespace', 'A 👨‍👩‍👧‍👦 é 東京', ['A', ' ', '👨‍👩‍👧‍👦', ' ', 'é', ' ', '東', '京']],
    ['empty text', '', []],
  ];

  for (const [name, input, expected] of cases) {
    it(`keeps ${name} whole`, () => {
      expect(splitGraphemes(input)).toEqual(expected);
    });
  }

  it('refuses to split at all without Intl.Segmenter', () => {
    const original = Intl.Segmenter;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    Object.defineProperty(Intl, 'Segmenter', { value: undefined, configurable: true });
    try {
      expect(splitGraphemes('👨‍👩‍👧‍👦')).toBeNull();
      expect(warn).toHaveBeenCalled();
    } finally {
      Object.defineProperty(Intl, 'Segmenter', { value: original, configurable: true });
      warn.mockRestore();
    }
  });
});
