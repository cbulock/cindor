/* global document, requestAnimationFrame, getComputedStyle */
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { createServer } from "vite";

const engine = process.env.BROWSER || "chromium";
const browser = await ({ chromium, firefox, webkit })[engine].launch({
  headless: true,
  executablePath: engine === "chromium" ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH : undefined
});
const server = await createServer({ configFile: false, appType: "custom", server: { host: "127.0.0.1", port: 0 } });
server.middlewares.use("/components", (_, response) => {
  response.setHeader("Content-Type", "text/html");
  response.end('<!doctype html><html lang="en"><title>Component checks</title><body><main></main></body></html>');
});

try {
  await server.listen();
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  await page.setViewportSize({ width: 1280, height: 900 });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(server.resolvedUrls.local[0] + "components");
  await page.evaluate(() => import("/packages/core/src/register.ts"));
  await page.evaluate(() => import("/packages/core/src/design/tokens.css"));
  async function mount(html) {
    await page.evaluate(async markup => {
      document.querySelector("main").innerHTML = markup;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, html);
  }

  const cases = {
    async "menu and toast text stays fully opaque throughout opening"() {
      await mount(`
        <div style="--duration-base: 10s; --ease-out: linear">
          <cindor-dropdown-menu open>
            <span slot="trigger">Actions</span><cindor-menu-item>Edit</cindor-menu-item>
          </cindor-dropdown-menu>
          <cindor-context-menu open>
            <button slot="trigger">Context</button><cindor-menu-item>Rename</cindor-menu-item>
          </cindor-context-menu>
          <cindor-split-button open>Save<cindor-menu-item slot="menu">Save as</cindor-menu-item></cindor-split-button>
          <cindor-toast dismissible><span>Changes saved</span></cindor-toast>
        </div>
      `);
      const surfaces = page.locator('cindor-menu.menu, cindor-toast [part="surface"]');
      assert.equal(await surfaces.count(), 4);
      // Seek to a partial frame so the check doesn't depend on when the runner takes its snapshot.
      const opacity = await surfaces.evaluateAll(elements => elements.map(surface => {
        for (const animation of surface.getAnimations()) {
          animation.pause();
          animation.currentTime = animation.effect.getTiming().duration * 0.55;
        }
        return getComputedStyle(surface).opacity;
      }));
      assert.deepEqual(opacity, ["1", "1", "1", "1"]);
      try {
        await page.emulateMedia({ reducedMotion: "reduce" });
        assert.deepEqual(await surfaces.evaluateAll(elements => elements.map(surface =>
          [getComputedStyle(surface).opacity, getComputedStyle(surface).animationName]
        )), Array(4).fill(["1", "none"]));
      } finally {
        await page.emulateMedia({ reducedMotion: "no-preference" });
      }
    },

    async "theme tokens follow the nearest provider and preserve component overrides"() {
      const samples = `<cindor-alert>Update</cindor-alert><cindor-range></cindor-range>
        <cindor-code-block>let a = 1;</cindor-code-block><cindor-json-viewer></cindor-json-viewer>
        <cindor-spinner></cindor-spinner>`;
      await mount(`<cindor-provider id="outer" theme="dark" theme-family="retro">
        ${samples}
        <cindor-provider id="inner" theme="light" theme-family="default">${samples}</cindor-provider>
      </cindor-provider>`);
      const inspect = (selector, width) => page.locator(selector).evaluate((scope, expectedWidth) => {
        const style = (tag, part, pseudo) => getComputedStyle(
          scope.querySelector(":scope > cindor-" + tag).shadowRoot.querySelector(part), pseudo
        );
        const color = token => {
          const probe = document.createElement("span");
          probe.style.color = "var(" + token + ")";
          scope.append(probe);
          const value = getComputedStyle(probe).color;
          probe.remove();
          return value;
        };
        const dark = ["dark", "retro"].includes(scope.dataset.theme);
        const background = color(dark ? "--bg" : "--surface-inverse");
        const border = color(dark ? "--border-strong" : "--border");
        const code = style("code-block", "pre");
        const json = style("json-viewer", ".surface");
        // Compare with a real border so fractional device scales snap both widths identically.
        const reference = document.createElement("span");
        reference.style.borderLeft = expectedWidth + "px solid";
        scope.append(reference);
        const stripe = getComputedStyle(reference).borderLeftWidth;
        reference.remove();
        return {
          theme: scope.dataset.theme,
          stripe: style("alert", "div").borderLeftWidth === stripe,
          customRange: style("range", "input").appearance === "none",
          pixel: style("spinner", "span", "::before").content === '""',
          glow: style("spinner", "span", "::before").filter !== "none",
          code: code.backgroundColor === background && code.borderTopColor === border && code.color === color(dark ? "--fg" : "--bg"),
          json: json.backgroundColor === background && json.borderTopColor === border
        };
      }, width);
      const checkTheme = async (selector, theme) => {
        const retro = theme.startsWith("retro");
        assert.deepEqual(await inspect(selector, retro ? 12 : 3), {
          theme, stripe: true, customRange: retro,
          pixel: retro, glow: theme === "retro", code: true, json: true
        });
      };
      await checkTheme("#outer", "retro");
      await checkTheme("#inner", "light");
      await page.locator("#outer").evaluate(el => { el.theme = "light"; });
      await page.locator("#inner").evaluate(el => { el.theme = "dark"; });
      await checkTheme("#outer", "retro-light");
      await checkTheme("#inner", "dark");
      await page.locator("#outer > cindor-alert").evaluate(el => el.style.setProperty("--cindor-alert-accent-width", "7px"));
      assert.ok((await inspect("#outer", 7)).stripe);
      assert.equal(await page.locator("#inner > cindor-code-block").evaluate(el => {
        el.style.setProperty("--cindor-code-block-background", "rgb(1, 2, 3)");
        return getComputedStyle(el.shadowRoot.querySelector("pre")).backgroundColor;
      }), "rgb(1, 2, 3)");
    },

    async "reduced motion stops both spinner styles and skeleton shimmer without hiding them"() {
      await mount(`<cindor-spinner></cindor-spinner><div data-theme="retro"><cindor-spinner></cindor-spinner></div>
        <cindor-skeleton></cindor-skeleton>`);
      const animations = () => page.evaluate(() => {
        const [round, pixel, skeleton] = [...document.querySelectorAll("cindor-spinner, cindor-skeleton")]
          .map(host => host.shadowRoot.querySelector("span"));
        return [round, pixel, skeleton].map((node, index) => {
          const style = getComputedStyle(node, index === 1 ? "::before" : null);
          if (!node.getBoundingClientRect().width || !node.getBoundingClientRect().height) return "hidden";
          return style.animationName;
        });
      });
      const moving = ["cindor-spinner-rotate", "cindor-spinner-pixel-rotate", "cindor-skeleton-pulse"];
      assert.deepEqual(await animations(), moving);
      try {
        await page.emulateMedia({ reducedMotion: "reduce" });
        assert.deepEqual(await animations(), ["none", "none", "none"]);
      } finally {
        await page.emulateMedia({ reducedMotion: "no-preference" });
      }
      assert.deepEqual(await animations(), moving);
    },

    async "reset preserves defaults after a move and restores the submitted filter model"() {
      await mount(`<form>
        <cindor-input name="input" value="a"></cindor-input>
        <cindor-textarea name="text" value="a"></cindor-textarea>
        <cindor-select name="select" value="a"><option value="a">A</option><option value="b">B</option></cindor-select>
        <cindor-checkbox name="check" checked></cindor-checkbox>
        <cindor-radio name="choice" checked></cindor-radio>
        <cindor-switch name="switch" checked></cindor-switch>
        <cindor-range name="range" value="12"></cindor-range>
        <cindor-filter-builder name="filters"></cindor-filter-builder>
      </form>`);
      const result = await page.evaluate(async () => {
        const form = document.querySelector("form");
        const filter = form.querySelector("cindor-filter-builder");
        filter.fields = [{ type: "text", value: "owner", label: "Owner" }];
        await filter.updateComplete;
        const initial = [...new FormData(form)];
        const fields = [...form.children];
        for (const field of fields) {
          if (field === filter) {
            [...field.shadowRoot.querySelectorAll("cindor-button")].find(button => button.textContent.includes("Add group")).click();
          } else if ("checked" in field) field.checked = false;
          else field.value = field.name === "range" ? 60 : "b";
          await field.updateComplete;
          form.append(field);
        }
        const edited = JSON.parse(filter.value).children.length;
        form.reset();
        const immediate = [...new FormData(form)];
        await Promise.all(fields.map(field => field.updateComplete));
        return { initial, edited, immediate, after: [...new FormData(form)], count: JSON.parse(filter.value).children.length };
      });
      assert.equal(result.edited, 2);
      assert.equal(result.count, 1);
      assert.deepEqual(result.immediate, result.initial);
      assert.deepEqual(result.after, result.initial);
    },

    async "popover exposes one trigger and toggles once for each activation"() {
      for (const tag of ["cindor-button", "button", "span"]) {
        await mount(`<cindor-popover><${tag} slot="trigger">Show</${tag}><button>Panel action</button></cindor-popover>`);
        const host = page.locator("cindor-popover");
        await host.evaluate(el => {
          el.toggles = [];
          el.addEventListener("toggle", () => el.toggles.push(el.open));
        });
        const trigger = host.locator(tag === "span" ? "summary" : tag === "button" ? '[slot="trigger"]' : "cindor-button button");
        await trigger.click();
        await host.locator(".panel").waitFor({ state: "visible" });
        await page.waitForFunction(() => document.querySelector("cindor-popover").toggles.length === 1);
        await host.getByText("Panel action").focus();
        await page.keyboard.press("Escape");
        await host.locator(".panel").waitFor({ state: "hidden" });
        await page.waitForFunction(() => document.querySelector("cindor-popover").toggles.length === 2);
        assert.ok(await trigger.evaluate(el => el.matches(":focus")));
        for (const key of ["Enter", "Space"]) {
          await page.keyboard.press(key);
          await host.locator(".panel").waitFor({ state: key === "Enter" ? "visible" : "hidden" });
          if (key === "Enter") await page.waitForFunction(() => document.querySelector("cindor-popover").toggles.length === 3);
        }
        await page.waitForFunction(() => document.querySelector("cindor-popover").toggles.length >= 4);
        assert.deepEqual(await host.evaluate(el => el.toggles), [true, false, true, false]);
      }
    },

    async "virtual rows track late data, partial scroll, viewport replacement, resize and shrink"() {
      await mount('<cindor-virtual-list height="720px" item-height="72" overscan="0"></cindor-virtual-list>');
      const list = page.locator("cindor-virtual-list");
      const populate = () => list.evaluate(el => { el.items = Array.from({ length: 100 }, (_, i) => String(i)); });
      const checkCount = count => page.waitForFunction(n =>
        document.querySelector("cindor-virtual-list").shadowRoot.querySelectorAll(".row").length === n, count);
      await populate();
      await checkCount(10);
      const viewport = list.locator(".viewport");
      assert.equal(await viewport.getAttribute("tabindex"), "0");
      await viewport.evaluate(el => { el.scrollTop = 30; });
      await checkCount(11);
      assert.equal(await list.locator(".row").last().getAttribute("aria-posinset"), "11");
      assert.equal(await list.locator(".row").last().getAttribute("aria-setsize"), "100");
      await list.evaluate(el => { el.items = []; });
      await checkCount(0);
      await populate();
      await checkCount(10);
      await list.evaluate(el => el.parentNode.append(el));
      await list.locator(".surface").evaluate(el => { el.style.height = "360px"; });
      await checkCount(5);
      await viewport.focus();
      await page.keyboard.press("PageDown");
      await page.waitForFunction(() => document.querySelector("cindor-virtual-list").shadowRoot.querySelector(".viewport").scrollTop > 0);
      await list.evaluate(el => { el.items = ["one", "two"]; });
      await checkCount(2);
    },

    async "forced colors retain visible focus for keyboard users"() {
      await page.emulateMedia({ forcedColors: "active" });
      try {
        await mount(`<button id="before">Start</button><cindor-button disabled>Disabled</cindor-button>
          <cindor-button aria-pressed="true">Save</cindor-button><cindor-input></cindor-input>
          <cindor-checkbox checked>Ready</cindor-checkbox><cindor-link href="#go">Go</cindor-link>`);
        await page.locator("#before").focus();
        for (const tag of ["button", "input", "checkbox", "link"]) {
          await page.keyboard.press("Tab");
          const focus = await page.evaluate(() => {
            const active = document.activeElement;
            const control = active.shadowRoot.activeElement;
            const style = getComputedStyle(control);
            return [active.localName, control.matches(":focus-visible"), style.outlineStyle, style.outlineWidth, style.outlineColor];
          });
          assert.deepEqual(focus.slice(0, 4), ["cindor-" + tag, true, "solid", "2px"]);
          assert.notEqual(focus[4], "rgba(0, 0, 0, 0)");
        }
      } finally {
        await page.emulateMedia({ forcedColors: "none" });
      }
    },

    async "native labels, tooltip text, controls and compact tab names resolve across shadow boundaries"() {
      await mount(`<label for="client">Customer</label><cindor-input id="client"></cindor-input>
        <cindor-tooltip text="Details"><button>Help</button></cindor-tooltip>
        <cindor-button aria-controls="target">Expand</cindor-button><div id="target"></div>
        <cindor-context-menu><button slot="trigger">Menu</button><cindor-menu-item>Edit</cindor-menu-item></cindor-context-menu>`);
      await page.locator("label[for=client]").click();
      const input = page.getByRole("textbox", { name: "Customer" });
      assert.equal(await input.count(), 1);
      assert.ok(await input.evaluate(el => el.matches(":focus")));
      await page.locator("label[for=client]").evaluate(el => { el.textContent = "Updated customer"; });
      await page.getByRole("textbox", { name: "Updated customer" }).waitFor();
      const help = page.getByRole("button", { name: "Help" });
      await help.focus();
      await page.locator('[role="tooltip"]').waitFor();
      assert.equal(await help.evaluate(el => el.getRootNode().getElementById(el.getAttribute("aria-describedby"))?.textContent), "Details");
      assert.ok(await page.locator("cindor-button[aria-controls] button").evaluate(el =>
        "ariaControlsElements" in el ? el.ariaControlsElements?.[0] === document.querySelector("#target") : el.getAttribute("aria-controls") === "target"));
      const menu = page.locator('cindor-context-menu [slot="trigger"]');
      await menu.click({ button: "right" });
      assert.equal(await menu.getAttribute("aria-expanded"), "true");
      assert.equal(await menu.getAttribute("aria-haspopup"), "menu");
      assert.equal(await menu.getAttribute("aria-controls"), null);
      await page.setViewportSize({ width: 360, height: 720 });
      try {
        await mount('<cindor-tabs><cindor-tab-panel value="a" label="Overview">One</cindor-tab-panel></cindor-tabs>'.repeat(2));
        assert.equal(await page.getByRole("tabpanel", { name: "Overview" }).count(), 2);
        const ids = await page.locator("cindor-tab-panel").evaluateAll(items => items.map(item => item.id));
        assert.equal(new Set(ids).size, 2);
      } finally {
        await page.setViewportSize({ width: 1280, height: 900 });
      }
    },

    async "rail links and buttons, lists, composite fields and the file picker are named"() {
      await mount(`<cindor-navigation-rail-item href="#home" label="Home">
        <span slot="start" aria-hidden="true">H</span>
      </cindor-navigation-rail-item><cindor-navigation-rail-item label="Settings">  </cindor-navigation-rail-item>
      <cindor-transfer-list><option>One</option></cindor-transfer-list>
      <cindor-date-time-picker aria-label="Launch time"></cindor-date-time-picker>
      <button id="before">Before</button><cindor-dropzone></cindor-dropzone><button id="after">After</button>`);
      for (const [role, name] of [["link", "Home"], ["button", "Settings"], ["listbox", "Available"], ["listbox", "Selected"], ["combobox", "Date for Launch time"]]) {
        assert.equal(await page.getByRole(role, { name, exact: true }).count(), 1, name);
      }
      assert.equal(await page.locator('input[type="time"]').getAttribute("aria-label") ??
        await page.locator("cindor-time-input label").textContent().then(text => text.trim()), "Time for Launch time");
      await page.locator("#before").focus();
      await page.keyboard.press("Tab");
      assert.ok(await page.getByRole("button", { name: "Browse file" }).evaluate(el => el.matches(":focus-visible")));
      await page.keyboard.press("Tab");
      assert.ok(await page.locator("#after").evaluate(el => el.matches(":focus")));
      await mount("<cindor-command-palette></cindor-command-palette>");
      await page.locator("cindor-command-palette").evaluate(el => {
        el.commands = [{ value: "save", label: "Save" }, { value: "open", label: "Open" }];
        el.open = true;
      });
      await page.getByRole("listbox", { name: "Command results" }).waitFor();
      await page.locator("cindor-command-palette input").focus();
      await page.keyboard.press("ArrowDown");
      assert.equal(await page.locator("cindor-command-palette [role=status]").textContent(), "Open");
    },

    async "drawer blocks background focus and restores the opener on Escape and removal"() {
      await mount(`<button id="opener">Open</button><button id="background">Outside</button>
        <cindor-drawer aria-label="Filters"><cindor-input></cindor-input><button id="last">Last</button></cindor-drawer>`);
      const drawer = page.locator("cindor-drawer");
      const opener = page.locator("#opener");
      await opener.focus();
      const open = async () => {
        await drawer.evaluate(el => { el.open = true; });
        await page.getByRole("dialog", { name: "Filters" }).waitFor();
        await page.locator("#background").evaluate(el => el.focus());
        assert.equal(await page.evaluate(() => document.activeElement.localName), "cindor-drawer");
      };
      await open();
      await page.keyboard.press("Shift+Tab");
      assert.ok(await page.locator("#last").evaluate(el => el.matches(":focus")));
      await page.keyboard.press("Tab");
      assert.ok(await drawer.locator("cindor-icon-button button").evaluate(el => el.matches(":focus")));
      await page.keyboard.press("Tab");
      assert.ok(await drawer.locator("input").evaluate(el => el.matches(":focus")));
      await page.keyboard.press("Escape");
      await page.locator("dialog").waitFor({ state: "detached" });
      assert.ok(await opener.evaluate(el => el.matches(":focus")));
      await open();
      await drawer.evaluate(el => el.remove());
      assert.ok(await opener.evaluate(el => el.matches(":focus")));
      await page.locator("#background").focus();
      assert.ok(await page.locator("#background").evaluate(el => el.matches(":focus")));
    },

    async "composites have a single keyboard target per command or tree row"() {
      await mount(`<cindor-menubar><cindor-button>File</cindor-button><button>Edit</button></cindor-menubar>
        <cindor-tree-view><cindor-tree-item label="Root" value="a"><cindor-tree-item label="Child" value="b"></cindor-tree-item></cindor-tree-item></cindor-tree-view>
        <cindor-date-picker aria-label="Release date"></cindor-date-picker>
        <cindor-kanban-board></cindor-kanban-board>`);
      const commands = page.getByRole("menuitem");
      assert.equal(await commands.count(), 2);
      await commands.first().focus();
      await page.keyboard.press("ArrowRight");
      assert.ok(await commands.last().evaluate(el => el.matches(":focus")));
      assert.deepEqual(await commands.evaluateAll(els => els.map(el => el.tabIndex)), [-1, 0]);
      const tree = page.locator("cindor-tree-view");
      const root = tree.getByRole("treeitem", { name: "Root" });
      await root.focus();
      await page.keyboard.press("ArrowRight");
      assert.equal(await tree.getByRole("treeitem").count(), 2);
      assert.equal(await tree.getByRole("button").count(), 0);
      assert.equal(await tree.locator('[role="treeitem"][tabindex="0"]').count(), 1);
      const date = page.getByRole("combobox", { name: "Release date" });
      await date.click();
      assert.equal(await date.getAttribute("aria-expanded"), "true");
      assert.ok(await date.evaluate(el => el.getRootNode().getElementById(el.getAttribute("aria-controls")) !== null));
      const toggle = page.locator('cindor-date-picker [part="toggle-button"] button');
      assert.ok(await toggle.evaluate(el => !("ariaControlsElements" in el) ||
        el.ariaControlsElements?.[0]?.localName === "cindor-calendar"));
      await page.locator("cindor-kanban-board").evaluate(el => {
        el.columns = [{ id: "todo", title: "To do", cards: [{ id: "a", title: "Review" }] }];
      });
      assert.equal(await page.locator('cindor-kanban-board [role="listitem"] > article').count(), 1);
    }
  };

  for (const [name, run] of Object.entries(cases)) {
    if (name.startsWith("forced colors") && engine !== "chromium") continue;
    try {
      await run();
      console.log("PASS", engine, name);
    } catch (error) {
      errors.push(name + ": " + error.stack);
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
