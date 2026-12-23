import { Component,OnInit,inject,signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { CartItem } from '../../shared/models/cart';
import { CartService } from '../../core/services/cart-service';
import { BookFormat } from '../../shared/folder/book';
import { BookService } from '../../core/services/book-service';

@Component({
  imports: [CurrencyPipe, RouterLink, MatButtonModule, MatIconModule],
  selector: 'app-cart',
  styleUrl: './cart.css',
  templateUrl: './cart.html',
})
export class Cart implements OnInit{
  readonly cart = inject (CartService);
  readonly bookService = inject(BookService);
  readonly errorMsg = signal<string | null>(null);

  readonly formatLabel: Record<BookFormat,string> = {
    PHYSICAL:'Cartaceo',
    EBOOK: 'ebook',
    AUDIOBOOK: 'Audiolibro',
  };
  ngOnInit(): void {
    //aggiorna i prezzi e le possibilità ogni volta che si apre la pagina
    this.cart.load();
  }

  changeQuantity(item: CartItem,quantity: number): void{
    if(quantity < 1) return ;
    this.errorMsg.set(null);
    this.cart.updateQuantity(item.id,quantity).subscribe({
      error:(e) => this.showError(e),
    });
  }
  remove(item:CartItem):void{
    this.errorMsg.set(null);
    this.cart.remove(item.id).subscribe({
      error:(e) => this.showError(e),
    });
  }
  clear() :void{
    this.errorMsg.set(null);
    this.cart.clear().subscribe({
      error:(e) => this.showError(e),
    })
  }
  //il backend risponde,mostriamo il messaggio
  private showError(e:any):void{
    this.errorMsg.set(e?.error?.msg ?? 'Operazione non riuscita,riprova');
  }
}
