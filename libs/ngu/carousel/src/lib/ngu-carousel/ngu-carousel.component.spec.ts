import { Component, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  NguCarouselDefDirective,
  NguCarouselNextDirective,
  NguCarouselPrevDirective
} from '../ngu-carousel.directive';
import { NguItemComponent } from '../ngu-item/ngu-item.component';
import { NguCarouselConfig } from './ngu-carousel';
import { NguCarousel } from './ngu-carousel.component';

@Component({
  imports: [
    NguCarousel,
    NguCarouselDefDirective,
    NguCarouselNextDirective,
    NguCarouselPrevDirective,
    NguItemComponent
  ],
  styles: ':host { display: block; width: 1000px; }',
  template: `
    <ngu-carousel [inputs]="config()" [dataSource]="items()">
      <button NguCarouselPrev class="prev">&lt;</button>
      <ngu-item *nguCarouselDef="let item">{{ item }}</ngu-item>
      <button NguCarouselNext class="next">&gt;</button>
    </ngu-carousel>
  `
})
class TestHostComponent {
  readonly carousel = viewChild.required(NguCarousel);
  readonly items = signal(Array.from({ length: 10 }, (_, i) => `item-${i}`));
  // Same item count at every breakpoint so the result doesn't depend on the test window size.
  readonly config = signal<NguCarouselConfig>({
    grid: { xs: 5, sm: 5, md: 5, lg: 5, all: 0 },
    speed: 0,
    point: { visible: true }
  });
}

describe('NguCarousel', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let host: HTMLElement;

  const carouselEl = () => host.querySelector('ngu-carousel') as HTMLElement;
  const firstItemWidth = () => carouselEl().querySelector('.item')!.getBoundingClientRect().width;
  const carouselWidth = () =>
    (carouselEl().querySelector('.ngucarousel') as HTMLElement).offsetWidth;
  const styleTags = () => Array.from(carouselEl().querySelectorAll(':scope > style'));
  const translateX = () =>
    new DOMMatrix(getComputedStyle(carouselEl().querySelector('.ngucarousel-items')!).transform)
      .m41;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    fixture.autoDetectChanges();
    host = fixture.nativeElement;
    document.body.appendChild(host);
    await fixture.whenStable();
  });

  afterEach(() => host.remove());

  it('renders items using the initial grid config', () => {
    expect(carouselEl().querySelectorAll('.item').length).toBe(10);
    expect(firstItemWidth()).toBeCloseTo(carouselWidth() / 5, 0);
    expect(fixture.componentInstance.carousel().pointNumbers().length).toBe(2);
  });

  it('updates pagination when items are appended', async () => {
    fixture.componentInstance.items.update(v => [...v, ...v.map(i => `${i}-more`)]);
    await fixture.whenStable();
    expect(carouselEl().querySelectorAll('.item').length).toBe(20);
    expect(fixture.componentInstance.carousel().pointNumbers().length).toBe(4);
  });

  // https://github.com/uiuniversal/ngu-carousel/issues/521
  describe('when the inputs config changes', () => {
    beforeEach(async () => {
      fixture.componentInstance.config.set({
        grid: { xs: 1, sm: 1, md: 1, lg: 1, all: 0 },
        slide: 1,
        speed: 0,
        point: { visible: true }
      });
      await fixture.whenStable();
    });

    it('resizes items to the new grid', () => {
      expect(firstItemWidth()).toBeCloseTo(carouselWidth(), 0);
    });

    it('updates pagination for the new grid', () => {
      expect(fixture.componentInstance.carousel().pointNumbers().length).toBe(10);
    });

    it('updates the sizing styles in place instead of adding new style elements', () => {
      expect(styleTags().length).toBe(2);
    });

    it('moves by one item with valid transform styles', async () => {
      (host.querySelector('.next') as HTMLElement).click();
      await fixture.whenStable();

      const css = styleTags()
        .map(s => s.textContent)
        .join('\n');
      expect(css).not.toMatch(/NaN|undefined/);
      // `speed: 0` still animates (it falls back to 400ms); cancel it to read the end position.
      (carouselEl().querySelector('.ngucarousel-items') as HTMLElement).style.transition = 'none';
      // One item is the full carousel width with this grid.
      expect(translateX()).toBeCloseTo(-carouselWidth(), 0);
      expect(fixture.componentInstance.carousel().activePoint()).toBe(1);
    });
  });
});

interface Row {
  id: number;
  label: string;
}

@Component({
  imports: [NguCarousel, NguCarouselDefDirective, NguItemComponent],
  styles: ':host { display: block; width: 1000px; }',
  template: `
    <ngu-carousel [inputs]="config" [dataSource]="items()" [trackBy]="trackById">
      <ngu-item *nguCarouselDef="let item">{{ item.label }}</ngu-item>
    </ngu-carousel>
  `
})
class TrackByHostComponent {
  readonly items = signal<Row[]>(Array.from({ length: 10 }, (_, id) => ({ id, label: `a-${id}` })));
  readonly trackById = (_: number, row: Row) => row.id;
  readonly config: NguCarouselConfig = {
    grid: { xs: 5, sm: 5, md: 5, lg: 5, all: 0 },
    speed: 0
  };
}

describe('NguCarousel trackBy', () => {
  it('reuses item views for new objects with the same id and renders the new data', async () => {
    await TestBed.configureTestingModule({ imports: [TrackByHostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(TrackByHostComponent);
    fixture.autoDetectChanges();
    const host: HTMLElement = fixture.nativeElement;
    document.body.appendChild(host);
    await fixture.whenStable();

    const before = Array.from(host.querySelectorAll('.item'));
    fixture.componentInstance.items.update(rows => rows.map(r => ({ ...r, label: `b-${r.id}` })));
    await fixture.whenStable();
    const after = Array.from(host.querySelectorAll('.item'));

    expect(after.length).toBe(10);
    after.forEach((el, i) => expect(el).toBe(before[i]));
    expect(after.map(el => el.textContent!.trim())).toEqual(
      Array.from({ length: 10 }, (_, i) => `b-${i}`)
    );
    host.remove();
  });
});

@Component({
  imports: [NguCarousel, NguCarouselDefDirective, NguCarouselNextDirective, NguItemComponent],
  styles: ':host { display: block; width: 1000px; }',
  template: `
    <ngu-carousel [inputs]="config()" [dataSource]="items()">
      <ngu-item *nguCarouselDef="let item; let i = index; let c = count" [attr.data-count]="c"
        >{{ item }}:{{ i }}</ngu-item
      >
      <button NguCarouselNext class="next">&gt;</button>
    </ngu-carousel>
  `
})
class VirtualHostComponent {
  readonly carousel = viewChild.required(NguCarousel);
  readonly items = signal(Array.from({ length: 1000 }, (_, i) => `item-${i}`));
  readonly config = signal<NguCarouselConfig>({
    grid: { xs: 5, sm: 5, md: 5, lg: 5, all: 0 },
    slide: 5,
    speed: 0,
    point: { visible: true },
    virtual: { enabled: true }
  });
}

describe('NguCarousel virtual', () => {
  let fixture: ComponentFixture<VirtualHostComponent>;
  let host: HTMLElement;

  const items = () => Array.from(host.querySelectorAll('.item')) as HTMLElement[];
  const texts = () => items().map(el => el.textContent!.trim());
  const visibleTexts = () => {
    // Cancel the slide transition so positions are final.
    (host.querySelector('.ngucarousel-items') as HTMLElement).style.transition = 'none';
    const box = host.querySelector('.ngucarousel')!.getBoundingClientRect();
    return items()
      .filter(el => {
        const r = el.getBoundingClientRect();
        return r.left >= box.left - 1 && r.right <= box.right + 1;
      })
      .map(el => el.textContent!.trim());
  };
  const next = async () => {
    (host.querySelector('.next') as HTMLElement).click();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [VirtualHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(VirtualHostComponent);
    fixture.autoDetectChanges();
    host = fixture.nativeElement;
    document.body.appendChild(host);
    await fixture.whenStable();
  });

  afterEach(() => host.remove());

  it('renders only the visible items plus a buffer', () => {
    // 5 visible + 5 buffer after them, none before the first slide.
    expect(texts()).toEqual(Array.from({ length: 10 }, (_, i) => `item-${i}:${i}`));
    expect(visibleTexts()).toEqual(['item-0:0', 'item-1:1', 'item-2:2', 'item-3:3', 'item-4:4']);
    // Pagination still covers the whole data set.
    expect(fixture.componentInstance.carousel().pointNumbers().length).toBe(200);
  });

  it('moves the window and keeps the right items in view', async () => {
    await next();
    await next();
    expect(texts()[0]).toBe('item-5:5');
    expect(texts().length).toBe(15);
    expect(visibleTexts()).toEqual([
      'item-10:10',
      'item-11:11',
      'item-12:12',
      'item-13:13',
      'item-14:14'
    ]);
  });

  it('jumps to a far page', async () => {
    fixture.componentInstance.carousel().moveTo(150);
    await fixture.whenStable();
    expect(visibleTexts()).toEqual([
      'item-750:750',
      'item-751:751',
      'item-752:752',
      'item-753:753',
      'item-754:754'
    ]);
    expect(texts().length).toBe(15);
  });

  it('renders every item again when virtual is turned off', async () => {
    await next();
    fixture.componentInstance.config.update(c => ({ ...c, virtual: { enabled: false } }));
    await fixture.whenStable();
    expect(items().length).toBe(1000);
    expect(host.querySelector('.ngu-virtual-spacer')).toBeNull();
    expect(visibleTexts()).toEqual(['item-5:5', 'item-6:6', 'item-7:7', 'item-8:8', 'item-9:9']);
  });

  it('keeps Next available when a move shifts the window (no loop)', async () => {
    fixture.componentInstance.items.set(Array.from({ length: 100 }, (_, i) => `item-${i}`));
    await fixture.whenStable();
    for (let i = 0; i < 5; i++) await next();
    const carousel = fixture.componentInstance.carousel();
    expect(carousel.currentSlide).toBe(25);
    expect(carousel.isLast()).toBe(false);
    await next();
    expect(carousel.currentSlide).toBe(30);
  });

  it('refreshes item index when the window shifts over identical values', async () => {
    fixture.componentInstance.items.set(Array.from({ length: 1000 }, () => 'same'));
    await fixture.whenStable();
    await next();
    await next();
    expect(visibleTexts()).toEqual(['same:10', 'same:11', 'same:12', 'same:13', 'same:14']);
  });

  it('updates pagination and item count when items are appended outside the window', async () => {
    fixture.componentInstance.config.update(c => ({ ...c, virtual: { enabled: true, buffer: 0 } }));
    await fixture.whenStable();
    fixture.componentInstance.items.update(v => [
      ...v,
      'extra-1',
      'extra-2',
      'extra-3',
      'extra-4',
      'extra-5'
    ]);
    await fixture.whenStable();
    expect(fixture.componentInstance.carousel().pointNumbers().length).toBe(201);
    expect(items().map(el => el.getAttribute('data-count'))).toEqual(Array(5).fill('1005'));
  });

  it('uses whole item indexes with a fractional buffer', async () => {
    fixture.componentInstance.config.update(c => ({
      ...c,
      virtual: { enabled: true, buffer: 1.5 }
    }));
    await fixture.whenStable();
    await next();
    await next();
    // The buffer is floored to 1, so the window starts one item before slide 10.
    expect(texts()[0]).toBe('item-9:9');
    expect(visibleTexts()).toEqual([
      'item-10:10',
      'item-11:11',
      'item-12:12',
      'item-13:13',
      'item-14:14'
    ]);
  });
});
