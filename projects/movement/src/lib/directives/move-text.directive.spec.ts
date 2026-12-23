import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { MoveTextDirective } from './move-text.directive';
import { provideMovement } from '../providers/provide-movement';
import { AnimationEngine } from '../engines/animation-engine.service';
import { AnimationControls } from '../engines/animation-controls';

function mockIntersectionObserver(isIntersecting = true): void {
  class MockIO {
    constructor(private cb: IntersectionObserverCallback) {
      setTimeout(() => {
        cb(
          [
            {
              isIntersecting,
              target: document.createElement('div'),
              boundingClientRect: {} as DOMRectReadOnly,
              intersectionRatio: isIntersecting ? 1 : 0,
              intersectionRect: {} as DOMRectReadOnly,
              rootBounds: null,
              time: Date.now(),
            } as IntersectionObserverEntry,
          ],
          this as unknown as IntersectionObserver,
        );
      }, 0);
    }
    observe = vi.fn();
    disconnect = vi.fn();
  }
  vi.stubGlobal('IntersectionObserver', MockIO);
}

@Component({
  selector: 'move-text-char-host',
  template: `<div moveText="fade-up" [moveTextSplit]="'chars'">Hello</div>`,
  imports: [MoveTextDirective],
})
class TestHostComponent {}

describe('MoveTextDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>;

  beforeEach(() => {
    mockIntersectionObserver(true);
    TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideMovement()],
    });
    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  it('should split text into character spans', async () => {
    // Wait for Promise.resolve().then in ngOnInit + IO callback
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();

    const el = fixture.nativeElement.querySelector('div');
    const spans = el.querySelectorAll('span[aria-hidden="true"]');
    expect(spans.length).toBe(5); // H,e,l,l,o
    // A <div> is generic: ARIA prohibits naming it, so the text is kept as a visually hidden copy.
    expect(el.getAttribute('aria-label')).toBeNull();
    expect(el.querySelector('[data-move-text-label]')?.textContent).toBe('Hello');
  });

  it('should play animation when intersecting', async () => {
    const engine = TestBed.inject(AnimationEngine);
    const playSpy = vi.spyOn(engine, 'play').mockReturnValue(null as unknown as AnimationControls);

    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();

    expect(playSpy).toHaveBeenCalledTimes(5); // 5 characters
  });

  it('does not create an IntersectionObserver after being destroyed mid-effect', async () => {
    let observeCalls = 0;

    class TrackingMockIO {
      observe = vi.fn(() => {
        observeCalls += 1;
      });
      disconnect = vi.fn();
    }
    vi.stubGlobal('IntersectionObserver', TrackingMockIO);

    // Build and destroy synchronously, in the same tick: the constructor effect's deferred
    // Promise.resolve().then() continuation is still queued, not yet run, when destroy() fires.
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideMovement()],
    });
    const raceFixture = TestBed.createComponent(TestHostComponent);
    raceFixture.detectChanges();
    raceFixture.destroy();

    // Flush the microtask queue: the continuation runs now, after ngOnDestroy already fired.
    await Promise.resolve();
    await Promise.resolve();

    expect(observeCalls).toBe(0);
  });

  it('does not animate spans when MOVEMENT_CONFIG.disabled is true', async () => {
    TestBed.resetTestingModule();
    mockIntersectionObserver(true);
    TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [provideMovement({ disabled: true })],
    });
    const disabledFixture = TestBed.createComponent(TestHostComponent);
    const engine = TestBed.inject(AnimationEngine);
    const playSpy = vi.spyOn(engine, 'play');

    disabledFixture.detectChanges();
    await new Promise((r) => setTimeout(r, 50));
    disabledFixture.detectChanges();

    expect(playSpy).toHaveBeenCalled();
    for (const call of playSpy.mock.calls) {
      expect(call[2]?.disabled).toBe(true);
    }
  });
});

describe('MoveTextDirective word split', () => {
  @Component({
    selector: 'move-text-word-host',
    template: `<div moveText="fade-up" [moveTextSplit]="'words'">Hello world</div>`,
    imports: [MoveTextDirective],
  })
  class WordHostComponent {}

  it('should split text into word spans', async () => {
    mockIntersectionObserver(true);
    TestBed.configureTestingModule({
      imports: [WordHostComponent],
      providers: [provideMovement()],
    });
    const fixture = TestBed.createComponent(WordHostComponent);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 50));
    fixture.detectChanges();

    const el = fixture.nativeElement.querySelector('div');
    const spans = el.querySelectorAll('span[aria-hidden="true"]');
    expect(spans.length).toBe(2); // Hello, world
  });
});

// Spec 026: accessible name strategy per host role, author labels, and the bare attribute.
@Component({
  selector: 'move-text-a11y-host',
  template: `
    <h2 moveText>Heading text</h2>
    <p moveText="fade-up">Paragraph text</p>
    <span moveText="fade-up" aria-label="Author label">Visible text</span>
    <div moveText="fade-up" role="status">Status text</div>
  `,
  imports: [MoveTextDirective],
})
class A11yHostComponent {}

describe('MoveTextDirective accessible text (spec 026)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  async function render() {
    mockIntersectionObserver(true);
    TestBed.configureTestingModule({
      imports: [A11yHostComponent],
      providers: [provideMovement()],
    });
    const fixture = TestBed.createComponent(A11yHostComponent);
    fixture.detectChanges();
    await new Promise((r) => setTimeout(r, 50));
    return fixture.nativeElement as HTMLElement;
  }

  it('accepts the bare attribute as the default preset and names a heading with aria-label', async () => {
    const root = await render();
    const h2 = root.querySelector('h2')!;
    expect(h2.getAttribute('aria-label')).toBe('Heading text');
    expect(h2.querySelector('[data-move-text-label]')).toBeNull();
    expect(h2.querySelectorAll('span[aria-hidden="true"]').length).toBeGreaterThan(0);
  });

  it('keeps paragraph text readable with a visually hidden copy instead of a prohibited name', async () => {
    const p = (await render()).querySelector('p')!;
    expect(p.hasAttribute('aria-label')).toBe(false);
    const copy = p.querySelector<HTMLElement>('[data-move-text-label]')!;
    expect(copy.textContent).toBe('Paragraph text');
    expect(copy.getAttribute('aria-hidden')).toBeNull();
    expect(copy.style.position).toBe('absolute');
    // Exactly one readable copy: every animated glyph is hidden.
    const readable = [...p.childNodes].filter(
      (n) => n.nodeType === 1 && (n as Element).getAttribute('aria-hidden') !== 'true',
    );
    expect(readable).toEqual([copy]);
  });

  it('never replaces an author aria-label', async () => {
    const span = (await render()).querySelector('span[aria-label]')!;
    expect(span.getAttribute('aria-label')).toBe('Author label');
    // A span cannot be named, so its text has to stay readable (audit AM07). This used to assert the
    // opposite and pinned the defect.
    expect(span.querySelector('[data-move-text-label]')?.textContent).toBe('Visible text');
  });

  it('names an element whose explicit role allows it', async () => {
    const status = (await render()).querySelector('[role="status"]')!;
    expect(status.getAttribute('aria-label')).toBe('Status text');
  });
});
