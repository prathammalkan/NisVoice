import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import {
  computeAmountDisplayFontClass,
  formatKeypadAmount,
  getSegmentedIndicatorStyle,
  prefersReducedMotion,
  roundToTargetPrecision,
  stepSpring,
} from '../src/components/nisvoice/shared/motion-utils.ts';

const require = createRequire(import.meta.url);
const rootDir = process.cwd();
const sharedDir = path.join(rootDir, 'src', 'components', 'nisvoice', 'shared');

function loadTsxComponent<T = Record<string, unknown>>(relPathFromSrc: string): T {
  const absPath = path.join(rootDir, 'src', relPathFromSrc);
  const cache = new Map<string, Record<string, unknown>>();

  const compileAndRun = (filePath: string): Record<string, unknown> => {
    if (cache.has(filePath)) return cache.get(filePath)!;
    const source = fs.readFileSync(filePath, 'utf8');
    const transpiled = ts.transpileModule(source, {
      fileName: filePath,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    });

    const moduleObj: { exports: Record<string, unknown> } = { exports: {} };
    cache.set(filePath, moduleObj.exports);

    const localRequire = (specifier: string) => {
      if (specifier.startsWith('@/')) {
        const mappedBase = path.join(rootDir, 'src', specifier.slice(2));
        const candidates = [
          mappedBase,
          `${mappedBase}.ts`,
          `${mappedBase}.tsx`,
          path.join(mappedBase, 'index.ts'),
        ];
        const hit = candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
        if (!hit) throw new Error(`Cannot resolve ${specifier} -> ${mappedBase}`);
        if (hit.endsWith('.tsx')) return compileAndRun(hit);
        return require(hit);
      }
      if (specifier.startsWith('.')) {
        const mappedBase = path.resolve(path.dirname(filePath), specifier);
        const candidates = [
          mappedBase,
          `${mappedBase}.ts`,
          `${mappedBase}.tsx`,
          path.join(mappedBase, 'index.ts'),
        ];
        const hit = candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
        if (hit?.endsWith('.tsx')) return compileAndRun(hit);
        if (hit) return require(hit);
      }
      return require(specifier);
    };

    const fn = new vm.Script(
      `(function(exports, require, module, __filename, __dirname) {\n${transpiled.outputText}\n})`,
      { filename: filePath }
    ).runInThisContext();
    fn(moduleObj.exports, localRequire, moduleObj, filePath, path.dirname(filePath));
    cache.set(filePath, moduleObj.exports);
    return moduleObj.exports;
  };

  return compileAndRun(absPath) as T;
}

test('SHARED-01: motion-utils spring converges smoothly and handles reduced motion safely', () => {
  assert.equal(prefersReducedMotion(), false);

  let val = 0;
  let vel = 0;
  let settled = false;
  for (let i = 0; i < 120; i++) {
    const res = stepSpring(val, 1500, vel, 1 / 60);
    val = res.value;
    vel = res.velocity;
    if (res.settled) {
      settled = true;
      break;
    }
  }
  assert.equal(settled, true);
  assert.equal(val, 1500);

  assert.equal(roundToTargetPrecision(12.345, 100), 12);
  assert.equal(roundToTargetPrecision(12.345, 12.5), 12.35);

  const ind = getSegmentedIndicatorStyle(1, 3);
  assert.equal(ind.width, 'calc((100% - 8px) / 3)');
  assert.equal(ind.transform, 'translateX(100%)');
});

test('SHARED-02: formatKeypadAmount enforces decimal, leading zero, and backspace rules', () => {
  assert.equal(formatKeypadAmount('', '.'), '0.');
  assert.equal(formatKeypadAmount('0', '5'), '5');
  assert.equal(formatKeypadAmount('0', '0'), '0');
  assert.equal(formatKeypadAmount('12.3', '.'), '12.3');
  assert.equal(formatKeypadAmount('12.34', '5'), '12.34');
  assert.equal(formatKeypadAmount('12.3', '4'), '12.34');
  assert.equal(formatKeypadAmount('12.34', 'backspace'), '12.3');
  assert.match(computeAmountDisplayFontClass('120'), /text-\[42px\]/);
  assert.match(computeAmountDisplayFontClass('1234567890'), /text-\[28px\]/);
});

test('SHARED-03: AnimatedAmount and AnimatedMultiCurrency render formatted tabular numerals in isolation', () => {
  const { AnimatedAmount, AnimatedMultiCurrency } = loadTsxComponent<{
    AnimatedAmount: React.ComponentType<Record<string, unknown>>;
    AnimatedMultiCurrency: React.ComponentType<Record<string, unknown>>;
  }>('components/nisvoice/shared/AnimatedAmount.tsx');

  const html = renderToStaticMarkup(
    React.createElement(AnimatedAmount, {
      value: 1450,
      currency: 'INR',
      testId: 'amt-test',
    })
  );
  assert.match(html, /data-testid="amt-test"/);
  assert.match(html, /font-mono-num/);
  assert.match(html, /₹1,450/);

  const multiHtml = renderToStaticMarkup(
    React.createElement(AnimatedMultiCurrency, {
      amounts: { INR: 500, USD: 20 },
      fallbackCurrency: 'INR',
      testId: 'multi-test',
    })
  );
  assert.match(multiHtml, /₹500/);
  assert.match(multiHtml, /\$20/);
  assert.match(multiHtml, /·/);
});

test('SHARED-04: NumericKeypad renders >=56px borderless tonal keys in both decimal and PIN modes', () => {
  const { NumericKeypad } = loadTsxComponent<{
    NumericKeypad: React.ComponentType<Record<string, unknown>>;
  }>('components/nisvoice/shared/NumericKeypad.tsx');

  const decimalHtml = renderToStaticMarkup(
    React.createElement(NumericKeypad, {
      onDigit: () => {},
      onBackspace: () => {},
      onDecimal: () => {},
      allowDecimal: true,
      surface: 'sheet',
    })
  );
  for (const d of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']) {
    assert.match(decimalHtml, new RegExp(`>${d}<`));
  }
  assert.match(decimalHtml, /aria-label="Decimal point"/);
  assert.match(decimalHtml, /aria-label="Delete digit"/);
  assert.match(decimalHtml, /min-h-\[56px\]/);
  assert.match(decimalHtml, /border-0/);
  assert.match(decimalHtml, /nv-press/);

  const pinHtml = renderToStaticMarkup(
    React.createElement(NumericKeypad, {
      onDigit: () => {},
      onBackspace: () => {},
      allowDecimal: false,
      leftAction: React.createElement('button', { type: 'button' }, 'FaceID'),
    })
  );
  assert.doesNotMatch(pinHtml, /aria-label="Decimal point"/);
  assert.match(pinHtml, />FaceID</);
});

test('SHARED-05: SegmentedControl, FlatListRow, UndoToast, and TonalCard render borderless tonal markup', () => {
  const { SegmentedControl } = loadTsxComponent<{
    SegmentedControl: React.ComponentType<Record<string, unknown>>;
  }>('components/nisvoice/shared/SegmentedControl.tsx');
  const { FlatListGroup, FlatListRow } = loadTsxComponent<{
    FlatListGroup: React.ComponentType<Record<string, unknown>>;
    FlatListRow: React.ComponentType<Record<string, unknown>>;
  }>('components/nisvoice/shared/FlatListRow.tsx');
  const { UndoToast } = loadTsxComponent<{
    UndoToast: React.ComponentType<Record<string, unknown>>;
  }>('components/nisvoice/shared/UndoToast.tsx');
  const { TonalCard } = loadTsxComponent<{
    TonalCard: React.ComponentType<Record<string, unknown>>;
  }>('components/nisvoice/shared/TonalCard.tsx');

  const segHtml = renderToStaticMarkup(
    React.createElement(SegmentedControl, {
      ariaLabel: 'Schedule view',
      value: 'calendar',
      onChange: () => {},
      options: [
        { id: 'timeline', label: 'Timeline' },
        { id: 'calendar', label: 'Calendar' },
      ],
    })
  );
  assert.match(segHtml, /role="group"/);
  assert.match(segHtml, /aria-pressed="true"/);
  assert.match(segHtml, /translateX\(100%\)/);
  assert.match(segHtml, /min-h-\[44px\]/);

  const rowHtml = renderToStaticMarkup(
    React.createElement(
      FlatListGroup,
      { testId: 'list-grp' },
      React.createElement(FlatListRow, {
        title: 'Coffee',
        subtitle: 'UPI · Food',
        trailing: React.createElement('span', null, '₹140'),
        onClick: () => {},
      })
    )
  );
  assert.match(rowHtml, /data-testid="list-grp"/);
  assert.match(rowHtml, /Coffee/);
  assert.match(rowHtml, /₹140/);
  assert.match(rowHtml, /<button/);

  const toastHtml = renderToStaticMarkup(
    React.createElement(UndoToast, {
      message: 'Expense deleted',
      canUndo: true,
      onUndo: () => {},
      onDismiss: () => {},
    })
  );
  assert.match(toastHtml, /data-testid="toast-undo-btn"/);
  assert.match(toastHtml, /Expense deleted/);
  assert.match(toastHtml, /min-h-\[44px\]/);

  const cardHtml = renderToStaticMarkup(
    React.createElement(
      TonalCard,
      { surface: 'elevated', radius: 'lg', testId: 'tonal-card' },
      'Note body'
    )
  );
  assert.match(cardHtml, /data-testid="tonal-card"/);
  assert.match(cardHtml, /rounded-\[28px\]/);
  assert.doesNotMatch(cardHtml, /\bborder-/);

  // Confirm all 6 shared components exist in barrel index
  const indexSrc = fs.readFileSync(path.join(sharedDir, 'index.ts'), 'utf8');
  for (const name of [
    'AnimatedAmount',
    'NumericKeypad',
    'SegmentedControl',
    'FlatListRow',
    'UndoToast',
    'TonalCard',
  ]) {
    assert.match(indexSrc, new RegExp(name));
  }
});

test('TOKENS-01: Part 4 design tokens satisfy WCAG 2.2 AA contrast (>=4.5:1), reduced motion, and forced colors', () => {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const luminance = (hex: string) => {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  };
  const contrastRatio = (a: string, b: string) => {
    const la = luminance(a);
    const lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };

  // Light surface contrast pairs
  assert.ok(contrastRatio('#111318', '#F2F4F8') >= 4.5);
  assert.ok(contrastRatio('#111318', '#FFFFFF') >= 4.5);
  assert.ok(contrastRatio('#111318', '#E8ECF3') >= 4.5);
  assert.ok(contrastRatio('#525A66', '#E8ECF3') >= 4.5);
  assert.ok(contrastRatio('#FFFFFF', '#1648F5') >= 4.5);
  assert.ok(contrastRatio('#123CD4', '#E7EDFE') >= 4.5);
  assert.ok(contrastRatio('#116932', '#E8ECF3') >= 4.5);
  assert.ok(contrastRatio('#8F5200', '#E8ECF3') >= 4.5);
  assert.ok(contrastRatio('#C81E1E', '#E8ECF3') >= 4.5);

  // Dark surface contrast pairs
  assert.ok(contrastRatio('#F4F6FA', '#0B0D11') >= 4.5);
  assert.ok(contrastRatio('#F4F6FA', '#14171E') >= 4.5);
  assert.ok(contrastRatio('#F4F6FA', '#1D212B') >= 4.5);
  assert.ok(contrastRatio('#9BA3B2', '#1D212B') >= 4.5);
  assert.ok(contrastRatio('#9BA3B2', '#252A36') >= 4.5);
  assert.ok(contrastRatio('#FFFFFF', '#2554EB') >= 4.5);
  assert.ok(contrastRatio('#89AAFF', '#1D212B') >= 4.5);
  assert.ok(contrastRatio('#4ADE80', '#14171E') >= 4.5);
  assert.ok(contrastRatio('#FBBF24', '#14171E') >= 4.5);
  assert.ok(contrastRatio('#F87171', '#14171E') >= 4.5);

  const css = fs.readFileSync(path.join(rootDir, 'src', 'app', 'globals.css'), 'utf8');
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(css, /@media\s*\(forced-colors:\s*active\)/);
  assert.match(css, /--nv-radius-sm:\s*14px/);
  assert.match(css, /--nv-radius-md:\s*22px/);
  assert.match(css, /--nv-radius-lg:\s*28px/);
  assert.match(css, /\.nv-btn-primary/);
  assert.match(css, /\.nv-btn-secondary/);
  assert.match(css, /\.nv-btn-tertiary/);
  assert.match(css, /\.nv-icon-btn/);
});
