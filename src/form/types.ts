export type WorkflowType = "scheduled" | "event-based";
export type Priority = "low" | "medium" | "high";
export type ScheduleType = "daily" | "weekly" | "monthly";
export type EventSeverity = "info" | "warning" | "critical";
export type TabId = "basic" | "trigger" | "actions" | "review";

export interface BasicInfo {
  workflowName: string;
  workflowType: WorkflowType;
  priority: Priority;
}

export interface ScheduleConfig {
  type: ScheduleType;
  time: string;
}

export interface EventConfig {
  source: string;
  severity: EventSeverity;
}

export interface TriggerConfig {
  schedule: ScheduleConfig | null;
  event: EventConfig | null;
}

export interface RetryPolicy {
  enabled: boolean;
  maxRetries: number | null;
}

export interface ActionsConfig {
  retryPolicy: RetryPolicy;
  timeoutSeconds: number;
  estimatedExecutionTime: number;
}

export interface FormValues {
  basicInfo: BasicInfo;
  triggerConfig: TriggerConfig;
  actions: ActionsConfig;
}

export interface ValidationError {
  tab: TabId;
  path: string;
  message: string;
  blocking: boolean;
}

export interface FormState {
  values: FormValues;
  initialValues: FormValues;
  activeTab: TabId;
  errors: ValidationError[];
  submitAttempted: boolean;
}

export type Selector<TState, TSlice> = (state: TState) => TSlice;
export type Listener<TSlice> = (slice: TSlice, previousSlice: TSlice) => void;
