import { PRIORITY_TIMEOUT_DEFAULTS, defaultValues } from "./constants";
import type { FormState, FormValues, Listener, Selector, TabId, ValidationError } from "./types";
import { deepClone, deepEqual, getIn, setIn } from "./utils";
import { validateForm, validateTab } from "./validation";

type EqualityFn<TValue> = (a: TValue, b: TValue) => boolean;
type StateUpdater<TState> = (previous: TState) => TState;

interface Subscription<TState, TSlice> {
  selector: Selector<TState, TSlice>;
  listener: Listener<TSlice>;
  equalityFn: EqualityFn<TSlice>;
  currentSlice: TSlice;
}

interface SubmitResult {
  ok: boolean;
  errors: ValidationError[];
  values: FormValues;
}

export interface FormStore {
  getState: () => FormState;
  subscribe: <TSlice>(selector: Selector<FormState, TSlice>, listener: Listener<TSlice>, equalityFn?: EqualityFn<TSlice>) => () => void;
  setField: (path: string, value: unknown) => void;
  setActiveTab: (tab: TabId) => void;
  validateCurrentTab: () => ValidationError[];
  validateEntireForm: () => ValidationError[];
  submit: () => SubmitResult;
}

class Store<TState> {
  private state: TState;
  private nextId = 0;
  private subscriptions = new Map<number, Subscription<TState, unknown>>();

  constructor(initialState: TState) {
    this.state = initialState;
  }

  getState(): TState {
    return this.state;
  }

  setState(updater: StateUpdater<TState>): void {
    const previous = this.state;
    const next = updater(previous);
    if (Object.is(previous, next)) {
      return;
    }

    this.state = next;
    this.subscriptions.forEach((subscription) => {
      const nextSlice = subscription.selector(next);
      if (!subscription.equalityFn(subscription.currentSlice, nextSlice)) {
        const previousSlice = subscription.currentSlice;
        subscription.currentSlice = nextSlice;
        subscription.listener(nextSlice, previousSlice);
      }
    });
  }

  subscribe<TSlice>(selector: Selector<TState, TSlice>, listener: Listener<TSlice>, equalityFn: EqualityFn<TSlice> = Object.is): () => void {
    const id = this.nextId;
    this.nextId += 1;

    const subscription: Subscription<TState, TSlice> = {
      selector,
      listener,
      equalityFn,
      currentSlice: selector(this.state)
    };

    this.subscriptions.set(id, subscription as Subscription<TState, unknown>);
    return () => {
      this.subscriptions.delete(id);
    };
  }
}

function calculateEstimatedExecutionTime(values: FormValues): number {
  const timeout = values.actions.timeoutSeconds;
  const retries = values.actions.retryPolicy.enabled ? values.actions.retryPolicy.maxRetries ?? 0 : 0;
  const priorityMultiplier: Record<FormValues["basicInfo"]["priority"], number> = {
    low: 1,
    medium: 1.1,
    high: 1.25
  };

  return Math.round((timeout + retries * 10) * priorityMultiplier[values.basicInfo.priority]);
}

function setFormValue(values: FormValues, path: string, value: unknown): FormValues {
  return setIn(values as unknown as Record<string, unknown>, path, value) as unknown as FormValues;
}

function applyCrossTabRules(previousValues: FormValues, rawValues: FormValues): FormValues {
  let values = rawValues;
  const previousWorkflowType = previousValues.basicInfo.workflowType;
  const nextWorkflowType = values.basicInfo.workflowType;

  if (previousWorkflowType !== nextWorkflowType) {
    if (nextWorkflowType === "scheduled") {
      if (!values.triggerConfig.schedule) {
        values = setFormValue(values, "triggerConfig.schedule", { type: "daily", time: "09:00" });
      }
      if (values.triggerConfig.event !== null) {
        values = setFormValue(values, "triggerConfig.event", null);
      }
    } else {
      if (!values.triggerConfig.event) {
        values = setFormValue(values, "triggerConfig.event", { source: "", severity: "info" });
      }
      if (values.triggerConfig.schedule !== null) {
        values = setFormValue(values, "triggerConfig.schedule", null);
      }
    }
  }

  const previousPriority = previousValues.basicInfo.priority;
  const nextPriority = values.basicInfo.priority;
  if (previousPriority !== nextPriority) {
    const previousDefault = PRIORITY_TIMEOUT_DEFAULTS[previousPriority];
    const nextDefault = PRIORITY_TIMEOUT_DEFAULTS[nextPriority];
    if (previousValues.actions.timeoutSeconds === previousDefault && values.actions.timeoutSeconds !== nextDefault) {
      values = setFormValue(values, "actions.timeoutSeconds", nextDefault);
    }
  }

  if (!values.actions.retryPolicy.enabled && values.actions.retryPolicy.maxRetries !== null) {
    values = setFormValue(values, "actions.retryPolicy.maxRetries", null);
  }

  const nextEstimatedExecutionTime = calculateEstimatedExecutionTime(values);
  if (values.actions.estimatedExecutionTime !== nextEstimatedExecutionTime) {
    values = setFormValue(values, "actions.estimatedExecutionTime", nextEstimatedExecutionTime);
  }

  return values;
}

function updateErrorStateForTab(state: FormState, tab: TabId): FormState {
  const tabErrors = validateTab(state.values, tab);
  const otherErrors = state.errors.filter((error) => error.tab !== tab);
  const nextErrors = [...otherErrors, ...tabErrors];
  if (deepEqual(state.errors, nextErrors)) {
    return state;
  }
  return {
    ...state,
    errors: nextErrors
  };
}

function removeErrorForPath(errors: ValidationError[], path: string): ValidationError[] {
  const filtered = errors.filter((error) => !error.path.startsWith(path));
  return filtered.length === errors.length ? errors : filtered;
}

export function createFormStore(initialValues: FormValues = defaultValues): FormStore {
  const normalizedInitial = applyCrossTabRules(initialValues, initialValues);
  const store = new Store<FormState>({
    values: normalizedInitial,
    initialValues: deepClone(normalizedInitial),
    activeTab: "basic",
    errors: [],
    submitAttempted: false
  });

  return {
    getState: () => store.getState(),
    subscribe: (selector, listener, equalityFn = Object.is) => store.subscribe(selector, listener, equalityFn),
    setField: (path, value) => {
      store.setState((previous) => {
        const currentValueAtPath = getIn(previous.values, path);
        if (Object.is(currentValueAtPath, value)) {
          return previous;
        }

        const updatedValues = setFormValue(previous.values, path, value);
        const nextValues = applyCrossTabRules(previous.values, updatedValues);
        const nextErrors = removeErrorForPath(previous.errors, path);
        if (Object.is(nextValues, previous.values) && Object.is(nextErrors, previous.errors)) {
          return previous;
        }

        const nextState: FormState = {
          ...previous,
          values: nextValues,
          errors: nextErrors
        };
        if (previous.submitAttempted) {
          return updateErrorStateForTab(nextState, previous.activeTab);
        }
        return nextState;
      });
    },
    setActiveTab: (tab) => {
      store.setState((previous) => {
        if (previous.activeTab === tab) {
          return previous;
        }
        let nextState: FormState = { ...previous, activeTab: tab };
        if (previous.submitAttempted) {
          nextState = updateErrorStateForTab(nextState, tab);
        }
        return nextState;
      });
    },
    validateCurrentTab: () => {
      const current = store.getState();
      const tabErrors = validateTab(current.values, current.activeTab);
      store.setState((previous) => ({
        ...previous,
        errors: (() => {
          const nextErrors = [...previous.errors.filter((error) => error.tab !== previous.activeTab), ...tabErrors];
          return deepEqual(previous.errors, nextErrors) ? previous.errors : nextErrors;
        })()
      }));
      return tabErrors;
    },
    validateEntireForm: () => {
      const current = store.getState();
      const errors = validateForm(current.values);
      store.setState((previous) => {
        if (deepEqual(previous.errors, errors)) {
          return previous;
        }
        return { ...previous, errors };
      });
      return errors;
    },
    submit: () => {
      const current = store.getState();
      const errors = validateForm(current.values);
      store.setState((previous) => ({
        ...previous,
        submitAttempted: true,
        errors: deepEqual(previous.errors, errors) ? previous.errors : errors
      }));
      return {
        ok: errors.length === 0,
        errors,
        values: current.values
      };
    }
  };
}

export function selectPath<TValue = unknown>(path: string): Selector<FormState, TValue | undefined> {
  return (state) => getIn<TValue>(state, path);
}

export function isTabDirty(state: FormState, tab: TabId): boolean {
  if (tab === "basic") {
    return !deepEqual(state.values.basicInfo, state.initialValues.basicInfo);
  }
  if (tab === "trigger") {
    return !deepEqual(state.values.triggerConfig, state.initialValues.triggerConfig);
  }
  if (tab === "actions") {
    return !deepEqual(state.values.actions, state.initialValues.actions);
  }
  return !deepEqual(state.values, state.initialValues);
}

export function tabErrors(state: FormState, tab: TabId): ValidationError[] {
  if (tab === "review") {
    return state.errors;
  }
  return state.errors.filter((error) => error.tab === tab);
}

export function isTabValid(state: FormState, tab: TabId): boolean {
  return tabErrors(state, tab).length === 0;
}
