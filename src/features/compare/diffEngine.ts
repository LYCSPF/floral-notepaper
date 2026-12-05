export interface DiffSegment {
  text: string;
  type: "equal" | "add" | "del";
}

export interface DualDiffResult {
  left: DiffSegment[];
  right: DiffSegment[];
  addedCount: number;
  deletedCount: number;
  degraded: boolean;
}

const MAX_CHAR_DIFF_LENGTH = 50_000;
const MAX_LCS_CELLS = 400_000;

function computeLcsOps<T>(a: T[], b: T[]): Array<{ type: "equal" | "del" | "add"; value: T }> {
  const n = a.length;
  const m = b.length;

  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) {
    suffix++;
  }

  const aMid = a.slice(prefix, n - suffix);
  const bMid = b.slice(prefix, m - suffix);
  const ops: Array<{ type: "equal" | "del" | "add"; value: T }> = [];

  for (let i = 0; i < prefix; i++) ops.push({ type: "equal", value: a[i] });

  const r = aMid.length;
  const c = bMid.length;

  if (r === 0) {
    for (const v of bMid) ops.push({ type: "add", value: v });
  } else if (c === 0) {
    for (const v of aMid) ops.push({ type: "del", value: v });
  } else if (r * c > MAX_LCS_CELLS) {
    for (const v of aMid) ops.push({ type: "del", value: v });
    for (const v of bMid) ops.push({ type: "add", value: v });
  } else {
    const dp = new Uint32Array((r + 1) * (c + 1));
    const stride = c + 1;
    for (let i = r - 1; i >= 0; i--) {
      for (let j = c - 1; j >= 0; j--) {
        if (aMid[i] === bMid[j]) {
          dp[i * stride + j] = dp[(i + 1) * stride + (j + 1)] + 1;
        } else {
          const down = dp[(i + 1) * stride + j];
          const right = dp[i * stride + (j + 1)];
          dp[i * stride + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < r && j < c) {
      if (aMid[i] === bMid[j]) {
        ops.push({ type: "equal", value: aMid[i] });
        i++;
        j++;
      } else if (dp[(i + 1) * stride + j] >= dp[i * stride + (j + 1)]) {
        ops.push({ type: "del", value: aMid[i] });
        i++;
      } else {
        ops.push({ type: "add", value: bMid[j] });
        j++;
      }
    }
    while (i < r) ops.push({ type: "del", value: aMid[i++] });
    while (j < c) ops.push({ type: "add", value: bMid[j++] });
  }

  for (let i = n - suffix; i < n; i++) ops.push({ type: "equal", value: a[i] });
  return ops;
}

function pushSeg(list: DiffSegment[], text: string, type: DiffSegment["type"]) {
  if (!text) return;
  const last = list[list.length - 1];
  if (last && last.type === type) {
    last.text += text;
  } else {
    list.push({ text, type });
  }
}

function tokenizeInline(line: string): string[] {
  return line.match(/[A-Za-z0-9_]+|\s+|[\s\S]/gu) ?? [];
}

export function computeDualDiff(leftText: string, rightText: string): DualDiffResult {
  const degraded =
    leftText.length > MAX_CHAR_DIFF_LENGTH || rightText.length > MAX_CHAR_DIFF_LENGTH;

  const leftLines = leftText.split("\n");
  const rightLines = rightText.split("\n");
  const lineOps = computeLcsOps(leftLines, rightLines);

  const left: DiffSegment[] = [];
  const right: DiffSegment[] = [];
  let addedCount = 0;
  let deletedCount = 0;

  let idx = 0;
  let leftLineIdx = 0;
  let rightLineIdx = 0;

  while (idx < lineOps.length) {
    const op = lineOps[idx];
    if (op.type === "equal") {
      const nlLeft = leftLineIdx < leftLines.length - 1 ? "\n" : "";
      const nlRight = rightLineIdx < rightLines.length - 1 ? "\n" : "";
      pushSeg(left, op.value + nlLeft, "equal");
      pushSeg(right, op.value + nlRight, "equal");
      leftLineIdx++;
      rightLineIdx++;
      idx++;
      continue;
    }

    const dels: string[] = [];
    const adds: string[] = [];
    while (idx < lineOps.length && lineOps[idx].type !== "equal") {
      if (lineOps[idx].type === "del") dels.push(lineOps[idx].value);
      else adds.push(lineOps[idx].value);
      idx++;
    }

    const pairCount = degraded ? 0 : Math.min(dels.length, adds.length);
    for (let k = 0; k < pairCount; k++) {
      const inlineOps = computeLcsOps(tokenizeInline(dels[k]), tokenizeInline(adds[k]));
      for (const iop of inlineOps) {
        if (iop.type === "equal") {
          pushSeg(left, iop.value, "equal");
          pushSeg(right, iop.value, "equal");
        } else if (iop.type === "del") {
          pushSeg(left, iop.value, "del");
          deletedCount += iop.value.length;
        } else {
          pushSeg(right, iop.value, "add");
          addedCount += iop.value.length;
        }
      }
      if (leftLineIdx < leftLines.length - 1) pushSeg(left, "\n", "equal");
      if (rightLineIdx < rightLines.length - 1) pushSeg(right, "\n", "equal");
      leftLineIdx++;
      rightLineIdx++;
    }

    for (let k = pairCount; k < dels.length; k++) {
      const nl = leftLineIdx < leftLines.length - 1 ? "\n" : "";
      pushSeg(left, dels[k] + nl, "del");
      deletedCount += dels[k].length;
      leftLineIdx++;
    }
    for (let k = pairCount; k < adds.length; k++) {
      const nl = rightLineIdx < rightLines.length - 1 ? "\n" : "";
      pushSeg(right, adds[k] + nl, "add");
      addedCount += adds[k].length;
      rightLineIdx++;
    }
  }

  return { left, right, addedCount, deletedCount, degraded };
}
