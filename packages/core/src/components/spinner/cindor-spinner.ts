import { css, html, LitElement } from "lit";

export class CindorSpinner extends LitElement {
  static styles = css`
    :host {
      display: inline-flex;
      color: var(--accent);
    }

    span {
      position: relative;
      inline-size: var(--cindor-spinner-size, 16px);
      block-size: var(--cindor-spinner-size, 16px);
      border-radius: var(--cindor-spinner-radius, 50%);
      border: var(--cindor-spinner-border, 2px solid color-mix(in srgb, currentColor 20%, transparent));
      border-top-color: currentColor;
      background: var(--cindor-spinner-background, transparent);
      box-shadow: var(--cindor-spinner-shadow, none);
    }

    span::before {
      content: var(--cindor-spinner-pixel, none);
      position: absolute;
      inset: 2px;
      background:
        linear-gradient(currentColor 0 0) top left / 100% 4px no-repeat,
        linear-gradient(currentColor 0 0) top left / 4px 100% no-repeat;
      filter: var(--cindor-pixel-glow, none);
    }

    @media (prefers-reduced-motion: no-preference) {
      span {
        animation: var(--cindor-spinner-animation, cindor-spinner-rotate 0.7s linear infinite);
      }

      span::before {
        animation: cindor-spinner-pixel-rotate 0.8s steps(4, end) infinite;
      }
    }

    @keyframes cindor-spinner-rotate {
      to {
        transform: rotate(360deg);
      }
    }

    @keyframes cindor-spinner-pixel-rotate {
      to {
        transform: rotate(360deg);
      }
    }
  `;

  protected override render() {
    return html`<span part="indicator" aria-hidden="true"></span>`;
  }
}
