import { Component } from '@angular/core';

@Component({
  selector: 'ngu-item',
  templateUrl: 'ngu-item.component.html',
  host: {
    class: 'item',
    role: 'group',
    'aria-roledescription': 'slide'
  }
})
export class NguItemComponent {}
