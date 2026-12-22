import { css, html, LitElement } from "lit";

import { findCurrentIndexFromPath, handleLinearKeyboardNavigation } from "../shared/linear-navigation.js";

const menubarItemSelectors = ["cindor-button", "cindor-icon-button", "cindor-link", "button", "a"];

/**
 * Horizontal application menubar with roving keyboard focus.
 *
 * @slot - Menubar commands or links.
 */
export class CindorMenubar extends LitElement {
  static styles = css`
    :host {
      display: block;
      max-width: 100%;
      color: var(--fg);
    }

    .menubar {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      min-height: 2.5rem;
      max-width: 100%;
      overflow-x: auto;
      overscroll-behavior-x: contain;
      scrollbar-width: thin;
      padding: 0.1875rem;
      border: 1px solid color-mix(in srgb, var(--border-strong) 65%, var(--border));
      border-radius: var(--radius-md);
      background:
        linear-gradient(
          180deg,
          color-mix(in srgb, var(--surface-raised, var(--surface)) 88%, white 12%),
          color-mix(in srgb, var(--surface) 96%, black 4%)
        );
      box-shadow:
        inset 0 1px 0 color-mix(in srgb, white 55%, transparent),
        var(--shadow-xs);
      color: var(--fg);
    }

    ::slotted(cindor-button),
    ::slotted(cindor-icon-button) {
      --cindor-button-background: transparent;
      --cindor-button-border-color: transparent;
      --cindor-button-color: var(--fg);
      --cindor-button-gap: var(--space-1);
      --cindor-button-ghost-background: transparent;
      --cindor-button-ghost-border-color: transparent;
      --cindor-button-ghost-color: var(--fg);
      --cindor-button-hover-background: color-mix(in srgb, var(--accent) 14%, transparent);
      --cindor-button-hover-border-color: transparent;
      --cindor-button-hover-color: var(--fg);
      --cindor-button-min-height: 2.125rem;
      --cindor-button-padding-block: 0;
      --cindor-button-padding-inline: var(--space-3);
      --cindor-button-radius: calc(var(--radius-sm) + 1px);
      flex: none;
      font-size: var(--text-sm);
      font-weight: var(--weight-medium);
    }

    ::slotted(cindor-link),
    ::slotted(button),
    ::slotted(a) {
      flex: none;
      border-radius: calc(var(--radius-sm) + 1px);
      color: var(--fg);
      font-size: var(--text-sm);
      font-weight: var(--weight-medium);
      text-decoration: none;
    }

    ::slotted(button),
    ::slotted(a) {
      min-height: 2.125rem;
      padding: 0 var(--space-3);
      border: 0;
      background: transparent;
      font: inherit;
    }
  `;

  private activeItem?: HTMLElement;
  private readonly managed = new Map<HTMLElement, { role: string | null; tabindex: string | null }>();
  private readonly observer = new MutationObserver(() => this.syncItems());

  override connectedCallback(): void {
    super.connectedCallback();
    this.observer.observe(this, { attributes: true, attributeFilter: ["disabled"], childList: true, subtree: true });
    if (this.hasUpdated) this.requestUpdate();
  }

  override disconnectedCallback(): void {
    this.observer.disconnect();
    this.restoreItems();
    super.disconnectedCallback();
  }

  private restoreItems(): void {
    for (const [target, saved] of this.managed) {
      for (const [name, value] of Object.entries(saved)) {
        if (value === null) target.removeAttribute(name);
        else target.setAttribute(name, value);
      }
    }
    this.managed.clear();
  }

  private syncItems(): void {
    if (!this.isConnected) return;
    this.restoreItems();
    const items = this.menubarItems;
    if (!this.activeItem || !items.includes(this.activeItem)) this.activeItem = items[0];
    for (const item of this.allItems) {
      const button = item.shadowRoot?.querySelector("cindor-button") ?? item;
      const target = button.shadowRoot?.querySelector<HTMLElement>("button, a") ?? item;
      if (target === item && item.localName.startsWith("cindor-")) continue;
      this.managed.set(target, { role: target.getAttribute("role"), tabindex: target.getAttribute("tabindex") });
      target.setAttribute("role", "menuitem");
      target.tabIndex = item === this.activeItem ? 0 : -1;
    }
  }

  protected override render() {
    return html`
      <div class="menubar" part="menubar" @keydown=${this.handleKeyDown} @focusin=${this.handleFocusIn}>
        <slot @slotchange=${this.handleSlotChange}></slot>
      </div>
    `;
  }

  protected override updated(): void {
    this.syncA11y();
  }

  private handleFocusIn = (event: FocusEvent): void => {
    const items = this.menubarItems;
    const focused = items[findCurrentIndexFromPath(event.composedPath(), items)];
    if (focused && focused !== this.activeItem) {
      this.activeItem = focused;
      this.syncItems();
    }
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    const items = this.menubarItems;
    if (!items.length) {
      return;
    }

    handleLinearKeyboardNavigation({
      currentIndex: findCurrentIndexFromPath(event.composedPath(), items),
      event,
      items,
      nextKeys: ["ArrowRight"],
      onNavigate: (item) => this.focusItem(item),
      previousKeys: ["ArrowLeft"]
    });
  };

  private handleSlotChange = (): void => {
    this.syncA11y();
  };

  private syncA11y(): void {
    const menubar = this.menubarElement;
    if (!menubar) {
      return;
    }

    menubar.setAttribute("role", "menubar");
    queueMicrotask(() => this.syncItems());
    for (const attributeName of ["aria-label", "aria-labelledby", "aria-describedby"]) {
      const value = this.getAttribute(attributeName);
      if (value === null || value === "") {
        menubar.removeAttribute(attributeName);
      } else {
        menubar.setAttribute(attributeName, value);
      }
    }
  }

  private focusItem(item: HTMLElement | undefined): void {
    this.activeItem = item;
    this.syncItems();
    item?.focus();
  }

  private collectItems(root: Element): HTMLElement[] {
    const matchesSelf = menubarItemSelectors.some((selector) => root.matches(selector));
    if (matchesSelf) {
      return [root as HTMLElement];
    }

    return Array.from(root.children).flatMap((child) => this.collectItems(child));
  }

  private isDisabled(element: HTMLElement): boolean {
    return "disabled" in element && Boolean((element as HTMLButtonElement & { disabled?: boolean }).disabled);
  }

  private get menubarElement(): HTMLElement | null {
    return this.renderRoot.querySelector(".menubar");
  }

  private get menubarItems(): HTMLElement[] {
    return this.allItems.filter(item => !this.isDisabled(item));
  }

  private get allItems(): HTMLElement[] {
    const slot = this.renderRoot.querySelector("slot");
    const assigned = slot?.assignedElements({ flatten: true }) ?? [];
    return assigned.flatMap((element) => this.collectItems(element));
  }
}
