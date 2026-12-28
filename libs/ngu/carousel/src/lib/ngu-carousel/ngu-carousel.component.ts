import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EmbeddedViewRef,
  IterableChangeRecord,
  IterableChanges,
  IterableDiffer,
  IterableDiffers,
  NgIterable,
  NgZone,
  OnDestroy,
  Renderer2,
  TemplateRef,
  RendererStyleFlags2,
  TrackByFunction,
  computed,
  contentChild,
  contentChildren,
  effect,
  inject,
  input,
  output,
  viewChild,
  signal,
  untracked,
  ChangeDetectorRef,
  afterNextRender,
  Injector
} from '@angular/core';
import { EMPTY, Subject, fromEvent, interval, merge, timer } from 'rxjs';
import { debounceTime, filter, map, startWith, switchMap, takeUntil } from 'rxjs/operators';

import { IS_BROWSER } from '../symbols';
import {
  NguCarouselDefDirective,
  NguCarouselNextDirective,
  NguCarouselOutlet,
  NguCarouselPrevDirective
} from '../ngu-carousel.directive';
import {
  Breakpoints,
  NguCarouselConfig,
  NguCarouselOutletContext,
  NguCarouselStore,
  Transfrom
} from './ngu-carousel';
import { NguCarouselHammerManager } from './ngu-carousel-hammer-manager';
import { NguWindowScrollListener } from './ngu-window-scroll-listener';

type DirectionSymbol = '' | '-';

/** The view rendered for a row, and the template it was created from. */
interface RenderedRow {
  view: EmbeddedViewRef<NguCarouselOutletContext<any>>;
  template: TemplateRef<any>;
}

type NguCarouselDataSource<T, U> = (U & NgIterable<T>) | null | undefined;

// This will be provided through Terser global definitions by Angular CLI.
// This is how Angular does tree-shaking internally.
declare const ngDevMode: boolean;

const NG_DEV_MODE = typeof ngDevMode === 'undefined' || ngDevMode;

/** Current slide index, set on the items container and read by the transform rules. */
const SLIDE_VAR = '--ngu-slide';
/** Number of items skipped before the rendered window, read by the virtual spacer. */
const OFFSET_VAR = '--ngu-offset';
let customPropertiesRegistered = false;

/**
 * Registers the custom properties as non-inherited, so updating them doesn't restyle every item
 * in the container. Done from JS when the first carousel is created, before any items exist:
 * an `@property` rule added to a stylesheet later restyles the whole document.
 */
function registerCustomProperties() {
  if (customPropertiesRegistered || typeof CSS === 'undefined' || !CSS.registerProperty) return;
  customPropertiesRegistered = true;
  for (const name of [SLIDE_VAR, OFFSET_VAR]) {
    try {
      CSS.registerProperty({ name, syntax: '<number>', inherits: false, initialValue: '0' });
    } catch {
      // Already registered (e.g. by another copy of the library).
    }
  }
}

@Component({
  selector: 'ngu-carousel',
  templateUrl: 'ngu-carousel.component.html',
  styleUrls: ['ngu-carousel.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [NguCarouselHammerManager],
  imports: [NguCarouselOutlet],
  host: {
    role: 'region',
    'aria-roledescription': 'carousel'
  }
})
export class NguCarousel<T, U extends NgIterable<T> = NgIterable<T>>
  extends NguCarouselStore
  implements OnDestroy
{
  private _host = inject<ElementRef<HTMLElement>>(ElementRef);
  private _renderer = inject(Renderer2);
  private _differs = inject(IterableDiffers);
  private _isBrowser = inject(IS_BROWSER);
  private _ngZone = inject(NgZone);
  private _nguWindowScrollListener = inject(NguWindowScrollListener);
  private _nguCarouselHammerManager = inject(NguCarouselHammerManager);
  private _cdr = inject(ChangeDetectorRef);
  private _injector = inject(Injector);
  private _storeCarouselDataScheduled = false;
  /** Latest data as an array; avoids re-materialising the data source on every move. */
  private _data: T[] = [];
  /** Index in `_data` of the first rendered item (non-zero only with `virtual`). */
  private _windowStart = 0;
  /** `_windowStart` and data length the item contexts were last computed for. */
  private _contextStart = 0;
  private _contextCount = 0;
  /**
   * Views are only created for rows a `nguCarouselDef` matches. While every row has one, row and
   * view indexes are the same and the view container is the only bookkeeping (`_rows` is null).
   * Once a row has no view, `_rows` holds one entry per row in window order: its view, or `null`.
   */
  private _rows: (RenderedRow | null)[] | null = null;
  /** Number of `null` entries in `_rows`. */
  private _rowsWithoutView = 0;
  /** Template each view was created from, to tell when a reused row needs another one. */
  private _viewTemplates = new WeakMap<EmbeddedViewRef<any>, TemplateRef<any>>();
  /** Whether the transform rules need (re)writing for the current config. */
  private _transformCssStale = true;
  /** `_windowStart` for the template, so a newly rendered spacer starts at the right offset. */
  protected readonly _windowOffset = signal(0);
  /** Public property that may be accessed outside of the component. */
  readonly activePoint = signal(0);
  readonly pointNumbers = signal<number[]>([]);

  readonly inputs = input.required<NguCarouselConfig>();
  readonly carouselLoad = output<number>();
  // Public API: renaming would break consumers that bind to (onMove).
  // eslint-disable-next-line @angular-eslint/no-output-on-prefix
  readonly onMove = output<this>();

  private _defDirectives = contentChildren(NguCarouselDefDirective);

  private _nodeOutlet = viewChild.required(NguCarouselOutlet);

  readonly nextButton = contentChild(NguCarouselNextDirective, { read: ElementRef });
  readonly prevButton = contentChild(NguCarouselPrevDirective, { read: ElementRef });

  readonly carouselMain1 = viewChild.required('ngucarousel', { read: ElementRef });
  readonly _nguItemsContainer = viewChild.required('nguItemsContainer', { read: ElementRef });
  readonly _touchContainer = viewChild.required('touchContainer', { read: ElementRef });
  private readonly _virtualSpacer = viewChild('virtualSpacer', { read: ElementRef });
  /** Whether only a window of the items is rendered; see `NguCarouselConfig.virtual`. */
  protected readonly _virtual = computed(() => !!this.inputs()?.virtual?.enabled);

  private _arrayChanges: IterableChanges<T> | null = null;

  readonly dataSource = input.required({
    transform: (v: NguCarouselDataSource<T, U>) => v || ([] as never)
  });

  private _intervalController$ = new Subject<number>();

  private _hammer: HammerManager | null = null;

  private _withAnimation = true;

  private _directionSymbol: DirectionSymbol;

  private _carouselCssNode: HTMLStyleElement;

  /** `<style>` element holding the item sizing rules; rewritten when the config changes. */
  private _carouselSizeNode: HTMLStyleElement | null = null;

  private _initialized = false;

  private _dataDiffer: IterableDiffer<T>;

  private _styleid: string;

  private _pointIndex: number;

  private _destroy$ = new Subject<void>();

  /**
   * Tracking function that will be used to check the differences in data changes. Used similarly
   * to `ngFor` `trackBy` function. Optimize Items operations by identifying a Items based on its data
   * relative to the function to know if a Items should be added/removed/moved.
   * Accepts a function that takes two parameters, `index` and `item`.
   */
  readonly trackBy = input<TrackByFunction<T>>();
  readonly _trackByFn = computed(() => {
    const fn = this.trackBy();
    if (NG_DEV_MODE && fn != null && typeof fn !== 'function' && console?.warn) {
      console.warn(`trackBy must be a function, but received ${JSON.stringify(fn)}.`);
    }
    return fn || ((index: number, item: T) => item);
  });

  constructor() {
    super();
    if (this._isBrowser) registerCustomProperties();
    // Inputs are not bound yet in the constructor, so resolve `trackBy` lazily on every diff.
    // Reading it here directly would always fall back to identity tracking.
    this._dataDiffer = this._differs
      .find([])
      .create((index: number, item: T) => this._trackByFn()(index + this._windowStart, item))!;

    afterNextRender({
      earlyRead: () => true,
      write: () => {
        this._inputValidation();

        this._carouselCssNode = this._createStyleElem();

        if (this._isBrowser) {
          this._carouselInterval();
          if (!this.vertical.enabled && this.inputs()?.touch) {
            this._setupHammer();
          }
          this._setupWindowResizeListener();
          this._onWindowScrolling();
        }
        this._initialized = true;
      }
    });

    // Re-apply the layout when a new config object is passed to `inputs`.
    effect(() => {
      this.inputs();
      untracked(() => {
        if (this._initialized) {
          this._onConfigChange();
        }
      });
    });

    effect(() => {
      const _ = this._defDirectives();
      const data = this.dataSource();
      untracked(() => this._checkChanges(data));
    });

    effect(cleanup => {
      const prevButton = this.prevButton();
      untracked(() => {
        if (prevButton) {
          const preSub = fromEvent(prevButton.nativeElement, 'click')
            .pipe(takeUntil(this._destroy$))
            .subscribe(() => this._carouselScrollOne(0));
          cleanup(() => preSub.unsubscribe());
        }
      });
    });

    effect(cleanup => {
      const nextButton = this.nextButton();
      untracked(() => {
        if (nextButton) {
          const nextSub = fromEvent(nextButton.nativeElement, 'click')
            .pipe(takeUntil(this._destroy$))
            .subscribe(() => this._carouselScrollOne(1));
          cleanup(() => nextSub.unsubscribe());
        }
      });
    });
  }

  private _checkChanges(data: NguCarouselDataSource<T, U>) {
    this._data = Array.from(data as any);
    // Only on data changes: moves set isFirst/isLast for their destination themselves.
    this.isLast.set(this._pointIndex === this.currentSlide);
    this._renderWindow(this.currentSlide);
    // Pagination depends on the full data set, which can change without the rendered window
    // changing (e.g. with `virtual`, an append outside the window). The measurement is coalesced.
    this._scheduleStoreCarouselData();
  }

  /**
   * Range of item indexes to render for a given slide. Everything unless `virtual` is enabled, in
   * which case only the visible items plus `buffer` on each side are rendered.
   */
  private _windowFor(slide: number): [start: number, end: number] {
    const length = this._data.length;
    const virtual = this.inputs()?.virtual;
    if (!virtual?.enabled) return [0, length];

    const grid = this.inputs().grid;
    // Before the first measurement `items` isn't known yet; assume the largest grid value.
    const visible =
      this.items > 0 && isFinite(this.items)
        ? this.items
        : Math.max(1, ...[grid.xs, grid.sm, grid.md, grid.lg, grid.xl ?? 0].filter(v => v > 0));
    // `slideItems` is NaN until measured (always the case on the server).
    const slideItems = this.slideItems > 0 && isFinite(this.slideItems) ? this.slideItems : 0;
    const buffer = Math.max(0, Math.floor(virtual.buffer ?? Math.max(visible, slideItems)));
    // Whole item indexes: they are used for slicing, the spacer offset, item contexts and trackBy.
    const start = Math.min(Math.max(0, Math.floor(slide - buffer)), length);
    const end = Math.min(length, Math.max(start, Math.ceil(slide + visible + buffer)));
    return [start, end];
  }

  /**
   * Diffs the items in the window for `slide` against the rendered views and applies the changes.
   * Returns whether anything changed.
   */
  private _renderWindow(slide: number): boolean {
    const [start, end] = this._windowFor(slide);
    const windowData =
      start === 0 && end === this._data.length ? this._data : this._data.slice(start, end);
    this._windowStart = start;
    this._arrayChanges = this._dataDiffer.diff(windowData);
    this._windowOffset.set(start);
    // Also set it right away so the spacer and the items change in the same frame.
    this._setOffsetVar(start);
    if (!this._arrayChanges) {
      // Same items in the window, but their positions or the total count may have changed
      // (e.g. a shift over identical values, or an append outside the window).
      if (start === this._contextStart && this._data.length === this._contextCount) return false;
      this._updateItemIndexContext();
      return true;
    }
    this.renderNodeChanges(windowData, start);
    return true;
  }

  /** Re-renders the virtual window after the current slide or the visible item count changed. */
  private _updateVirtualWindow(slide = this.currentSlide) {
    // Runs outside of data changes (moves, resizes), so the new views need a change detection pass.
    if ((this.inputs()?.virtual?.enabled || this._windowStart !== 0) && this._renderWindow(slide)) {
      this._cdr.markForCheck();
    }
  }

  private _setOffsetVar(start: number) {
    const spacer = this._virtualSpacer()?.nativeElement;
    if (spacer) {
      this._renderer.setStyle(spacer, OFFSET_VAR, String(start), RendererStyleFlags2.DashCase);
    }
  }

  private renderNodeChanges(data: any[], offset = 0) {
    if (!this._arrayChanges) return;
    const viewContainer = this._nodeOutlet().viewContainer;
    this._arrayChanges.forEachOperation(
      (
        record: IterableChangeRecord<any>,
        adjustedPreviousIndex: number | null,
        currentIndex: number | null
      ) => {
        const rows = this._rows;
        if (record.previousIndex == null) {
          rows?.splice(currentIndex!, 0, null);
          this._renderRow(currentIndex!, data[currentIndex!], offset);
        } else if (currentIndex == null) {
          if (!rows) {
            viewContainer.remove(adjustedPreviousIndex!);
            return;
          }
          if (rows[adjustedPreviousIndex!])
            viewContainer.remove(this._viewIndex(adjustedPreviousIndex!));
          else this._rowsWithoutView--;
          rows.splice(adjustedPreviousIndex!, 1);
        } else if (!rows) {
          viewContainer.move(viewContainer.get(adjustedPreviousIndex!)!, currentIndex);
        } else {
          const [row] = rows.splice(adjustedPreviousIndex!, 1);
          rows.splice(currentIndex, 0, row);
          if (row) viewContainer.move(row.view, this._viewIndex(currentIndex));
        }
      }
    );
    // A row kept by `trackBy` but backed by a new item object may now match another template
    // (or one, where it matched none before); otherwise only its data needs refreshing.
    this._arrayChanges.forEachIdentityChange((record: IterableChangeRecord<any>) => {
      const index = record.currentIndex!;
      const view = this._rowView(index);
      const template = this._getNodeDef(record.item, index + offset)?.template;
      if (view && this._viewTemplates.get(view) === template) {
        view.context.$implicit = record.item;
        return;
      }
      if (!view) {
        // No view yet: un-count its placeholder, `_renderRow` counts it again if still unmatched.
        this._rowsWithoutView--;
        this._renderRow(index, record.item, offset);
      } else if (template) {
        // Another template: recreate the view in place.
        viewContainer.remove(this._viewIndex(index));
        if (this._rows) this._rows[index] = null;
        this._renderRow(index, record.item, offset);
      } else {
        // No template any more. Start tracking rows before removing the view, so the row map
        // still lines up with the views.
        const rows = this._trackRows();
        viewContainer.remove(this._viewIndex(index));
        rows[index] = null;
        this._rowsWithoutView++;
      }
    });
    this._updateItemIndexContext();
  }

  /** The view rendered for the row at `index` of the window, if any. */
  private _rowView(index: number): EmbeddedViewRef<NguCarouselOutletContext<any>> | undefined {
    if (this._rows) return this._rows[index]?.view;
    return this._nodeOutlet().viewContainer.get(index) as EmbeddedViewRef<any> | undefined;
  }

  /** Switches to per-row bookkeeping (needed once a row has no view) and returns it. */
  private _trackRows(): (RenderedRow | null)[] {
    if (!this._rows) {
      const viewContainer = this._nodeOutlet().viewContainer;
      this._rows = Array.from({ length: viewContainer.length }, (_, i) => {
        const view = viewContainer.get(i) as EmbeddedViewRef<any>;
        return { view, template: this._viewTemplates.get(view)! };
      });
    }
    return this._rows;
  }

  /**
   * Creates the view for the row at `index` if a template matches. With `_rows`, the row must hold
   * a `null` placeholder that is not yet counted in `_rowsWithoutView`.
   */
  private _renderRow(index: number, item: any, offset: number) {
    const node = this._getNodeDef(item, index + offset);
    if (!node?.template) {
      const rows = this._rows;
      if (!rows) {
        // First row without a view: start tracking rows, with a placeholder for this one.
        this._trackRows().splice(index, 0, null);
      }
      this._rowsWithoutView++;
      return;
    }
    const context = new NguCarouselOutletContext<any>(item);
    context.index = index + offset;
    const view = this._nodeOutlet().viewContainer.createEmbeddedView(
      node.template,
      context,
      this._viewIndex(index)
    );
    this._viewTemplates.set(view, node.template);
    if (this._rows) this._rows[index] = { view, template: node.template };
  }

  /** View container index for the row at `index`: the number of rendered rows before it. */
  private _viewIndex(index: number): number {
    if (!this._rows || this._rowsWithoutView === 0) return index;
    let viewIndex = 0;
    for (let i = 0; i < index; i++) {
      if (this._rows[i]) viewIndex++;
    }
    return viewIndex;
  }

  /**
   * `_storeCarouselData` reads layout (`offsetWidth`). Calling it right after the views are
   * created forces a synchronous layout of every item before their bindings are rendered, and the
   * browser then lays them out again after change detection. With thousands of items that double
   * layout dominates the cost of a data change, so measure once after the next render instead and
   * coalesce multiple data changes into a single measurement.
   */
  private _scheduleStoreCarouselData() {
    if (!this._isBrowser) {
      // Render hooks don't run on the server; there's no layout cost there anyway.
      this._storeCarouselData();
      return;
    }
    if (this._storeCarouselDataScheduled) return;
    this._storeCarouselDataScheduled = true;
    afterNextRender(
      {
        write: () => {
          this._storeCarouselDataScheduled = false;
          this._storeCarouselData();
        }
      },
      { injector: this._injector }
    );
  }

  /**
   * Updates the index-related context for each row to reflect any changes in the index of the rows,
   * e.g. first/last/even/odd.
   */
  private _updateItemIndexContext() {
    const count = this._data.length;
    const offset = this._windowStart;
    this._contextStart = offset;
    this._contextCount = count;
    const rowCount = this._rows ? this._rows.length : this._nodeOutlet().viewContainer.length;
    for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
      const view = this._rowView(rowIndex);
      if (!view) continue;
      const index = rowIndex + offset;
      const context = view.context as any;
      context.count = count;
      context.first = index === 0;
      context.last = index === count - 1;
      context.even = index % 2 === 0;
      context.odd = !context.even;
      context.index = index;
    }
  }

  private _getNodeDef(data: any, i: number): NguCarouselDefDirective<any> | undefined {
    if (this._defDirectives()?.length === 1) {
      return this._defDirectives()[0];
    }

    const nodeDef: NguCarouselDefDirective<any> | undefined = (this._defDirectives() || []).find(
      def => !!def.when?.(i, data)
    );

    return nodeDef;
  }

  private _inputValidation() {
    const inputs = this.inputs();
    inputs.gridBreakpoints = inputs.gridBreakpoints ? inputs.gridBreakpoints : new Breakpoints();
    if (inputs.grid.xl === undefined) {
      inputs.grid.xl = inputs.grid.lg;
    }

    this.type = inputs.grid.all !== 0 ? 'fixed' : 'responsive';
    this.loop = inputs.loop || false;
    inputs.easing = inputs.easing || 'cubic-bezier(0, 0, 0.2, 1)';
    this.touch.active = inputs.touch || false;
    this.RTL = inputs.RTL ? true : false;
    this.interval = inputs.interval || undefined;
    this.velocity = typeof inputs.velocity === 'number' ? inputs.velocity : this.velocity;

    if (inputs.vertical && inputs.vertical.enabled) {
      this.vertical.enabled = inputs.vertical.enabled;
      this.vertical.height = inputs.vertical.height;
    }
    this._directionSymbol = this.RTL ? '' : '-';
    this.point =
      inputs.point && typeof inputs.point.visible !== 'undefined' ? inputs.point.visible : true;

    this._carouselSize();
  }

  /** Recompute sizing, pagination and the current position for a new config. */
  private _onConfigChange() {
    this._inputValidation();
    const maxSlide = Math.max(this._data.length - this.items, 0);
    this.currentSlide = Math.min(this.currentSlide, maxSlide);
    this._setStyle(this._nguItemsContainer().nativeElement, 'transition', '');
    this._transformCssStale = true;
    this._transformStyle(this.currentSlide);
    this._carouselPoint();
    // `virtual` may have been switched on or off.
    this._renderWindow(this.currentSlide);
    this._cdr.markForCheck();
  }

  ngOnDestroy() {
    this._hammer?.destroy();
    this._destroy$.next();
  }

  /** Get Touch input */
  private _setupHammer(): void {
    // Note: doesn't need to unsubscribe because streams are piped with `takeUntil` already.
    this._nguCarouselHammerManager
      .createHammer(this._touchContainer().nativeElement)
      .subscribe(hammer => {
        this._hammer = hammer;

        hammer.get('pan').set({ direction: Hammer.DIRECTION_HORIZONTAL });

        this._nguCarouselHammerManager.on(hammer, 'panstart').subscribe(() => {
          this.carouselWidth = this._nguItemsContainer().nativeElement.offsetWidth;
          this.touchTransform = this.transform[this.deviceType!]!;
          this.dexVal = 0;
          this._setStyle(this._nguItemsContainer().nativeElement, 'transition', '');
        });

        if (this.vertical.enabled) {
          this._nguCarouselHammerManager.on(hammer, 'panup').subscribe((ev: any) => {
            this._touchHandling('panleft', ev);
          });

          this._nguCarouselHammerManager.on(hammer, 'pandown').subscribe((ev: any) => {
            this._touchHandling('panright', ev);
          });
        } else {
          this._nguCarouselHammerManager.on(hammer, 'panleft').subscribe((ev: any) => {
            this._touchHandling('panleft', ev);
          });

          this._nguCarouselHammerManager.on(hammer, 'panright').subscribe((ev: any) => {
            this._touchHandling('panright', ev);
          });
        }

        this._nguCarouselHammerManager.on(hammer, 'panend pancancel').subscribe(({ velocity }) => {
          if (Math.abs(velocity) >= this.velocity) {
            this.touch.velocity = velocity;
            let direc = 0;
            if (!this.RTL) {
              direc = this.touch.swipe === 'panright' ? 0 : 1;
            } else {
              direc = this.touch.swipe === 'panright' ? 1 : 0;
            }
            this._carouselScrollOne(direc);
          } else {
            this.dexVal = 0;
            this._setStyle(
              this._nguItemsContainer().nativeElement,
              'transition',
              'transform 324ms cubic-bezier(0, 0, 0.2, 1)'
            );
            this._setStyle(this._nguItemsContainer().nativeElement, 'transform', '');
          }
        });

        this._nguCarouselHammerManager.on(hammer, 'hammer.input').subscribe(({ srcEvent }) => {
          // allow nested touch events to no propagate, this may have other side affects but works for now.
          // TODO: It is probably better to check the source element of the event and only apply the handle to the correct carousel
          srcEvent.stopPropagation();
        });
      });
  }

  /** handle touch input */
  private _touchHandling(e: string, ev: any): void {
    // vertical touch events seem to cause to panstart event with an odd delta
    // and a center of {x:0,y:0} so this will ignore them
    if (ev.center.x === 0) {
      return;
    }

    ev = Math.abs(this.vertical.enabled ? ev.deltaY : ev.deltaX);
    let valt = ev - this.dexVal;
    valt =
      this.type === 'responsive'
        ? (Math.abs(ev - this.dexVal) /
            (this.vertical.enabled ? this.vertical.height : this.carouselWidth)) *
          100
        : valt;
    this.dexVal = ev;
    this.touch.swipe = e;
    this._setTouchTransfrom(e, valt);
    this._setTransformFromTouch();
  }

  private _setTouchTransfrom(e: string, valt: number) {
    const condition = this.RTL ? 'panright' : 'panleft';
    this.touchTransform = e === condition ? valt + this.touchTransform : this.touchTransform - valt;
  }

  private _setTransformFromTouch() {
    if (this.touchTransform < 0) {
      this.touchTransform = 0;
    }
    const type = this.type === 'responsive' ? '%' : 'px';
    this._setStyle(
      this._nguItemsContainer().nativeElement,
      'transform',
      this.vertical.enabled
        ? `translate3d(0, ${this._directionSymbol}${this.touchTransform}${type}, 0)`
        : `translate3d(${this._directionSymbol}${this.touchTransform}${type}, 0, 0)`
    );
  }

  /** this fn used to disable the interval when it is not on the viewport */
  private _onWindowScrolling(): void {
    const { offsetTop, offsetHeight } = this._host.nativeElement;
    const { scrollY: windowScrollY, innerHeight: windowInnerHeight } = window;

    const isCarouselOnScreen =
      offsetTop <= windowScrollY + windowInnerHeight - offsetHeight / 4 &&
      offsetHeight + offsetHeight / 2 >= windowScrollY;

    if (isCarouselOnScreen) {
      this._intervalController$.next(1);
    } else {
      this._intervalController$.next(0);
    }
  }

  /** store data based on width of the screen for the carousel */
  private _storeCarouselData(): void {
    const inputs = this.inputs();
    const breakpoints = this.inputs().gridBreakpoints;
    this.deviceWidth = this._isBrowser ? window.innerWidth : breakpoints?.xl!;

    this.carouselWidth = this.carouselMain1().nativeElement.offsetWidth;

    if (this.type === 'responsive') {
      this.deviceType =
        this.deviceWidth >= breakpoints?.xl!
          ? 'xl'
          : this.deviceWidth >= breakpoints?.lg!
            ? 'lg'
            : this.deviceWidth >= breakpoints?.md!
              ? 'md'
              : this.deviceWidth >= breakpoints?.sm!
                ? 'sm'
                : 'xs';

      this.items = inputs.grid[this.deviceType]!;
      this.itemWidth = this.carouselWidth / this.items;
    } else {
      // A container narrower than one item still shows one item. Zero items would make
      // `slideItems` zero and the pagination loop below never ends.
      this.items = Math.max(1, Math.trunc(this.carouselWidth / inputs.grid.all));
      this.itemWidth = inputs.grid.all;
      this.deviceType = 'all';
    }

    this.slideItems = +(inputs.slide! < this.items ? inputs.slide! : this.items);
    this.load = inputs.load! >= this.slideItems ? inputs.load! : this.slideItems;
    this.speed = inputs.speed && inputs.speed > -1 ? inputs.speed : 400;
    this._carouselPoint();
    this._updateVirtualWindow();
  }

  /** Used to reset the carousel */
  public reset(withoutAnimation?: boolean): void {
    withoutAnimation && (this._withAnimation = false);
    this._setSlideVar(0);
    this.moveTo(0);
    this._carouselPoint();
  }

  /** Init carousel point */
  private _carouselPoint(): void {
    const Nos = this._data.length - (this.items - this.slideItems);
    this._pointIndex = Math.ceil(Nos / this.slideItems);
    const pointers: number[] = [];

    if (this._pointIndex > 1 || !this.inputs().point?.hideOnSingleSlide) {
      for (let i = 0; i < this._pointIndex; i++) {
        pointers.push(i);
      }
    }
    this.pointNumbers.set(pointers);

    this._carouselPointActiver();
    if (this._pointIndex <= 1) {
      this._btnBoolean(1, 1);
    } else {
      if (this.currentSlide === 0 && !this.loop) {
        this._btnBoolean(1, 0);
      } else {
        this._btnBoolean(0, 0);
      }
    }
  }

  /** change the active point in carousel */
  private _carouselPointActiver(): void {
    const i = Math.ceil(this.currentSlide / this.slideItems);
    this.activePoint.set(i);
  }

  /** this function is used to scoll the carousel when point is clicked */
  public moveTo(slide: number, withoutAnimation?: boolean) {
    // slide = slide - 1;
    withoutAnimation && (this._withAnimation = false);
    if (this.activePoint() !== slide && slide < this._pointIndex) {
      let slideremains;
      const btns = this.currentSlide < slide ? 1 : 0;

      switch (slide) {
        case 0:
          this._btnBoolean(1, 0);
          slideremains = slide * this.slideItems;
          break;
        case this._pointIndex - 1:
          this._btnBoolean(0, 1);
          slideremains = this._data.length - this.items;
          break;
        default:
          this._btnBoolean(0, 0);
          slideremains = slide * this.slideItems;
      }
      this._carouselScrollTwo(btns, slideremains, this.speed);
    }
  }

  /** set the style of the carousel based the inputs data */
  private _carouselSize(): void {
    const inputs = this.inputs();
    this.token ||= this._generateID();
    let dism = '';
    this._styleid = `.${this.token} > .ngucarousel > .ngu-container > .ngu-touch-container > .ngucarousel-items`;

    if (inputs.custom === 'banner') {
      this._renderer.addClass(this._host.nativeElement, 'banner');
    }

    if (inputs.animation === 'lazy') {
      dism += `@media (prefers-reduced-motion: no-preference) {${this._styleid} > .item {transition: transform .6s ease;}}`;
    }

    const breakpoints = inputs.gridBreakpoints;

    let itemStyle = '';
    if (this.vertical.enabled) {
      const itemWidthXS = `${this._styleid} > .item {height: ${
        this.vertical.height / +inputs.grid.xs
      }px}`;
      const itemWidthSM = `${this._styleid} > .item {height: ${
        this.vertical.height / +inputs.grid.sm
      }px}`;
      const itemWidthMD = `${this._styleid} > .item {height: ${
        this.vertical.height / +inputs.grid.md
      }px}`;
      const itemWidthLG = `${this._styleid} > .item {height: ${
        this.vertical.height / +inputs.grid.lg
      }px}`;
      const itemWidthXL = `${this._styleid} > .item {height: ${
        this.vertical.height / +inputs.grid.xl!
      }px}`;

      itemStyle = `@media (max-width:${breakpoints?.sm! - 1}px){${itemWidthXS}}
                    @media (max-width:${breakpoints?.sm}px){${itemWidthSM}}
                    @media (min-width:${breakpoints?.md}px){${itemWidthMD}}
                    @media (min-width:${breakpoints?.lg}px){${itemWidthLG}}
                    @media (min-width:${breakpoints?.xl}px){${itemWidthXL}}`;
    } else if (this.type === 'responsive') {
      const itemWidthXS =
        inputs.type === 'mobile'
          ? `${this._styleid} .item {flex: 0 0 ${95 / +inputs.grid.xs}%; width: ${
              95 / +inputs.grid.xs
            }%;}`
          : `${this._styleid} .item {flex: 0 0 ${100 / +inputs.grid.xs}%; width: ${
              100 / +inputs.grid.xs
            }%;}`;

      const itemWidthSM = `${this._styleid} > .item {flex: 0 0 ${100 / +inputs.grid.sm}%; width: ${
        100 / +inputs.grid.sm
      }%}`;
      const itemWidthMD = `${this._styleid} > .item {flex: 0 0 ${100 / +inputs.grid.md}%; width: ${
        100 / +inputs.grid.md
      }%}`;
      const itemWidthLG = `${this._styleid} > .item {flex: 0 0 ${100 / +inputs.grid.lg}%; width: ${
        100 / +inputs.grid.lg
      }%}`;
      const itemWidthXL = `${this._styleid} > .item {flex: 0 0 ${100 / +inputs.grid.xl!}%; width: ${
        100 / +inputs.grid.xl!
      }%}`;

      itemStyle = `@media (max-width:${breakpoints?.sm! - 1}px){${itemWidthXS}}
                    @media (min-width:${breakpoints?.sm}px){${itemWidthSM}}
                    @media (min-width:${breakpoints?.md}px){${itemWidthMD}}
                    @media (min-width:${breakpoints?.lg}px){${itemWidthLG}}
                    @media (min-width:${breakpoints?.xl}px){${itemWidthXL}}`;
    } else {
      itemStyle = `${this._styleid} .item {flex: 0 0 ${inputs.grid.all}px; width: ${inputs.grid.all}px;}`;
    }

    this._renderer.addClass(this._host.nativeElement, this.token);
    if (this.vertical.enabled) {
      this._renderer.addClass(this._nguItemsContainer().nativeElement, 'nguvertical');
      this._renderer.setStyle(
        this.carouselMain1().nativeElement,
        'height',
        `${this.vertical.height}px`
      );
    }

    this.RTL &&
      !this.vertical.enabled &&
      this._renderer.addClass(this._host.nativeElement, 'ngurtl');
    if (inputs.virtual?.enabled) {
      // The spacer stands in for the items before the rendered window, so it is as wide (or tall)
      // as `--ngu-offset` items.
      itemStyle += this._perBreakpoint(grid => {
        const mobileXs = grid === 'xs' && inputs.type === 'mobile' && !this.vertical.enabled;
        const size =
          this.type === 'responsive' && !this.vertical.enabled
            ? `${(mobileXs ? 95 : 100) / inputs.grid[grid]!}%`
            : `${this._slideStep(grid)}px`;
        return `${this._styleid} > .ngu-virtual-spacer { flex: 0 0 calc(var(${OFFSET_VAR}, 0) * ${size}); }`;
      });
    }
    if (this._carouselSizeNode) {
      this._carouselSizeNode.textContent = `${dism} ${itemStyle}`;
    } else {
      this._carouselSizeNode = this._createStyleElem(`${dism} ${itemStyle}`);
    }
    this._storeCarouselData();
  }

  /** logic to scroll the carousel step 1 */
  private _carouselScrollOne(Btn: number): void {
    let itemSpeed = this.speed;
    let currentSlide = 0;
    let touchMove = Math.ceil(this.dexVal / this.itemWidth);
    touchMove = isFinite(touchMove) ? touchMove : 0;
    this._setStyle(this._nguItemsContainer().nativeElement, 'transform', '');

    if (this._pointIndex === 1) {
      return;
    } else if (Btn === 0 && ((!this.loop && !this.isFirst()) || this.loop)) {
      const currentSlideD = this.currentSlide - this.slideItems;
      const MoveSlide = currentSlideD + this.slideItems;
      this._btnBoolean(0, 1);
      if (this.currentSlide === 0) {
        currentSlide = this._data.length - this.items;
        itemSpeed = 400;
        this._btnBoolean(0, 1);
      } else if (this.slideItems >= MoveSlide) {
        currentSlide = 0;
        this._btnBoolean(1, 0);
      } else {
        this._btnBoolean(0, 0);
        if (touchMove > this.slideItems) {
          currentSlide = this.currentSlide - touchMove;
          itemSpeed = 200;
        } else {
          currentSlide = this.currentSlide - this.slideItems;
        }
      }
      this._carouselScrollTwo(Btn, currentSlide, itemSpeed);
    } else if (Btn === 1 && ((!this.loop && !this.isLast()) || this.loop)) {
      if (this._data.length <= this.currentSlide + this.items + this.slideItems && !this.isLast()) {
        currentSlide = this._data.length - this.items;
        this._btnBoolean(0, 1);
      } else if (this.isLast()) {
        currentSlide = 0;
        itemSpeed = 400;
        this._btnBoolean(1, 0);
      } else {
        this._btnBoolean(0, 0);
        if (touchMove > this.slideItems) {
          currentSlide = this.currentSlide + this.slideItems + (touchMove - this.slideItems);
          itemSpeed = 200;
        } else {
          currentSlide = this.currentSlide + this.slideItems;
        }
      }
      this._carouselScrollTwo(Btn, currentSlide, itemSpeed);
    }
  }

  /** logic to scroll the carousel step 2 */
  private _carouselScrollTwo(Btn: number, currentSlide: number, itemSpeed: number): void {
    if (this.dexVal !== 0) {
      const val = Math.abs(this.touch.velocity);
      let somt = Math.floor((this.dexVal / val / this.dexVal) * (this.deviceWidth - this.dexVal));
      somt = somt > itemSpeed ? itemSpeed : somt;
      itemSpeed = somt < 200 ? 200 : somt;
      this.dexVal = 0;
    }
    // Render the destination items before the move. The window keeps `buffer` items on each side
    // of it, which covers the items scrolling out of view for regular prev/next moves.
    this._updateVirtualWindow(currentSlide);
    if (this._withAnimation) {
      this._setStyle(
        this._nguItemsContainer().nativeElement,
        'transition',
        `transform ${itemSpeed}ms ${this.inputs().easing}`
      );
      this.inputs().animation &&
        this._carouselAnimator(
          Btn,
          currentSlide + 1,
          currentSlide + this.items,
          itemSpeed,
          Math.abs(this.currentSlide - currentSlide)
        );
    } else {
      this._setStyle(this._nguItemsContainer().nativeElement, 'transition', ``);
    }

    this.itemLength = this._data.length;
    this._transformStyle(currentSlide);
    this.currentSlide = currentSlide;
    this.onMove.emit(this);
    this._carouselPointActiver();
    this._carouselLoadTrigger();
    this._withAnimation = true;
  }

  /** boolean function for making isFirst and isLast */
  private _btnBoolean(first: number, last: number) {
    this.isFirst.set(!!first);
    this.isLast.set(!!last);
  }

  /** Distance (in % for responsive, px for vertical/fixed) the carousel moves per slide. */
  private _slideStep(grid: keyof Transfrom): number {
    const inputs = this.inputs();
    if (this.type !== 'responsive') return inputs.grid.all;
    return this.vertical.enabled
      ? this.vertical.height / inputs.grid[grid]!
      : 100 / inputs.grid[grid]!;
  }

  /** Wraps a per-breakpoint rule in the same media queries used for item sizing. */
  private _perBreakpoint(rule: (grid: keyof Transfrom) => string): string {
    if (this.type !== 'responsive') return rule('all');
    const breakpoints = this.inputs().gridBreakpoints;
    return `@media (max-width: ${breakpoints?.sm! - 1}px) {${rule('xs')}}
      @media (min-width: ${breakpoints?.sm}px) {${rule('sm')}}
      @media (min-width: ${breakpoints?.md}px) {${rule('md')}}
      @media (min-width: ${breakpoints?.lg}px) {${rule('lg')}}
      @media (min-width: ${breakpoints?.xl}px) {${rule('xl')}}`;
  }

  /**
   * Writes the transform rules once per config. They read the current slide from the
   * `--ngu-slide` custom property on the items container, so moving only updates that property.
   * Rewriting the stylesheet on every move made the browser recalculate the style of every item,
   * which with thousands of items cost several milliseconds per slide. See
   * `registerCustomProperties` for why changing the property doesn't restyle the items either.
   */
  private _writeTransformCss(): void {
    const unit = this.type === 'responsive' && !this.vertical.enabled ? '%' : 'px';
    const vertical = this.type === 'responsive' && this.vertical.enabled;
    const sign = vertical || this._directionSymbol === '-' ? -1 : 1;
    const transforms = this._perBreakpoint(grid => {
      const offset = `calc(var(${SLIDE_VAR}, 0) * ${sign * this._slideStep(grid)}${unit})`;
      return `${this._styleid} { transform: translate3d(${
        vertical ? `0, ${offset}, 0` : `${offset}, 0, 0`
      }); }`;
    });
    this._carouselCssNode.textContent = transforms;
  }

  /** set the transform style to scroll the carousel  */
  private _transformStyle(slide: number): void {
    // Written on the first move rather than at init: a transform on a container with thousands of
    // items makes the first render noticeably slower, and slide 0 needs no transform.
    if (this._transformCssStale) {
      this._writeTransformCss();
      this._transformCssStale = false;
    }
    if (this.type === 'responsive') {
      for (const grid of ['xs', 'sm', 'md', 'lg', 'xl'] as const) {
        this.transform[grid] = this._slideStep(grid) * slide;
      }
    } else {
      this.transform.all = this._slideStep('all') * slide;
    }
    this._setSlideVar(slide);
  }

  private _setSlideVar(slide: number): void {
    this._renderer.setStyle(
      this._nguItemsContainer().nativeElement,
      SLIDE_VAR,
      String(slide),
      RendererStyleFlags2.DashCase
    );
  }

  /** this will trigger the carousel to load the items */
  private _carouselLoadTrigger(): void {
    if (typeof this.inputs().load === 'number') {
      this._data.length - this.load <= this.currentSlide + this.items &&
        this.carouselLoad.emit(this.currentSlide);
    }
  }

  /** generate Class for each carousel to set specific style */
  private _generateID(): string {
    let text = '';
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

    for (let i = 0; i < 6; i++) {
      text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return `ngucarousel${text}`;
  }

  /** handle the auto slide */
  private _carouselInterval(): void {
    const container = this.carouselMain1().nativeElement;
    if (this.interval && this.loop) {
      this._nguWindowScrollListener
        .pipe(
          // Note: do not use `debounceTime` since it may flush queued actions within the Angular zone.
          switchMap(() => timer(600)),
          takeUntil(this._destroy$)
        )
        .subscribe(() => {
          // Note: we don't run change detection on each `scroll` event, but we re-enter the
          //       Angular zone once the DOM timer fires to be backwards compatible.
          //       TODO: revisit later since we may not run change detection at all on this task.
          this._ngZone.run(() => this._onWindowScrolling());
        });

      const mapToZero = map(() => 0);
      const mapToOne = map(() => 1);

      const play$ = fromEvent(container, 'mouseleave').pipe(mapToOne);
      const pause$ = fromEvent(container, 'mouseenter').pipe(mapToZero);

      const touchPlay$ = fromEvent(container, 'touchstart').pipe(mapToOne);
      const touchPause$ = fromEvent(container, 'touchend').pipe(mapToZero);

      const interval$ = interval(this.inputs().interval?.timing!).pipe(mapToOne);

      const initialDelay = this.interval.initialDelay || 0;

      const carouselInterval$ = merge(
        play$,
        touchPlay$,
        pause$,
        touchPause$,
        this._intervalController$
      ).pipe(
        startWith(1),
        switchMap(val => {
          this._cdr.markForCheck();
          return val ? interval$ : EMPTY;
        })
      );

      timer(initialDelay)
        .pipe(
          switchMap(() => carouselInterval$),
          takeUntil(this._destroy$)
        )
        .subscribe(() => {
          this._carouselScrollOne(1);
        });
    }
  }

  /** animate the carousel items */
  private _carouselAnimator(
    direction: number,
    start: number,
    end: number,
    speed: number,
    length: number
  ): void {
    let val = length < 5 ? length : 5;
    val = val === 1 ? 3 : val;
    const animated: any[] = [];
    const animate = (index: number, sign: number) => {
      val = val * 2;
      // Item indexes are positions in the data; with `virtual` the views start at `_windowStart`.
      const context = this._rowView(index - this._windowStart)?.context as any;
      if (context) {
        context.animate = { value: true, params: { distance: sign * val } };
        animated.push(context);
      }
    };

    if (direction === 1) {
      for (let i = start - 1; i < end; i++) animate(i, 1);
    } else {
      for (let i = end - 1; i >= start - 1; i--) animate(i, -1);
    }

    timer(speed * 0.7)
      .pipe(takeUntil(this._destroy$))
      .subscribe(() => this._removeAnimations(animated));
  }

  private _removeAnimations(contexts: any[]) {
    contexts.forEach(context => {
      context.animate = { value: false, params: { distance: 0 } };
    });
    this._cdr.markForCheck();
  }

  /** Short form for setElementStyle */
  private _setStyle(el: any, prop: any, val: any): void {
    this._renderer.setStyle(el, prop, val);
  }

  /** For generating style tag */
  private _createStyleElem(datas?: string): HTMLStyleElement {
    const styleItem = this._renderer.createElement('style');
    if (datas) {
      const styleText = this._renderer.createText(datas);
      this._renderer.appendChild(styleItem, styleText);
    }
    this._renderer.appendChild(this._host.nativeElement, styleItem);
    return styleItem;
  }

  private _setupWindowResizeListener(): void {
    this._ngZone.runOutsideAngular(() =>
      fromEvent(window, 'resize')
        .pipe(
          debounceTime(500),
          filter(() => this.deviceWidth !== window.outerWidth),
          takeUntil(this._destroy$)
        )
        .subscribe(() => {
          this._setStyle(this._nguItemsContainer().nativeElement, 'transition', ``);
          // Re-enter the Angular zone only after `resize` events have been dispatched
          // and the timer has run (in `debounceTime`).
          this._ngZone.run(() => {
            this._storeCarouselData();
            // this._cdr.markForCheck();
          });
        })
    );
  }

  static ngAcceptInputType_dataSource: NguCarouselDataSource<any, any>;
}
