type Primitive = string | number | boolean | null | undefined;

export function deepClone<T>(value: T): T {
  return structuredClone(value);
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true;
  }

  if (typeof a !== typeof b) {
    return false;
  }

  if (isPrimitive(a) || isPrimitive(b)) {
    return false;
  }

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      return false;
    }
    return a.every((item, index) => deepEqual(item, b[index]));
  }

  if (!isRecord(a) || !isRecord(b)) {
    return false;
  }

  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) {
    return false;
  }

  return aKeys.every((key) => deepEqual(a[key], b[key]));
}

function isPrimitive(value: unknown): value is Primitive {
  return value === null || (typeof value !== "object" && typeof value !== "function");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function setIn<T extends Record<string, unknown>>(source: T, path: string, value: unknown): T {
  const keys = path.split(".");
  if (keys.length === 0) {
    return source;
  }
  const [firstKey] = keys;
  const currentRootValue = source[firstKey];
  const nextRootValue = setInRecursive(currentRootValue, keys, 1, value);

  if (Object.is(currentRootValue, nextRootValue)) {
    return source;
  }

  return {
    ...source,
    [firstKey]: nextRootValue
  };
}

function setInRecursive(current: unknown, keys: string[], index: number, value: unknown): unknown {
  const key = keys[index];
  if (key === undefined) {
    return value;
  }

  const currentRecord = isRecord(current) ? current : {};
  const currentChild = currentRecord[key];
  const nextChild = setInRecursive(currentChild, keys, index + 1, value);

  if (Object.is(currentChild, nextChild)) {
    return current;
  }

  return {
    ...currentRecord,
    [key]: nextChild
  };
}

export function getIn<TValue = unknown>(source: unknown, path: string): TValue | undefined {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (typeof acc !== "object" || acc === null) {
      return undefined;
    }
    return (acc as Record<string, unknown>)[key];
  }, source) as TValue | undefined;
}
