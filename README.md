# ngu-carousel

[![npm downloads](https://img.shields.io/npm/dt/@ngu/carousel?label=npm%20downloads)](https://www.npmjs.com/package/@ngu/carousel)

[![npm version](https://badge.fury.io/js/%40ngu%2Fcarousel.svg)](https://badge.fury.io/js/%40ngu%2Fcarousel)

<!-- ALL-CONTRIBUTORS-BADGE:START - Do not remove or modify this section -->

[![All Contributors](https://img.shields.io/badge/all_contributors-29-orange.svg?style=flat-square)](#contributors)

<!-- ALL-CONTRIBUTORS-BADGE:END -->

Angular Universal carousel

`Note: This carousel doesn't include any CSS. go and customize CSS for buttons, items except ngucarousel and ngucarousel-inner`

## Demo

Demo available in Stackblitz [Here](https://stackblitz.com/edit/ngu-carousel-ng6)

Demo available [Here](https://ngu-carousel.netlify.app)

## Installation

`ngu-carousel` supports touch actions and requires `hammerjs` to be installed before the `ngu-carousel` is installed.

| Angular Version | ngu-carousel Version            |
| --------------- | ------------------------------- |
| Angular >= 22   | `npm i --save @ngu/carousel@22` |
| Angular >= 21   | `npm i --save @ngu/carousel@21` |
| Angular >= 20   | `npm i --save @ngu/carousel@20` |

## Upgrading

`@ngu/carousel` versions follow Angular majors: use `@ngu/carousel@22` with Angular 22.

| Upgrading from       | What changes in your code                                                                                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ngu/carousel` < 8  | `NguCarouselModule` is gone. Import the standalone pieces you use (`NguCarousel`, `NguCarouselDefDirective`, `NguCarouselNextDirective`, `NguItemComponent`, ...) instead. |
| `@ngu/carousel` < 18 | `isFirst`, `isLast`, `pointNumbers` and `activePoint` are signals: read them as `isFirst()`, `pointNumbers()` and so on, in templates and in code.                         |
| `@ngu/carousel` < 22 | Needs Angular 22. `<ngu-carousel>` is a labelled region now, so give each one an `aria-label`. Slide animations respect `prefers-reduced-motion`.                          |
| Any version          | Pass a `trackBy` that returns a stable id, so refreshed data reuses rendered items. For thousands of items, enable `virtual` (see [Large data sets](#large-data-sets)).    |

### Upgrade with an AI coding assistant

Paste this prompt into an AI coding assistant (such as Claude Code) running in your project. It upgrades Angular one major version at a time, updates `@ngu/carousel`, and adopts the performance options where they help.

```text
Upgrade this project to Angular 22 and @ngu/carousel 22, and adopt the carousel's
performance options. Work on a new git branch, make one commit per step, and don't
push anything.

1. Survey the project first and report what you find before changing anything:
   - The current @angular/core, @angular/cli and @ngu/carousel versions, the package
     manager (npm, pnpm or yarn), and whether this is an Nx workspace.
   - Every place that uses @ngu/carousel: imports, <ngu-carousel> templates, and code
     that reads the carousel (for example through viewChild or a template reference).
   - For each carousel: how many items it can hold, whether data is replaced or
     appended at runtime, whether it passes a trackBy, and any CSS that targets
     .ngucarousel-items or the carousel's generated styles.

2. Upgrade Angular one major version at a time until you reach 22. Follow
   https://angular.dev/update-guide for each step and use `ng update` (or `nx migrate`
   in an Nx workspace). After each major, build and run the tests, and fix what broke
   before moving on.

3. Install @ngu/carousel@22 with the project's package manager. Keep hammerjs
   installed if any carousel uses touch: true.

4. Fix carousel API changes, depending on the version you started from:
   - Older than 8: replace NguCarouselModule with the standalone imports the templates
     use: NguCarousel, NguCarouselDefDirective, NguCarouselNextDirective,
     NguCarouselPrevDirective, NguCarouselPointDirective, NguItemComponent,
     NguTileComponent.
   - Older than 18: isFirst, isLast, pointNumbers and activePoint are signals now.
     Call them in templates and code, for example myCarousel.isFirst() and
     @for (i of myCarousel.pointNumbers(); track i).
   - Add an aria-label to every <ngu-carousel> that lacks an accessible name. Use
     the carousel's visible heading, or ask me.

5. Adopt the performance options:
   - Give every carousel a trackBy that returns a stable, unique id for each item
     (not the index), for example [trackBy]="trackById" with
     trackById = (_: number, item: Item) => item.id. Refreshed data then reuses the
     rendered items instead of recreating them. If items have no id, tell me.
   - For carousels that can hold hundreds of items or more, add
     virtual: { enabled: true } to their NguCarouselConfig. Then only the visible
     items plus a buffer are in the DOM. Before enabling it, check that nothing
     depends on off-screen items being in the DOM: queries for them, CSS such as
     :nth-child, tests, or server-rendered HTML for SEO. If something does, don't
     enable it there and tell me why.
   - The carousel now positions slides with a --ngu-slide CSS custom property and
     a stylesheet rule instead of rewriting its generated styles on every move.
     Report any CSS that overrides the carousel's transform, since it may need
     updating.

6. Verify:
   - The app builds, lint passes, and all tests pass.
   - Run the app and check each carousel: next/prev, the pagination points, autoplay
     and touch if they're used, and that the right items show after moving. For
     virtual carousels, also check jumping to the last page and appending items.

7. Finish with a summary: the versions before and after, each change by file, which
   carousels use virtual and why the others don't, and anything you skipped or
   couldn't verify.
```

## Usage

1. Include Carousel needed parts in your module or component (all carousel components and directives are standalone):

```typescript
import {
  NguCarousel,
  NguCarouselDefDirective,
  NguCarouselNextDirective,
  NguCarouselPrevDirective,
  NguItemComponent
} from '@ngu/carousel';

@NgModule({
  imports: [
    NguCarousel,
    NguTileComponent,
    NguCarousel,
    NguCarouselDefDirective,
    NguCarouselNextDirective,
    NguCarouselPrevDirective,
    NguItemComponent
  ]
})
export class AppModule {}

OR;

@Component({
  imports: [
    NguCarousel,
    NguTileComponent,
    NguCarousel,
    NguCarouselDefDirective,
    NguCarouselNextDirective,
    NguCarouselPrevDirective,
    NguItemComponent
  ],
  standalone: true
})
export class AppComponent {}
```

2. Then use in your component:

```javascript
import { Component, OnInit } from '@angular/core';
import { NguCarouselConfig } from '@ngu/carousel';

@Component({
  selector: 'sample',
  template: `
    <ngu-carousel aria-label="Featured items" #myCarousel [inputs]="carouselTile" [dataSource]="carouselTileItems">
  <ngu-tile *nguCarouselDef="let item; let i = index">

    <ngu-carousel aria-label="Featured items" #myCarousel [inputs]="carouselTile" (carouselLoad)="carouselTileLoad(i)" [dataSource]="carouselTiles[i]">
      <ngu-tile *nguCarouselDef="let item; let j = index">
        <div class="tile" [style.background]="'url(' + item + ')'" style="min-height: 200px">
          <h1>{{j}}</h1>
        </div>
      </ngu-tile>
      <button NguCarouselPrev class="leftRs" [style.opacity]="myCarousel.isFirst() ? 0.5:1">&lt;</button>
      <button NguCarouselNext class="rightRs" [style.opacity]="myCarousel.isLast() ? 0.5:1">&gt;</button>
      <ul class="myPoint" NguCarouselPoint>
        <li *ngFor="let j of myCarousel.pointNumbers(); let j = index" [class.active]="j==myCarousel.activePoint()" (click)="myCarousel.moveTo(j)"
          [style.background]="'url(' + carouselTileItems[j] + ')'"></li>
      </ul>
    </ngu-carousel>

  </ngu-tile>
  <button NguCarouselPrev class="leftRs" [style.opacity]="myCarousel.isFirst() ? 0.5:1">&lt;</button>
  <button NguCarouselNext class="rightRs" [style.opacity]="myCarousel.isLast() ? 0.5:1">&gt;</button>
  <ul class="myPoint" NguCarouselPoint>
    <li *ngFor="let i of myCarousel.pointNumbers(); let i = index" [class.active]="i==myCarousel.activePoint()" (click)="myCarousel.moveTo(i)"
      [style.background]="'url(' + carouselTileItems[i] + ')'"></li>
  </ul>
</ngu-carousel>

  `,
})
export class SampleComponent implements OnInit {
  imgags = [
    'assets/bg.jpg',
    'assets/car.png',
    'assets/canberra.jpg',
    'assets/holi.jpg'
  ];
  public carouselTileItems: Array<any> = [0, 1, 2, 3, 4, 5];
  public carouselTiles = {
    0: [],
    1: [],
    2: [],
    3: [],
    4: [],
    5: []
  };
  public carouselTile: NguCarouselConfig = {
    grid: { xs: 1, sm: 1, md: 3, lg: 3, all: 0 },
    slide: 3,
    speed: 250,
    point: {
      visible: true
    },
    load: 2,
    velocity: 0,
    touch: true,
    easing: 'cubic-bezier(0, 0, 0.2, 1)'
  };
  constructor() {}

  ngOnInit() {
    this.carouselTileItems.forEach(el => {
      this.carouselTileLoad(el);
    });
  }

  public carouselTileLoad(j) {
    // console.log(this.carouselTiles[j]);
    const len = this.carouselTiles[j].length;
    if (len <= 30) {
      for (let i = len; i < len + 15; i++) {
        this.carouselTiles[j].push(
          this.imgags[Math.floor(Math.random() * this.imgags.length)]
        );
      }
    }
  }
}
```

## Input Interface

```javascript
export class NguCarouselStore {
  type: string;
  deviceType: DeviceType;
  token: string;
  items: number;
  load: number;
  deviceWidth: number;
  carouselWidth: number;
  itemWidth: number;
  visibleItems: ItemsControl;
  slideItems: number;
  itemWidthPer: number;
  itemLength: number;
  currentSlide: number;
  easing: string;
  speed: number;
  transform: Transfrom;
  loop: boolean;
  dexVal: number;
  touchTransform: number;
  touch: Touch;
  isEnd: boolean;
  isFirst: boolean;
  isLast: boolean;
  RTL: boolean;
  vertical: Vertical;
}
export type DeviceType = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'all';

export class ItemsControl {
  start: number;
  end: number;
}

export class Vertical {
  enabled: boolean;
  height: number;
}

export class Touch {
  active?: boolean;
  swipe: string;
  velocity: number;
}

export class NguCarouselConfig {
  grid: Transfrom;
  gridBreakpoints?: Breakpoints;
  slide?: number;
  speed?: number;
  interval?: CarouselInterval;
  animation?: Animate;
  point?: Point;
  type?: string;
  load?: number;
  custom?: Custom;
  loop?: boolean;
  touch?: boolean;
  easing?: string;
  RTL?: boolean;
  button?: NguButton;
  vertical?: Vertical;
  velocity?: number;
  virtual?: Virtual;
}

export interface Virtual {
  enabled: boolean;
  buffer?: number;
}

export class Grid {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  all: number;
}

export interface Point {
  visible: boolean;
  hideOnSingleSlide?: boolean;
}

export type Custom = 'banner';
export type Animate = 'lazy';
```

| Command                   | Type         | Required | Description                                                                                                                                                                                                                        |
| ------------------------- | ------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `grid`                    | Object       | Yes      | **xs** - mobile, **sm** - tablet, **md** - desktop, **lg** - large desktops, **xl** - extra large desktops, **all** - fixed width (When you use **all** make others 0 and vice versa)                                              |
| `gridBreakpoints`         | Object       | optional | Determines the browser width in pixels that the grid displays the intended number of tiles.<br/><br/> default: `{sm: 768, md: 992, lg: 1200, xl: 1200}`                                                                            |
| `slide`                   | number       | optional | It is used to slide the number items on click                                                                                                                                                                                      |
| `speed`                   | milliseconds | optional | It is used for time taken to slide the number items                                                                                                                                                                                |
| `interval`                | milliseconds | optional | It is used to make the carousel auto slide with given value. interval defines the interval between slides                                                                                                                          |
| `load`                    | number       | optional | It is used to load the items similar to pagination. The carousel will trigger the carouselLoad function to load another set of items. It will help you to improve the performance of the app.**`(carouselLoad)="myfunc($event)"`** |
| `point.visible`           | boolean      | optional | It is used to indicate no. of slides and also shows the current active slide.                                                                                                                                                      |
| `point.hideOnSingleSlide` | boolean      | optional | It is used to hide the point indicator when slide is less than one.                                                                                                                                                                |
| `touch`                   | boolean      | optional | It is used to active touch support to the carousel.                                                                                                                                                                                |
| `easing`                  | string       | optional | It is used to define the easing style of the carousel. Only define the ease name without any timing like `ease`,`ease-in`                                                                                                          |
| `loop`                    | boolean      | optional | It is used to loop the `ngu-item ngu-tile`. It must be true for `interval`                                                                                                                                                         |
| `animation`               | string       | optional | It is used to animate the sliding items. currently it only supports `lazy`. more coming soon and also with custom CSS animation option                                                                                             |
| `custom`                  | string       | optional | It is you to define the purpose of the carousel. Currently, it only supports `banner`.                                                                                                                                             |
| `RTL`                     | boolean      | optional | This option enables the `rtl` direction and acts as rtl. By default it is set to `ltr`                                                                                                                                             |
| `vertical.enabled`        | boolean      | optional | This option enable the `vertical` direction                                                                                                                                                                                        |
| `vertical.height`         | number       | optional | This option is used to set the height of the carousel                                                                                                                                                                              |
| `virtual.enabled`         | boolean      | optional | Renders only the visible items plus a buffer instead of every item. Use it for carousels with thousands of items. See [Large data sets](#large-data-sets).                                                                         |
| `virtual.buffer`          | number       | optional | Items rendered on each side of the visible ones when `virtual` is enabled. Defaults to the number of visible items (or `slide`, if larger).                                                                                        |

### Custom CSS for Point

```html
<ul class="ngucarouselPoint">
  <li *ngFor="let i of pointNumbers; let i = index" [class.active]="i==pointers"></li>
</ul>
```

This is HTML I'm using in the carousel. Add your own CSS according to this elements in `pointStyles`. check below guide for more details.

```html
<ngu-carousel
  aria-label="Featured items"
  [inputs]="carouselBanner"
  (onMove)="onmoveFn($event)"
  (carouselLoad)="loadItemsFn()"
>
</ngu-carousel>
```

- `inputs` is an `Input` and It accepts `NguCarouselConfig`.
- `onMove` is an `Output` which triggered on every slide before start and it will emit `$event` as `NguCarouselStore` object.
- `carouselLoad` is an `Output` which triggered when slide reaches the end on items based on inputs `load`.

## Large data sets

With `virtual: { enabled: true }` the carousel renders only the visible items plus a buffer on
each side, and swaps them as you move. With thousands of items this keeps the first render and
data updates fast, because the browser no longer creates and lays out every item.

```ts
config: NguCarouselConfig = {
  grid: { xs: 1, sm: 2, md: 4, lg: 5, all: 0 },
  slide: 5,
  virtual: { enabled: true }
};
```

Pass a `trackBy` function so refreshed data reuses the rendered items instead of recreating them.

Things to know when `virtual` is enabled:

- Items outside the window are not in the DOM. Don't rely on querying them, on CSS like
  `:nth-child`, or on them being in server-rendered HTML.
- A `.ngu-virtual-spacer` element is rendered before the items to keep their positions.
- Jumping far (for example via the points or when `loop` wraps around) moves past empty space;
  the destination items are rendered before the slide starts.
- Touch drags can reveal at most `buffer` items beyond the visible ones.

## Accessibility

`<ngu-carousel>` renders with `role="region"` and `aria-roledescription="carousel"`, and
`ngu-item` / `ngu-tile` render as slides (`role="group"`, `aria-roledescription="slide"`).
Give every carousel a meaningful accessible name with `aria-label` or `aria-labelledby`;
a region without a name is not exposed as a landmark to assistive technology.

```html
<h2 id="featured-heading">Featured products</h2>
<ngu-carousel aria-labelledby="featured-heading" [inputs]="config" [dataSource]="items">
  ...
</ngu-carousel>
```

Use a native `<button>` with a text or `aria-label` name for the previous and next controls.

# Getstarted guide

## Banner with Custom point style

```javascript
import { Component } from '@angular/core';
import { NguCarousel, NguCarouselStore } from '@ngu/carousel';

@Component({
  selector: 'app-carousel',
  template: `
    <ngu-carousel aria-label="Featured items" [inputs]="carouselBanner" (onMove)="onmoveFn($event)" [trackBy]="trackCarousel">
      <ngu-item NguCarouselItem class="bannerStyle">
        <h1>1</h1>
      </ngu-item>

      <ngu-item NguCarouselItem class="bannerStyle">
        <h1>2</h1>
      </ngu-item>

      <ngu-item NguCarouselItem class="bannerStyle">
        <h1>3</h1>
      </ngu-item>

      <button NguCarouselPrev class="leftRs">&lt;</button>
      <button NguCarouselNext class="rightRs">&gt;</button>
    </ngu-carousel>
  `,
  styles: [
    `
      .bannerStyle h1 {
        background-color: #ccc;
        min-height: 300px;
        text-align: center;
        line-height: 300px;
      }
      .leftRs {
        position: absolute;
        margin: auto;
        top: 0;
        bottom: 0;
        width: 50px;
        height: 50px;
        box-shadow: 1px 2px 10px -1px rgba(0, 0, 0, 0.3);
        border-radius: 999px;
        left: 0;
      }

      .rightRs {
        position: absolute;
        margin: auto;
        top: 0;
        bottom: 0;
        width: 50px;
        height: 50px;
        box-shadow: 1px 2px 10px -1px rgba(0, 0, 0, 0.3);
        border-radius: 999px;
        right: 0;
      }
    `
  ]
})
export class Sample implements OnInit {
  ngOnInit() {
    this.carouselBanner = {
      grid: { xs: 1, sm: 1, md: 1, lg: 1, xl: 1, all: 0 },
      slide: 1,
      speed: 400,
      interval: {
        timing: 3000,
        initialDelay: 1000
      },
      point: {
        visible: true
      },
      load: 2,
      loop: true,
      touch: true
    };
  }

  /* It will be triggered on every slide*/
  onmoveFn(data: NguCarouselStore) {
    console.log(data);
  }

  trackCarousel(_, item) {
    return item;
  }
}
```

## Banner with Vertical carousel

```javascript
import { Component } from '@angular/core';
import { NguCarousel, NguCarouselConfig } from '@ngu/carousel';

@Component({
  selector: 'app-carousel',
  template: `
    <ngu-carousel aria-label="Featured items"
      [inputs]="carouselBanner"
      (onMove)="onmoveFn($event)">

          <ngu-item NguCarouselItem class="bannerStyle">
              <h1>1</h1>
          </ngu-item>

          <ngu-item NguCarouselItem class="bannerStyle">
              <h1>2</h1>
          </ngu-item>

          <ngu-item NguCarouselItem class="bannerStyle">
              <h1>3</h1>
          </ngu-item>

          <button NguCarouselPrev class='leftRs'>&lt;</button>
          <button NguCarouselNext class='rightRs'>&gt;</button>
    </ngu-carousel>
  `,
  styles: [
    `
    .bannerStyle h1 {
        background-color: #ccc;
        min-height: 300px;
        text-align: center;
        line-height: 300px;
    }
    .leftRs {
        position: absolute;
        margin: auto;
        top: 0;
        bottom: 0;
        width: 50px;
        height: 50px;
        box-shadow: 1px 2px 10px -1px rgba(0, 0, 0, .3);
        border-radius: 999px;
        left: 0;
    }

    .rightRs {
        position: absolute;
        margin: auto;
        top: 0;
        bottom: 0;
        width: 50px;
        height: 50px;
        box-shadow: 1px 2px 10px -1px rgba(0, 0, 0, .3);
        border-radius: 999px;
        right: 0;
    }

    .ngucarouselPoint {
      list-style-type: none;
      text-align: center;
      padding: 12px;
      margin: 0;
      white-space: nowrap;
      overflow: auto;
      position: absolute;
      width: 100%;
      bottom: 20px;
      left: 0;
      box-sizing: border-box;
    }
    .ngucarouselPoint li {
      display: inline-block;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.55);
      padding: 5px;
      margin: 0 3px;
      transition: .4s ease all;
    }
    .ngucarouselPoint li.active {
        background: white;
        width: 10px;
    }
  `
  ]
})
export class Sample implements OnInit {
  ngOnInit() {
    this.carouselBanner = {
      grid: { xs: 1, sm: 1, md: 1, lg: 1, xl:1, all: 0 },
      slide: 1,
      speed: 400,
      interval: 4000,
      point: {
        visible: true
      },
      load: 2,
      loop: true,
      touch: true, // touch is not currently in active for vertical carousel, will enable it in future build
      vertical {
        enabled: true,
        height: 400
      }
    };
  }

  /* It will be triggered on every slide*/
  onmoveFn(data: NguCarousel) {
    console.log(data);
  }
}
```

## Tile with Carousel Control

```javascript
import { Component } from '@angular/core';
import { NguCarousel, NguCarouselConfig } from '@ngu/carousel';

@Component({
  selector: 'app-carousel',
  template: `
    <ngu-carousel aria-label="Featured items" #carousel
      [inputs]="carouselTile"
      (carouselLoad)="carouselTileLoad($event)">

            <ngu-tile NguCarouselItem *ngFor="let Tile of carouselTileItems">
                <h1>{{Tile + 1}}</h1>
            </ngu-tile>

          <button NguCarouselPrev class='leftRs'>&lt;</button>
          <button NguCarouselNext class='rightRs'>&gt;</button>
    </ngu-carousel>
    <button (click)="resetFn()">Reset</button>
  `,
  styles: [`

    h1{
      min-height: 200px;
      background-color: #ccc;
      text-align: center;
      line-height: 200px;
    }
    .leftRs {
        position: absolute;
        margin: auto;
        top: 0;
        bottom: 0;
        width: 50px;
        height: 50px;
        box-shadow: 1px 2px 10px -1px rgba(0, 0, 0, .3);
        border-radius: 999px;
        left: 0;
    }

    .rightRs {
        position: absolute;
        margin: auto;
        top: 0;
        bottom: 0;
        width: 50px;
        height: 50px;
        box-shadow: 1px 2px 10px -1px rgba(0, 0, 0, .3);
        border-radius: 999px;
        right: 0;
    }
  `]
})
export class Sample implements OnInit {
  private carouselToken: string;

  public carouselTileItems: Array<any>;
  public carouselTile: NguCarouselConfig;
  @ViewChild('carousel') carousel: NguCarousel;

  constructor() {  }

  ngOnInit(){
    this.carouselTileItems = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

    this.carouselTile = {
      grid: {xs: 2, sm: 3, md: 3, lg: 5, xl:5, all: 0},
      slide: 2,
      speed: 400,
      animation: 'lazy',
      point: {
        visible: true
      },
      load: 2,
      touch: true,
      easing: 'ease'
    }
  }

  initDataFn(key: NguCarouselStore) {
    this.carouselToken = key.token;
  }

  resetFn() {
    this.carousel.reset(this.carouselToken);
  }

  moveToSlide() {
    this.carousel.moveToSlide(this.carouselToken, 2, false);
  }

  public carouselTileLoad(evt: any) {

    const len = this.carouselTileItems.length
    if (len <= 30) {
      for (let i = len; i < len + 10; i++) {
        this.carouselTileItems.push(i);
      }
    }

  }

     // carouselLoad will trigger this function when your load value reaches
     // it helps to load the data by parts to increase the performance of the app
     // must use feature to all carousel

}
```

## Tile with custom point style

```javascript
import { Component } from '@angular/core';
import { NguCarousel } from '@ngu/carousel';

@Component({
  selector: 'app-carousel',
  template: `
    <ngu-carousel aria-label="Featured items"
      [inputs]="carouselTile"
      (carouselLoad)="carouselTileLoad($event)">

            <ngu-tile NguCarouselItem *ngFor="let Tile of carouselTileItems">
                <h1>{{Tile + 1}}</h1>
            </ngu-tile>

          <button NguCarouselPrev class='leftRs'>&lt;</button>
          <button NguCarouselNext class='rightRs'>&gt;</button>
    </ngu-carousel>
  `,
  styles: [`

    h1{
      min-height: 200px;
      background-color: #ccc;
      text-align: center;
      line-height: 200px;
    }
    .leftRs {
        position: absolute;
        margin: auto;
        top: 0;
        bottom: 0;
        width: 50px;
        height: 50px;
        box-shadow: 1px 2px 10px -1px rgba(0, 0, 0, .3);
        border-radius: 999px;
        left: 0;
    }

    .rightRs {
        position: absolute;
        margin: auto;
        top: 0;
        bottom: 0;
        width: 50px;
        height: 50px;
        box-shadow: 1px 2px 10px -1px rgba(0, 0, 0, .3);
        border-radius: 999px;
        right: 0;
    }
  `]
})
export class Sample implements OnInit {

  public carouselTileItems: Array<any>;
  public carouselTile: NguCarousel;

  ngOnInit(){
    this.carouselTileItems = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

    this.carouselTile = {
      grid: {xs: 2, sm: 3, md: 3, lg: 5, xl:5, all: 0},
      slide: 2,
      speed: 400,
      animation: 'lazy',
      point: {
        visible: true,
        pointStyles: `
          .ngucarouselPoint {
            list-style-type: none;
            text-align: center;
            padding: 12px;
            margin: 0;
            white-space: nowrap;
            overflow: auto;
            box-sizing: border-box;
          }
          .ngucarouselPoint li {
            display: inline-block;
            border-radius: 50%;
            border: 2px solid rgba(0, 0, 0, 0.55);
            padding: 4px;
            margin: 0 3px;
            transition-timing-function: cubic-bezier(.17, .67, .83, .67);
            transition: .4s;
          }
          .ngucarouselPoint li.active {
              background: #6b6b6b;
              transform: scale(1.2);
          }
        `
      },
      load: 2,
      touch: true,
      easing: 'ease'
    }
  }

  public carouselTileLoad(evt: any) {

    const len = this.carouselTileItems.length
    if (len <= 30) {
      for (let i = len; i < len + 10; i++) {
        this.carouselTileItems.push(i);
      }
    }

  }

     // carouselLoad will trigger this function when your load value reaches
     // it helps to load the data by parts to increase the performance of the app
     // must use feature to all carousel

}
```

## License

[MIT](LICENSE) license.

## Contributors

Thanks goes to these wonderful people ([emoji key](https://allcontributors.org/docs/en/emoji-key)):

<!-- ALL-CONTRIBUTORS-LIST:START - Do not remove or modify this section -->
<!-- prettier-ignore-start -->
<!-- markdownlint-disable -->
<table>
  <tbody>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/codeveins"><img src="https://avatars0.githubusercontent.com/u/47743769?v=4?s=100" width="100px;" alt="Code Veins"/><br /><sub><b>Code Veins</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=codeveins" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/mczachurski"><img src="https://avatars0.githubusercontent.com/u/6191974?v=4?s=100" width="100px;" alt="Marcin Czachurski"/><br /><sub><b>Marcin Czachurski</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=mczachurski" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://www.linkedin.com/in/alexander-buiko-16715282/"><img src="https://avatars2.githubusercontent.com/u/4117678?v=4?s=100" width="100px;" alt="Alexander Buiko"/><br /><sub><b>Alexander Buiko</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=reed665" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://fkse.io"><img src="https://avatars2.githubusercontent.com/u/1880828?v=4?s=100" width="100px;" alt="Frido Koch"/><br /><sub><b>Frido Koch</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=fridolin-koch" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/gimox"><img src="https://avatars3.githubusercontent.com/u/2871248?v=4?s=100" width="100px;" alt="Giorgio Modoni"/><br /><sub><b>Giorgio Modoni</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=gimox" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/faran312"><img src="https://avatars1.githubusercontent.com/u/27755518?v=4?s=100" width="100px;" alt="faran312"/><br /><sub><b>faran312</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=faran312" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://www.stockopedia.com/"><img src="https://avatars1.githubusercontent.com/u/412672?v=4?s=100" width="100px;" alt="Euan Goddard"/><br /><sub><b>Euan Goddard</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=euangoddard" title="Code">💻</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://www.santoshyadav.dev"><img src="https://avatars3.githubusercontent.com/u/11923975?v=4?s=100" width="100px;" alt="Santosh Yadav"/><br /><sub><b>Santosh Yadav</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=santoshyadavdev" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="http://tiagomagalha.es"><img src="https://avatars1.githubusercontent.com/u/5302040?v=4?s=100" width="100px;" alt="Tiago Magalhães"/><br /><sub><b>Tiago Magalhães</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=tiagomsmagalhaes" title="Documentation">📖</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://samvloeberghs.be"><img src="https://avatars3.githubusercontent.com/u/231618?v=4?s=100" width="100px;" alt="Sam Vloeberghs"/><br /><sub><b>Sam Vloeberghs</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=samvloeberghs" title="Documentation">📖</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/rat-matheson"><img src="https://avatars0.githubusercontent.com/u/61026434?v=4?s=100" width="100px;" alt="rat-matheson"/><br /><sub><b>rat-matheson</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=rat-matheson" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/Yberion"><img src="https://avatars.githubusercontent.com/u/4186385?v=4?s=100" width="100px;" alt="Brandon Largeau"/><br /><sub><b>Brandon Largeau</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=Yberion" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="http://ng-guru.io"><img src="https://avatars.githubusercontent.com/u/7337691?v=4?s=100" width="100px;" alt="Artur Androsovych"/><br /><sub><b>Artur Androsovych</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=arturovt" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/chivesrs"><img src="https://avatars.githubusercontent.com/u/7110657?v=4?s=100" width="100px;" alt="chivesrs"/><br /><sub><b>chivesrs</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=chivesrs" title="Code">💻</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/luca-peruzzo"><img src="https://avatars.githubusercontent.com/u/69015314?v=4?s=100" width="100px;" alt="Luca Peruzzo"/><br /><sub><b>Luca Peruzzo</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=luca-peruzzo" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://houseofangular.io/"><img src="https://avatars.githubusercontent.com/u/67691339?v=4?s=100" width="100px;" alt="Mateusz Stefańczyk"/><br /><sub><b>Mateusz Stefańczyk</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=va-stefanek" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="http://riegler.fr"><img src="https://avatars.githubusercontent.com/u/1300985?v=4?s=100" width="100px;" alt="Matthieu Riegler"/><br /><sub><b>Matthieu Riegler</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/pulls?q=is%3Apr+reviewed-by%3AJeanMeche" title="Reviewed Pull Requests">👀</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/sasidharansd"><img src="https://avatars.githubusercontent.com/u/47988127?v=4?s=100" width="100px;" alt="Sasidharan SD"/><br /><sub><b>Sasidharan SD</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=sasidharansd" title="Documentation">📖</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/jonplata"><img src="https://avatars.githubusercontent.com/u/14810139?v=4?s=100" width="100px;" alt="Jonatan Plata"/><br /><sub><b>Jonatan Plata</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=jonplata" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/felipeyukio182"><img src="https://avatars.githubusercontent.com/u/86835095?v=4?s=100" width="100px;" alt="Felipe Yukio Fupunaga"/><br /><sub><b>Felipe Yukio Fupunaga</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=felipeyukio182" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/Avcharov"><img src="https://avatars.githubusercontent.com/u/72924156?v=4?s=100" width="100px;" alt="Hryhorii (Greg) Avcharov"/><br /><sub><b>Hryhorii (Greg) Avcharov</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=Avcharov" title="Code">💻</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://sheikalthaf.com"><img src="https://avatars.githubusercontent.com/u/22526247?v=4?s=100" width="100px;" alt="Sheik Althaf"/><br /><sub><b>Sheik Althaf</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=sheikalthaf" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/amine-bambrik-p8"><img src="https://avatars.githubusercontent.com/u/56191425?v=4?s=100" width="100px;" alt="Amine BAMBRIK"/><br /><sub><b>Amine BAMBRIK</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=amine-bambrik-p8" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://pete.run"><img src="https://avatars.githubusercontent.com/u/306088?v=4?s=100" width="100px;" alt="Pete"/><br /><sub><b>Pete</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=plamoni" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/thomasnisole"><img src="https://avatars.githubusercontent.com/u/7067641?v=4?s=100" width="100px;" alt="Thomas Nisole"/><br /><sub><b>Thomas Nisole</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=thomasnisole" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="http://patelvimal.github.io"><img src="https://avatars.githubusercontent.com/u/6451223?v=4?s=100" width="100px;" alt="vimal patel"/><br /><sub><b>vimal patel</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=patelvimal" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/ralam"><img src="https://avatars.githubusercontent.com/u/12009022?v=4?s=100" width="100px;" alt="Rehan Alam"/><br /><sub><b>Rehan Alam</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=ralam" title="Code">💻</a></td>
      <td align="center" valign="top" width="14.28%"><a href="https://www.linkedin.com/in/peisla"><img src="https://avatars.githubusercontent.com/u/8221999?v=4?s=100" width="100px;" alt="Adrien Peisl"/><br /><sub><b>Adrien Peisl</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=p1n5u" title="Code">💻</a></td>
    </tr>
    <tr>
      <td align="center" valign="top" width="14.28%"><a href="https://github.com/Artaud"><img src="https://avatars.githubusercontent.com/u/3899990?v=4?s=100" width="100px;" alt="Jiří Richter"/><br /><sub><b>Jiří Richter</b></sub></a><br /><a href="https://github.com/uiuniversal/ngu-carousel/commits?author=Artaud" title="Documentation">📖</a></td>
    </tr>
  </tbody>
</table>

<!-- markdownlint-restore -->
<!-- prettier-ignore-end -->

<!-- ALL-CONTRIBUTORS-LIST:END -->

This project follows the [all-contributors](https://github.com/all-contributors/all-contributors) specification. Contributions of any kind welcome!
