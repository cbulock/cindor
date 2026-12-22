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
export class CindorRadio extends FormAssociatedElement {
  // Native inputs in different shadow roots cannot share a radio group.
  private static readonly groups = new WeakMap<Node, Map<string, Set<CindorRadio>>>();
  private group?: Set<CindorRadio>;
  private groupOwner?: Node;
  private groupName = "";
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
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    this.leaveGroup();
    super.disconnectedCallback();
  }

  formAssociatedCallback(): void {
    this.requestUpdate();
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
    this.syncGroup();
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
          type="radio"
          value=${this.value}
          @invalid=${this.handleControlInvalid}
          @input=${this.handleSelection}
          @change=${this.handleSelection}
          @keydown=${this.handleKeyDown}
        />
        <slot></slot>
      </label>
    `;
  }

  protected override updated(): void {
    if (!this.isConnected) return;
    const owner = this.associatedForm ?? this.getRootNode();
    if (this.groupOwner !== owner || this.groupName !== this.name) {
      this.leaveGroup();
      if (this.name) {
        const groups = CindorRadio.groups.get(owner) ?? new Map<string, Set<CindorRadio>>();
        CindorRadio.groups.set(owner, groups);
        this.groupOwner = owner;
        this.groupName = this.name;
        this.group = groups.get(this.name) ?? new Set<CindorRadio>();
        groups.set(this.name, this.group);
        this.group.add(this);
      }
    }
    this.syncGroup();
    this.syncControlA11y(this.inputElement);
  }

  private leaveGroup(): void {
    if (!this.group || !this.groupOwner) return;
    this.group.delete(this);
    if (this.group.size === 0) CindorRadio.groups.get(this.groupOwner)?.delete(this.groupName);
    else this.group.values().next().value?.syncGroup();
    this.group = undefined;
    this.groupOwner = undefined;
  }

  private handleSelection = (event: Event): void => {
    const input = event.currentTarget as HTMLInputElement;
    this.checked = input.checked;
    this.syncGroup();
    bridgeNativeEvent(this, event);
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || !this.group) return;
    const direction = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!direction) return;
    event.preventDefault();
    const enabled = this.enabledMembers();
    const target = enabled[(enabled.indexOf(this) + direction + enabled.length) % enabled.length];
    target?.focus();
    target?.inputElement?.click();
  };

  private get members(): CindorRadio[] {
    return this.group ? Array.from(this.group) : [this];
  }

  private enabledMembers(): CindorRadio[] {
    return this.members.filter(item => !item.effectiveDisabled)
      .sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  }

  private syncGroup(): void {
    const members = this.members;
    const enabled = this.enabledMembers();
    if (this.checked) {
      for (const member of members) {
        if (member !== this) member.checked = false;
      }
    }
    const selected = enabled.find(member => member.checked);
    const required = enabled.some(member => member.required);
    for (const member of members) {
      const input = member.shadowRoot?.querySelector("input");
      if (!input) continue;
      input.checked = member.checked;
      input.tabIndex = member === (selected ?? enabled[0]) ? 0 : -1;
      // An unchecked shadow input would otherwise fail its own required
      // constraint even after another member satisfied the group.
      input.required = !member.effectiveDisabled && required && (!selected || member === selected);
      member.setFormValue(member === selected ? member.value : null);
      if (input.willValidate) member.setValidityFrom(input);
      else member.internals?.setValidity?.({});
    }
  }

  private get inputElement(): HTMLInputElement | null {
    return this.renderRoot.querySelector("input");
  }
}
