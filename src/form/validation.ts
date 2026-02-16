import { HIGH_PRIORITY_EXECUTION_LIMIT_SECONDS } from "./constants";
import type { FormValues, TabId, ValidationError } from "./types";

interface ValidationContext {
  values: FormValues;
  errors: ValidationError[];
}

function pushError(ctx: ValidationContext, tab: TabId, path: string, message: string, blocking = true): void {
  ctx.errors.push({ tab, path, message, blocking });
}

function isBlank(value: string): boolean {
  return value.trim().length === 0;
}

export function validateForm(values: FormValues): ValidationError[] {
  const ctx: ValidationContext = { values, errors: [] };

  validateBasicInfo(ctx);
  validateTrigger(ctx);
  validateActions(ctx);
  validateCrossTab(ctx);

  return ctx.errors;
}

export function validateTab(values: FormValues, tab: TabId): ValidationError[] {
  const ctx: ValidationContext = { values, errors: [] };

  if (tab === "basic") {
    validateBasicInfo(ctx);
    return ctx.errors;
  }

  if (tab === "trigger") {
    validateTrigger(ctx);
    return ctx.errors;
  }

  if (tab === "actions") {
    validateActions(ctx);
    validateCrossTab(ctx);
    return ctx.errors.filter((error) => error.tab === "actions");
  }

  return validateForm(values);
}

function validateBasicInfo(ctx: ValidationContext): void {
  const basic = ctx.values.basicInfo;
  if (isBlank(basic.workflowName)) {
    pushError(ctx, "basic", "basicInfo.workflowName", "Workflow name is required.");
  } else if (basic.workflowName.trim().length < 5) {
    pushError(ctx, "basic", "basicInfo.workflowName", "Workflow name must be at least 5 characters.");
  }

  if (!["scheduled", "event-based"].includes(basic.workflowType)) {
    pushError(ctx, "basic", "basicInfo.workflowType", "Workflow type must be selected.");
  }
  if (!["low", "medium", "high"].includes(basic.priority)) {
    pushError(ctx, "basic", "basicInfo.priority", "Priority must be selected.");
  }
}

function validateTrigger(ctx: ValidationContext): void {
  const { workflowType } = ctx.values.basicInfo;
  const trigger = ctx.values.triggerConfig;

  if (workflowType === "scheduled") {
    if (!trigger.schedule) {
      pushError(ctx, "trigger", "triggerConfig.schedule", "Schedule settings are required for scheduled workflows.");
      return;
    }
    if (!["daily", "weekly", "monthly"].includes(trigger.schedule.type)) {
      pushError(ctx, "trigger", "triggerConfig.schedule.type", "Schedule type is required.");
    }
    if (!/^\d{2}:\d{2}$/.test(trigger.schedule.time)) {
      pushError(ctx, "trigger", "triggerConfig.schedule.time", "Schedule time must be in HH:mm format.");
    }
    if (trigger.event) {
      pushError(ctx, "trigger", "triggerConfig.event", "Event configuration must be empty when workflow type is scheduled.");
    }
    return;
  }

  if (!trigger.event) {
    pushError(ctx, "trigger", "triggerConfig.event", "Event settings are required for event-based workflows.");
    return;
  }
  if (isBlank(trigger.event.source)) {
    pushError(ctx, "trigger", "triggerConfig.event.source", "Event source is required.");
  }
  if (!["info", "warning", "critical"].includes(trigger.event.severity)) {
    pushError(ctx, "trigger", "triggerConfig.event.severity", "Event severity is required.");
  }
  if (trigger.schedule) {
    pushError(ctx, "trigger", "triggerConfig.schedule", "Schedule configuration must be empty when workflow type is event-based.");
  }
}

function validateActions(ctx: ValidationContext): void {
  const actions = ctx.values.actions;
  if (actions.retryPolicy.enabled) {
    if (actions.retryPolicy.maxRetries === null) {
      pushError(ctx, "actions", "actions.retryPolicy.maxRetries", "Max retries is required when retry policy is enabled.");
    } else if (actions.retryPolicy.maxRetries < 1 || actions.retryPolicy.maxRetries > 10) {
      pushError(ctx, "actions", "actions.retryPolicy.maxRetries", "Max retries must be between 1 and 10.");
    }
  }

  if (!Number.isFinite(actions.timeoutSeconds) || actions.timeoutSeconds <= 0) {
    pushError(ctx, "actions", "actions.timeoutSeconds", "Timeout seconds must be a positive number.");
  }
}

function validateCrossTab(ctx: ValidationContext): void {
  if (ctx.values.basicInfo.priority === "high" && ctx.values.actions.estimatedExecutionTime > HIGH_PRIORITY_EXECUTION_LIMIT_SECONDS) {
    pushError(
      ctx,
      "actions",
      "actions.estimatedExecutionTime",
      `High priority workflows must stay under ${HIGH_PRIORITY_EXECUTION_LIMIT_SECONDS} seconds estimated execution time.`
    );
  }
}
