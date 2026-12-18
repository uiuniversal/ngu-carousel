import { Component } from '@angular/core';

@Component({
  selector: 'ngu-tile',
  templateUrl: 'ngu-tile.component.html',
  styleUrls: ['ngu-tile.component.scss'],
  host: {
    class: 'item',
    role: 'group',
    'aria-roledescription': 'slide'
  }
})
export class NguTileComponent {}
