import type { FormValues, Priority } from "./types";

export const PRIORITY_TIMEOUT_DEFAULTS: Record<Priority, number> = {
  low: 120,
  medium: 90,
  high: 60
};

export const HIGH_PRIORITY_EXECUTION_LIMIT_SECONDS = 180;

export const defaultValues: FormValues = {
  basicInfo: {
    workflowName: "",
    workflowType: "scheduled",
    priority: "medium"
  },
  triggerConfig: {
    schedule: {
      type: "daily",
      time: "09:00"
    },
    event: null
  },
  actions: {
    retryPolicy: {
      enabled: false,
      maxRetries: null
    },
    timeoutSeconds: PRIORITY_TIMEOUT_DEFAULTS.medium,
    estimatedExecutionTime: 0
  }
};
