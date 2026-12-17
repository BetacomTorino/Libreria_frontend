import {
  Component,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import type { CatalogBook } from '../../models/shelf.model';
import { createBookCoverCanvas, waitForBrandFonts } from '../../utils/book-cover.util';

@Component({
  selector: 'app-book-cover',
  template: '',
  styles: `
    :host {
      display: block;
    }
  `,
})
export class BookCover {
  readonly book = input.required<CatalogBook>();
  readonly palette = input.required<string[]>();
  readonly width = input<number>(320);

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly ready = signal(false);

  constructor() {
    // Aspettiamo che il componente sia nel browser (compatibile con SSR)
    afterNextRender(() => {
      waitForBrandFonts().then(() => {
        this.ready.set(true);
      });
    });

    // Rigenera automaticamente il canvas quando cambia il libro o la dimensione
    effect(() => {
      if (!this.ready()) {
        return;
      }
      const canvas = createBookCoverCanvas(this.book(), this.palette(), this.width());
      this.hostRef.nativeElement.replaceChildren(canvas);
    });
  }
}