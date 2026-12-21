import { css, html, LitElement } from "lit";

/**
 * Key-value description list for metadata and detail pages.
 *
 * @slot - `cindor-description-item` children.
 */
export class CindorDescriptionList extends LitElement {
  static styles = css`
    :host {
      display: block;
      color: var(--fg);
    }

    [part="list"] {
      display: grid;
      grid-template-columns: minmax(10rem, 14rem) minmax(0, 1fr);
      gap: var(--space-2) var(--space-4);
      margin: 0;
    }

    ::slotted(cindor-description-item) {
      display: contents;
    }

    @media (max-width: 720px) {
      [part="list"] {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-1);
      }
    }
  `;

  protected override render() {
    return html`<div part="list"><slot></slot></div>`;
  }
}
