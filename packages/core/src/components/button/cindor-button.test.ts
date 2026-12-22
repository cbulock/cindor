import "../../register.js";

import { CindorButton } from "./cindor-button.js";

describe("cindor-button", () => {
  it.each(["submit", "reset"])("honors cancellation of %s on the host and its ancestors", async type => {
    document.body.innerHTML = `<form><cindor-button type="${type}">Act</cindor-button></form>`;
    const host = document.querySelector("cindor-button") as CindorButton;
    await host.updateComplete;
    const form = document.querySelector("form")!;
    const action = vi.fn();
    form.requestSubmit = form.reset = action;
    host.addEventListener("click", event => event.preventDefault(), { once: true });
    host.click();
    form.addEventListener("click", event => event.preventDefault(), { once: true });
    host.click();
    expect(action).not.toHaveBeenCalled();
    host.click();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("renders a native button and forwards text content", async () => {
    const element = document.createElement("cindor-button") as CindorButton;
    element.textContent = "Save";
    document.body.append(element);
    await element.updateComplete;

    const button = element.renderRoot.querySelector("button");
    const slot = element.renderRoot.querySelector("slot");

    expect(button).not.toBeNull();
    expect(slot).not.toBeNull();
    expect(element.textContent?.trim()).toBe("Save");
    expect(button?.getAttribute("type")).toBe("button");
  });

  it("renders named icon slots and forwards aria labels", async () => {
    const element = document.createElement("cindor-button") as CindorButton;
    element.setAttribute("aria-label", "Upload file");
    element.innerHTML = `
      <cindor-icon slot="start-icon" name="upload"></cindor-icon>
      Upload
      <cindor-icon slot="end-icon" name="chevron-right"></cindor-icon>
    `;
    document.body.append(element);
    await element.updateComplete;

    const button = element.renderRoot.querySelector("button");
    const startSlot = element.renderRoot.querySelector('slot[name="start-icon"]');
    const endSlot = element.renderRoot.querySelector('slot[name="end-icon"]');

    expect(button?.getAttribute("aria-label")).toBe("Upload file");
    expect(startSlot).not.toBeNull();
    expect(endSlot).not.toBeNull();
  });

  it("mirrors external aria references into shadow-safe button nodes", async () => {
    document.body.innerHTML = `
      <span id="button-label">Upload file</span>
      <span id="button-help">Creates a new upload job</span>
    `;

    const element = document.createElement("cindor-button") as CindorButton;
    element.setAttribute("aria-labelledby", "button-label");
    element.setAttribute("aria-describedby", "button-help");
    document.body.append(element);
    await element.updateComplete;

    const button = element.renderRoot.querySelector("button") as HTMLButtonElement;
    const labelledById = button.getAttribute("aria-labelledby");
    const describedById = button.getAttribute("aria-describedby");

    expect(labelledById).toMatch(/-label$/);
    expect(describedById).toMatch(/-description$/);
    expect(element.renderRoot.querySelector(`#${labelledById ?? ""}`)?.textContent).toBe("Upload file");
    expect(element.renderRoot.querySelector(`#${describedById ?? ""}`)?.textContent).toBe("Creates a new upload job");
  });

  it("forwards popup relationship attributes to the native button", async () => {
    const element = document.createElement("cindor-button") as CindorButton;
    element.setAttribute("aria-controls", "popup-panel");
    element.setAttribute("aria-expanded", "true");
    element.setAttribute("aria-haspopup", "menu");
    document.body.append(element);
    await element.updateComplete;

    const button = element.renderRoot.querySelector("button") as HTMLButtonElement;

    expect(button.getAttribute("aria-controls")).toBe("popup-panel");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
  });

  it("submits its owning form when clicked without an explicit type", async () => {
    document.body.innerHTML = `<form><cindor-button>Save</cindor-button></form>`;

    const form = document.querySelector("form") as HTMLFormElement;
    const requestSubmit = vi.fn();
    form.requestSubmit = requestSubmit;

    const element = document.querySelector("cindor-button") as CindorButton;
    await element.updateComplete;

    const button = element.renderRoot.querySelector("button") as HTMLButtonElement;

    button.click();

    expect(button.type).toBe("submit");
    expect(button.getAttribute("form")).toBe(form.id);
    expect(requestSubmit).toHaveBeenCalledTimes(1);
  });

  it("resets its owning form when configured as a reset button", async () => {
    document.body.innerHTML = `<form><cindor-button type="reset">Reset</cindor-button></form>`;

    const form = document.querySelector("form") as HTMLFormElement;
    const reset = vi.fn();
    form.reset = reset;

    const element = document.querySelector("cindor-button") as CindorButton;
    await element.updateComplete;

    const button = element.renderRoot.querySelector("button") as HTMLButtonElement;

    button.click();

    expect(button.type).toBe("reset");
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("does not submit its owning form when configured as a plain button", async () => {
    document.body.innerHTML = `<form><cindor-button type="button">Cancel</cindor-button></form>`;

    const form = document.querySelector("form") as HTMLFormElement;
    const requestSubmit = vi.fn();
    form.requestSubmit = requestSubmit;

    const element = document.querySelector("cindor-button") as CindorButton;
    await element.updateComplete;

    const button = element.renderRoot.querySelector("button") as HTMLButtonElement;

    button.click();

    expect(button.type).toBe("button");
    expect(requestSubmit).not.toHaveBeenCalled();
  });

  it("does not submit when disabled", async () => {
    document.body.innerHTML = `<form><cindor-button disabled>Save</cindor-button></form>`;

    const form = document.querySelector("form") as HTMLFormElement;
    const requestSubmit = vi.fn();
    form.requestSubmit = requestSubmit;

    const element = document.querySelector("cindor-button") as CindorButton;
    await element.updateComplete;

    const button = element.renderRoot.querySelector("button") as HTMLButtonElement;

    button.click();

    expect(requestSubmit).not.toHaveBeenCalled();
  });

  it("submits the explicit target form instead of a nearby ancestor form", async () => {
    document.body.innerHTML = `
      <form id="ancestor-form">
        <div>
          <cindor-button form="target-form">Save</cindor-button>
        </div>
      </form>
      <form id="target-form"></form>
    `;

    const ancestorForm = document.getElementById("ancestor-form") as HTMLFormElement;
    const targetForm = document.getElementById("target-form") as HTMLFormElement;
    const ancestorSubmit = vi.fn();
    const targetSubmit = vi.fn();
    ancestorForm.requestSubmit = ancestorSubmit;
    targetForm.requestSubmit = targetSubmit;

    const element = document.querySelector("cindor-button") as CindorButton;
    await element.updateComplete;

    const button = element.renderRoot.querySelector("button") as HTMLButtonElement;

    button.click();

    expect(button.getAttribute("form")).toBe("target-form");
    expect(ancestorSubmit).not.toHaveBeenCalled();
    expect(targetSubmit).toHaveBeenCalledTimes(1);
  });

  it("defaults to a plain button outside forms", async () => {
    const element = document.createElement("cindor-button") as CindorButton;
    element.textContent = "Open";
    document.body.append(element);
    await element.updateComplete;

    const button = element.renderRoot.querySelector("button") as HTMLButtonElement;

    expect(button.type).toBe("button");
    expect(button.getAttribute("form")).toBeNull();
  });
});
