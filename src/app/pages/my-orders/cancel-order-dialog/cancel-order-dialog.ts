import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

// Dati minimi passati al dialog per identificare l'ordine da annullare.
export interface CancelOrderDialogData {
  orderId: number;
}

// Dialog di conferma prima dell'annullamento di un ordine PAID.
// Restituisce true quando l'utente conferma, undefined se chiude o annulla.
@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: 'app-cancel-order-dialog',
  templateUrl: './cancel-order-dialog.html',
  styleUrl: './cancel-order-dialog.css',
})
export class CancelOrderDialog {
  readonly data = inject<CancelOrderDialogData>(MAT_DIALOG_DATA);
}