import "../../register.js";

import { CindorTimeline } from "./cindor-timeline.js";

describe("cindor-timeline", () => {
  it("exposes the timeline and its items as a list", async () => {
    const element = document.createElement("cindor-timeline") as CindorTimeline;
    element.innerHTML = "<cindor-timeline-item>Deployed</cindor-timeline-item>";
    document.body.append(element);
    await element.updateComplete;

    expect(element.renderRoot.querySelector('[role="list"]')).not.toBeNull();
    expect(element.firstElementChild?.getAttribute("role")).toBe("listitem");
  });
});
