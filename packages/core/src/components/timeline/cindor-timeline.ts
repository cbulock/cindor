import { css, html, LitElement } from "lit";

/**
 * Ordered event timeline for status history and activity summaries.
 *
 * @slot - `cindor-timeline-item` children.
 */
export class CindorTimeline extends LitElement {
  static styles = css`
    :host {
      display: block;
      color: var(--fg);
    }

    [role="list"] {
      position: relative;
      display: grid;
      gap: 0;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    ol::before {
      content: "";
      position: absolute;
      inset-block: 0 var(--space-4);
      inset-inline-start: calc(0.375rem - 1px);
      width: 2px;
      background: color-mix(in srgb, var(--border) 70%, transparent);
    }
  `;

  protected override render() {
    return html`<div role="list" part="list"><slot></slot></div>`;
  }
}
