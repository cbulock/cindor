import { css, html } from "lit";
import { ifDefined } from "lit/directives/if-defined.js";
import { live } from "lit/directives/live.js";

import { FormAssociatedElement } from "../shared/form-associated-element.js";
import { bridgeNativeEvent } from "../shared/native-events.js";

/**
 * @fires {Event} input - Fired as the value changes through user interaction.
 * @fires {Event} change - Fired when the user commits a value change.
 * @fires {Event} invalid - Fired when constraint validation fails. This event is cancelable and does not bubble.
 */
export class CindorCheckbox extends FormAssociatedElement {
  static styles = css`
    :host {
      display: inline-block;
      color: var(--fg);
    }

    label {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font: inherit;
      cursor: pointer;
    }

    input {
      width: 16px;
      height: 16px;
      margin: 0;
      accent-color: var(--accent);
    }

    :host(:disabled) label {
      cursor: not-allowed;
      opacity: 0.72;
    }

    input:focus-visible {
      outline: 2px solid transparent;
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
          form=${ifDefined(this.associatedFormId)}
          name=${this.name}
          ?required=${this.required}
          type="checkbox"
          value=${this.value}
          @invalid=${this.handleControlInvalid}
          @input=${this.handleInput}
          @change=${this.handleChange}
        />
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
