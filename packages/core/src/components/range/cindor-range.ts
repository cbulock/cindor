import { css, html } from "lit";
import { live } from "lit/directives/live.js";

import { FormAssociatedElement } from "../shared/form-associated-element.js";
import { bridgeNativeEvent } from "../shared/native-events.js";

// Keep engine-specific pseudo-elements in separate rules. Native themes revert to UA styling.
const trackStyles = css`
  height: var(--cindor-range-track-height, revert);
  border: var(--cindor-range-border, revert);
  border-radius: var(--cindor-range-radius, revert);
  box-shadow: var(--cindor-range-track-shadow, revert);
`;

const thumbStyles = css`
  inline-size: var(--cindor-range-thumb-size, revert);
  block-size: var(--cindor-range-thumb-size, revert);
  border: var(--cindor-range-border, revert);
  border-radius: var(--cindor-range-radius, revert);
  background: var(--cindor-range-thumb-background, revert);
  box-shadow: var(--cindor-range-thumb-shadow, revert);
  filter: var(--cindor-pixel-glow, revert);
`;

/**
 * @fires {Event} input - Fired as the value changes through user interaction.
 * @fires {Event} change - Fired when the user commits a value change.
 * @fires {Event} invalid - Fired when constraint validation fails. This event is cancelable and does not bubble.
 */
export class CindorRange extends FormAssociatedElement {
  static styles = css`
    :host {
      display: inline-block;
      width: var(--cindor-field-inline-size, min(100%, 320px));
      max-width: 100%;
      min-width: 0;
      color: var(--fg);
    }

    input {
      box-sizing: border-box;
      width: 100%;
      accent-color: var(--accent);
      appearance: var(--cindor-range-appearance, revert);
      height: var(--cindor-range-height, revert);
      background: var(--cindor-range-background, revert);
      cursor: var(--cindor-range-cursor, revert);
    }

    input::-webkit-slider-runnable-track {
      ${trackStyles}
      background: linear-gradient(
        to right,
        currentColor 0 var(--cindor-range-progress),
        color-mix(in srgb, currentColor 16%, transparent) var(--cindor-range-progress) 100%
      ) 0 0 / var(--cindor-range-fill-size, 0 0) no-repeat;
    }

    input::-webkit-slider-thumb {
      ${thumbStyles}
      appearance: var(--cindor-range-appearance, revert);
      margin-top: var(--cindor-range-thumb-offset, revert);
    }

    input::-moz-range-track {
      ${trackStyles}
      background: var(--cindor-range-track-background, revert);
    }

    input::-moz-range-progress {
      ${trackStyles}
      background: var(--cindor-range-progress-background, revert);
    }

    input::-moz-range-thumb {
      ${thumbStyles}
    }

    input:focus-visible {
      outline: var(--cindor-range-outline, revert);
      outline-offset: 2px;
    }

    input:disabled {
      cursor: not-allowed;
      opacity: var(--cindor-range-disabled-opacity, revert);
    }
  `;

  static properties = {
    disabled: { type: Boolean, reflect: true },
    max: { type: Number, reflect: true },
    min: { type: Number, reflect: true },
    name: { reflect: true },
    required: { type: Boolean, reflect: true },
    step: { type: Number, reflect: true },
    value: { type: Number, reflect: true }
  };

  disabled = false;
  max = 100;
  min = 0;
  name = "";
  required = false;
  step = 1;
  value = 0;

  private defaultValue = 0;

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) return;
    this.defaultValue = Number(this.getAttribute("value") ?? this.value);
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
    this.value = this.defaultValue;
    if (this.inputElement) this.inputElement.value = String(this.value);
    this.syncFormState();
  }

  protected override render() {
    return html`
      <input
        part="control"
        ?disabled=${this.effectiveDisabled}
        max=${String(this.max)}
        min=${String(this.min)}
        name=${this.name}
        ?required=${this.required}
        step=${String(this.step)}
        style=${`--cindor-range-progress:${this.progressPercent}%;`}
        type="range"
        .value=${live(String(this.value))}
        @invalid=${this.handleControlInvalid}
        @input=${this.handleInput}
        @change=${this.handleChange}
      />
    `;
  }

  protected override updated(changes: Map<PropertyKey, unknown>): void {
    const input = this.inputElement;
    // Reapply after a constraint-only update even if the live binding
    // still compares equal to the previous slider value.
    if (input && (changes.has("min") || changes.has("max") || changes.has("step"))) {
      input.value = String(this.value);
    }
    this.syncFormState();
    this.syncControlA11y(this.inputElement);
  }

  private handleInput = (event: InputEvent): void => {
    const input = event.currentTarget as HTMLInputElement;
    this.value = Number(input.value);
    this.syncFormState();
    bridgeNativeEvent(this, event);
  };

  private handleChange = (event: Event): void => {
    const input = event.currentTarget as HTMLInputElement;
    this.value = Number(input.value);
    this.syncFormState();
    bridgeNativeEvent(this, event);
  };

  private syncFormState(): void {
    const input = this.inputElement;
    if (input) this.value = Number(input.value);
    if (this.effectiveDisabled) {
      this.setFormValue(null);
      return;
    }

    this.setFormValue(String(this.value));
    if (input) this.setValidityFrom(input);
  }

  private get inputElement(): HTMLInputElement | null {
    return this.renderRoot.querySelector("input");
  }

  private get progressPercent(): number {
    const span = this.max - this.min;

    if (span <= 0) {
      return 0;
    }

    return Math.min(100, Math.max(0, ((this.value - this.min) / span) * 100));
  }
}
