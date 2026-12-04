import { measureLayout, projectBox, setLayoutProjecting, LayoutBox } from './layout-geometry';

/**
 * jsdom has no layout and no `DOMMatrix`, so both are modelled here: a small but arithmetically
 * real 2D matrix, and elements whose painted rect is stated by the test. Real-browser geometry is
 * covered by e2e/layout-contract.spec.ts and the packed consumer fixture.
 */
class Matrix2D {
  a = 1;
  b = 0;
  c = 0;
  d = 1;
  e = 0;
  f = 0;
  is2D = true;

  constructor(init?: string) {
    if (!init) return;
    if (init.startsWith('matrix3d(')) this.is2D = false;
    else {
      const match = /^matrix\((.*)\)$/.exec(init);
      if (!match) throw new Error(`unparsable ${init}`);
      [this.a, this.b, this.c, this.d, this.e, this.f] = match[1].split(',').map(Number);
    }
  }

  multiplySelf(o: Matrix2D) {
    const { a, b, c, d, e, f } = this;
    this.a = a * o.a + c * o.b;
    this.b = b * o.a + d * o.b;
    this.c = a * o.c + c * o.d;
    this.d = b * o.c + d * o.d;
    this.e = a * o.e + c * o.f + e;
    this.f = b * o.e + d * o.f + f;
    return this;
  }
  translateSelf(x: number, y: number) {
    return this.multiplySelf(new Matrix2D(`matrix(1,0,0,1,${x},${y})`));
  }
  scaleSelf(x: number, y: number) {
    return this.multiplySelf(new Matrix2D(`matrix(${x},0,0,${y},0,0)`));
  }
  rotateSelf(_x: number, _y: number, degrees: number) {
    const r = (degrees * Math.PI) / 180;
    const [cos, sin] = [Math.cos(r), Math.sin(r)];
    return this.multiplySelf(new Matrix2D(`matrix(${cos},${sin},${-sin},${cos},0,0)`));
  }
  inverse() {
    const det = this.a * this.d - this.b * this.c;
    const { a, b, c, d, e, f } = this;
    return new Matrix2D(
      `matrix(${d / det},${-b / det},${-c / det},${a / det},` +
        `${(c * f - d * e) / det},${(b * e - a * f) / det})`,
    );
  }
}

type Css = Partial<Record<'translate' | 'rotate' | 'scale' | 'transform', string>> & {
  transformOrigin?: string;
};

interface FakeOptions {
  rect: LayoutBox;
  css?: Css;
  parent?: HTMLElement | null;
  size?: [number, number];
  scroll?: [number, number];
}

const styles = new WeakMap<Element, Css>();
const view = {
  DOMMatrix: Matrix2D,
  getComputedStyle: (el: Element) => ({
    translate: 'none',
    rotate: 'none',
    scale: 'none',
    transform: 'none',
    transformOrigin: '50px 25px',
    ...styles.get(el),
  }),
};

function fake({ rect, css = {}, parent = null, size, scroll = [0, 0] }: FakeOptions): HTMLElement {
  const el = {
    getBoundingClientRect: () => rect,
    ownerDocument: { defaultView: view },
    parentElement: parent,
    offsetWidth: size?.[0] ?? rect.width,
    offsetHeight: size?.[1] ?? rect.height,
    scrollLeft: scroll[0],
    scrollTop: scroll[1],
    style: { transform: '' },
  } as unknown as HTMLElement;
  styles.set(el, css);
  return el;
}

const box = (left: number, top: number, width = 100, height = 50): LayoutBox => ({
  left,
  top,
  width,
  height,
});
const rounded = (b: LayoutBox) => [b.left, b.top, b.width, b.height].map((v) => Math.round(v));

describe('layout geometry', () => {
  it('returns the painted rect when the element has no transform', () => {
    const result = measureLayout(fake({ rect: box(10, 20) }))!;
    expect(rounded(result.box)).toEqual([10, 20, 100, 50]);
    expect(result.transform).toBeNull();
  });

  it('has nothing to measure for a zero-size (hidden or disconnected) box', () => {
    expect(measureLayout(fake({ rect: box(0, 0, 0, 50) }))).toBeNull();
    expect(measureLayout(fake({ rect: box(0, 0, 100, 0) }))).toBeNull();
    expect(measureLayout({} as HTMLElement)).toBeNull();
  });

  it('removes an own translate, including percentages of the element box', () => {
    const el = fake({ rect: box(60, 45), css: { translate: '50% 25px' } });
    expect(rounded(measureLayout(el)!.box)).toEqual([10, 20, 100, 50]);
  });

  it('removes an own scale about the transform origin', () => {
    const el = fake({ rect: box(-40, -5, 200, 100), css: { scale: '2' } });
    expect(rounded(measureLayout(el)!.box)).toEqual([10, 20, 100, 50]);
  });

  it('uses the layout size for a rotated box, for every angle unit', () => {
    for (const rotate of ['90deg', '100grad', '0.25turn', `${Math.PI / 2}rad`]) {
      const el = fake({ rect: box(35, -5, 50, 100), css: { rotate }, size: [100, 50] });
      expect(rounded(measureLayout(el)!.box)).toEqual([10, 20, 100, 50]);
    }
  });

  it('inverts a 2D transform matrix', () => {
    const el = fake({ rect: box(15, 27), css: { transform: 'matrix(1,0,0,1,5,7)' } });
    expect(rounded(measureLayout(el)!.box)).toEqual([10, 20, 100, 50]);
  });

  it('measures the visual box as is for unsupported 3D geometry', () => {
    const unsupported: Css[] = [
      { translate: '0px 0px 40px' },
      { rotate: 'x 45deg' },
      { scale: '1 1 2' },
      { transform: 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)' },
      { transform: 'not-a-transform' },
    ];
    for (const css of unsupported) {
      const result = measureLayout(fake({ rect: box(10, 20), css }))!;
      expect(rounded(result.box)).toEqual([10, 20, 100, 50]);
      expect(result.transform).toBeNull();
    }
  });

  it('adds the scroll offset of every ancestor, so scrolling is not movement', () => {
    const outer = fake({ rect: box(0, 0), scroll: [5, 100] });
    const inner = fake({ rect: box(0, 0), scroll: [0, 40], parent: outer });
    const el = fake({ rect: box(10, 20), parent: inner });
    expect(rounded(measureLayout(el)!.box)).toEqual([15, 160, 100, 50]);
  });

  it('undoes a mid-FLIP layout ancestor, and only while it is projecting', () => {
    const parent = fake({ rect: box(30, 0, 200, 200), css: { translate: '30px' } });
    const el = fake({ rect: box(40, 20), parent });
    expect(measureLayout(el)!.box.left).toBe(40);
    setLayoutProjecting(parent, true);
    expect(measureLayout(el)!.box.left).toBeCloseTo(10);
    setLayoutProjecting(parent, false);
    expect(measureLayout(el)!.box.left).toBe(40);
  });

  it('gives the same answer on repeated measurement', () => {
    const el = fake({ rect: box(60, 45), css: { translate: '50px 25px' } });
    expect(measureLayout(el)!.box).toEqual(measureLayout(el)!.box);
  });

  it('projectBox is the inverse of the measurement', () => {
    const el = fake({ rect: box(-40, -5, 200, 100), css: { scale: '2' } });
    const { box: natural, transform } = measureLayout(el)!;
    expect(rounded(projectBox(natural, transform))).toEqual([-40, -5, 200, 100]);
    expect(projectBox(natural, null)).toBe(natural);
  });

  it('falls back to clearing the inline transform without DOMMatrix, and restores it', () => {
    const el = document.createElement('div');
    el.style.transform = 'translate(5px, 5px)';
    const seen: string[] = [];
    el.getBoundingClientRect = () => {
      seen.push(el.style.transform);
      return box(1, 2) as DOMRect;
    };
    expect(rounded(measureLayout(el)!.box)).toEqual([1, 2, 100, 50]);
    expect(seen).toEqual(['']);
    expect(el.style.transform).toBe('translate(5px, 5px)');
    el.getBoundingClientRect = () => box(0, 0, 0, 0) as DOMRect;
    expect(measureLayout(el)).toBeNull();
  });
});
