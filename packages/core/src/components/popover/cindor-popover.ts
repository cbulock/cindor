import { css, html, LitElement, nothing } from "lit";

import { attachFloatingPosition } from "../shared/floating-position.js";
import { bridgeNativeEvent } from "../shared/native-events.js";

/** @fires {ToggleEvent} toggle - Fired after the popover opens or closes. */
export class CindorPopover extends LitElement {
  static styles = css`
    :host {
      display: inline-block;
    }

    details {
      position: relative;
    }

    .interactive {
      display: inline-block;
    }

    summary {
      list-style: none;
      cursor: pointer;
    }

    summary::-webkit-details-marker {
      display: none;
    }

    .panel {
      box-sizing: border-box;
      position: fixed;
      min-width: min(220px, calc(100vw - 16px));
      max-width: min(28rem, calc(100vw - 16px));
      max-height: calc(100vh - 16px);
      overflow: auto;
      padding: var(--space-4);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      background: var(--surface);
      color: var(--fg);
      box-shadow: var(--shadow-md);
      z-index: 20;
    }
  `;

  static properties = {
    open: { type: Boolean, reflect: true }
  };

  open = false;

  private interactiveTrigger: HTMLElement | null = null;
  private floatingCleanup?: () => void;
  private floatingPanel: HTMLElement | null = null;
  private updateFloatingPosition?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener("keydown", this.handleKeydown);
    this.syncTrigger();
    if (this.hasUpdated) this.requestUpdate();
  }

  private syncTrigger = (): void => {
    const trigger = this.querySelector<HTMLElement>(
      ':scope > [slot="trigger"]:is(button, a[href], input, cindor-button, cindor-icon-button, cindor-link, [role="button"], [tabindex])'
    );
    if (trigger === this.interactiveTrigger) return;
    this.interactiveTrigger?.removeAttribute("aria-expanded");
    this.interactiveTrigger = trigger;
    this.destroyFloatingPosition();
    this.requestUpdate();
  };

  private handleKeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || !this.open || event.defaultPrevented) return;
    event.preventDefault();
    this.open = false;
    this.triggerElement?.focus();
  };

  private toggleFromTrigger = (event: MouseEvent): void => {
    if (!event.defaultPrevented) this.open = !this.open;
  };

  protected override render() {
    const slot = html`<slot name="trigger" @slotchange=${this.syncTrigger}></slot>`;
    return html`
      ${this.interactiveTrigger
        ? html`<span class="interactive" part="trigger" @click=${this.toggleFromTrigger}>${slot}</span>`
        : nothing}
      <details ?open=${this.open} @toggle=${this.handleToggle}>
        ${this.interactiveTrigger ? html`<summary hidden></summary>` : html`<summary part="trigger">${slot}</summary>`}
        <div class="panel" part="panel">
          <slot></slot>
        </div>
      </details>
    `;
  }

  protected override updated(): void {
    this.interactiveTrigger?.setAttribute("aria-expanded", String(this.open));
    this.syncFloatingPosition();
  }

  override disconnectedCallback(): void {
    this.destroyFloatingPosition();
    this.removeEventListener("keydown", this.handleKeydown);
    super.disconnectedCallback();
  }

  private handleToggle = (event: Event): void => {
    if (event.target === event.currentTarget) {
      this.open = (event.currentTarget as HTMLDetailsElement).open;
      bridgeNativeEvent(this, event);
    }
  };

  private syncFloatingPosition(): void {
    const trigger = this.triggerElement;
    const panel = this.panelElement;

    if (!this.open || !trigger || !panel) {
      this.destroyFloatingPosition();
      return;
    }

    if (this.floatingPanel !== panel) {
      this.destroyFloatingPosition();
      const handle = attachFloatingPosition({
        floating: panel,
        placement: "bottom-start",
        reference: trigger
      });

      this.floatingCleanup = handle.cleanup;
      this.updateFloatingPosition = handle.update;
      this.floatingPanel = panel;
      return;
    }

    this.updateFloatingPosition?.();
  }

  private destroyFloatingPosition(): void {
    this.floatingCleanup?.();
    this.floatingCleanup = undefined;
    this.updateFloatingPosition = undefined;

    if (this.floatingPanel) {
      this.floatingPanel.style.position = "";
      this.floatingPanel.style.left = "";
      this.floatingPanel.style.top = "";
    }

    this.floatingPanel = null;
  }

  private get panelElement(): HTMLElement | null {
    return this.renderRoot.querySelector(".panel");
  }

  private get triggerElement(): HTMLElement | null {
    return this.interactiveTrigger ?? this.renderRoot.querySelector("summary");
  }
}
