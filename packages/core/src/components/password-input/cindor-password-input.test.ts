import "../../register.js";

import { CindorPasswordInput } from "./cindor-password-input.js";

describe("cindor-password-input", () => {
  it.each(["cindor-password-input", "cindor-input"])("keeps %s live password values out of attributes", async tag => {
    const field = document.createElement(tag) as CindorPasswordInput;
    if (tag === "cindor-input") field.setAttribute("type", "password");
    field.value = "programmatic";
    document.body.append(field);
    await field.updateComplete;
    expect(field.hasAttribute("value")).toBe(false);
    const input = field.shadowRoot!.querySelector("input")!;
    input.value = "user-entry";
    input.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
    await field.updateComplete;
    expect(field.value).toBe("user-entry");
    expect(field.outerHTML).not.toContain("user-entry");
    field.formResetCallback();
    expect(field.value).toBe("programmatic");
    expect(field.hasAttribute("value")).toBe(false);
  });

  it("maps accessible naming attributes to internal shadow-safe references", async () => {
    const element = document.createElement("cindor-password-input") as CindorPasswordInput;
    element.setAttribute("aria-label", "Account password");
    element.setAttribute("aria-describedby", "password-help");
    document.body.innerHTML = `<div id="password-help">At least 12 characters</div>`;
    document.body.append(element);
    await element.updateComplete;

    const input = element.renderRoot.querySelector("input");
    const labelElement = input ? element.renderRoot.querySelector(`label[for="${input.id}"]`) : null;
    const describedById = input?.getAttribute("aria-describedby");
    const descriptionMirror = describedById ? element.renderRoot.querySelector(`#${describedById}`) : null;

    expect(input?.hasAttribute("aria-labelledby")).toBe(false);
    expect(labelElement?.id).toMatch(/-label$/);
    expect(describedById).toMatch(/-description$/);
    expect(labelElement?.textContent?.trim()).toBe("Account password");
    expect(descriptionMirror?.textContent?.trim()).toBe("At least 12 characters");
  });

  it("renders a native password input", async () => {
    const element = document.createElement("cindor-password-input") as CindorPasswordInput;
    element.value = "hunter2";
    document.body.append(element);
    await element.updateComplete;

    const input = element.renderRoot.querySelector("input");

    expect(input?.getAttribute("type")).toBe("password");
    expect(input?.value).toBe("hunter2");
  });

  it("toggles password visibility from the inline eye control", async () => {
    const element = document.createElement("cindor-password-input") as CindorPasswordInput;
    element.value = "hunter2";
    document.body.append(element);
    await element.updateComplete;

    const input = element.renderRoot.querySelector("input");
    const toggle = element.renderRoot.querySelector('[part="toggle"]') as HTMLButtonElement;

    expect(toggle.getAttribute("aria-label")).toBe("Show password");
    toggle.click();
    await element.updateComplete;

    expect(input?.getAttribute("type")).toBe("text");
    expect(toggle.getAttribute("aria-label")).toBe("Hide password");
    expect(element.renderRoot.querySelector('[part="toggle-icon"]')).not.toBeNull();
  });

  it("does not reveal the password when disabled", async () => {
    const element = document.createElement("cindor-password-input") as CindorPasswordInput;
    element.disabled = true;
    element.value = "hunter2";
    document.body.append(element);
    await element.updateComplete;

    const input = element.renderRoot.querySelector("input");
    const toggle = element.renderRoot.querySelector('[part="toggle"]') as HTMLButtonElement;

    toggle.click();
    await element.updateComplete;

    expect(input?.getAttribute("type")).toBe("password");
    expect(toggle.getAttribute("aria-label")).toBe("Show password");
  });

  it("updates the host value from native input events", async () => {
    const element = document.createElement("cindor-password-input") as CindorPasswordInput;
    document.body.append(element);
    await element.updateComplete;

    const input = element.renderRoot.querySelector("input") as HTMLInputElement;
    input.value = "new-secret";
    input.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
    await element.updateComplete;

    expect(element.value).toBe("new-secret");
    expect(input.value).toBe("new-secret");
  });
});
