import "../../register.js";

import { CindorRadio } from "./cindor-radio.js";

type TestInternals = Pick<ElementInternals, "setFormValue" | "setValidity">;

describe("cindor-radio", () => {
  it("shares required validity and synchronizes programmatic selection within one form", async () => {
    document.body.innerHTML = `
      <form><cindor-radio name="color" required></cindor-radio><cindor-radio name="color"></cindor-radio></form>
      <form><cindor-radio name="color" checked></cindor-radio></form>`;
    const [a, b, other] = Array.from(document.querySelectorAll<CindorRadio>("cindor-radio"));
    await Promise.all([a.updateComplete, b.updateComplete, other.updateComplete]);
    expect(a.checkValidity()).toBe(false);
    b.checked = true;
    await b.updateComplete;
    expect(a.checkValidity()).toBe(true);
    a.checked = true;
    await a.updateComplete;
    expect(b.checked).toBe(false);
    expect(other.checked).toBe(true);
    b.name = "different";
    b.checked = true;
    await b.updateComplete;
    expect(a.checked).toBe(true);
    a.checked = false;
    await a.updateComplete;
    expect(a.checkValidity()).toBe(false);
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("syncs checked state from the native radio input", async () => {
    const element = document.createElement("cindor-radio") as CindorRadio;
    const onInput = vi.fn();
    element.addEventListener("input", onInput);
    document.body.append(element);
    await element.updateComplete;

    const input = element.renderRoot.querySelector("input");
    expect(input).not.toBeNull();

    input!.checked = true;
    input!.dispatchEvent(new Event("change", { bubbles: true }));
    await element.updateComplete;

    expect(element.checked).toBe(true);
    input!.dispatchEvent(new Event("input", { bubbles: true }));
    expect(onInput).toHaveBeenCalledTimes(1);
  });

  it("forwards props and aria metadata to the native radio input", async () => {
    const element = document.createElement("cindor-radio") as CindorRadio;
    element.name = "framework";
    element.required = true;
    element.value = "react";
    element.setAttribute("aria-label", "React");
    document.body.append(element);
    await element.updateComplete;

    const input = element.renderRoot.querySelector("input") as HTMLInputElement;

    expect(input.type).toBe("radio");
    expect(input.name).toBe("framework");
    expect(input.required).toBe(true);
    expect(input.value).toBe("react");
    expect(input.getAttribute("aria-label")).toBe("React");
  });

  it("forwards the owning form id to the native radio input", async () => {
    document.body.innerHTML = `<form id="framework-form"><cindor-radio name="framework"></cindor-radio></form>`;

    const element = document.querySelector("cindor-radio") as CindorRadio;
    await element.updateComplete;

    const input = element.renderRoot.querySelector("input") as HTMLInputElement;

    expect(input.getAttribute("form")).toBe("framework-form");
  });

  it("delegates focus and validity and resets to its default checked state", async () => {
    const element = document.createElement("cindor-radio") as CindorRadio;
    const internals = {
      setFormValue: vi.fn(),
      setValidity: vi.fn()
    } satisfies TestInternals;
    (element as unknown as { internals?: TestInternals }).internals = internals;
    element.setAttribute("checked", "");
    element.checked = true;
    document.body.append(element);
    await element.updateComplete;

    const input = element.renderRoot.querySelector("input") as HTMLInputElement;
    input.checkValidity = vi.fn(() => false);
    input.reportValidity = vi.fn(() => false);
    input.focus = vi.fn();

    expect(element.checkValidity()).toBe(false);
    expect(element.reportValidity()).toBe(false);
    element.focus();
    expect(input.focus).toHaveBeenCalledTimes(1);

    input.checked = false;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await element.updateComplete;

    expect(internals.setFormValue).toHaveBeenLastCalledWith(null);

    element.formResetCallback();
    await element.updateComplete;

    expect(element.checked).toBe(true);
    expect(input.checked).toBe(true);
  });
});
