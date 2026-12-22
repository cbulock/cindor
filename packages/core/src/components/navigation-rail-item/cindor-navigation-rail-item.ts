import { css, html, LitElement, nothing } from "lit";

/**
 * Compact icon-and-label row used inside {@link CindorNavigationRail}.
 *
 * @slot start - Leading icon or badge.
 * @slot - Optional label content.
 */
/** @fires {CustomEvent<{ item: CindorNavigationRailItem; value: string }>} navigation-rail-select - Fired when the item button is activated. */
export class CindorNavigationRailItem extends LitElement {
  static styles = css`
    :host {
      display: block;
      width: 100%;
      box-sizing: border-box;
      color: var(--fg);
    }

    .item {
      display: grid;
      justify-items: center;
      gap: var(--space-1);
      width: 100%;
      min-width: 4.5rem;
      min-height: 4.5rem;
      padding: var(--space-3) var(--space-2);
      box-sizing: border-box;
      border: 1px solid transparent;
      border-radius: var(--radius-lg);
      background: transparent;
      background-clip: padding-box;
      color: inherit;
      text-decoration: none;
      font: inherit;
      cursor: pointer;
      text-align: center;
      transition:
        background var(--duration-base) var(--ease-out),
        border-color var(--duration-base) var(--ease-out),
        color var(--duration-base) var(--ease-out),
        box-shadow var(--duration-base) var(--ease-out);
    }

    .item:hover:not([aria-disabled="true"]):not(:disabled) {
      background: color-mix(in srgb, var(--accent) 10%, var(--bg-subtle));
      border-color: color-mix(in srgb, var(--border-strong) 50%, transparent);
    }

    .item:focus-visible {
      outline: 2px solid transparent;
      box-shadow: var(--ring-focus);
    }

    .item[aria-current="page"] {
      background: color-mix(in srgb, var(--accent) 14%, var(--surface));
      border-color: color-mix(in srgb, var(--accent) 26%, var(--border));
      box-shadow: inset 0 1px 0 color-mix(in srgb, white 35%, transparent);
      color: var(--fg);
      font-weight: var(--weight-medium);
    }

    .item[aria-disabled="true"] {
      color: var(--fg-subtle);
      cursor: not-allowed;
    }

    .icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 1.5rem;
      color: var(--fg-muted);
    }

    .label {
      max-width: 100%;
      overflow-wrap: anywhere;
      font-size: var(--text-sm);
      line-height: var(--leading-snug);
    }
  `;

  static properties = {
    current: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
    href: { reflect: true },
    label: { reflect: true },
    rel: { reflect: true },
    target: { reflect: true },
    value: { reflect: true }
  };

  current = false;
  disabled = false;
  href = "";
  label = "";
  rel = "";
  target = "";
  value = "";

  override click(): void {
    this.controlElement?.click();
  }

  override focus(options?: FocusOptions): void {
    this.controlElement?.focus(options);
  }

  private hasLabelContent = false;

  private handleLabelChange = (event: Event): void => {
    const slot = event.currentTarget as HTMLSlotElement;
    this.hasLabelContent = slot.assignedNodes().some(node => node.nodeType === Node.ELEMENT_NODE || node.textContent?.trim());
    this.requestUpdate();
  };

  protected override render() {
    const body = html`
      <span class="icon" part="icon"><slot name="start"></slot></span>
      <span class="label" part="label"><slot @slotchange=${this.handleLabelChange}></slot>${this.hasLabelContent ? nothing : this.label || this.value || "Untitled"}</span>
    `;

    return this.href !== ""
      ? html`
          <a
            class="item"
            part="item"
            aria-current=${this.current ? "page" : nothing}
            aria-disabled=${this.disabled ? "true" : nothing}
            href=${this.href}
            rel=${this.rel || nothing}
            tabindex=${this.disabled ? -1 : 0}
            target=${this.target || nothing}
            @click=${this.handleLinkClick}
          >
            ${body}
          </a>
        `
      : html`
          <button class="item" part="item" type="button" ?disabled=${this.disabled} @click=${this.handleClick}>
            ${body}
          </button>
        `;
  }

  private handleClick = (): void => {
    if (this.disabled) {
      return;
    }

    this.dispatchEvent(
      new CustomEvent("navigation-rail-select", {
        bubbles: true,
        composed: true,
        detail: { item: this, value: this.value || this.label }
      })
    );
  };

  private handleLinkClick = (event: MouseEvent): void => {
    if (!this.disabled) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
  };

  private get controlElement(): HTMLAnchorElement | HTMLButtonElement | null {
    return this.renderRoot.querySelector(".item");
  }
}
