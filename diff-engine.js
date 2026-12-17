/**
 * Local Diff Vault — 100% Offline Diff, Intraline Highlighter, JSON Canonicalizer,
 * Secret/PII Shield & Interactive Hunk Merge Engine.
 * Zero external dependencies.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DiffEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Secret & PII Shield Detection Patterns
  const SECRET_PATTERNS = [
    {
      id: 'AWS_ACCESS_KEY',
      label: 'AWS Access Key',
      regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
      mask: '[REDACTED:AWS_ACCESS_KEY]',
    },
    {
      id: 'GITHUB_TOKEN',
      label: 'GitHub Token',
      regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{22,}\b/g,
      mask: '[REDACTED:GITHUB_TOKEN]',
    },
    {
      id: 'STRIPE_KEY',
      label: 'Stripe API Key',
      regex: /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
      mask: '[REDACTED:STRIPE_KEY]',
    },
    {
      id: 'AI_API_KEY',
      label: 'OpenAI / Anthropic Key',
      regex: /\bsk-(?:proj-|ant-api\d*-)?[A-Za-z0-9_-]{20,}\b/g,
      mask: '[REDACTED:AI_API_KEY]',
    },
    {
      id: 'JWT',
      label: 'JWT Token',
      regex: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
      mask: '[REDACTED:JWT]',
    },
    {
      id: 'PRIVATE_KEY',
      label: 'Private Key Header',
      regex: /-----BEGIN (?:RSA |EC |OPENSSH |PGP |DSA )?PRIVATE KEY-----/g,
      mask: '[REDACTED:PRIVATE_KEY_HEADER]',
    },
    {
      id: 'EMAIL',
      label: 'Email Address',
      regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      mask: '[REDACTED:EMAIL]',
    },
  ];

  // Built-in realistic presets (using clearly synthetic placeholder tokens)
  const SAMPLE_PRESETS = {
    env: {
      id: 'env',
      title: '.env Production Config Diff',
      leftName: '.env.production',
      rightName: '.env.staging',
      recommendedOptions: { canonicalizeJson: false, sortLines: false },
      left: [
        '# Core Service Configuration',
        'APP_NAME=meridian-billing',
        'NODE_ENV=production',
        'PORT=8080',
        'LOG_LEVEL=warn',
        'REGION=us-east-1',
        '',
        '# Database & Cache',
        'DATABASE_POOL_MAX=20',
        'REDIS_TLS=true',
        'CACHE_TTL_SECONDS=300',
        '',
        '# External Credentials (Synthetic Examples)',
        'AWS_ACCESS_KEY_ID=' + ['AKIA', 'IOSFODNN7EXAMPLE'].join(''),
        'STRIPE_SECRET_KEY=' + ['sk', 'test', '51ExampleKey998877665544'].join('_'),
        'SERVICE_JWT=' + [
          'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
          'eyJzdWIiOiJ3b3JrZXItMDEiLCJyb2xlIjoiYWRtaW4ifQ',
          'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk',
        ].join('.'),
        'ALERT_EMAIL=oncall-prod@example.org',
        'LEGACY_WEBHOOK_MODE=enabled',
      ].join('\n'),
      right: [
        '# Core Service Configuration',
        'APP_NAME=meridian-billing',
        'NODE_ENV=production',
        'PORT=8443',
        'LOG_LEVEL=info',
        'REGION=eu-central-1',
        '',
        '# Database & Cache',
        'DATABASE_POOL_MAX=40',
        'REDIS_TLS=true',
        'CACHE_TTL_SECONDS=600',
        'RATE_LIMIT_RPM=1200',
        '',
        '# External Credentials (Synthetic Examples)',
        'AWS_ACCESS_KEY_ID=' + ['AKIA', 'IOSFODNN7EXAMPLE'].join(''),
        'STRIPE_SECRET_KEY=' + ['sk', 'test', '51RotatedKey112233445566'].join('_'),
        'GITHUB_DEPLOY_TOKEN=' + ['ghp', 'ExampleSyntheticToken1234567890abcd'].join('_'),
        'ALERT_EMAIL=platform-ops@example.org',
      ].join('\n'),
    },
    json: {
      id: 'json',
      title: 'Reordered JSON API Payload',
      leftName: 'payload-v1.json',
      rightName: 'payload-v2.json',
      recommendedOptions: { canonicalizeJson: true, sortLines: false },
      left: JSON.stringify(
        {
          status: 'ok',
          version: '2.1.0',
          requestId: 'req_98f3a1c2',
          billing: {
            currency: 'USD',
            interval: 'monthly',
            plan: 'enterprise',
            seats: 25,
            taxExempt: false,
          },
          features: {
            auditLogs: true,
            ssoSaml: true,
            edgeCache: false,
            customDomains: 5,
          },
          owner: {
            email: 'billing-admin@example.com',
            id: 'usr_4821',
          },
        },
        null,
        2
      ),
      right: JSON.stringify(
        {
          owner: {
            id: 'usr_4821',
            email: 'billing-admin@example.com',
          },
          features: {
            customDomains: 15,
            edgeCache: true,
            auditLogs: true,
            ssoSaml: true,
          },
          requestId: 'req_98f3a1c2',
          version: '2.2.0',
          billing: {
            taxExempt: false,
            seats: 40,
            plan: 'enterprise',
            currency: 'USD',
            interval: 'annual',
          },
          status: 'ok',
        },
        null,
        2
      ),
    },
    code: {
      id: 'code',
      title: 'Refactor Code Diff',
      leftName: 'rateLimiter.old.js',
      rightName: 'rateLimiter.new.js',
      recommendedOptions: { canonicalizeJson: false, sortLines: false },
      left: [
        'export function createRateLimiter(maxRequests, windowMs) {',
        '  const hits = new Map();',
        '',
        '  return function checkLimit(clientIp) {',
        '    const now = Date.now();',
        '    const record = hits.get(clientIp) || { count: 0, resetAt: now + windowMs };',
        '',
        '    if (now > record.resetAt) {',
        '      record.count = 0;',
        '      record.resetAt = now + windowMs;',
        '    }',
        '',
        '    record.count += 1;',
        '    hits.set(clientIp, record);',
        '    return record.count <= maxRequests;',
        '  };',
        '}',
      ].join('\n'),
      right: [
        'export function createRateLimiter({ maxRequests = 100, windowMs = 60_000 } = {}) {',
        '  const buckets = new Map();',
        '',
        '  return function checkLimit(clientKey) {',
        '    const now = Date.now();',
        '    let entry = buckets.get(clientKey);',
        '',
        '    if (!entry || now >= entry.resetAt) {',
        '      entry = { count: 0, resetAt: now + windowMs };',
        '    }',
        '',
        '    entry.count += 1;',
        '    buckets.set(clientKey, entry);',
        '',
        '    return {',
        '      allowed: entry.count <= maxRequests,',
        '      remaining: Math.max(0, maxRequests - entry.count),',
        '      resetAt: entry.resetAt,',
        '    };',
        '  };',
        '}',
      ].join('\n'),
    },
  };

  function splitLines(text) {
    if (!text) return [];
    const normalized = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    return normalized.split('\n');
  }

  /**
   * Recursively sort object keys for canonical JSON diffing.
   */
  function sortObjectKeysDeep(value) {
    if (Array.isArray(value)) {
      return value.map(sortObjectKeysDeep);
    }
    if (value !== null && typeof value === 'object') {
      const sorted = {};
      const keys = Object.keys(value).sort();
      for (const key of keys) {
        sorted[key] = sortObjectKeysDeep(value[key]);
      }
      return sorted;
    }
    return value;
  }

  function tryCanonicalizeJson(text) {
    if (!text || !text.trim()) {
      return { ok: true, text: text || '', error: null };
    }
    try {
      const parsed = JSON.parse(text);
      const canonical = JSON.stringify(sortObjectKeysDeep(parsed), null, 2);
      return { ok: true, text: canonical, error: null };
    } catch (err) {
      return { ok: false, text, error: err && err.message ? err.message : 'Invalid JSON' };
    }
  }

  function preprocessSide(rawText, options) {
    let text = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    let jsonStatus = null;

    if (options.canonicalizeJson) {
      const res = tryCanonicalizeJson(text);
      jsonStatus = res.ok ? 'ok' : res.error;
      if (res.ok) text = res.text;
    }

    let lines = text.length === 0 ? [] : text.split('\n');

    if (options.sortLines) {
      lines = lines.slice().sort((a, b) => a.localeCompare(b));
    }

    return {
      lines,
      text: lines.join('\n'),
      jsonStatus,
    };
  }

  function normalizeForCompare(line, options) {
    let s = line;
    if (options.ignoreWhitespace) {
      s = s.trim().replace(/\s+/g, ' ');
    }
    if (options.ignoreCase) {
      s = s.toLowerCase();
    }
    return s;
  }

  /**
   * Core Myers O(ND) shortest-edit-script diff on two arrays of comparable items.
   * Uses prefix/suffix trimming and guards against extreme pathological inputs.
   * Returns array of ops: { type: 'equal' | 'delete' | 'insert', aIdx, bIdx }
   */
  function myersDiffArrays(a, b, maxD) {
    const nTotal = a.length;
    const mTotal = b.length;

    // Trim common prefix
    let start = 0;
    while (start < nTotal && start < mTotal && a[start] === b[start]) {
      start++;
    }

    // Trim common suffix
    let endA = nTotal - 1;
    let endB = mTotal - 1;
    while (endA >= start && endB >= start && a[endA] === b[endB]) {
      endA--;
      endB--;
    }

    const ops = [];
    for (let i = 0; i < start; i++) {
      ops.push({ type: 'equal', aIdx: i, bIdx: i });
    }

    const aMidLen = endA - start + 1;
    const bMidLen = endB - start + 1;

    if (aMidLen === 0 && bMidLen > 0) {
      for (let j = 0; j < bMidLen; j++) {
        ops.push({ type: 'insert', aIdx: -1, bIdx: start + j });
      }
    } else if (bMidLen === 0 && aMidLen > 0) {
      for (let i = 0; i < aMidLen; i++) {
        ops.push({ type: 'delete', aIdx: start + i, bIdx: -1 });
      }
    } else if (aMidLen > 0 && bMidLen > 0) {
      const limit = Math.min(aMidLen + bMidLen, maxD || 5000);
      const offset = limit;
      const v = new Int32Array(2 * limit + 1);
      v.fill(-1);
      v[offset + 1] = 0;

      const trace = [];
      let foundD = -1;

      for (let d = 0; d <= limit; d++) {
        const snapshot = new Int32Array(2 * d + 1);
        for (let k = -d; k <= d; k += 2) {
          let x;
          if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) {
            x = v[offset + k + 1];
          } else {
            x = v[offset + k - 1] + 1;
          }
          let y = x - k;

          while (x < aMidLen && y < bMidLen && a[start + x] === b[start + y]) {
            x++;
            y++;
          }

          v[offset + k] = x;
          snapshot[k + d] = x;

          if (x >= aMidLen && y >= bMidLen) {
            foundD = d;
            break;
          }
        }
        trace.push(snapshot);
        if (foundD !== -1) break;
      }

      if (foundD === -1) {
        // Safe fallback when edit distance exceeds budget
        for (let i = 0; i < aMidLen; i++) {
          ops.push({ type: 'delete', aIdx: start + i, bIdx: -1 });
        }
        for (let j = 0; j < bMidLen; j++) {
          ops.push({ type: 'insert', aIdx: -1, bIdx: start + j });
        }
      } else {
        // Backtrack shortest edit script
        const midOps = [];
        let x = aMidLen;
        let y = bMidLen;

        for (let d = foundD; d > 0; d--) {
          const prev = trace[d - 1];
          const prevOffset = d - 1;
          const k = x - y;

          let prevK;
          if (
            k === -d ||
            (k !== d && prev[prevOffset + k - 1] < prev[prevOffset + k + 1])
          ) {
            prevK = k + 1;
          } else {
            prevK = k - 1;
          }

          const prevX = prev[prevOffset + prevK];
          const prevY = prevX - prevK;

          while (x > prevX && y > prevY) {
            x--;
            y--;
            midOps.push({ type: 'equal', aIdx: start + x, bIdx: start + y });
          }

          if (x === prevX) {
            y--;
            midOps.push({ type: 'insert', aIdx: -1, bIdx: start + y });
          } else {
            x--;
            midOps.push({ type: 'delete', aIdx: start + x, bIdx: -1 });
          }
        }

        while (x > 0 && y > 0) {
          x--;
          y--;
          midOps.push({ type: 'equal', aIdx: start + x, bIdx: start + y });
        }

        for (let i = midOps.length - 1; i >= 0; i--) {
          ops.push(midOps[i]);
        }
      }
    }

    // Append common suffix
    const suffixCount = nTotal - 1 - endA;
    for (let s = 0; s < suffixCount; s++) {
      ops.push({ type: 'equal', aIdx: endA + 1 + s, bIdx: endB + 1 + s });
    }

    return ops;
  }

  /**
   * Intraline word/token-level diff between two modified lines.
   * Returns { leftSegments: [{text, changed}], rightSegments: [{text, changed}] }
   */
  function diffIntraline(leftLine, rightLine) {
    if (leftLine === rightLine) {
      return {
        leftSegments: [{ text: leftLine, changed: false }],
        rightSegments: [{ text: rightLine, changed: false }],
      };
    }

    // Skip expensive intraline diff for extraordinarily long minified single lines
    if (leftLine.length + rightLine.length > 4000) {
      return {
        leftSegments: [{ text: leftLine, changed: true }],
        rightSegments: [{ text: rightLine, changed: true }],
      };
    }

    const tokenRe = /\s+|[A-Za-z0-9_]+|./g;
    const leftTokens = leftLine.match(tokenRe) || [];
    const rightTokens = rightLine.match(tokenRe) || [];

    const ops = myersDiffArrays(leftTokens, rightTokens, 800);

    const leftSegs = [];
    const rightSegs = [];

    function pushSeg(arr, text, changed) {
      if (!text) return;
      const last = arr[arr.length - 1];
      if (last && last.changed === changed) {
        last.text += text;
      } else {
        arr.push({ text, changed });
      }
    }

    for (const op of ops) {
      if (op.type === 'equal') {
        pushSeg(leftSegs, leftTokens[op.aIdx], false);
        pushSeg(rightSegs, rightTokens[op.bIdx], false);
      } else if (op.type === 'delete') {
        pushSeg(leftSegs, leftTokens[op.aIdx], true);
      } else if (op.type === 'insert') {
        pushSeg(rightSegs, rightTokens[op.bIdx], true);
      }
    }

    return {
      leftSegments: leftSegs,
      rightSegments: rightSegs,
    };
  }

  /**
   * Compute full diff result:
   * - blocks: array of { kind: 'equal', lines } or { kind: 'hunk', id, leftLines, rightLines, splitRows }
   * - stats: { additions, deletions, unchanged, hunks }
   * - jsonStatus: { left, right }
   */
  function computeDiff(rawLeft, rawRight, options) {
    const opts = Object.assign(
      {
        ignoreWhitespace: false,
        ignoreCase: false,
        canonicalizeJson: false,
        sortLines: false,
      },
      options || {}
    );

    const leftPrep = preprocessSide(rawLeft, opts);
    const rightPrep = preprocessSide(rawRight, opts);

    const leftCompare = leftPrep.lines.map((l) => normalizeForCompare(l, opts));
    const rightCompare = rightPrep.lines.map((l) => normalizeForCompare(l, opts));

    const ops = myersDiffArrays(leftCompare, rightCompare, 5000);

    const blocks = [];
    let additions = 0;
    let deletions = 0;
    let unchanged = 0;
    let hunkId = 0;

    let idx = 0;
    while (idx < ops.length) {
      if (ops[idx].type === 'equal') {
        const equalLines = [];
        while (idx < ops.length && ops[idx].type === 'equal') {
          const op = ops[idx];
          equalLines.push({
            leftLineNo: op.aIdx + 1,
            rightLineNo: op.bIdx + 1,
            leftText: leftPrep.lines[op.aIdx],
            rightText: rightPrep.lines[op.bIdx],
          });
          unchanged++;
          idx++;
        }
        blocks.push({ kind: 'equal', lines: equalLines });
      } else {
        const leftLines = [];
        const rightLines = [];
        while (idx < ops.length && ops[idx].type !== 'equal') {
          const op = ops[idx];
          if (op.type === 'delete') {
            leftLines.push({
              lineNo: op.aIdx + 1,
              text: leftPrep.lines[op.aIdx],
            });
            deletions++;
          } else {
            rightLines.push({
              lineNo: op.bIdx + 1,
              text: rightPrep.lines[op.bIdx],
            });
            additions++;
          }
          idx++;
        }

        // Pair deleted and inserted lines side-by-side and run intraline diff on paired rows
        const maxRows = Math.max(leftLines.length, rightLines.length);
        const splitRows = [];
        for (let r = 0; r < maxRows; r++) {
          const l = leftLines[r] || null;
          const ri = rightLines[r] || null;
          if (l && ri) {
            const intra = diffIntraline(l.text, ri.text);
            splitRows.push({
              type: 'replace',
              left: Object.assign({ segments: intra.leftSegments }, l),
              right: Object.assign({ segments: intra.rightSegments }, ri),
            });
          } else if (l) {
            splitRows.push({
              type: 'delete',
              left: Object.assign({ segments: [{ text: l.text, changed: false }] }, l),
              right: null,
            });
          } else if (ri) {
            splitRows.push({
              type: 'insert',
              left: null,
              right: Object.assign({ segments: [{ text: ri.text, changed: false }] }, ri),
            });
          }
        }

        blocks.push({
          kind: 'hunk',
          id: hunkId++,
          leftLines,
          rightLines,
          splitRows,
        });
      }
    }

    return {
      blocks,
      leftLines: leftPrep.lines,
      rightLines: rightPrep.lines,
      stats: {
        additions,
        deletions,
        unchanged,
        hunks: hunkId,
      },
      jsonStatus: {
        left: leftPrep.jsonStatus,
        right: rightPrep.jsonStatus,
      },
    };
  }

  /**
   * Secret & PII Shield Scanner — 100% local regex scanning.
   */
  function scanSecrets(leftText, rightText) {
    const findings = [];
    const countsByType = {};

    function scanOne(text, side) {
      if (!text) return;
      for (const pat of SECRET_PATTERNS) {
        pat.regex.lastIndex = 0;
        let match;
        while ((match = pat.regex.exec(text)) !== null) {
          countsByType[pat.label] = (countsByType[pat.label] || 0) + 1;
          findings.push({
            id: pat.id,
            label: pat.label,
            side,
            preview: maskPreview(match[0]),
          });
        }
      }
    }

    scanOne(leftText, 'left');
    scanOne(rightText, 'right');

    return {
      total: findings.length,
      countsByType,
      findings,
    };
  }

  function maskPreview(val) {
    if (val.length <= 8) return '••••';
    return val.slice(0, 4) + '••••' + val.slice(-4);
  }

  function maskSecretsInText(text) {
    let output = String(text || '');
    for (const pat of SECRET_PATTERNS) {
      pat.regex.lastIndex = 0;
      output = output.replace(pat.regex, pat.mask);
    }
    return output;
  }

  /**
   * Build merged document from diff blocks and per-hunk resolution choices
   * choices[hunkId] in { 'left', 'right', 'both' } (defaults to 'right').
   */
  function buildMergedText(blocks, choices, maskSecrets) {
    const lines = [];
    for (const block of blocks) {
      if (block.kind === 'equal') {
        for (const row of block.lines) {
          lines.push(row.rightText);
        }
      } else {
        const choice = (choices && choices[block.id]) || 'right';
        if (choice === 'left') {
          for (const l of block.leftLines) lines.push(l.text);
        } else if (choice === 'both') {
          for (const l of block.leftLines) lines.push(l.text);
          for (const r of block.rightLines) lines.push(r.text);
        } else {
          for (const r of block.rightLines) lines.push(r.text);
        }
      }
    }
    const merged = lines.join('\n');
    return maskSecrets ? maskSecretsInText(merged) : merged;
  }

  /**
   * Generate a standard Unified .patch / .diff file with 3 lines of context.
   */
  function generateUnifiedPatch(diffResult, leftName, rightName, maskSecrets, contextLines) {
    const ctx = typeof contextLines === 'number' ? contextLines : 3;
    const aName = leftName || 'original';
    const bName = rightName || 'modified';

    // Flatten blocks into unified entries
    const flat = [];
    for (const block of diffResult.blocks) {
      if (block.kind === 'equal') {
        for (const row of block.lines) {
          flat.push({
            type: ' ',
            leftNo: row.leftLineNo,
            rightNo: row.rightLineNo,
            text: row.leftText,
          });
        }
      } else {
        for (const l of block.leftLines) {
          flat.push({ type: '-', leftNo: l.lineNo, rightNo: null, text: l.text });
        }
        for (const r of block.rightLines) {
          flat.push({ type: '+', leftNo: null, rightNo: r.lineNo, text: r.text });
        }
      }
    }

    const changeIndices = [];
    flat.forEach((item, i) => {
      if (item.type !== ' ') changeIndices.push(i);
    });

    if (changeIndices.length === 0) {
      return `--- a/${aName}\n+++ b/${bName}\n# No differences found.\n`;
    }

    // Group change indices into context windows
    const ranges = [];
    let rStart = Math.max(0, changeIndices[0] - ctx);
    let rEnd = Math.min(flat.length - 1, changeIndices[0] + ctx);

    for (let k = 1; k < changeIndices.length; k++) {
      const nextStart = Math.max(0, changeIndices[k] - ctx);
      const nextEnd = Math.min(flat.length - 1, changeIndices[k] + ctx);
      if (nextStart <= rEnd + 1) {
        rEnd = Math.max(rEnd, nextEnd);
      } else {
        ranges.push([rStart, rEnd]);
        rStart = nextStart;
        rEnd = nextEnd;
      }
    }
    ranges.push([rStart, rEnd]);

    const out = [`--- a/${aName}`, `+++ b/${bName}`];

    for (const [start, end] of ranges) {
      const slice = flat.slice(start, end + 1);
      let lStart = 0;
      let rStartNum = 0;
      let lCount = 0;
      let rCount = 0;

      for (const item of slice) {
        if (item.type === ' ' || item.type === '-') {
          if (lStart === 0) lStart = item.leftNo;
          lCount++;
        }
        if (item.type === ' ' || item.type === '+') {
          if (rStartNum === 0) rStartNum = item.rightNo;
          rCount++;
        }
      }

      out.push(`@@ -${lStart},${lCount} +${rStartNum},${rCount} @@`);
      for (const item of slice) {
        const lineText = maskSecrets ? maskSecretsInText(item.text) : item.text;
        out.push(`${item.type}${lineText}`);
      }
    }

    return out.join('\n') + '\n';
  }

  return {
    SECRET_PATTERNS,
    SAMPLE_PRESETS,
    splitLines,
    sortObjectKeysDeep,
    tryCanonicalizeJson,
    myersDiffArrays,
    diffIntraline,
    computeDiff,
    scanSecrets,
    maskSecretsInText,
    buildMergedText,
    generateUnifiedPatch,
  };
});
