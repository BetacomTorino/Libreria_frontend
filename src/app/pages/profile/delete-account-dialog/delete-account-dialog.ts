import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

// Dialog di conferma prima dell'eliminazione dell'account.
// Restituisce true quando l'utente clicca "Conferma eliminazione", undefined se clicca "Annulla".
@Component({
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  selector: 'app-delete-account-dialog',
  styleUrl: './delete-account-dialog.css',
  templateUrl: './delete-account-dialog.html',
})
export class DeleteAccountDialog {}