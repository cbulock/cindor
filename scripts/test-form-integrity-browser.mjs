/* global document, requestAnimationFrame */
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const engine = process.env.BROWSER || "chromium";
const browser = await ({ chromium, firefox, webkit })[engine].launch({
  headless: true,
  executablePath: engine === "chromium" ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH : undefined
});
const server = await createServer({ configFile: false, appType: "custom", server: { host: "127.0.0.1", port: 0 } });
server.middlewares.use("/forms", (_, response) => {
  response.setHeader("Content-Type", "text/html");
  response.end('<!doctype html><html lang="en"><title>Form checks</title><body><main></main></body></html>');
});

try {
  await server.listen();
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(server.resolvedUrls.local[0] + "forms");
  await page.evaluate(() => import("/packages/core/src/register.ts"));
  async function mount(html) {
    await page.evaluate(async markup => {
      document.querySelector("main").innerHTML = markup;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, html);
  }

  const cases = {
    async "form ownership, native submitters and reset"() {
      for (const nested of [false, true]) {
        const fields = `<input name="tag" value="first"><cindor-form-row>
          <cindor-input name="tag" value="second"></cindor-input>
          <input name="ignored" value="skip" disabled><input name="other" form="external" value="elsewhere">
          <button type="submit">Save</button><cindor-button type="submit">Publish</cindor-button>
        </cindor-form-row>`;
        await mount(`<form id="external"></form><cindor-form>${nested ? "<form>" + fields + "</form>" : fields}</cindor-form>`);
        const result = await page.evaluate(async () => {
          const host = document.querySelector("cindor-form");
          const form = host.querySelector("form");
          const input = host.querySelector("cindor-input");
          const submissions = [];
          host.addEventListener("submit", event => {
            event.preventDefault();
            submissions.push([event.submitter?.textContent ?? null, ...new FormData(form).getAll("tag")]);
          });
          host.addEventListener("formdata", event => event.formData.append("source", "host"));
          const data = [...new FormData(form)];
          host.querySelector("button").click();
          input.value = "edited";
          await input.updateComplete;
          host.querySelector("cindor-button").click();
          host.reset();
          await input.updateComplete;
          return { data, submissions, reset: input.value, external: [...new FormData(document.querySelector("#external"))] };
        });
        assert.deepEqual(result, {
          data: [["tag", "first"], ["tag", "second"], ["source", "host"]],
          submissions: [["Save", "first", "second"], [null, "first", "edited"]],
          reset: "second", external: [["other", "elsewhere"]]
        });
      }
      await mount('<cindor-form><div></div></cindor-form>');
      assert.deepEqual(await page.evaluate(async () => {
        const host = document.querySelector("cindor-form");
        host.querySelector("div").innerHTML = '<input name="late" value="added"><cindor-input name="also" value="ready"></cindor-input>';
        await host.querySelector("cindor-input").updateComplete;
        host.description = "Updated";
        await host.updateComplete;
        return [...new FormData(host.querySelector("form"))];
      }), [["late", "added"], ["also", "ready"]]);

      await mount(`<cindor-form>
        <cindor-input name="title" required></cindor-input>
        <cindor-file-input name="attachment"></cindor-file-input>
        <cindor-button type="submit">Save</cindor-button>
      </cindor-form>`);
      await page.evaluate(() => {
        const host = document.querySelector("cindor-form");
        host.addEventListener("submit", event => {
          event.preventDefault();
          const data = new FormData(host.querySelector("form"));
          host.dataset.entries = JSON.stringify([data.get("title"), data.get("attachment")?.name]);
        });
      });
      await page.locator("cindor-form > cindor-button button").click();
      assert.equal(await page.locator("cindor-form").getAttribute("data-entries"), null);
      await page.locator("input[type=file]").setInputFiles({
        name: "example.txt", mimeType: "text/plain", buffer: Buffer.from("example")
      });
      await page.locator("cindor-input input").fill("Report");
      await page.locator("cindor-input input").press("Enter");
      assert.equal(await page.locator("cindor-form").getAttribute("data-entries"), '["Report","example.txt"]');
    },

    async "radio group ownership, validity, keyboard and reset"() {
      await mount(`<form id="plans">
        <cindor-radio name="plan" value="one" required>One</cindor-radio>
        <cindor-radio name="plan" value="skip" disabled>Skip</cindor-radio>
        <cindor-radio name="plan" value="two" required>Two</cindor-radio>
      </form><form id="other"><cindor-radio name="plan" value="other" checked>Other</cindor-radio></form>`);
      const state = () => page.evaluate(() => {
        const form = document.querySelector("#plans");
        return [form.checkValidity(), ...new FormData(form).getAll("plan"), ...new FormData(document.querySelector("#other")).getAll("plan")];
      });
      assert.deepEqual(await state(), [false, "other"]);
      const inputs = page.locator("#plans cindor-radio input");
      await inputs.first().click();
      assert.deepEqual(await state(), [true, "one", "other"]);
      await inputs.last().click();
      assert.deepEqual(await state(), [true, "two", "other"]);
      await inputs.last().press("ArrowLeft");
      assert.deepEqual(await state(), [true, "one", "other"]);
      await page.evaluate(() => { document.querySelector("#plans").reset(); });
      assert.deepEqual(await state(), [false, "other"]);
      await mount(`<form id="plans"><cindor-radio name="plan" required checked value="a">A</cindor-radio>
        <cindor-radio name="plan" value="b">B</cindor-radio></form>
        <form id="other"><cindor-radio name="plan" value="c" form="plans">C</cindor-radio></form>`);
      await page.locator("#other input").click();
      assert.deepEqual(await state(), [true, "c"]);
      await page.evaluate(() => { document.querySelector("#plans").reset(); });
      assert.deepEqual(await state(), [true, "a"]);
    },

    async "disabled fieldsets and canceled button actions"() {
      await mount(`<form><fieldset disabled>
        <legend><cindor-button type="submit">Allowed</cindor-button></legend>
        <cindor-button type="submit">Save</cindor-button>
        <cindor-button type="reset">Reset</cindor-button>
      </fieldset></form>`);
      await page.evaluate(() => {
        const form = document.querySelector("form");
        for (const action of ["submit", "reset"]) {
          form.addEventListener(action, event => {
            event.preventDefault();
            form.dataset.actions = (form.dataset.actions || "") + action;
          });
        }
        const buttons = form.querySelectorAll("cindor-button");
        buttons[1].click();
        buttons[2].click();
      });
      const actions = () => page.locator("form").first().getAttribute("data-actions");
      assert.equal(await actions(), null);
      await page.locator("legend cindor-button button").click();
      assert.equal(await actions(), "submit");
      await page.evaluate(() => {
        document.querySelector("fieldset").disabled = false;
        document.querySelector("form").addEventListener("click", event => event.preventDefault(), { once: true });
        document.querySelector('cindor-button[type="reset"]').addEventListener("click", event => event.preventDefault(), { once: true });
      });
      const save = page.locator("fieldset > cindor-button[type=submit] button");
      const reset = page.locator("fieldset > cindor-button[type=reset] button");
      await save.click();
      await reset.click();
      assert.equal(await actions(), "submit");
      await save.press("Enter");
      await reset.click();
      assert.equal(await actions(), "submitsubmitreset");
    },

    async "canonical submitted values"() {
      await mount(`<form><cindor-number-input name="count" value="oops"></cindor-number-input>
        <cindor-range name="level" min="0" max="10" value="45"></cindor-range>
        <cindor-date-input name="date" value="2024-02-31"></cindor-date-input></form>`);
      const values = () => page.evaluate(() => {
        const form = document.querySelector("form");
        const data = new FormData(form);
        return [...form.children].map(el => [el.shadowRoot.querySelector("input").value, String(el.value), data.get(el.name)]);
      });
      const initial = await values();
      assert.deepEqual(initial.slice(0, 2), [["", "", ""], ["10", "10", "10"]]);
      assert.deepEqual(initial[2], Array(3).fill(initial[2][0]));
      await page.evaluate(() => {
        document.querySelector("cindor-number-input").value = "25";
        const range = document.querySelector("cindor-range");
        range.max = 5;
        range.step = 2;
      });
      const updated = await values();
      assert.deepEqual(updated[0], ["25", "25", "25"]);
      assert.deepEqual(updated[1], ["4", "4", "4"]);
    },

    async "password serialization and submission"() {
      for (const markup of ['<cindor-password-input name="pw"></cindor-password-input>', '<cindor-input type="password" name="pw"></cindor-input>']) {
        await mount("<form>" + markup + "</form>");
        await page.locator("input").fill("sample-only");
        if (markup.startsWith("<cindor-password")) await page.locator("button.toggle").click();
        const result = await page.evaluate(() => {
          const form = document.querySelector("form");
          const field = form.firstElementChild;
          const submitted = new FormData(form).get("pw");
          const serialized = form.outerHTML.includes("sample-only");
          form.reset();
          return [submitted, serialized, field.value, new FormData(form).get("pw")];
        });
        assert.deepEqual(result, ["sample-only", false, "", ""]);
      }
    }
  };

  for (const [name, run] of Object.entries(cases)) {
    try {
      await run();
      console.log("PASS", engine, name);
    } catch (error) {
      errors.push(name + ": " + error.message);
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
