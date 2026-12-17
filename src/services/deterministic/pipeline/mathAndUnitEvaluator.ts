// ─────────────────────────────────────────────────────────────────────────────
// Safe Deterministic Math, Unit & Date Evaluator (NO eval / NO Function)
// ─────────────────────────────────────────────────────────────────────────────

type MathToken =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '%' | '^' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

const MATH_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  phi: (1 + Math.sqrt(5)) / 2,
};

const MATH_FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sqrt: (x) => Math.sqrt(x),
  abs: (x) => Math.abs(x),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  asin: (x) => Math.asin(x),
  acos: (x) => Math.acos(x),
  atan: (x) => Math.atan(x),
  log: (x) => Math.log10(x),
  log10: (x) => Math.log10(x),
  log2: (x) => Math.log2(x),
  ln: (x) => Math.log(x),
  exp: (x) => Math.exp(x),
  round: (x) => Math.round(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  min: (...xs) => Math.min(...xs),
  max: (...xs) => Math.max(...xs),
  pow: (a, b) => Math.pow(a, b),
};

function tokenizeMath(expr: string): MathToken[] | null {
  if (expr.length === 0 || expr.length > 240) return null;
  const tokens: MathToken[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotSeen = false;
      while (i < expr.length && /[0-9._]/.test(expr[i])) {
        if (expr[i] === '.') {
          if (dotSeen) return null;
          dotSeen = true;
        }
        if (expr[i] !== '_') numStr += expr[i];
        i += 1;
      }
      if (i < expr.length && (expr[i] === 'e' || expr[i] === 'E')) {
        const next = expr[i + 1];
        if (next && /[0-9+-]/.test(next)) {
          numStr += expr[i];
          i += 1;
          if (expr[i] === '+' || expr[i] === '-') {
            numStr += expr[i];
            i += 1;
          }
          while (i < expr.length && /[0-9]/.test(expr[i])) {
            numStr += expr[i];
            i += 1;
          }
        }
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) return null;
      tokens.push({ type: 'number', value: val });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[a-zA-Z0-9]/.test(expr[i])) {
        ident += expr[i];
        i += 1;
      }
      tokens.push({ type: 'ident', value: ident.toLowerCase() });
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%' || ch === '^') {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    if (ch === '×') {
      tokens.push({ type: 'op', value: '*' });
      i += 1;
      continue;
    }
    if (ch === '÷') {
      tokens.push({ type: 'op', value: '/' });
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i += 1;
      continue;
    }
    return null;
  }
  return tokens;
}

export function evaluateSafeMathExpression(rawExpression: string): number | null {
  const cleaned = rawExpression
    .trim()
    .replace(/^(?:calc(?:ulate)?|compute|eval(?:uate)?|=)\s+/i, '')
    .replace(/\*\*/g, '^')
    .replace(/^[=]+/, '')
    .replace(/[=?؟]+$/, '')
    .trim();

  if (!cleaned || !/[0-9]/.test(cleaned)) return null;
  // Require at least one operator or function call so bare numbers like "2026" aren't hijacked
  if (!/[+\-*/%^×÷()]/.test(cleaned)) return null;

  const tokens = tokenizeMath(cleaned);
  if (!tokens || tokens.length === 0) return null;

  let pos = 0;
  let depth = 0;
  const MAX_DEPTH = 32;

  const peek = (): MathToken | undefined => tokens[pos];
  const consume = (): MathToken | undefined => tokens[pos++];

  const parseExpression = (): number => {
    let left = parseTerm();
    while (true) {
      const tok = peek();
      if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        consume();
        const right = parseTerm();
        left = tok.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (true) {
      const tok = peek();
      if (
        tok?.type === 'op' &&
        (tok.value === '*' || tok.value === '/' || tok.value === '%')
      ) {
        consume();
        const right = parsePower();
        if (tok.value === '*') left *= right;
        else if (tok.value === '/') {
          if (right === 0) throw new Error('Division by zero');
          left /= right;
        } else {
          if (right === 0) throw new Error('Modulo by zero');
          left %= right;
        }
      } else {
        break;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    const tok = peek();
    if (tok?.type === 'op' && tok.value === '^') {
      consume();
      const exponent = parsePower();
      return Math.pow(base, exponent);
    }
    return base;
  };

  const parseUnary = (): number => {
    const tok = peek();
    if (tok?.type === 'op' && tok.value === '+') {
      consume();
      return parseUnary();
    }
    if (tok?.type === 'op' && tok.value === '-') {
      consume();
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    if (++depth > MAX_DEPTH) throw new Error('Expression nesting limit exceeded');
    try {
      const tok = consume();
      if (!tok) throw new Error('Unexpected end of expression');

      if (tok.type === 'number') return tok.value;

      if (tok.type === 'ident') {
        if (tok.value in MATH_CONSTANTS) {
          return MATH_CONSTANTS[tok.value];
        }
        const fn = MATH_FUNCTIONS[tok.value];
        if (!fn) throw new Error(`Unknown identifier: ${tok.value}`);
        const lp = consume();
        if (lp?.type !== 'lparen') {
          throw new Error(`Expected '(' after ${tok.value}`);
        }
        const args: number[] = [];
        if (peek()?.type !== 'rparen') {
          args.push(parseExpression());
          while (peek()?.type === 'comma') {
            consume();
            args.push(parseExpression());
          }
        }
        const rp = consume();
        if (rp?.type !== 'rparen') {
          throw new Error(`Expected ')' after arguments to ${tok.value}`);
        }
        if (args.length === 0) throw new Error('Function requires arguments');
        return fn(...args);
      }

      if (tok.type === 'lparen') {
        const inner = parseExpression();
        const rp = consume();
        if (rp?.type !== 'rparen') throw new Error("Expected ')'");
        return inner;
      }

      throw new Error('Unexpected token');
    } finally {
      depth -= 1;
    }
  };

  try {
    const result = parseExpression();
    if (pos !== tokens.length || !Number.isFinite(result)) return null;
    return Number(result.toPrecision(12));
  } catch {
    return null;
  }
}

interface UnitTable {
  category: string;
  toBase: Record<string, number>;
}

export const LINEAR_UNIT_TABLES: UnitTable[] = [
  {
    category: 'length',
    toBase: {
      mm: 0.001,
      cm: 0.01,
      m: 1,
      km: 1000,
      in: 0.0254,
      inch: 0.0254,
      inches: 0.0254,
      ft: 0.3048,
      foot: 0.3048,
      feet: 0.3048,
      yd: 0.9144,
      mi: 1609.344,
      mile: 1609.344,
      miles: 1609.344,
    },
  },
  {
    category: 'mass',
    toBase: {
      mg: 0.001,
      g: 1,
      kg: 1000,
      t: 1_000_000,
      oz: 28.349523125,
      lb: 453.59237,
      lbs: 453.59237,
    },
  },
  {
    category: 'data',
    toBase: {
      b: 1,
      byte: 1,
      bytes: 1,
      kb: 1024,
      mb: 1024 ** 2,
      gb: 1024 ** 3,
      tb: 1024 ** 4,
    },
  },
  {
    category: 'time',
    toBase: {
      ms: 0.001,
      s: 1,
      sec: 1,
      seconds: 1,
      min: 60,
      minute: 60,
      minutes: 60,
      h: 3600,
      hr: 3600,
      hour: 3600,
      hours: 3600,
      d: 86400,
      day: 86400,
      days: 86400,
    },
  },
  {
    category: 'speed',
    toBase: {
      'm/s': 1,
      'km/h': 1 / 3.6,
      kph: 1 / 3.6,
      mph: 0.44704,
      knot: 0.514444,
      knots: 0.514444,
    },
  },
];

export function evaluateUnitConversion(
  prompt: string
): { value: number; from: string; to: string; formatted: string } | null {
  const match = prompt
    .trim()
    .match(
      /^(?:convert\s+)?(-?\d+(?:\.\d+)?)\s*([a-zA-Z°/]+)\s+(?:to|in|->|=>)\s+([a-zA-Z°/]+)\s*[?؟]?$/i
    );
  if (!match) return null;

  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  const fromRaw = match[2].toLowerCase().replace(/^°/, '');
  const toRaw = match[3].toLowerCase().replace(/^°/, '');

  // Temperature conversions
  const normTemp = (u: string): 'c' | 'f' | 'k' | null => {
    if (u === 'c' || u === 'celsius') return 'c';
    if (u === 'f' || u === 'fahrenheit') return 'f';
    if (u === 'k' || u === 'kelvin') return 'k';
    return null;
  };
  const tFrom = normTemp(fromRaw);
  const tTo = normTemp(toRaw);
  if (tFrom && tTo) {
    const celsius =
      tFrom === 'c'
        ? amount
        : tFrom === 'f'
          ? ((amount - 32) * 5) / 9
          : amount - 273.15;
    const converted =
      tTo === 'c'
        ? celsius
        : tTo === 'f'
          ? (celsius * 9) / 5 + 32
          : celsius + 273.15;
    const rounded = Number(converted.toFixed(4));
    return {
      value: rounded,
      from: match[2],
      to: match[3],
      formatted: `${amount} ${match[2]} = **${rounded} ${match[3]}**`,
    };
  }

  for (const table of LINEAR_UNIT_TABLES) {
    const fFactor = table.toBase[fromRaw];
    const tFactor = table.toBase[toRaw];
    if (fFactor !== undefined && tFactor !== undefined) {
      const converted = (amount * fFactor) / tFactor;
      const rounded = Number(converted.toPrecision(8));
      return {
        value: rounded,
        from: match[2],
        to: match[3],
        formatted: `${amount} ${match[2]} = **${rounded} ${match[3]}**`,
      };
    }
  }
  return null;
}

export function evaluateDeterministicDateQuery(
  prompt: string,
  now = new Date()
): string | null {
  const trimmed = prompt.trim();

  // Exact date difference: "days between 2026-01-01 and 2026-12-31"
  const diffMatch = trimmed.match(
    /^(?:days\s+between|date\s+diff(?:erence)?)\s+(\d{4}-\d{2}-\d{2})\s+(?:and|to|-)\s+(\d{4}-\d{2}-\d{2})\s*[?؟]?$/i
  );
  if (diffMatch) {
    const d1 = Date.parse(`${diffMatch[1]}T00:00:00Z`);
    const d2 = Date.parse(`${diffMatch[2]}T00:00:00Z`);
    if (Number.isFinite(d1) && Number.isFinite(d2)) {
      const days = Math.round(Math.abs(d2 - d1) / 86_400_000);
      return `Difference between **${diffMatch[1]}** and **${diffMatch[2]}**: **${days} days** (${(days / 7).toFixed(2)} weeks).`;
    }
  }

  if (
    /^(?:what(?:'s| is)\s+(?:today'?s\s+date|the\s+date|the\s+current\s+time)|current\s+(?:date|time|utc\s+time)|امروز\s+چه\s+تاریخی\s+است|تاریخ\s+امروز|ساعت\s+چنده)\s*[?؟]?$/i.test(
      trimmed
    )
  ) {
    const iso = now.toISOString();
    const utcStr = now.toUTCString();
    let persianDate = '';
    try {
      persianDate = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
        dateStyle: 'full',
        timeStyle: 'short',
        timeZone: 'Asia/Tehran',
      }).format(now);
    } catch {
      persianDate = utcStr;
    }
    const isFa = /[\u0600-\u06FF]/.test(trimmed);
    return isFa
      ? `**تاریخ و زمان فعلی:**\n- شمسی (تهران): ${persianDate}\n- میلادی (UTC): \`${utcStr}\`\n- ISO-8601: \`${iso}\``
      : `**Current Date & Time:**\n- UTC: \`${utcStr}\`\n- ISO-8601: \`${iso}\`\n- Persian Calendar (Tehran): ${persianDate}`;
  }

  return null;
}
