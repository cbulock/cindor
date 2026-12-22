import "../../register.js";

import { CindorNumberInput } from "./cindor-number-input.js";

describe("cindor-number-input", () => {
  it("uses the native empty value for an invalid number and restores it on reset", async () => {
    const field = document.createElement("cindor-number-input") as CindorNumberInput;
    field.value = "not a number";
    field.required = true;
    document.body.append(field);
    await field.updateComplete;
    expect(field.value).toBe("");
    expect(field.checkValidity()).toBe(false);
    field.value = "4";
    await field.updateComplete;
    field.formResetCallback();
    expect(field.value).toBe("");
    expect(field.checkValidity()).toBe(false);
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("syncs host value to the native number input", async () => {
    const element = document.createElement("cindor-number-input") as CindorNumberInput;
    element.value = "42";
    element.max = "100";
    document.body.append(element);
    await element.updateComplete;

    const input = element.renderRoot.querySelector("input");

    expect(input?.value).toBe("42");
    expect(input?.getAttribute("type")).toBe("number");
  });

  it("inherits min, max, step, reset, and accessibility behavior", async () => {
    const element = document.createElement("cindor-number-input") as CindorNumberInput;
    element.setAttribute("value", "42");
    element.value = "42";
    element.min = "0";
    element.max = "100";
    element.step = "5";
    element.setAttribute("aria-label", "Build number");
    document.body.append(element);
    await element.updateComplete;

    const input = element.renderRoot.querySelector("input") as HTMLInputElement;
    const labelElement = element.renderRoot.querySelector(`label[for="${input.id}"]`) as HTMLLabelElement | null;

    expect(input.min).toBe("0");
    expect(input.max).toBe("100");
    expect(input.step).toBe("5");
    expect(input.hasAttribute("aria-labelledby")).toBe(false);
    expect(labelElement?.id).toMatch(/-label$/);
    expect(labelElement?.textContent?.trim()).toBe("Build number");

    input.value = "55";
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await element.updateComplete;

    expect(element.value).toBe("55");

    element.formResetCallback();
    await element.updateComplete;

    expect(element.value).toBe("42");
    expect(input.value).toBe("42");
  });
});
