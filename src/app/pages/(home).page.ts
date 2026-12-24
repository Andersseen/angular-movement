import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MoveScrollDirective } from 'movement';
import { Hero } from './home/sections/hero/hero';
import { StateDemo } from './home/sections/state-demo/state-demo';
import { Capabilities } from './home/sections/capabilities/capabilities';
import { Features } from './home/sections/features/features';
import { Explore } from './home/sections/explore/explore';
import { UseCases } from './home/sections/use-cases/use-cases';
import { Faq } from './home/sections/faq/faq';
import { Install } from './home/sections/install/install';

@Component({
  selector: 'app-home',
  imports: [
    MoveScrollDirective,
    Hero,
    StateDemo,
    Capabilities,
    Features,
    Explore,
    UseCases,
    Faq,
    Install,
  ],
  template: `
    <!-- Reading progress, driven by the library's own moveScroll (a stable API). -->
    <div
      aria-hidden="true"
      class="bg-accent fixed top-0 left-0 z-[60] h-0.5 w-full origin-left"
      [moveScroll]="{ scaleX: [0, 1] }"
    ></div>
    <app-hero />
    <app-capabilities />
    <app-state-demo />
    <app-explore />
    <app-features />
    <app-use-cases />
    <app-faq />
    <app-install />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Home {}
