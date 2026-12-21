import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const npmCli = process.env.npm_execpath;
const consumerNode = process.env.CINDOR_CONSUMER_NODE || process.execPath;
assert.ok(npmCli, "Run this check using npm run test:packages.");
const temporaryRoot = join(root, ".tmp");
mkdirSync(temporaryRoot, { recursive: true });
const temporaryDirectory = mkdtempSync(join(temporaryRoot, "package-consumers-"));

function npm(args, cwd = root) {
  return execFileSync(process.execPath, [npmCli, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function checkManifest(consumer) {
  const packages = join(consumer, "node_modules");
  const core = join(packages, "cindor-ui-core");
  const read = file => JSON.parse(readFileSync(join(core, file), "utf8"));
  const { modules } = read(read("package.json").customElements);
  const { components } = read("component-docs.json");
  const tags = components.map(component => component.tagName).sort();
  const tagged = modules.flatMap(module => (module.declarations ?? [])
    .filter(declaration => declaration.tagName)
    .map(declaration => {
      assert.equal(declaration.customElement, true, declaration.tagName);
      return { tag: declaration.tagName, name: declaration.name, path: module.path };
    }));
  const definitions = modules.flatMap(module => module.exports ?? []).filter(entry => entry.kind === "custom-element-definition");
  assert.deepEqual(tagged.map(entry => entry.tag).sort(), tags, "Every documented tag must have one declaration");
  assert.deepEqual(definitions.map(entry => entry.name).sort(), tags, "Every documented tag must have one definition");
  for (const { tag, name, path } of tagged) {
    assert.equal(name, components.find(component => component.tagName === tag).className);
    assert.deepEqual(definitions.find(entry => entry.name === tag).declaration, { name, module: path });
  }
  const checkPath = file => {
    const target = resolve(core, file);
    assert.ok(target.startsWith(core + sep) && statSync(target).isFile(), "Missing packed manifest path " + file);
  };
  for (const module of modules) {
    checkPath(module.path);
    for (const entry of module.exports ?? []) {
      if (entry.kind === "custom-element-definition") {
        assert.equal(module.path, "dist/register/" + entry.name.slice("cindor-".length) + ".js");
      }
      if (entry.declaration?.module) checkPath(entry.declaration.module);
    }
    for (const declaration of module.declarations ?? []) {
      if (declaration.superclass?.module) checkPath(declaration.superclass.module);
      for (const member of [...declaration.members ?? [], ...declaration.attributes ?? [], ...declaration.events ?? []]) {
        if (member.inheritedFrom?.module) checkPath(member.inheritedFrom.module);
      }
    }
  }
  for (const directory of ["cindor-ui-core/dist/register", "cindor-ui-react/dist/components", "cindor-ui-vue/dist/components"]) {
    const entries = readdirSync(join(packages, directory)).filter(file => file.endsWith(".js"));
    assert.deepEqual(entries.map(file => "cindor-" + file.slice(0, -3)).sort(), tags, directory);
  }
  return tagged;
}

try {
  const tarballs = ["core", "react", "vue"].map((name) => {
    const packed = JSON.parse(npm(["pack", `./packages/${name}`, "--json", "--pack-destination", temporaryDirectory]));
    return join(temporaryDirectory, packed[0].filename);
  });
  const consumer = join(temporaryDirectory, "consumer");
  mkdirSync(consumer);
  const dependencies = Object.fromEntries(["react", "react-dom", "vue", "typescript", "@types/react", "@types/react-dom"].map((name) => [
    name, JSON.parse(readFileSync(join(root, "node_modules", name, "package.json"), "utf8")).version
  ]));
  writeFileSync(join(consumer, "package.json"), JSON.stringify({ private: true, type: "module", dependencies }));
  npm(["install", "--ignore-scripts", "--no-audit", "--no-fund", "--package-lock=false", "--prefer-offline", ...tarballs], consumer);
  assert.ok(realpathSync(join(consumer, "node_modules", "cindor-ui-core")).startsWith(consumer), "Test must use packed packages, not workspace links.");
  const tagged = checkManifest(consumer);
  const selective = join(consumer, "manifest.mjs");
  writeFileSync(selective, `
    import assert from "node:assert/strict";
    for (const { tag, name, path } of ${JSON.stringify(tagged)}) {
      const module = await import("cindor-ui-core/" + path.slice("dist/".length, -3));
      assert.ok(module[name], path);
      await import("cindor-ui-core/register/" + tag.slice("cindor-".length));
      assert.equal(customElements.get(tag), module[name], tag);
    }
  `);
  execFileSync(consumerNode, [selective], { cwd: consumer, stdio: "inherit" });
  console.log(`Verified ${tagged.length} packed manifest declarations and selective registrations.`);

  for (const [first, entry] of ["require", "import"].flatMap((mode) => ["cindor-ui-core", "cindor-ui-react", "cindor-ui-vue"].map((name) => [mode, name]))) {
    const runtime = `
      import assert from 'node:assert/strict';
      import { createRequire } from 'node:module';
      const require = createRequire(import.meta.url);
      const names = [...new Set([${JSON.stringify(entry)}, 'cindor-ui-core', 'cindor-ui-core/register', 'cindor-ui-core/components/button/cindor-button', 'cindor-ui-react', 'cindor-ui-vue'])];
      const loaded = {};
      for (const name of names) {
        const first = ${JSON.stringify(first)} === 'require' ? require(name) : await import(name);
        const second = ${JSON.stringify(first)} === 'require' ? await import(name) : require(name);
        loaded[name] = first;
        if (name.startsWith('cindor-ui-core')) {
          for (const key of Object.keys(first).filter(key => key !== '__esModule' && key !== 'default')) assert.equal(first[key], second[key], name + ': ' + key + ' must share identity');
        }
        if (name === 'cindor-ui-react' || name === 'cindor-ui-vue') assert.ok(first.CindorButton && second.CindorButton);
      }
      for (const framework of ['cindor-ui-react', 'cindor-ui-vue']) {
        const expected = ${JSON.stringify(tagged.map(item => item.name).sort())};
        assert.deepEqual(Object.keys(loaded[framework]).filter(key => key.startsWith('Cindor')).sort(), expected);
        const path = framework + '/components/tree-grid';
        assert.ok((await import(path)).CindorTreeGrid);
        assert.ok(require(path).CindorTreeGrid);
      }
      assert.equal(loaded['cindor-ui-core'].CindorButton, loaded['cindor-ui-core/components/button/cindor-button'].CindorButton);
      assert.equal(customElements.get('cindor-button'), loaded['cindor-ui-core'].CindorButton);
      loaded['cindor-ui-core/register'].registerCindorUi();
      for (const { tag, name } of ${JSON.stringify(tagged)}) {
        assert.ok(loaded['cindor-ui-core'][name], name);
        assert.equal(customElements.get(tag), loaded['cindor-ui-core'][name], tag);
      }
      console.log(${JSON.stringify(`${first}-first ${entry}`)} + ' consumer passed on ' + process.version);
    `;
    const runtimePath = join(consumer, `${first}-${entry}.mjs`);
    writeFileSync(runtimePath, runtime);
    process.stdout.write(execFileSync(consumerNode, [runtimePath], { cwd: consumer, encoding: "utf8" }));
  }

  const typeSource = `
    import { CindorButton as CoreButton } from 'cindor-ui-core';
    import { CindorButton as DirectButton } from 'cindor-ui-core/components/button/cindor-button';
    import { CindorButton as ReactButton } from 'cindor-ui-react';
    import { CindorButton as VueButton } from 'cindor-ui-vue';
    import type { ComponentProps } from 'react';
    const direct: typeof CoreButton = DirectButton;
    const props: ComponentProps<typeof ReactButton> = { disabled: true };
    import { CindorTreeGrid as ReactTree } from 'cindor-ui-react/components/tree-grid';
    import { CindorTreeGrid as VueTree } from 'cindor-ui-vue/components/tree-grid';
    const tree: ComponentProps<typeof ReactTree> = {
      rows: [{ id: '1' }], expandedRowIds: ['1'], columns: [{ key: 'id', label: 'ID' }],
      onRowToggle: event => { const expanded: boolean = event.detail.expanded; void expanded; }
    };
    const vueTree: InstanceType<typeof VueTree>['$props'] = { rows: tree.rows, columns: tree.columns, expandedRowIds: ['1'] };
    void [direct, props, VueButton, tree, vueTree];
  `;
  writeFileSync(join(consumer, "consumer.mts"), typeSource);
  writeFileSync(join(consumer, "consumer.cts"), typeSource + `
    import core = require('cindor-ui-core');
    import react = require('cindor-ui-react');
    import vue = require('cindor-ui-vue');
    const sameCore: typeof CoreButton = core.CindorButton;
    void [sameCore, react.CindorButton, vue.CindorButton];
  `);
  execFileSync(process.execPath, [join(consumer, "node_modules/typescript/bin/tsc"), "--noEmit", "--strict", "--skipLibCheck", "--target", "ES2022", "--module", "NodeNext", "--moduleResolution", "NodeNext", "consumer.mts", "consumer.cts"], { cwd: consumer, stdio: "inherit" });
  console.log("Packed ESM and CommonJS runtime/type consumers passed.");
} finally {
  assert.equal(dirname(temporaryDirectory), temporaryRoot);
  rmSync(temporaryDirectory, { recursive: true, force: true });
}
