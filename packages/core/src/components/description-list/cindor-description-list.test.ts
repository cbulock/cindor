import "../../register.js";

import { CindorDescriptionList } from "./cindor-description-list.js";

describe("cindor-description-list", () => {
  it("keeps each term and definition inside the same native description list", async () => {
    const element = document.createElement("cindor-description-list") as CindorDescriptionList;
    element.innerHTML = '<cindor-description-item><span slot="term">Status</span>Ready</cindor-description-item>';
    document.body.append(element);
    await element.updateComplete;

    expect(element.renderRoot.querySelector('[part="list"] slot')).not.toBeNull();
    expect(element.firstElementChild?.shadowRoot?.querySelector("dl > dt + dd")).not.toBeNull();
  });
});
