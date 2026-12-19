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
      expect(css).toContain('translate3d(-100%, 0, 0)');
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
