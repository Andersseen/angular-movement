import { expect, test } from '@playwright/test';
import { mount } from './mount';

const HEADLINE = 'Interfaces that explain themselves without interrupting anybody who reads them';
const CSS = `
  body { width: 360px; font: 700 34px/1.2 sans-serif }
  h2, p { margin: 0; font-size: 34px }`;

test.use({ viewport: { width: 360, height: 800 } });

for (const split of ['chars', 'words']) {
  test(`${split}: no word that fits on a line is divided`, async ({ page }) => {
    await mount(page, `<h2 moveText="fade-in" moveTextSplit="${split}">${HEADLINE}</h2>`, {
      css: CSS,
    });
    await page.waitForSelector('h2 span[aria-hidden]');
    // Read from the text on screen, whatever elements the directive splits it into.
    const words = await page.locator('h2').evaluate((host) => {
      const found = [{ text: '', tops: [] as number[] }];
      const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        [...node.data].forEach((char, i) => {
          if (/\s/.test(char)) return void found.push({ text: '', tops: [] });
          const range = document.createRange();
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const word = found[found.length - 1];
          word.text += char;
          word.tops.push(Math.round(range.getBoundingClientRect().top));
        });
      }
      return found
        .filter((word) => word.text)
        .map(({ text, tops }) => ({ text, lines: new Set(tops).size }));
    });
    expect(words.map((word) => word.text)).toEqual(HEADLINE.split(' '));
    expect(words.filter((word) => word.lines > 1)).toEqual([]);
    // The text must really wrap for this to mean anything.
    expect((await page.locator('h2').boundingBox())!.height).toBeGreaterThan(80);
  });

  test(`${split}: lines break where they break without the directive`, async ({ page }) => {
    await mount(
      page,
      `<h2 id="a" moveText="fade-in" moveTextSplit="${split}">${HEADLINE}</h2><h2 id="b">${HEADLINE}</h2>`,
      { css: `${CSS} h2 { font-kerning: none; font-variant-ligatures: none }` },
    );
    await page.waitForSelector('#a span[aria-hidden]');
    const [animated, native] = await Promise.all(
      ['#a', '#b'].map(async (id) => (await page.locator(id).boundingBox())!.height),
    );
    // Engines round boxes to a fraction of a pixel; a different line break is a whole line, 40 px.
    expect(Math.abs(animated - native)).toBeLessThan(1);
  });

  for (const [name, css] of [
    ['plain CSS', ''],
    ['overflow-wrap: break-word', 'h2 { overflow-wrap: break-word }'],
    ['a shrinking flex row', '.row { display: flex; width: 200px } i { width: 100px }'],
  ]) {
    test(`${split}: a word wider than its container overflows no more than unsplit (${name})`, async ({
      page,
    }) => {
      const word = 'Donaudampfschifffahrtsgesellschaft';
      const row = (id: string, attrs: string) =>
        `<div class="row"><h2 id="${id}" ${attrs}>${word}</h2><i></i></div>`;
      await mount(page, row('a', `moveText="fade-in" moveTextSplit="${split}"`) + row('b', ''), {
        css: `${CSS} h2 { font-kerning: none; font-variant-ligatures: none } ${css}`,
      });
      await page.waitForSelector('#a span[aria-hidden]');
      const widths = await page.evaluate(() =>
        ['#a', '#b'].map((id) => document.querySelector(id)!.scrollWidth),
      );
      expect(widths[0]).toBeLessThanOrEqual(widths[1] + 1);
    });
  }

  test(`${split}: outside the hidden container only the accessible copy has text`, async ({
    page,
  }) => {
    await mount(
      page,
      ['h2', 'p', 'button', 'a href="#x"']
        .map((tag) => {
          const close = tag.split(' ')[0];
          return `<${tag} data-host moveText="fade-in" moveTextSplit="${split}">Read  every word\u00a0👨‍👩‍👧 now</${close}>`;
        })
        .join(''),
    );
    await expect(page.locator('[data-host] > span[aria-hidden="true"]')).toHaveCount(4);
    const exposed = await page.locator('[data-host]').evaluateAll((hosts) =>
      hosts.map((host) => {
        const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
        const loose: string[] = [];
        while (walker.nextNode()) {
          const parent = walker.currentNode.parentElement!;
          if (!parent.closest('[aria-hidden="true"], [data-move-text-label]'))
            loose.push(walker.currentNode.textContent!);
        }
        return {
          loose,
          name:
            host.getAttribute('aria-label') ??
            host.querySelector('[data-move-text-label]')?.textContent,
          visible: host.querySelector('[aria-hidden="true"]')!.textContent,
        };
      }),
    );
    for (const host of exposed) {
      expect(host.loose).toEqual([]);
      expect(host.name).toBe(host.visible);
      expect(host.visible!.replace(/ +/g, ' ')).toBe('Read every word\u00a0👨‍👩‍👧 now');
    }
  });
}

test('text without spaces still breaks between its characters', async ({ page }) => {
  await mount(
    page,
    `<p moveText="fade-in">Hello 東京の夜は静かに更けていく。明日も晴れ</p><p>Hello 東京の夜は静かに更けていく。明日も晴れ</p>`,
    {
      css: CSS,
    },
  );
  await page.waitForSelector('p span[aria-hidden]');
  const heights = await page
    .locator('p')
    .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().height));
  expect(Math.abs(heights[0] - heights[1])).toBeLessThan(1);
});
