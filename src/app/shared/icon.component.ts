import { Component, input } from '@angular/core';

/**
 * Icono Material Symbols (Google Fonts) por ligadura.
 * Uso: <app-icon name="mic" /> · <app-icon name="check" [fill]="true" [size]="18" />
 */
@Component({
  selector: 'app-icon',
  standalone: true,
  template: `
    <span
      class="material-symbols-outlined"
      [class.fill]="fill()"
      [style.font-size.px]="size()"
      aria-hidden="true"
      >{{ name() }}</span
    >
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        align-items: center;
        line-height: 0;
      }
    `,
  ],
})
export class IconComponent {
  /** Nombre de la ligadura Material Symbols (p. ej. "mic", "search"). */
  readonly name = input.required<string>();
  /** Tamaño en px. */
  readonly size = input(24);
  /** Icono relleno (FILL=1). */
  readonly fill = input(false);
}
