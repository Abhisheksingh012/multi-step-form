import { useEffect, useRef, useState } from "react";
import { createFormStore, isTabDirty, isTabValid, tabErrors } from "./store";
import { defaultValues } from "./constants";
import type { FormState, TabId } from "./types";
import { deepEqual } from "./utils";

export const formStore = createFormStore(defaultValues);

export function useFormSelector<TSlice>(selector: (state: FormState) => TSlice, equalityFn: (a: TSlice, b: TSlice) => boolean = Object.is): TSlice {
  const selectorRef = useRef(selector);
  const equalityRef = useRef(equalityFn);
  selectorRef.current = selector;
  equalityRef.current = equalityFn;

  const [selectedSlice, setSelectedSlice] = useState<TSlice>(() => selector(formStore.getState()));

  useEffect(() => {
    setSelectedSlice((previous) => {
      const next = selectorRef.current(formStore.getState());
      return equalityRef.current(previous, next) ? previous : next;
    });

    return formStore.subscribe(
      (state) => selectorRef.current(state),
      (nextSlice) => {
        setSelectedSlice((previous) => (equalityRef.current(previous, nextSlice) ? previous : nextSlice));
      },
      (a, b) => equalityRef.current(a, b)
    );
  }, []);

  return selectedSlice;
}

export function useField<TValue = unknown>(path: string): TValue | undefined {
  return useFormSelector((state) => {
    return path.split(".").reduce<unknown>((acc, key) => {
      if (typeof acc !== "object" || acc === null) {
        return undefined;
      }
      return (acc as Record<string, unknown>)[key];
    }, state.values) as TValue | undefined;
  });
}

export function useTabMeta(tab: TabId): { dirty: boolean; valid: boolean; errorCount: number } {
  return useFormSelector(
    (state) => ({
      dirty: isTabDirty(state, tab),
      valid: isTabValid(state, tab),
      errorCount: tabErrors(state, tab).length
    }),
    deepEqual
  );
}
