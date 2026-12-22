import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { dirname, posix, resolve } from "node:path";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "..");
const coreDir = resolve(repoRoot, "packages", "core");
const registerPath = resolve(coreDir, "src", "register.ts");
const customElementsManifestPath = resolve(coreDir, "custom-elements.json");
const componentDocsPath = resolve(coreDir, "component-docs.json");
const cemCommand = process.platform === "win32"
  ? resolve(repoRoot, "node_modules", ".bin", "cem.cmd")
  : resolve(repoRoot, "node_modules", ".bin", "cem");

execSync(`"${cemCommand}" analyze --litelement --globs "packages/core/src/components/**/cindor-*.ts" --outdir "packages/core"`, {
  cwd: repoRoot,
  shell: process.platform === "win32",
  stdio: "inherit"
});

const manifest = JSON.parse(readFileSync(customElementsManifestPath, "utf8"));
manifest.modules = manifest.modules.filter(module => !module.path.endsWith(".stories.ts"));
sanitizeManifest(manifest);
const tagByClassName = parseRegisterDefinitions(readFileSync(registerPath, "utf8"));
const typeAliasesByModule = collectTypeAliases(manifest.modules ?? []);

const components = [];

for (const moduleDoc of manifest.modules ?? []) {
  const declarations = Array.isArray(moduleDoc.declarations) ? moduleDoc.declarations : [];

  for (const declaration of declarations) {
    if (declaration.kind !== "class") {
      continue;
    }

    const tagName = tagByClassName.get(declaration.name);
    if (declaration.tagName && declaration.tagName !== tagName) {
      throw new Error(`Tag for ${declaration.name} disagrees with register.ts: ${declaration.tagName}`);
    }
    if (!tagName) {
      continue;
    }
    declaration.tagName = tagName;
    declaration.customElement = true;

    const aliases = typeAliasesByModule.get(moduleDoc.path) ?? new Map();
    const moduleSource = readFileSync(resolve(repoRoot, moduleDoc.path), "utf8");
    const members = Array.isArray(declaration.members) ? declaration.members : [];
    const attributes = Array.isArray(declaration.attributes) ? declaration.attributes : [];
    const events = Array.isArray(declaration.events) ? declaration.events : [];
    const slots = mergeSlots(Array.isArray(declaration.slots) ? declaration.slots : [], parseSlotsFromSource(moduleSource));

    const publicFields = members.filter((member) => member.kind === "field" && member.privacy !== "private" && member.privacy !== "protected");
    const propertyDocs = publicFields.map((member) => {
      const attribute = attributes.find((entry) => entry.fieldName === member.name || entry.name === member.attribute);
      const resolvedType = resolveType(member.type?.text, aliases);

      return {
        attributeName: attribute?.name ?? member.attribute ?? null,
        defaultValue: member.default ?? attribute?.default ?? null,
        description: member.description || attribute?.description || "",
        name: member.name,
        reflects: Boolean(member.reflects),
        type: resolvedType.text,
        values: resolvedType.values
      };
    });

    const methodDocs = members
      .filter((member) => member.kind === "method" && member.privacy !== "private" && member.privacy !== "protected" && !isLifecycleMethod(member.name))
      .map((member) => ({
        description: member.description || "",
        name: member.name,
        parameters: (member.parameters ?? []).map((parameter) => ({
          name: parameter.name,
          optional: Boolean(parameter.optional),
          type: parameter.type?.text ?? null
        })),
        returnType: member.return?.type?.text ?? null
      }));

    const eventDocs = events.map((eventDoc) => {
      const resolvedType = resolveType(eventDoc.type?.text, aliases);

      return {
        description: eventDoc.description || "",
        name: eventDoc.name,
        type: resolvedType.text,
        values: resolvedType.values
      };
    });

    const slotDocs = slots.map((slotDoc) => ({
      description: slotDoc.description || "",
      name: slotDoc.name || "default"
    }));

    components.push({
      className: declaration.name,
      description: declaration.description || "",
      modulePath: moduleDoc.path,
      properties: propertyDocs,
      methods: methodDocs,
      events: eventDocs,
      slots: slotDocs,
      summary: declaration.summary || "",
      tagName
    });
  }
}

components.sort((left, right) => left.tagName.localeCompare(right.tagName));
if (new Set(components.map(component => component.tagName)).size !== tagByClassName.size ||
    components.length !== tagByClassName.size) {
  throw new Error("Expected exactly one component declaration per registered tag.");
}

// Keep source paths for the workspace docs and wrapper generators. The published
// manifest must resolve from the package root, including inherited member references.
for (const module of manifest.modules) {
  module.path = packagePath(module.path);
  normalizeReferences(module, module.path);
}
for (const { className, modulePath, tagName } of components) {
  manifest.modules.push({
    kind: "javascript-module",
    path: `dist/register/${tagName.slice("cindor-".length)}.js`,
    exports: [{
      kind: "custom-element-definition",
      name: tagName,
      declaration: { name: className, module: packagePath(modulePath) }
    }]
  });
}
manifest.modules.sort((left, right) => left.path.localeCompare(right.path));
writeFileSync(customElementsManifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

function packagePath(source) {
  return source.replace(/^\/?packages\/core\/src\//, "dist/").replace(/\.ts$/, ".js");
}

function normalizeReferences(value, modulePath) {
  if (!value || typeof value !== "object") return;
  if (typeof value.module === "string" && !value.package) {
    const target = value.module.startsWith(".")
      ? posix.join(posix.dirname(modulePath), value.module)
      : packagePath(value.module);
    // Internal helpers have declarations but no standalone JavaScript entry point.
    value.module = target === "dist/components/shared/form-associated-element.js" || target === "dist/components/icon/lucide.js"
      ? target.replace(/\.js$/, ".d.ts")
      : target;
  }
  for (const child of Object.values(value)) normalizeReferences(child, modulePath);
}

writeFileSync(
  componentDocsPath,
  `${JSON.stringify(
    {
      components
    },
    null,
    2
  )}\n`,
  "utf8"
);

function collectTypeAliases(modules) {
  const aliasesByModule = new Map();

  for (const moduleDoc of modules) {
    const modulePath = resolve(repoRoot, moduleDoc.path);
    const source = readFileSync(modulePath, "utf8");
    const aliases = new Map();

    for (const match of source.matchAll(/export\s+type\s+([A-Za-z0-9_]+)\s*=\s*([^;]+);/gs)) {
      const name = match[1];
      const text = normalizeWhitespace(match[2]);
      const values = parseStringUnionValues(text);

      aliases.set(name, {
        text,
        values
      });
    }

    aliasesByModule.set(moduleDoc.path, aliases);
  }

  return aliasesByModule;
}

function isLifecycleMethod(name) {
  return new Set(["connectedCallback", "disconnectedCallback", "firstUpdated", "render", "updated", "willUpdate"]).has(name);
}

function normalizeWhitespace(value) {
  return value.replace(/\s+/g, " ").trim();
}

function parseRegisterDefinitions(source) {
  const tagMap = new Map();

  for (const match of source.matchAll(/\[\s*"([^"]+)"\s*,\s*([A-Za-z0-9_]+)\s*\]/g)) {
    if (tagMap.has(match[2])) throw new Error(`Duplicate registration for ${match[2]}`);
    tagMap.set(match[2], match[1]);
  }

  return tagMap;
}

function parseStringUnionValues(typeText) {
  if (!typeText.includes("|")) {
    return null;
  }

  const parts = typeText.split("|").map((part) => part.trim());
  const values = [];

  for (const part of parts) {
    const quote = part.startsWith('"') && part.endsWith('"') ? '"' : part.startsWith("'") && part.endsWith("'") ? "'" : null;

    if (!quote) {
      return null;
    }

    values.push(part.slice(1, -1));
  }

  return values;
}

function resolveType(typeText, aliases) {
  if (!typeText) {
    return {
      text: null,
      values: null
    };
  }

  const inlineValues = parseStringUnionValues(typeText);
  if (inlineValues) {
    return {
      text: typeText,
      values: inlineValues
    };
  }

  const alias = aliases.get(typeText);
  if (alias) {
    return {
      text: alias.text,
      values: alias.values
    };
  }

  return {
    text: typeText,
    values: null
  };
}

function mergeSlots(documentedSlots, parsedSlots) {
  const slotsByName = new Map();

  for (const slot of documentedSlots) {
    slotsByName.set(slot.name || "default", slot);
  }

  for (const slot of parsedSlots) {
    if (!slotsByName.has(slot.name)) {
      slotsByName.set(slot.name, slot);
    }
  }

  return Array.from(slotsByName.values());
}

function sanitizeManifest(manifest) {
  // The analyzer inherits BaseInputElement's reflection flag even when
  // the password-capable subclasses explicitly disable it.
  for (const module of manifest.modules ?? []) {
    for (const declaration of module.declarations ?? []) {
      if (!["CindorInput", "CindorPasswordInput"].includes(declaration.name)) continue;
      const value = declaration.members?.find(member => member.name === "value");
      if (value) value.reflects = false;
    }
  }

  const dropzoneModule = (manifest.modules ?? []).find((moduleDoc) => moduleDoc.path === "packages/core/src/components/dropzone/cindor-dropzone.ts");
  const dropzoneDeclaration = (dropzoneModule?.declarations ?? []).find((declaration) => declaration.name === "CindorDropzone");

  if (!dropzoneDeclaration) {
    return;
  }

  if (Array.isArray(dropzoneDeclaration.members)) {
    dropzoneDeclaration.members = dropzoneDeclaration.members.filter((member) => member.name !== "dragActive");
  }

  if (Array.isArray(dropzoneDeclaration.attributes)) {
    dropzoneDeclaration.attributes = dropzoneDeclaration.attributes.filter(
      (attribute) => attribute.fieldName !== "dragActive" && attribute.name !== "dragActive"
    );
  }
}

function parseSlotsFromSource(source) {
  const slots = [];

  for (const match of source.matchAll(/<slot(?:\s+[^>]*name=["']([^"']+)["'])?[^>]*>/g)) {
    slots.push({
      description: "",
      name: match[1] || "default"
    });
  }

  return slots;
}
