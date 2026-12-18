import fs from 'fs';
import path from 'path';
import * as ts from 'typescript';

const SRC = path.join(__dirname, '..', 'src');
const CONTROL_TAGS = new Set([
  'Pressable',
  'TouchableOpacity',
  'TouchableHighlight',
  'TouchableWithoutFeedback',
  'TouchableNativeFeedback',
]);
/**
 * Papéis válidos para um control. Um interruptor é um `switch`, uma opção de
 * um grupo é um `radio`: o leitor de ecrã anuncia o estado assim.
 */
const VALID_ROLES = new Set([
  'button',
  'switch',
  'radio',
  'checkbox',
  'tab',
  'link',
  'adjustable',
  'imagebutton',
]);
const collectFiles = (dir: string, out: string[] = []): string[] => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, out);
    } else if (/\.tsx$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
};

const tagName = (node: ts.JsxOpeningLikeElement): string => {
  const name = node.tagName;
  return ts.isIdentifier(name) ? name.text : name.getText();
};

const prop = (
  node: ts.JsxOpeningLikeElement,
  name: string,
): ts.JsxAttribute | undefined =>
  node.attributes.properties.find(
    attribute =>
      ts.isJsxAttribute(attribute) &&
      ts.isIdentifier(attribute.name) &&
      attribute.name.text === name,
  ) as ts.JsxAttribute | undefined;

const propText = (
  node: ts.JsxOpeningLikeElement,
  name: string,
): string | undefined => prop(node, name)?.initializer?.getText();

const hasLettersOrNumbers = (value: string): boolean =>
  /[\p{L}\p{N}]/u.test(value);

function expressionHasText(node: ts.Expression): boolean {
  if (ts.isJsxElement(node)) {
    return node.children.some(childrenHaveText);
  }
  if (ts.isStringLiteralLike(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return hasLettersOrNumbers(node.text);
  }
  if (ts.isNumericLiteral(node)) {
    return true;
  }
  if (ts.isIdentifier(node)) {
    return node.text !== 'true' && node.text !== 'false' && node.text !== 'null' && node.text !== 'undefined';
  }
  if (ts.isCallExpression(node) || ts.isPropertyAccessExpression(node)) {
    return true;
  }
  if (ts.isConditionalExpression(node)) {
    return expressionHasText(node.whenTrue) || expressionHasText(node.whenFalse);
  }
  if (ts.isBinaryExpression(node)) {
    return expressionHasText(node.left) || expressionHasText(node.right);
  }
  if (ts.isParenthesizedExpression(node)) {
    return expressionHasText(node.expression);
  }
  if (ts.isArrayLiteralExpression(node)) {
    return node.elements.some(
      element => ts.isExpression(element) && expressionHasText(element),
    );
  }
  if (ts.isTemplateExpression(node)) {
    return (
      hasLettersOrNumbers(node.head.text) ||
      node.templateSpans.some(
        span =>
          hasLettersOrNumbers(span.literal.text) ||
          expressionHasText(span.expression),
      )
    );
  }
  return false;
}

function childrenHaveText(node: ts.Node): boolean {
  if (ts.isJsxText(node)) {
    return hasLettersOrNumbers(node.text);
  }
  if (ts.isJsxExpression(node)) {
    return node.expression ? expressionHasText(node.expression) : false;
  }
  if (ts.isJsxElement(node)) {
    if (CONTROL_TAGS.has(tagName(node.openingElement))) {
      return false;
    }
    return node.children.some(childrenHaveText);
  }
  if (ts.isJsxFragment(node)) {
    return node.children.some(childrenHaveText);
  }
  return false;
}

type Violation = {
  file: string;
  line: number;
  tag: string;
  reason: string;
};

const violations: Violation[] = [];
const controls: {
  file: string;
  line: number;
  tag: string;
  hasLabel: boolean;
  hasText: boolean;
  hasRole: boolean;
  hasState: boolean;
}[] = [];

for (const file of collectFiles(SRC)) {
  const text = fs.readFileSync(file, 'utf8');
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const visit = (node: ts.Node) => {
    if (
      (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) &&
      CONTROL_TAGS.has(tagName(node))
    ) {
      const label = propText(node, 'accessibilityLabel');
      const role = propText(node, 'accessibilityRole');
      const accessible = propText(node, 'accessible');
      const state = propText(node, 'accessibilityState');
      const children = ts.isJsxSelfClosingElement(node) ? [] : node.parent.children;
      const hasText = children.some(childrenHaveText);
      const hasLabel = label != null;
      const hasRole = role != null && VALID_ROLES.has(role.replace(/["']/g, ''));
      const hasState = state != null;
      const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      controls.push({
        file: path.relative(path.join(__dirname, '..'), file),
        line,
        tag: tagName(node),
        hasLabel,
        hasText,
        hasRole,
        hasState,
      });
      if (accessible !== '{false}' && accessible !== 'false') {
        if (!hasLabel && !hasText) {
          violations.push({
            file: path.relative(path.join(__dirname, '..'), file),
            line,
            tag: tagName(node),
            reason: 'sem nome acessível',
          });
        }
        if (!hasText && !hasRole) {
          violations.push({
            file: path.relative(path.join(__dirname, '..'), file),
            line,
            tag: tagName(node),
            reason: 'sem papel de control',
          });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}

describe('acessibilidade dos controlos', () => {
  it('encontra controlos Pressable e Touchable no código', () => {
    expect(controls.length).toBeGreaterThan(150);
  });

  it('dá nome acessível e papel de botão a controlos sem texto', () => {
    expect(violations).toEqual([]);
  });
});
