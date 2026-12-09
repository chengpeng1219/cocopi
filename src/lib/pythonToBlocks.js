const CUSTOM_STATEMENT_TYPE = 'custom_python_statement';
const CUSTOM_EXPRESSION_TYPE = 'custom_python_expression';
const RESERVED_VARIABLES = new Set([
  'app',
  'camera',
  'display',
  'image',
  'touchscreen',
  'cam',
  'disp',
  'touch',
  'time',
  'math',
  'maix_draw_text',
  'maix_draw_rect'
]);

const PRECEDENCE = {
  or: 1,
  and: 2,
  '==': 3,
  '!=': 3,
  '<': 3,
  '<=': 3,
  '>': 3,
  '>=': 3,
  '+': 4,
  '-': 4,
  '*': 5,
  '/': 5,
  '//': 5,
  '%': 5,
  '**': 6
};

function normalizeSource(code) {
  return String(code || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '    ')
    .split('\n');
}

function lineIndent(line) {
  return String(line || '').match(/^ */)?.[0].length || 0;
}

function isBlank(line) {
  return !String(line || '').trim();
}

function minimumIndent(lines) {
  const values = lines
    .filter((line) => !isBlank(line))
    .map((line) => lineIndent(line));
  return values.length ? Math.min(...values) : 0;
}

function dedentLines(lines, amount = minimumIndent(lines)) {
  return lines.map((line) =>
    isBlank(line) ? '' : line.slice(Math.min(amount, lineIndent(line)))
  );
}

function trimBlankEdges(lines) {
  let start = 0;
  let end = lines.length;
  while (start < end && isBlank(lines[start])) start += 1;
  while (end > start && isBlank(lines[end - 1])) end -= 1;
  return lines.slice(start, end);
}

function bracketDelta(source) {
  let delta = 0;
  let quote = '';
  let escaped = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (!escaped && char === quote) quote = '';
      if (!escaped && char === '\\') escaped = true;
      else escaped = false;
      continue;
    }
    if (char === '#') break;
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if ('([{'.includes(char)) delta += 1;
    if (')]}'.includes(char)) delta -= 1;
  }
  return delta;
}

function stripInlineComment(source) {
  let quote = '';
  let escaped = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (!escaped && char === quote) quote = '';
      if (!escaped && char === '\\') escaped = true;
      else escaped = false;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '#') return source.slice(0, index).trimEnd();
  }
  return source;
}

function joinContinuationLines(lines) {
  const result = [];
  let pending = '';
  let depth = 0;
  for (const line of lines) {
    if (!pending) {
      if (isBlank(line)) {
        result.push(line);
        continue;
      }
      const codeLine = stripInlineComment(line);
      depth = bracketDelta(codeLine);
      const continues = depth > 0 || codeLine.trimEnd().endsWith('\\');
      if (!continues) {
        result.push(line);
        depth = 0;
        continue;
      }
      pending = codeLine.replace(/\\\s*$/, '');
    } else {
      const codeLine = stripInlineComment(line);
      const trimmed = codeLine.trim();
      if (trimmed) pending += ` ${trimmed}`;
      depth += bracketDelta(codeLine);
    }
    if (depth <= 0) {
      result.push(pending);
      pending = '';
      depth = 0;
    }
  }
  if (pending) result.push(pending);
  return result;
}

const SCREEN_BOILERPLATE = new Set([
  'DISP_W = disp.width()',
  'DISP_H = disp.height()',
  'ScreenOrientation = False',
  'CAM_W, CAM_H = DISP_W, DISP_H',
  'CAM_W = DISP_W',
  'CAM_H = DISP_H',
  '_canvas_w = 640',
  '_canvas_h = 480',
  '_canvas_x = 0',
  '_canvas_y = 0',
  '_canvas_x, _canvas_y = 0, 0',
  '_canvas_y, _canvas_x = 0, 0'
]);

function removeAbsorbedScreenBoilerplate(lines, hasScreenInit) {
  if (!hasScreenInit) return lines;
  return lines.filter((line) => {
    const trimmed = String(line || '').trim();
    const normalized = trimmed.replace(/\s+/g, ' ');
    if (SCREEN_BOILERPLATE.has(normalized)) return false;
    if (/^CAM_W\s*,\s*CAM_H\s*=\s*DISP_W\s*,\s*DISP_H$/.test(trimmed)) {
      return false;
    }
    if (
      /^_canvas_[xy]\s*,\s*_canvas_[xy]\s*=\s*0\s*,\s*0$/.test(trimmed)
    ) {
      return false;
    }
    return true;
  });
}

function chainBlocks(blocks) {
  for (let index = blocks.length - 1; index > 0; index -= 1) {
    blocks[index - 1].next = { block: blocks[index] };
  }
  return blocks[0] || null;
}

class ExpressionError extends Error {}

function tokenize(source) {
  const tokens = [];
  let index = 0;
  const operators = [
    '**',
    '//',
    '==',
    '!=',
    '<=',
    '>=',
    '+=',
    '-=',
    '*=',
    '/=',
    '='
  ];

  while (index < source.length) {
    const char = source[index];
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    if (char === '"' || char === "'") {
      const quote = char;
      const start = index;
      index += 1;
      let escaped = false;
      while (index < source.length) {
        const current = source[index];
        if (!escaped && current === quote) {
          index += 1;
          break;
        }
        if (!escaped && current === '\\') {
          escaped = true;
        } else {
          escaped = false;
        }
        index += 1;
      }
      if (source[index - 1] !== quote) {
        throw new ExpressionError('未闭合的字符串');
      }
      const raw = source.slice(start, index);
      let value;
      try {
        value =
          quote === '"'
            ? JSON.parse(raw)
            : raw
                .slice(1, -1)
                .replaceAll("\\'", "'")
                .replaceAll('\\n', '\n')
                .replaceAll('\\\\', '\\');
      } catch (_) {
        value = raw.slice(1, -1);
      }
      tokens.push({ type: 'string', value, raw, start, end: index });
      continue;
    }

    const number = source.slice(index).match(/^(?:\d+\.\d+|\d+)/);
    if (number) {
      const raw = number[0];
      tokens.push({
        type: 'number',
        value: Number(raw),
        raw,
        start: index,
        end: index + raw.length
      });
      index += raw.length;
      continue;
    }

    const identifier = source.slice(index).match(/^[A-Za-z_]\w*/);
    if (identifier) {
      const raw = identifier[0];
      tokens.push({
        type: 'name',
        value: raw,
        raw,
        start: index,
        end: index + raw.length
      });
      index += raw.length;
      continue;
    }

    const operator = operators.find((item) =>
      source.startsWith(item, index)
    );
    if (operator) {
      tokens.push({
        type: 'operator',
        value: operator,
        raw: operator,
        start: index,
        end: index + operator.length
      });
      index += operator.length;
      continue;
    }

    if ('()[],.+-*/%<>!'.includes(char)) {
      tokens.push({
        type: 'punctuation',
        value: char,
        raw: char,
        start: index,
        end: index + 1
      });
      index += 1;
      continue;
    }

    throw new ExpressionError(`无法识别字符 ${char}`);
  }

  tokens.push({
    type: 'eof',
    value: '',
    raw: '',
    start: source.length,
    end: source.length
  });
  return tokens;
}

class ExpressionParser {
  constructor(source) {
    this.source = source;
    this.tokens = tokenize(source);
    this.index = 0;
  }

  peek(offset = 0) {
    return this.tokens[Math.min(this.index + offset, this.tokens.length - 1)];
  }

  consume() {
    return this.tokens[this.index++];
  }

  match(value) {
    if (this.peek().value !== value) return false;
    this.index += 1;
    return true;
  }

  expect(value) {
    const token = this.consume();
    if (token.value !== value) {
      throw new ExpressionError(`缺少 ${value}`);
    }
    return token;
  }

  parse() {
    const expression = this.parsePrecedence(0);
    if (this.peek().type !== 'eof') {
      throw new ExpressionError('表达式包含未支持的语法');
    }
    return expression;
  }

  parsePrecedence(minPrecedence) {
    let left = this.parseUnary();
    while (true) {
      const token = this.peek();
      const precedence = PRECEDENCE[token.value];
      if (precedence === undefined || precedence < minPrecedence) break;
      this.consume();
      const rightAssociative = token.value === '**';
      const right = this.parsePrecedence(
        precedence + (rightAssociative ? 0 : 1)
      );
      left = {
        type: 'binary',
        operator: token.value,
        left,
        right,
        source: this.source.slice(left.start, right.end),
        start: left.start,
        end: right.end
      };
    }
    return left;
  }

  parseUnary() {
    const token = this.peek();
    if (['+', '-', 'not'].includes(token.value)) {
      this.consume();
      const operand = this.parseUnary();
      return {
        type: 'unary',
        operator: token.value,
        operand,
        source: this.source.slice(token.start, operand.end),
        start: token.start,
        end: operand.end
      };
    }
    return this.parsePrimary();
  }

  parsePrimary() {
    const token = this.consume();
    if (token.type === 'number') {
      return {
        type: 'number',
        value: token.value,
        source: token.raw,
        start: token.start,
        end: token.end
      };
    }
    if (token.type === 'string') {
      return {
        type: 'string',
        value: token.value,
        source: token.raw,
        start: token.start,
        end: token.end
      };
    }
    if (token.type === 'name') {
      if (token.value === 'True' || token.value === 'False') {
        return {
          type: 'boolean',
          value: token.value === 'True',
          source: token.raw,
          start: token.start,
          end: token.end
        };
      }
      if (token.value === 'None') {
        return {
          type: 'null',
          source: token.raw,
          start: token.start,
          end: token.end
        };
      }

      let node = {
        type: 'name',
        name: token.value,
        source: token.raw,
        start: token.start,
        end: token.end
      };
      while (this.match('.')) {
        const property = this.peek();
        if (property.type !== 'name') {
          throw new ExpressionError('属性名称无效');
        }
        this.consume();
        node = {
          type: 'attribute',
          object: node,
          property: property.value,
          source: this.source.slice(node.start, property.end),
          start: node.start,
          end: property.end
        };
      }
      if (this.match('(')) {
        const args = [];
        if (!this.match(')')) {
          while (true) {
            args.push(this.parsePrecedence(0));
            if (this.match(')')) break;
            this.expect(',');
            if (this.match(')')) break;
          }
        }
        const end = this.tokens[this.index - 1].end;
        node = {
          type: 'call',
          callee: node,
          args,
          source: this.source.slice(node.start, end),
          start: node.start,
          end
        };
      }
      return node;
    }
    if (token.value === '(') {
      const expression = this.parsePrecedence(0);
      const closing = this.expect(')');
      return {
        ...expression,
        source: this.source.slice(token.start, closing.end),
        start: token.start,
        end: closing.end
      };
    }
    if (token.value === '[') {
      const items = [];
      if (!this.match(']')) {
        while (true) {
          items.push(this.parsePrecedence(0));
          if (this.match(']')) break;
          this.expect(',');
          if (this.match(']')) break;
        }
      }
      const end = this.tokens[this.index - 1].end;
      return {
        type: 'list',
        items,
        source: this.source.slice(token.start, end),
        start: token.start,
        end
      };
    }
    throw new ExpressionError('表达式无效');
  }
}

function parseExpression(source) {
  try {
    return new ExpressionParser(String(source || '').trim()).parse();
  } catch (_) {
    return null;
  }
}

function splitTopLevel(source, delimiter = ',') {
  const parts = [];
  let start = 0;
  let depth = 0;
  let quote = '';
  let escaped = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (!escaped && char === quote) quote = '';
      if (!escaped && char === '\\') escaped = true;
      else escaped = false;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if ('([{'.includes(char)) depth += 1;
    if (')]}'.includes(char)) depth -= 1;
    if (char === delimiter && depth === 0) {
      parts.push(source.slice(start, index).trim());
      start = index + 1;
    }
  }
  const tail = source.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function parseCallText(source) {
  const text = String(source || '').trim();
  const match = text.match(/^([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\((.*)\)$/);
  if (!match) return null;
  const positional = [];
  const keywords = {};
  for (const part of splitTopLevel(match[2])) {
    let depth = 0;
    let quote = '';
    let escaped = false;
    let equalsIndex = -1;
    for (let index = 0; index < part.length; index += 1) {
      const char = part[index];
      if (quote) {
        if (!escaped && char === quote) quote = '';
        if (!escaped && char === '\\') escaped = true;
        else escaped = false;
        continue;
      }
      if (char === '"' || char === "'") {
        quote = char;
        continue;
      }
      if ('([{'.includes(char)) depth += 1;
      if (')]}'.includes(char)) depth -= 1;
      if (
        char === '=' &&
        depth === 0 &&
        part[index + 1] !== '=' &&
        part[index - 1] !== '=' &&
        part[index - 1] !== '!' &&
        part[index - 1] !== '<' &&
        part[index - 1] !== '>'
      ) {
        equalsIndex = index;
        break;
      }
    }
    if (equalsIndex > 0 && /^[A-Za-z_]\w*$/.test(part.slice(0, equalsIndex).trim())) {
      keywords[part.slice(0, equalsIndex).trim()] = part
        .slice(equalsIndex + 1)
        .trim();
    } else {
      positional.push(part);
    }
  }
  return {
    callee: match[1],
    positional,
    keywords
  };
}

function createConverter({ hasScreenInit = false } = {}) {
  const variables = new Map();
  const variableBlocks = [];
  const knownFunctions = new Map();
  const displayWrappers = new Set();
  const faceLoopVariables = new Set();

  const variableRef = (name) => {
    const key = String(name || '').trim();
    if (!key || RESERVED_VARIABLES.has(key)) return null;
    let variable = variables.get(key);
    if (!variable) {
      variable = {
        id: `cocopi-converted-${variables.size + 1}-${key.replace(/\W/g, '_')}`,
        name: key
      };
      variables.set(key, variable);
      variableBlocks.push(variable);
    }
    return { id: variable.id, name: variable.name };
  };

  const customExpression = (source) => ({
    type: CUSTOM_EXPRESSION_TYPE,
    extraState: { code: String(source || '').trim() || 'None' }
  });

  const valueBlock = (source) =>
    expressionToBlock(parseExpression(source)) ||
    customExpression(source);

  const stringBlock = (source) => {
    const expression = parseExpression(source);
    if (expression?.type === 'string') {
      return expressionToBlock(expression);
    }
    if (expression?.type === 'name') {
      const block = expressionToBlock(expression);
      if (block?.type === 'variables_get') return block;
    }
    return customExpression(source);
  };

  const appendableValueBlock = (source) => {
    const expression = parseExpression(source);
    const block =
      expressionToBlock(expression) || customExpression(source);
    if (
      [
        'lists_create_with',
        'tuple_create_with_items_insert',
        'text_list',
        'logic_boolean',
        'logic_compare',
        'logic_operation',
        'logic_negate'
      ].includes(block.type)
    ) {
      return null;
    }
    return block;
  };

  const coordinateBlock = (xSource, ySource) => ({
    type: 'ai_lcd_XY',
    inputs: {
      A: { block: valueBlock(xSource) },
      B: { block: valueBlock(ySource) }
    }
  });

  const sizeBlock = (widthSource, heightSource) => ({
    type: 'ai_lcd_WH',
    inputs: {
      A: { block: valueBlock(widthSource) },
      B: { block: valueBlock(heightSource) }
    }
  });

  const colorBlock = (source) => {
    const expression = parseExpression(source);
    if (
      expression?.type === 'call' &&
      expression.callee?.source === 'image.Color.from_rgb' &&
      expression.args.length === 3
    ) {
      return {
        type: 'ai_lcd_rgb_value_input',
        inputs: {
          rgb_value_r: { block: expressionToBlock(expression.args[0]) },
          rgb_value_g: { block: expressionToBlock(expression.args[1]) },
          rgb_value_b: { block: expressionToBlock(expression.args[2]) }
        }
      };
    }
    if (expression?.type === 'list' && expression.items.length === 3) {
      return {
        type: 'ai_lcd_rgb_value_input',
        inputs: {
          rgb_value_r: { block: expressionToBlock(expression.items[0]) },
          rgb_value_g: { block: expressionToBlock(expression.items[1]) },
          rgb_value_b: { block: expressionToBlock(expression.items[2]) }
        }
      };
    }
    return customExpression(source);
  };

  const numberLiteral = (source) => {
    const expression = parseExpression(source);
    return expression?.type === 'number' ? expression.value : null;
  };

  const decrementBlock = (source) => {
    const value = numberLiteral(source);
    if (value !== null) {
      return {
        type: 'math_number',
        fields: { NUM: value - 1 }
      };
    }
    return {
      type: 'math_arithmetic',
      fields: { OP: 'MINUS' },
      inputs: {
        A: { block: valueBlock(source) },
        B: {
          shadow: {
            type: 'math_number',
            fields: { NUM: 1 }
          }
        }
      }
    };
  };

  const expressionToBlock = (node) => {
    if (!node) return null;
    if (node.type === 'number') {
      return { type: 'math_number', fields: { NUM: node.value } };
    }
    if (node.type === 'string') {
      return { type: 'text', fields: { TEXT: node.value } };
    }
    if (node.type === 'boolean') {
      return {
        type: 'logic_boolean',
        fields: { BOOL: node.value ? 'TRUE' : 'FALSE' }
      };
    }
    if (node.type === 'null') {
      return { type: 'logic_null' };
    }
    if (node.type === 'name') {
      if (RESERVED_VARIABLES.has(node.name)) {
        return customExpression(node.source);
      }
      return {
        type: 'variables_get',
        fields: { VAR: variableRef(node.name) }
      };
    }
    if (node.type === 'unary') {
      if (node.operator === 'not') {
        return {
          type: 'logic_negate',
          inputs: { BOOL: { block: expressionToBlock(node.operand) } }
        };
      }
      if (node.operator === '-') {
        return {
          type: 'math_single',
          fields: { OP: 'NEG' },
          inputs: { NUM: { block: expressionToBlock(node.operand) } }
        };
      }
      return expressionToBlock(node.operand);
    }
    if (node.type === 'binary') {
      const left = expressionToBlock(node.left);
      const right = expressionToBlock(node.right);
      if (['and', 'or'].includes(node.operator)) {
        return {
          type: 'logic_operation',
          fields: { OP: node.operator.toUpperCase() },
          inputs: { A: { block: left }, B: { block: right } }
        };
      }
      if (['==', '!=', '<', '<=', '>', '>='].includes(node.operator)) {
        const operatorMap = {
          '==': 'EQ',
          '!=': 'NEQ',
          '<': 'LT',
          '<=': 'LTE',
          '>': 'GT',
          '>=': 'GTE'
        };
        return {
          type: 'logic_compare',
          fields: { OP: operatorMap[node.operator] },
          inputs: { A: { block: left }, B: { block: right } }
        };
      }
      if (node.operator === '//') {
        return {
          type: 'math_division_consult',
          inputs: { DIVIDEND: { block: left }, DIVISOR: { block: right } }
        };
      }
      if (node.operator === '%') {
        return {
          type: 'math_modulo',
          inputs: { DIVIDEND: { block: left }, DIVISOR: { block: right } }
        };
      }
      const operatorMap = {
        '+': 'ADD',
        '-': 'MINUS',
        '*': 'MULTIPLY',
        '/': 'DIVIDE',
        '**': 'POWER'
      };
      if (operatorMap[node.operator]) {
        return {
          type: 'math_arithmetic',
          fields: { OP: operatorMap[node.operator] },
          inputs: { A: { block: left }, B: { block: right } }
        };
      }
      return customExpression(node.source);
    }
    if (node.type === 'list') {
      return {
        type: 'lists_create_with',
        extraState: { itemCount: node.items.length },
        inputs: Object.fromEntries(
          node.items.map((item, index) => [
            `ADD${index}`,
            { block: expressionToBlock(item) }
          ])
        )
      };
    }
    if (node.type === 'attribute') {
      if (
        node.object.type === 'name' &&
        faceLoopVariables.has(node.object.name)
      ) {
        const typeMap = {
          x: 'X',
          y: 'Y',
          w: '2',
          h: '3',
          score: 'Confidence'
        };
        if (typeMap[node.property]) {
          return {
            type: 'ai_model_xy',
            fields: {
              varitem: variableRef(node.object.name),
              TYPE: typeMap[node.property]
            }
          };
        }
      }
      if (
        node.object.type === 'name' &&
        node.object.name === 'math' &&
        ['pi', 'e'].includes(node.property)
      ) {
        return {
          type: 'math_constant',
          fields: { CONSTANT: node.property === 'pi' ? 'PI' : 'E' }
        };
      }
      return customExpression(node.source);
    }
    if (node.type === 'call') {
      const callee =
        node.callee.type === 'name'
          ? node.callee.name
          : node.callee.type === 'attribute'
            ? `${node.callee.object.source}.${node.callee.property}`
            : '';
      const knownFunction = knownFunctions.get(callee);
      if (callee === 'cam.read' && node.args.length === 0) {
        return { type: 'ai_camera_snapshot' };
      }
      if (
        callee === 'len' &&
        node.args.length === 1 &&
        node.args[0].type === 'name' &&
        node.args[0].name === 'faces'
      ) {
        return { type: 'ai_model_face' };
      }
      if (knownFunction?.hasReturn) {
        return {
          type: 'procedures_callreturn',
          extraState: {
            name: callee,
            params: knownFunction.params
          },
          inputs: Object.fromEntries(
            node.args.map((argument, index) => [
              `ARG${index}`,
              { block: expressionToBlock(argument) }
            ])
          )
        };
      }
      if (callee === 'random.randint' && node.args.length === 2) {
        return {
          type: 'math_random_int',
          inputs: {
            FROM: { block: expressionToBlock(node.args[0]) },
            TO: { block: expressionToBlock(node.args[1]) }
          }
        };
      }
      if (callee === 'random.randrange' && node.args.length >= 1) {
        const [start = { type: 'number', value: 0 }, stop, step = { type: 'number', value: 1 }] =
          node.args.length === 1
            ? [{ type: 'number', value: 0 }, node.args[0], { type: 'number', value: 1 }]
            : [node.args[0], node.args[1], node.args[2] || { type: 'number', value: 1 }];
        return {
          type: 'math_random_randrange',
          inputs: {
            start: { block: expressionToBlock(start) },
            stop: { block: expressionToBlock(stop) },
            step: { block: expressionToBlock(step) }
          }
        };
      }
      if (callee === 'random.random' && node.args.length === 0) {
        return { type: 'math_random_float' };
      }
      if (['int', 'float'].includes(callee) && node.args.length === 1) {
        return {
          type: 'math_convert',
          fields: { TYPE0: callee },
          inputs: { INPUT0: { block: expressionToBlock(node.args[0]) } }
        };
      }
      if (callee === 'abs' && node.args.length === 1) {
        return {
          type: 'math_single',
          fields: { OP: 'ABS' },
          inputs: { NUM: { block: expressionToBlock(node.args[0]) } }
        };
      }
      return customExpression(node.source);
    }
    return customExpression(node.source);
  };

  const statementToBlock = (sourceLine, { insideFunction = false } = {}) => {
    const text = sourceLine.trim();
    if (
      /^faceDetector\s*=\s*nn\.YOLO11\(\s*model\s*=\s*["']\/root\/models\/yolo11s_face\.mud["']\s*\)$/.test(
        text
      )
    ) {
      return { type: 'ai_model_face_recognition_init' };
    }
    const faceDetect = text.match(
      /^faces\s*=\s*faceDetector\.detect\(\s*([A-Za-z_]\w*)\s*,.*\)$/
    );
    if (faceDetect && variableRef(faceDetect[1])) {
      return {
        type: 'ai_model_face_recognition_load',
        fields: { varitem: variableRef(faceDetect[1]) }
      };
    }
    if (
      hasScreenInit &&
      (/^image\.load_font\(/.test(text) ||
        /^image\.set_default_font\(/.test(text))
    ) {
      return { skip: true };
    }
    if (/^cam\s*=\s*camera\.Camera\(.*\)$/.test(text)) {
      return { type: 'ai_camera_init' };
    }
    if (/^disp\s*=\s*display\.Display\(.*\)$/.test(text)) {
      return {
        type: 'ai_lcd_screeninit',
        fields: { isScreen: 'False' }
      };
    }
    const canvasInit = text.match(
      /^([A-Za-z_]\w*)\s*=\s*image\.Image\(\s*([^,]+),\s*([^,]+),\s*bg\s*=\s*image\.COLOR_BLACK\s*\)$/
    );
    if (canvasInit && !RESERVED_VARIABLES.has(canvasInit[1])) {
      return {
        type: 'ai_lcd_createnonecarvas',
        fields: { varitem: variableRef(canvasInit[1]) },
        inputs: {
          wh: { block: sizeBlock(canvasInit[2], canvasInit[3]) }
        }
      };
    }
    const cameraRead = text.match(/^([A-Za-z_]\w*)\s*=\s*cam\.read\(\)$/);
    if (cameraRead && !RESERVED_VARIABLES.has(cameraRead[1])) {
      return {
        type: 'variables_set',
        fields: { VAR: variableRef(cameraRead[1]) },
        inputs: {
          VALUE: { block: { type: 'ai_camera_snapshot' } }
        }
      };
    }

    const call = parseCallText(text);
    if (call) {
      if (call.callee === 'time.sleep' && call.positional.length === 1) {
        return {
          type: 'time_delayseconds',
          inputs: {
            DELAY_TIME_MICRO: {
              block: valueBlock(call.positional[0])
            }
          }
        };
      }
      if (call.callee === 'print' && call.positional.length === 1) {
        return {
          type: 'serial_comm_print',
          inputs: {
            serial_comm_input: {
              block: stringBlock(call.positional[0])
            }
          }
        };
      }
      const method = call.callee.match(/^([A-Za-z_]\w*)\.(.+)$/);
      if (method) {
        const [, objectName, methodName] = method;
        if (
          methodName === 'append' &&
          call.positional.length === 1 &&
          variableRef(objectName)
        ) {
          const lastItem = appendableValueBlock(call.positional[0]);
          if (lastItem) {
            return {
              type: 'lists_append',
              inputs: {
                list_name: {
                  block: {
                    type: 'variables_get',
                    fields: { VAR: variableRef(objectName) }
                  }
                },
                last_item: {
                  block: lastItem
                }
              }
            };
          }
        }
        if (
          methodName === 'extend' &&
          call.positional.length === 1 &&
          variableRef(objectName)
        ) {
          return {
            type: 'lists_extend',
            inputs: {
              list_name: {
                block: {
                  type: 'variables_get',
                  fields: { VAR: variableRef(objectName) }
                }
              },
              extend_list: {
                block: valueBlock(call.positional[0])
              }
            }
          };
        }
        if (
          methodName === 'clear' &&
          objectName !== 'canvas' &&
          call.positional.length === 0 &&
          variableRef(objectName)
        ) {
          return {
            type: 'lists_clear',
            inputs: {
              list_name: {
                block: {
                  type: 'variables_get',
                  fields: { VAR: variableRef(objectName) }
                }
              }
            }
          };
        }
        if (
          methodName === 'clear' &&
          call.positional.length === 0 &&
          variableRef(objectName)
        ) {
          return {
            type: 'ai_lcd_clearcanvas',
            fields: { varitem: variableRef(objectName) }
          };
        }
        if (
          methodName === 'show' &&
          objectName === 'disp' &&
          call.positional.length === 1 &&
          /^[A-Za-z_]\w*$/.test(call.positional[0]) &&
          variableRef(call.positional[0])
        ) {
          return {
            type: 'ai_lcd_showcarvas_set_display',
            fields: { varitem: variableRef(call.positional[0]) }
          };
        }
        if (
          methodName === 'set_resolution' &&
          objectName === 'cam' &&
          call.positional.length === 2 &&
          numberLiteral(call.positional[0]) !== null &&
          numberLiteral(call.positional[1]) !== null
        ) {
          return {
            type: 'ai_camera_windows',
            fields: {
              window_w: numberLiteral(call.positional[0]),
              window_h: numberLiteral(call.positional[1])
            }
          };
        }
        if (
          methodName === 'draw_string' &&
          call.positional.length >= 3 &&
          variableRef(objectName)
        ) {
          return {
            type: 'ai_lcd_textcarvas',
            fields: { varitem: variableRef(objectName) },
            inputs: {
              POSA: {
                block: coordinateBlock(call.positional[0], call.positional[1])
              },
              CONTENT: { block: stringBlock(call.positional[2]) },
              COLOR: {
                block: colorBlock(call.keywords.color || '(255,255,255)')
              },
              Scale: {
                block: valueBlock(call.keywords.scale || '1')
              }
            }
          };
        }
        if (
          methodName === 'draw_line' &&
          call.positional.length >= 4 &&
          variableRef(objectName)
        ) {
          return {
            type: 'ai_lcd_linecarvas',
            fields: { varitem: variableRef(objectName) },
            inputs: {
              POSA: {
                block: coordinateBlock(call.positional[0], call.positional[1])
              },
              POSB: {
                block: coordinateBlock(call.positional[2], call.positional[3])
              },
              COLOR: {
                block: colorBlock(call.keywords.color || '(255,255,255)')
              },
              Scale: {
                block: valueBlock(call.keywords.thickness || '1')
              }
            }
          };
        }
        if (
          methodName === 'draw_circle' &&
          call.positional.length >= 3 &&
          variableRef(objectName)
        ) {
          return {
            type: 'ai_lcd_drawcirclecarvas',
            fields: {
              varitem: variableRef(objectName),
              rect_type:
                String(call.keywords.thickness || '').trim() === '-1'
                  ? 'fillrect'
                  : 'rect'
            },
            inputs: {
              POSA: {
                block: coordinateBlock(call.positional[0], call.positional[1])
              },
              Scale: { block: valueBlock(call.positional[2]) },
              COLOR: {
                block: colorBlock(call.keywords.color || '(255,255,255)')
              },
              Scale_0: {
                block: valueBlock(call.keywords.thickness || '1')
              }
            }
          };
        }
        if (
          methodName === 'draw_rect' &&
          call.positional.length >= 4 &&
          variableRef(objectName)
        ) {
          return {
            type: 'ai_lcd_draw_rectangle',
            fields: {
              varitem: variableRef(objectName),
              rect_type:
                String(call.keywords.thickness || '').trim() === '-1'
                  ? 'fillrect'
                  : 'rect'
            },
            inputs: {
              POSA: {
                block: coordinateBlock(call.positional[0], call.positional[1])
              },
              POSB: {
                block: sizeBlock(call.positional[2], call.positional[3])
              },
              COLOR: {
                block: colorBlock(call.keywords.color || '(255,255,255)')
              }
            }
          };
        }
      }
    }
    const functionCall = text.match(/^([A-Za-z_]\w*)\((.*)\)$/);
    if (functionCall) {
      const args = splitTopLevel(functionCall[2]);
      if (
        displayWrappers.has(functionCall[1]) &&
        args.length === 1 &&
        variableRef(args[0])
      ) {
        return {
          type: 'ai_lcd_showcarvas_set_display',
          fields: { varitem: variableRef(args[0]) }
        };
      }
      const knownFunction = knownFunctions.get(functionCall[1]);
      if (knownFunction && !knownFunction.hasReturn) {
        return {
          type: 'procedures_callnoreturn',
          extraState: {
            name: knownFunction.name,
            params: knownFunction.params
          },
          inputs: Object.fromEntries(
            args.map((argument, index) => {
              const expression = parseExpression(argument);
              return [
                `ARG${index}`,
                {
                  block:
                    expressionToBlock(expression) ||
                    customExpression(argument)
                }
              ];
            })
          )
        };
      }
    }
    const assignment = text.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/);
    if (
      assignment &&
      !text.includes('==') &&
      !RESERVED_VARIABLES.has(assignment[1]) &&
      !insideFunction
    ) {
      const expression = parseExpression(assignment[2]);
      return {
        type: 'variables_set',
        fields: { VAR: variableRef(assignment[1]) },
        inputs: {
          VALUE: {
            block:
              expressionToBlock(expression) ||
              customExpression(assignment[2])
          }
        }
      };
    }

    const augmented = text.match(
      /^([A-Za-z_]\w*)\s*(\+=|-=|\*=|\/=)\s*(.+)$/
    );
    if (
      augmented &&
      !RESERVED_VARIABLES.has(augmented[1]) &&
      !insideFunction
    ) {
      const expression = parseExpression(augmented[3]);
      const operatorMap = {
        '+=': 'ADD',
        '-=': 'MINUS',
        '*=': 'MULTIPLY',
        '/=': 'DIVIDE'
      };
      return {
        type: 'variables_set',
        fields: { VAR: variableRef(augmented[1]) },
        inputs: {
          VALUE: {
            block: {
              type: 'math_arithmetic',
              fields: { OP: operatorMap[augmented[2]] },
              inputs: {
                A: {
                  block: {
                    type: 'variables_get',
                    fields: { VAR: variableRef(augmented[1]) }
                  }
                },
                B: {
                  block:
                    expressionToBlock(expression) ||
                    customExpression(augmented[3])
                }
              }
            }
          }
        }
      };
    }

    return null;
  };

  const parseSequence = (sourceLines, { insideFunction = false } = {}) => {
    const lines = dedentLines(trimBlankEdges(sourceLines));
    const result = [];
    let index = 0;

    while (index < lines.length) {
      while (index < lines.length && isBlank(lines[index])) index += 1;
      if (index >= lines.length) break;

      const start = index;
      const indent = lineIndent(lines[start]);
      index += 1;
      while (
        index < lines.length &&
        (isBlank(lines[index]) || lineIndent(lines[index]) > indent)
      ) {
        index += 1;
      }

      const nodeLines = trimBlankEdges(lines.slice(start, index));
      const header = nodeLines[0].slice(indent);
      const bodyLines = dedentLines(nodeLines.slice(1));
      const fullCode = dedentLines(nodeLines, indent).join('\n').trimEnd();
      const loop = header.match(/^while\s+(.+):\s*(?:#.*)?$/);
      const forRange = header.match(
        /^for\s+([A-Za-z_]\w*)\s+in\s+range\((.*)\):\s*(?:#.*)?$/
      );
      const conditional = header.match(/^if\s+(.+):\s*(?:#.*)?$/);
      const functionDefinition = header.match(
        /^def\s+([A-Za-z_]\w*)\(([^)]*)\):\s*(?:#.*)?$/
      );

      if (functionDefinition) {
        const name = functionDefinition[1];
        if (
          name.startsWith('v831_display_show_') &&
          bodyLines.join('\n').includes('disp.show(')
        ) {
          displayWrappers.add(name);
          continue;
        }
        const parameterSource = functionDefinition[2].trim();
        const params = parameterSource
          ? splitTopLevel(parameterSource).map((parameter) =>
              parameter.trim()
            )
          : [];
        if (
          params.every(
            (parameter) =>
              /^[A-Za-z_]\w*$/.test(parameter) &&
              !RESERVED_VARIABLES.has(parameter)
          )
        ) {
          const body = [...bodyLines];
          let returnCode = '';
          for (let bodyIndex = body.length - 1; bodyIndex >= 0; bodyIndex -= 1) {
            if (isBlank(body[bodyIndex])) continue;
            const returnMatch = body[bodyIndex]
              .trim()
              .match(/^return(?:\s+(.+))?$/);
            if (returnMatch && lineIndent(body[bodyIndex]) === 0) {
              returnCode = returnMatch[1] || '';
              body.splice(bodyIndex, 1);
            }
            break;
          }
          const hasReturn = Boolean(returnCode);
          knownFunctions.set(name, {
            name,
            params,
            hasReturn
          });
          for (const parameter of params) variableRef(parameter);
          const bodyBlock = chainBlocks(
            parseSequence(body, { insideFunction: true })
          );
          const returnExpression = hasReturn
            ? parseExpression(returnCode)
            : null;
          result.push({
            type: hasReturn
              ? 'procedures_defreturn'
              : 'procedures_defnoreturn',
            extraState: {
              params: params.map((parameter) => ({
                name: parameter,
                id: variableRef(parameter).id
              }))
            },
            fields: { NAME: name },
            inputs: {
              ...(bodyBlock ? { STACK: { block: bodyBlock } } : {}),
              ...(hasReturn
                ? {
                    RETURN: {
                      block:
                        expressionToBlock(returnExpression) ||
                        customExpression(returnCode)
                    }
                  }
                : {})
            }
          });
          continue;
        }
      }

      if (loop && bodyLines.some((line) => !isBlank(line))) {
        const bodyBlock = chainBlocks(
          parseSequence(bodyLines, { insideFunction })
        );
        const condition =
          expressionToBlock(parseExpression(loop[1])) ||
          customExpression(loop[1]);
        result.push({
          type: 'controls_whileUntil',
          fields: { MODE: 'WHILE' },
          inputs: {
            BOOL: { block: condition },
            ...(bodyBlock ? { DO: { block: bodyBlock } } : {})
          }
        });
        continue;
      }

      if (forRange && bodyLines.some((line) => !isBlank(line))) {
        const variable = forRange[1];
        const args = splitTopLevel(forRange[2]);
        if (
          variableRef(variable) &&
          args.length >= 1 &&
          args.length <= 3
        ) {
          const fromSource = args.length === 1 ? '0' : args[0];
          const stopSource = args.length === 1 ? args[0] : args[1];
          const stepSource = args[2] || '1';
          const stepValue = numberLiteral(stepSource);
          if (stepValue === null || stepValue > 0) {
            const bodyBlock = chainBlocks(
              parseSequence(bodyLines, { insideFunction })
            );
            result.push({
              type: 'controls_for',
              fields: { VAR: variableRef(variable) },
              inputs: {
                FROM: { block: valueBlock(fromSource) },
                TO: { block: decrementBlock(stopSource) },
                BY: { block: valueBlock(stepSource) },
                ...(bodyBlock ? { DO: { block: bodyBlock } } : {})
              }
            });
            continue;
          }
        }
      }

      const forEach = header.match(
        /^for\s+([A-Za-z_]\w*)\s+in\s+(.+):\s*(?:#.*)?$/
      );
      if (forEach && bodyLines.some((line) => !isBlank(line))) {
        const variable = forEach[1];
        if (variableRef(variable)) {
          if (forEach[2].trim() === 'faces') {
            faceLoopVariables.add(variable);
          }
          const bodyBlock = chainBlocks(
            parseSequence(bodyLines, { insideFunction })
          );
          result.push({
            type: 'controls_forEach',
            fields: { VAR: variableRef(variable) },
            inputs: {
              LIST: { block: valueBlock(forEach[2]) },
              ...(bodyBlock ? { DO: { block: bodyBlock } } : {})
            }
          });
          continue;
        }
      }

      if (conditional && bodyLines.some((line) => !isBlank(line))) {
        const condition =
          expressionToBlock(parseExpression(conditional[1])) ||
          customExpression(conditional[1]);
        const bodyBlock = chainBlocks(
          parseSequence(bodyLines, { insideFunction })
        );
        const inputs = {
          IF0: { block: condition },
          ...(bodyBlock ? { DO0: { block: bodyBlock } } : {})
        };
        let elseIfCount = 0;
        let hasElse = false;

        while (index < lines.length && lineIndent(lines[index]) === indent) {
          const branchHeader = lines[index].slice(indent).trim();
          const elif = branchHeader.match(/^elif\s+(.+):\s*(?:#.*)?$/);
          if (elif) {
            const elifStart = index;
            index += 1;
            while (
              index < lines.length &&
              (isBlank(lines[index]) || lineIndent(lines[index]) > indent)
            ) {
              index += 1;
            }
            const elifLines = trimBlankEdges(
              lines.slice(elifStart + 1, index)
            );
            const elifBlock = chainBlocks(
              parseSequence(elifLines, { insideFunction })
            );
            const branchNumber = elseIfCount + 1;
            inputs[`IF${branchNumber}`] = {
              block:
                expressionToBlock(parseExpression(elif[1])) ||
                customExpression(elif[1])
            };
            if (elifBlock) {
              inputs[`DO${branchNumber}`] = { block: elifBlock };
            }
            elseIfCount += 1;
            continue;
          }
          if (/^else:\s*(?:#.*)?$/.test(branchHeader)) {
            const elseStart = index;
            index += 1;
            while (
              index < lines.length &&
              (isBlank(lines[index]) || lineIndent(lines[index]) > indent)
            ) {
              index += 1;
            }
            const elseLines = trimBlankEdges(
              lines.slice(elseStart + 1, index)
            );
            const elseBlock = chainBlocks(
              parseSequence(elseLines, { insideFunction })
            );
            if (elseBlock) {
              inputs.ELSE = { block: elseBlock };
              hasElse = true;
            }
          }
          break;
        }

        result.push({
          type: 'controls_if',
          extraState: {
            elseIfCount,
            hasElse
          },
          inputs
        });
        continue;
      }

      if (nodeLines.length === 1) {
        const statement = statementToBlock(header, { insideFunction });
        if (statement) {
          if (!statement.skip) result.push(statement);
          continue;
        }
      }

      result.push({
        type: CUSTOM_STATEMENT_TYPE,
        extraState: { code: fullCode }
      });
    }

    const chained = [];
    let head = null;
    let tail = null;
    const flush = () => {
      if (head) {
        chained.push(head);
        head = null;
        tail = null;
      }
    };
    for (const block of result) {
      if (
        block.type === 'procedures_defnoreturn' ||
        block.type === 'procedures_defreturn'
      ) {
        flush();
        chained.push(block);
        continue;
      }
      if (tail) {
        tail.next = { block };
      } else {
        head = block;
      }
      tail = block;
    }
    flush();
    return chained;
  };

  return {
    parseSequence,
    getVariables: () => variableBlocks
  };
}

function countBlockTypes(state) {
  const counts = new Map();
  const visit = (value) => {
    if (!value || typeof value !== 'object') return;
    if (typeof value.type === 'string') {
      counts.set(value.type, (counts.get(value.type) || 0) + 1);
    }
    for (const child of Object.values(value)) visit(child);
  };
  visit(state);
  return counts;
}

function walkBlockTree(block, visitor) {
  if (!block || typeof block !== 'object') return;
  visitor(block);
  if (block.inputs) {
    for (const input of Object.values(block.inputs)) {
      if (input?.block) walkBlockTree(input.block, visitor);
      if (input?.shadow) walkBlockTree(input.shadow, visitor);
    }
  }
  if (block.next?.block) walkBlockTree(block.next.block, visitor);
}

function parseImportBlock(code) {
  const firstLine = String(code || '')
    .split(/\r?\n/)
    .find((line) => line.trim());
  const line = String(firstLine || '').trim();
  let match = line.match(/^from\s+([A-Za-z_]\w*)\s+import\s+(.+)$/);
  if (match) {
    return {
      kind: 'from',
      module: match[1],
      names: splitTopLevel(match[2]).map(
        (item) => item.split(/\s+as\s+/i)[0].trim()
      )
    };
  }
  match = line.match(/^import\s+(.+)$/);
  if (match) {
    return {
      kind: 'module',
      modules: splitTopLevel(match[1]).map(
        (item) => item.split(/\s+as\s+/i)[0].trim()
      )
    };
  }
  return null;
}

function pruneCoveredImportBlocks(state) {
  const counts = countBlockTypes(state);
  const coveredModules = new Set();
  const coveredMaixNames = new Set();
  const prunableStandardModules = new Set([
    'base64',
    'collections',
    'itertools',
    'json',
    'math',
    'os',
    'random',
    're',
    'time'
  ]);
  const coverMaix = (names) =>
    names.forEach((name) => coveredMaixNames.add(name));

  if (counts.has('ai_lcd_screeninit')) {
    coverMaix(['display', 'image', 'camera', 'app']);
    coveredModules.add('os');
  }
  if (counts.has('ai_camera_init')) {
    coverMaix(['camera', 'image', 'app']);
    coveredModules.add('os');
  }
  if (counts.has('ai_lcd_showcarvas_set_display')) {
    coveredModules.add('base64');
    coveredModules.add('time');
  }
  if (
    counts.has('time_delayseconds') ||
    counts.has('time_delay') ||
    counts.has('time_delaymicros') ||
    counts.has('time_millis') ||
    counts.has('time_micros')
  ) {
    coveredModules.add('time');
  }
  if (
    counts.has('math_random_int') ||
    counts.has('math_random_randrange') ||
    counts.has('math_random_float')
  ) {
    coveredModules.add('random');
  }

  const remainingCustomCode = [];
  for (const block of state.blocks.blocks) {
    walkBlockTree(block, (item) => {
      if (!item.type?.startsWith('custom_python_')) return;
      const code = String(item.extraState?.code || '');
      if (!parseImportBlock(code)) remainingCustomCode.push(code);
    });
  }
  const customUsage = remainingCustomCode.join('\n');

  const shouldDrop = (block) => {
    if (block.type !== CUSTOM_STATEMENT_TYPE) return false;
    const parsed = parseImportBlock(block.extraState?.code);
    if (!parsed) return false;
    if (parsed.kind === 'from' && parsed.module === 'maix') {
      return parsed.names.every((name) => coveredMaixNames.has(name));
    }
    if (parsed.kind === 'module') {
      return parsed.modules.every(
        (module) =>
          !new RegExp(`\\b${module}\\.`).test(customUsage) &&
          (coveredModules.has(module) ||
            prunableStandardModules.has(module))
      );
    }
    return false;
  };

  const pruneChain = (block) => {
    if (!block || typeof block !== 'object') return null;
    if (block.inputs) {
      for (const input of Object.values(block.inputs)) {
        if (input?.block) input.block = pruneChain(input.block);
        if (input?.shadow) input.shadow = pruneChain(input.shadow);
      }
    }
    if (block.next?.block) {
      block.next.block = pruneChain(block.next.block);
      if (!block.next.block) delete block.next;
    }
    if (shouldDrop(block)) return block.next?.block || null;
    return block;
  };

  state.blocks.blocks = state.blocks.blocks
    .map(pruneChain)
    .filter(Boolean);
  return state;
}

export function convertPythonToBlockState(code) {
  const source = String(code || '').trim();
  if (!source) {
    return {
      state: { blocks: { languageVersion: 0, blocks: [] }, variables: [] },
      stats: {
        totalBlocks: 0,
        nativeBlocks: 0,
        customBlocks: 0,
        blockTypes: {}
      }
    };
  }

  const hasScreenInit = /^disp\s*=\s*display\.Display\(/m.test(source);
  const converter = createConverter({ hasScreenInit });
  const blocks = converter.parseSequence(
    removeAbsorbedScreenBoilerplate(
      joinContinuationLines(normalizeSource(source)),
      hasScreenInit
    )
  );
  const state = {
    blocks: {
      languageVersion: 0,
      blocks
    },
    variables: converter.getVariables()
  };
  pruneCoveredImportBlocks(state);
  const counts = countBlockTypes(state);
  const totalBlocks = [...counts.values()].reduce((sum, value) => sum + value, 0);
  const customBlocks =
    (counts.get(CUSTOM_STATEMENT_TYPE) || 0) +
    (counts.get(CUSTOM_EXPRESSION_TYPE) || 0);

  return {
    state,
    stats: {
      totalBlocks,
      nativeBlocks: totalBlocks - customBlocks,
      customBlocks,
      blockTypes: Object.fromEntries(counts)
    }
  };
}
