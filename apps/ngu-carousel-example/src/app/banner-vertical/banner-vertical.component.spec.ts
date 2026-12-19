import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { NguCarousel } from '@ngu/carousel';

import { BannerVerticalComponent } from './banner-vertical.component';

describe('BannerVerticalComponent', () => {
  let component: BannerVerticalComponent;
  let fixture: ComponentFixture<BannerVerticalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NguCarousel, BannerVerticalComponent],
      providers: [provideNoopAnimations()]
    }).compileComponents();
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(BannerVerticalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
