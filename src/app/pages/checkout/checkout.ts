import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import {MatRadioModule} from '@angular/material/radio';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { OrderService } from '../../core/services/order-service';
import { UserService } from '../../core/services/user-service';
import { CartService } from '../../core/services/cart-service';
import { CheckoutRequest, DeliveryMethod, Order } from '../../shared/models/order';
import { BookFormat } from '../../shared/models/book';
import { finalize } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

const ADDRESS_FIELDS = ['shippingStreet', 'shippingCity', 'shippingZipCode', 'shippingProvince'] as const;

@Component({
  imports: [
    CurrencyPipe,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressBarModule,
    MatRadioModule,
  ],
  selector: 'app-checkout',
  styleUrl: './checkout.css',
  templateUrl: './checkout.html',
})
export class Checkout implements OnInit{
  private readonly fb = inject(FormBuilder);
  private readonly orderService = inject(OrderService);
  private readonly userService = inject(UserService);
  readonly cart = inject(CartService);

readonly sending = signal(false);
readonly errorMsg = signal<string | null>(null);
readonly order = signal<Order | null>(null);

readonly formatLabel: Record<BookFormat, string> = {
  PHYSICAL: 'Cartaceo',
  EBOOK : 'Ebook',
  AUDIOBOOK: 'Audiolibro',
};

readonly needsDelivery = computed(() =>
     this.cart.items().some((i) => i.bookFormat === 'PHYSICAL' && i.type === 'PURCHASE'),
);
readonly form = this.fb.nonNullable.group({
  cardNumber: ['', [Validators.required, Validators.pattern(/^\d{13,19}$/)]],
  deliveryMethod: ['SHIPPING' as DeliveryMethod],
  shippingStreet: [''],
  shippingCity: [''],
  shippingZipCode: ['', Validators.pattern(/^\d{5}$/)],
  shippingProvince:['',Validators.pattern(/^[A-Za-z]{2}$/)],

});
  ngOnInit(): void {
    this.cart.load();
    //precompila l'indirizzo con quello del profilo
    this.userService.getMyProfile().subscribe({
      next: (u) =>
        this.form.patchValue({
          shippingStreet: u.street ?? '',
          shippingCity: u.city ?? '',
          shippingZipCode: u.zipCode ?? '',
          shippingProvince: u.province ?? '',
        }),
    });
    //indirizzo obbligatorio solo con la spedizione
    this.updateAddressValidators(this.form.controls.deliveryMethod.value);
    this.form.controls.deliveryMethod.valueChanges.subscribe((m) => this.updateAddressValidators(m));
    
  }
  isShipping(): boolean{
    return this.needsDelivery() && this.form.controls.deliveryMethod.value === 'SHIPPING';

  }
  submit(): void{
    if(this.form.invalid){
      this.form.markAllAsTouched(); // mostra gli errori sotto i campi
      return ;
    }

    const v = this.form.getRawValue();
    const req: CheckoutRequest = {cardNumber: v.cardNumber};

    if(this.needsDelivery()){
      req.deliveryMethod = v.deliveryMethod;
      if(v.deliveryMethod === 'SHIPPING'){
        req.shippingStreet = v.shippingStreet.trim();
        req.shippingCity = v.shippingCity.trim();
        req.shippingZipCode = v.shippingZipCode.trim();
        req.shippingProvince = v.shippingProvince.trim().toUpperCase();
      }
    }
    this.errorMsg.set(null);
    this.sending.set(true);
    this.orderService
       .checkout(req)
       .pipe(finalize(() => this.sending.set(false)))
       .subscribe({
        next:(order) => this.order.set(order),
        error:(err: unknown) => this.showError(err),
       });
  }
  onCardInput(): void{
    const c = this.form.controls.cardNumber;
    c.setValue(c.value.replace(/\D/g, ''),{emitEvent: false});
  }

  private updateAddressValidators(method: DeliveryMethod): void{
    for(const name of ADDRESS_FIELDS){
      const control = this.form.controls[name];
      if(method === 'SHIPPING'){
        control.addValidators(Validators.required);
      }else{
        control.removeValidators(Validators.required);
      }
      control.updateValueAndValidity({emitEvent: false});
    }
  }
  private showError(err: unknown): void{
    this.errorMsg.set(
      err instanceof HttpErrorResponse && err.status === 0
      ? 'Impossibile contattare il server'
      : err instanceof HttpErrorResponse && typeof err.error?.msg === 'string'
         ? err.error.msg
         : 'Pagamento non riuscito, riprova',
    );
  }
}
