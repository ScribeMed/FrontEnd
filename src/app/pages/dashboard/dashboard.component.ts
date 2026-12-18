import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="dash">
      <header>
        <h1>ScribeMed</h1>
        <div class="user">
          <span>{{ auth.user()?.username }} ({{ auth.user()?.role }})</span>
          <button (click)="auth.logout()">Salir</button>
        </div>
      </header>
      <main>
        <p>Panel del medico — Sprint 1</p>
        <button class="cta" routerLink="/grabacion">🎙️ Nueva consulta</button>
        <p class="muted">Proximos pasos: transcripcion (Whisper), historia clinica.</p>
      </main>
    </div>
  `,
  styles: [
    `
      .dash {
        font-family: system-ui, sans-serif;
        min-height: 100vh;
        background: #f4f6fb;
      }
      header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 1rem 2rem;
        background: #1a5fb4;
        color: #fff;
      }
      h1 {
        margin: 0;
        font-size: 1.3rem;
      }
      .user {
        display: flex;
        gap: 1rem;
        align-items: center;
      }
      button {
        padding: 0.4rem 0.9rem;
        border: 0;
        border-radius: 6px;
        background: #fff;
        color: #1a5fb4;
        cursor: pointer;
      }
      main {
        padding: 2rem;
      }
      .cta {
        display: inline-block;
        margin: 1rem 0;
        padding: 0.9rem 1.6rem;
        font-size: 1.05rem;
        background: #1a5fb4;
        color: #fff;
        border-radius: 10px;
        text-decoration: none;
      }
      .muted {
        color: #667;
      }
    `,
  ],
})
export class DashboardComponent {
  readonly auth = inject(AuthService);
}
