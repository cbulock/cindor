import { css, html } from "lit";
import { live } from "lit/directives/live.js";

import { FormAssociatedElement } from "../shared/form-associated-element.js";
import { bridgeNativeEvent } from "../shared/native-events.js";

/**
 * @fires {Event} input - Fired as the value changes through user interaction.
 * @fires {Event} change - Fired when the user commits a value change.
 * @fires {Event} invalid - Fired when constraint validation fails. This event is cancelable and does not bubble.
 */
export class CindorSwitch extends FormAssociatedElement {
  static styles = css`
    :host {
      display: inline-block;
      color: var(--fg);
    }

    label {
      display: inline-flex;
      align-items: center;
      gap: var(--space-3);
      font: inherit;
      cursor: pointer;
    }

    .track {
      position: relative;
      display: inline-flex;
      align-items: center;
      width: 38px;
      height: 22px;
      border-radius: var(--radius-full);
      border: 1px solid var(--border-strong);
      background: var(--fg-faint);
      transition:
        background var(--duration-base) var(--ease-out),
        border-color var(--duration-base) var(--ease-out);
    }

    .thumb {
      position: absolute;
      left: 2px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: var(--fg);
      box-shadow: var(--shadow-xs);
      transition:
        transform var(--duration-base) var(--ease-out),
        background var(--duration-base) var(--ease-out);
    }

    input {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      opacity: 0;
      pointer-events: none;
    }

    :host([checked]) .track {
      background: var(--accent);
      border-color: var(--accent);
    }

    :host([checked]) .thumb {
      transform: translateX(16px);
      background: var(--accent-fg);
    }

    :host(:disabled) label {
      cursor: not-allowed;
      opacity: 0.72;
    }

    input:focus-visible + .track {
      box-shadow: var(--ring-focus);
    }
  `;

  static properties = {
    checked: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
    name: { reflect: true },
    required: { type: Boolean, reflect: true },
    value: { reflect: true }
  };

  checked = false;
  disabled = false;
  name = "";
  required = false;
  value = "on";

  private defaultChecked = false;

  override connectedCallback(): void {
    super.connectedCallback();
    if (!this.hasUpdated) this.defaultChecked = this.checked;
  }

  checkValidity(): boolean {
    return this.inputElement?.checkValidity() ?? true;
  }

  override focus(options?: FocusOptions): void {
    this.inputElement?.focus(options);
  }

  reportValidity(): boolean {
    return this.inputElement?.reportValidity() ?? true;
  }

  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
  }

  formResetCallback(): void {
    this.checked = this.defaultChecked;
    this.syncFormState();
  }

  protected override render() {
    return html`
      <label part="label">
        <input
          part="control"
          .checked=${live(this.checked)}
          ?disabled=${this.effectiveDisabled}
          name=${this.name}
          ?required=${this.required}
          type="checkbox"
          value=${this.value}
          role="switch"
          @invalid=${this.handleControlInvalid}
          @input=${this.handleInput}
          @change=${this.handleChange}
        />
        <span class="track" aria-hidden="true"><span class="thumb"></span></span>
        <slot></slot>
      </label>
    `;
  }

  protected override updated(): void {
    this.syncFormState();
    this.syncControlA11y(this.inputElement);
  }

  private handleChange = (event: Event): void => {
    const input = event.currentTarget as HTMLInputElement;
    this.checked = input.checked;
    this.syncFormState();
    bridgeNativeEvent(this, event);
  };

  private handleInput = (event: InputEvent): void => {
    const input = event.currentTarget as HTMLInputElement;
    this.checked = input.checked;
    this.syncFormState();
    bridgeNativeEvent(this, event);
  };

  private syncFormState(): void {
    if (this.effectiveDisabled || !this.checked) {
      this.setFormValue(null);
    } else {
      this.setFormValue(this.value);
    }

    if (this.inputElement) {
      this.setValidityFrom(this.inputElement);
    }
  }

  private get inputElement(): HTMLInputElement | null {
    return this.renderRoot.querySelector("input");
  }
}
