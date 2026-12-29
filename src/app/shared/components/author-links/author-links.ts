import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Author } from '../../models/book';

// Elenco degli autori di un libro, ognuno cliccabile verso la sua pagina pubblica (/authors/:id).
// Uso: <app-author-links [authors]="book.authors" />
// Non va messo dentro un altro <a>: i link annidati non sono HTML valido.
@Component({
  selector: 'app-author-links',
  imports: [RouterLink],
  template: `
    @for (a of authors(); track a.id; let last = $last) {
      <a class="autore" [routerLink]="['/authors', a.id]">{{ a.firstName }} {{ a.lastName }}</a>@if (!last) {<span class="sep">, </span>}
    } @empty {
      <span class="sconosciuto">Autore sconosciuto</span>
    }
  `,
  styles: `
    :host {
      display: inline;
    }
    .autore {
      color: inherit;
      text-decoration: none;
      border-radius: 2px;
    }
    .autore:hover {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .autore:focus-visible {
      outline: 2px solid var(--mat-sys-primary, #005cbb);
      outline-offset: 2px;
    }
    .sconosciuto {
      font-style: italic;
    }
  `,
})
export class AuthorLinks {
  readonly authors = input.required<Author[]>();
}
