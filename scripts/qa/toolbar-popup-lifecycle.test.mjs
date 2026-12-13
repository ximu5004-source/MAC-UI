import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";
import yaml from "js-yaml";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const projectYamlSchema = yaml.DEFAULT_SCHEMA.extend([
  new yaml.Type("!extend", {
    kind: "scalar",
    construct: (reference) => reference,
  }),
]);
const panels = [
  "system-tray",
  "keyboard-selector",
  "bluetooth-popup",
  "network-popup",
  "media-popup",
  "notifications",
  "quick-settings",
];

async function readProjectFile(relativePath) {
  return readFile(path.join(root, relativePath), "utf8");
}

function parseTypeScript(source, fileName) {
  return ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
}

function findNodes(sourceFile, predicate, rootNode = sourceFile) {
  const matches = [];
  function visit(node) {
    if (predicate(node)) matches.push(node);
    ts.forEachChild(node, visit);
  }
  visit(rootNode);
  return matches;
}

function isWidgetInitCall(node, sourceFile) {
  return ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) &&
    node.expression.expression.getText(sourceFile) === "widget" && node.expression.name.text === "init";
}

function propertyName(property) {
  if (!ts.isPropertyAssignment(property)) return null;
  return ts.isIdentifier(property.name) || ts.isStringLiteral(property.name)
    ? property.name.text
    : null;
}

function hasLiteralFalseProperty(options, name) {
  if (!ts.isObjectLiteralExpression(options)) return false;
  return options.properties.some((property) =>
    propertyName(property) === name &&
    ts.isPropertyAssignment(property) &&
    property.initializer.kind === ts.SyntaxKind.FalseKeyword
  );
}

function findFocusChangeHandler(sourceFile) {
  const calls = findNodes(sourceFile, (node) =>
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.name.text === "onFocusChanged" &&
    node.expression.expression.getText(sourceFile) === "widget.window"
  );
  assert.equal(calls.length, 1, "expected one widget focus-change handler");
  const callback = calls[0].arguments[0];
  assert.ok(callback && (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)));
  const parameter = callback.parameters[0]?.name;
  assert.ok(parameter && ts.isIdentifier(parameter), "focus handler needs a named event parameter");
  const focusCondition = `${parameter.text}.payload`;
  const focusBranch = findNodes(sourceFile, (node) =>
    ts.isIfStatement(node) && node.expression.getText(sourceFile).replace(/\s/g, "") === focusCondition,
    callback.body,
  );
  assert.equal(focusBranch.length, 1, "focus handler must distinguish focused and blurred states");
  return focusBranch[0];
}

function isCommandInvocation(node, command, sourceFile) {
  return ts.isCallExpression(node) && node.expression.getText(sourceFile) === "invoke" &&
    node.arguments[0] && ts.isPropertyAccessExpression(node.arguments[0]) &&
    node.arguments[0].expression.getText(sourceFile) === "MacUiCommand" &&
    node.arguments[0].name.text === command;
}

function isInside(node, ancestor) {
  for (let current = node; current; current = current.parent) {
    if (current === ancestor) return true;
  }
  return false;
}

for (const panel of panels) {
  test(`${panel} popup metadata remains lazy and single-instance`, async () => {
    const relativePath = `src/static/widgets/${panel}/metadata.yml`;
    const metadata = yaml.load(await readProjectFile(relativePath), { schema: projectYamlSchema });
    assert.equal(metadata.lazy, true, `${relativePath} should defer webview startup until needed`);
    assert.equal(metadata.instances, "Single", `${relativePath} should retain one popup instance`);
  });

  test(`${panel} retains its hidden webview for reuse`, async () => {
    const relativePath = `src/ui/svelte/${panel}/index.ts`;
    const source = await readProjectFile(relativePath);
    const sourceFile = parseTypeScript(source, relativePath);
    const calls = findNodes(sourceFile, (node) => isWidgetInitCall(node, sourceFile));
    assert.equal(calls.length, 1, `${relativePath} should initialize its widget once`);
    assert.ok(
      hasLiteralFalseProperty(calls[0].arguments[0], "closeOnHide"),
      `${relativePath} should explicitly set closeOnHide: false`,
    );
  });
}

test("Bluetooth scanning starts on focus and stops on blur", async () => {
  const relativePath = "src/ui/svelte/bluetooth-popup/state.svelte.ts";
  const sourceFile = parseTypeScript(await readProjectFile(relativePath), relativePath);
  const focus = findFocusChangeHandler(sourceFile);
  const starts = findNodes(sourceFile, (node) => isCommandInvocation(node, "StartBluetoothScanning", sourceFile));
  const stops = findNodes(sourceFile, (node) => isCommandInvocation(node, "StopBluetoothScanning", sourceFile));

  assert.equal(starts.length, 1);
  assert.equal(stops.length, 1);
  assert.ok(isInside(starts[0], focus.thenStatement), "Bluetooth scan should start only in the focused branch");
  assert.ok(isInside(stops[0], focus.elseStatement), "Bluetooth scan should stop in the blurred branch");
});

test("WLAN scans run only while focused and the blur path clears the scan interval", async () => {
  const relativePath = "src/ui/svelte/network-popup/state.svelte.ts";
  const sourceFile = parseTypeScript(await readProjectFile(relativePath), relativePath);
  const focus = findFocusChangeHandler(sourceFile);
  const scanningGate = findNodes(sourceFile, (node) =>
    ts.isIfStatement(node) && node.expression.getText(sourceFile).replace(/\s/g, "") === "isScanning&&wifiEnabled"
  );

  assert.equal(scanningGate.length, 1, "WLAN scanning must require focused state and an enabled Wi-Fi radio");
  const scans = findNodes(sourceFile, (node) => isCommandInvocation(node, "WlanScan", sourceFile));
  const guardedScans = findNodes(sourceFile, (node) => isCommandInvocation(node, "WlanScan", sourceFile), scanningGate[0].thenStatement);
  assert.equal(scans.length, 2, "expected an immediate WLAN scan and one periodic scan");
  assert.equal(guardedScans.length, scans.length, "every WLAN scan must stay inside the focused-state gate");

  const focusAssignments = findNodes(focus.thenStatement, (node) =>
    ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
    node.left.getText(sourceFile) === "isScanning" && node.right.kind === ts.SyntaxKind.TrueKeyword
  );
  const blurAssignments = findNodes(focus.elseStatement, (node) =>
    ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
    node.left.getText(sourceFile) === "isScanning" && node.right.kind === ts.SyntaxKind.FalseKeyword
  );
  assert.equal(focusAssignments.length, 1, "focus should enable WLAN scanning");
  assert.equal(blurAssignments.length, 1, "blur should disable WLAN scanning");

  const intervalCleanup = findNodes(sourceFile, (node) =>
    ts.isCallExpression(node) && node.expression.getText(sourceFile) === "clearInterval" &&
    node.arguments[0]?.getText(sourceFile) === "scanInterval"
  );
  assert.equal(intervalCleanup.length, 1, "blur or a disabled radio should clear the periodic scan");
  const effectBody = scanningGate[0].parent;
  assert.ok(effectBody && ts.isBlock(effectBody), "the WLAN scanning gate should be inside its effect body");
  const gateIndex = effectBody.statements.indexOf(scanningGate[0]);
  assert.ok(gateIndex >= 0);
  assert.ok(
    effectBody.statements.slice(gateIndex + 1).some((statement) => isInside(intervalCleanup[0], statement)),
    "scan cleanup should follow the scanning gate so blur can reach it",
  );
});
