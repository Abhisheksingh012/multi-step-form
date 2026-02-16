import { FormEvent, useMemo } from "react";
import { formStore, useField, useFormSelector, useTabMeta } from "./form/react";
import type { TabId, ValidationError } from "./form/types";
import { deepEqual } from "./form/utils";

const tabs: { id: TabId; label: string }[] = [
  { id: "basic", label: "Tab 1: Basic Information" },
  { id: "trigger", label: "Tab 2: Trigger Configuration" },
  { id: "actions", label: "Tab 3: Actions & Derived Values" },
  { id: "review", label: "Tab 4: Review & Confirmation" }
];

function parsePositiveInt(value: string): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function TabButton({ tab }: { tab: { id: TabId; label: string } }): JSX.Element {
  const activeTab = useFormSelector((state) => state.activeTab);
  const { dirty, valid, errorCount } = useTabMeta(tab.id);

  return (
    <button
      type="button"
      className={`tab-button ${activeTab === tab.id ? "active" : ""}`}
      onClick={() => formStore.setActiveTab(tab.id)}
    >
      <span>{tab.label}</span>
      <span className="tab-meta">
        {dirty ? <em>dirty</em> : <em>clean</em>}
        {errorCount > 0 ? <strong>{errorCount} errors</strong> : valid ? <strong>valid</strong> : null}
      </span>
    </button>
  );
}

function ErrorList({ errors }: { errors: ValidationError[] }): JSX.Element | null {
  if (errors.length === 0) {
    return null;
  }
  return (
    <ul className="error-list">
      {errors.map((error) => (
        <li key={`${error.path}-${error.message}`}>{error.message}</li>
      ))}
    </ul>
  );
}

function BasicTab(): JSX.Element {
  const workflowName = useField<string>("basicInfo.workflowName") ?? "";
  const workflowType = useField<"scheduled" | "event-based">("basicInfo.workflowType") ?? "scheduled";
  const priority = useField<"low" | "medium" | "high">("basicInfo.priority") ?? "medium";
  const errors = useFormSelector((state) => state.errors.filter((error) => error.tab === "basic"), deepEqual);

  return (
    <section className="tab-panel">
      <label>
        Workflow Name
        <input value={workflowName} onChange={(event) => formStore.setField("basicInfo.workflowName", event.target.value)} />
      </label>
      <label>
        Workflow Type
        <select value={workflowType} onChange={(event) => formStore.setField("basicInfo.workflowType", event.target.value)}>
          <option value="scheduled">scheduled</option>
          <option value="event-based">event-based</option>
        </select>
      </label>
      <label>
        Priority
        <select value={priority} onChange={(event) => formStore.setField("basicInfo.priority", event.target.value)}>
          <option value="low">low</option>
          <option value="medium">medium</option>
          <option value="high">high</option>
        </select>
      </label>
      <ErrorList errors={errors} />
    </section>
  );
}

function TriggerTab(): JSX.Element {
  const workflowType = useField<"scheduled" | "event-based">("basicInfo.workflowType") ?? "scheduled";
  const schedule = useField<{ type: "daily" | "weekly" | "monthly"; time: string } | null>("triggerConfig.schedule");
  const eventConfig = useField<{ source: string; severity: "info" | "warning" | "critical" } | null>("triggerConfig.event");
  const errors = useFormSelector((state) => state.errors.filter((error) => error.tab === "trigger"), deepEqual);

  return (
    <section className="tab-panel">
      {workflowType === "scheduled" && schedule && (
        <>
          <label>
            Schedule Type
            <select value={schedule.type} onChange={(e) => formStore.setField("triggerConfig.schedule.type", e.target.value)}>
              <option value="daily">daily</option>
              <option value="weekly">weekly</option>
              <option value="monthly">monthly</option>
            </select>
          </label>
          <label>
            Schedule Time (HH:mm)
            <input value={schedule.time} onChange={(e) => formStore.setField("triggerConfig.schedule.time", e.target.value)} />
          </label>
        </>
      )}
      {workflowType === "event-based" && eventConfig && (
        <>
          <label>
            Event Source
            <input value={eventConfig.source} onChange={(e) => formStore.setField("triggerConfig.event.source", e.target.value)} />
          </label>
          <label>
            Event Severity
            <select value={eventConfig.severity} onChange={(e) => formStore.setField("triggerConfig.event.severity", e.target.value)}>
              <option value="info">info</option>
              <option value="warning">warning</option>
              <option value="critical">critical</option>
            </select>
          </label>
        </>
      )}
      <ErrorList errors={errors} />
    </section>
  );
}

function ActionsTab(): JSX.Element {
  const retryEnabled = useField<boolean>("actions.retryPolicy.enabled") ?? false;
  const maxRetries = useField<number | null>("actions.retryPolicy.maxRetries");
  const timeoutSeconds = useField<number>("actions.timeoutSeconds") ?? 0;
  const estimatedExecutionTime = useField<number>("actions.estimatedExecutionTime") ?? 0;
  const errors = useFormSelector((state) => state.errors.filter((error) => error.tab === "actions"), deepEqual);

  return (
    <section className="tab-panel">
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={retryEnabled}
          onChange={(e) => formStore.setField("actions.retryPolicy.enabled", e.target.checked)}
        />
        Retry Policy Enabled
      </label>
      <label>
        Max Retries
        <input
          type="number"
          value={maxRetries ?? ""}
          disabled={!retryEnabled}
          onChange={(e) => formStore.setField("actions.retryPolicy.maxRetries", e.target.value === "" ? null : parsePositiveInt(e.target.value))}
        />
      </label>
      <label>
        Timeout Seconds
        <input type="number" value={timeoutSeconds} onChange={(e) => formStore.setField("actions.timeoutSeconds", parsePositiveInt(e.target.value))} />
      </label>
      <label>
        Estimated Execution Time (derived)
        <input type="number" value={estimatedExecutionTime} disabled />
      </label>
      <ErrorList errors={errors} />
    </section>
  );
}

function ReviewTab(): JSX.Element {
  const values = useFormSelector((state) => state.values, deepEqual);
  const errors = useFormSelector((state) => state.errors, deepEqual);

  const errorsByTab = useMemo(() => {
    return errors.reduce<Record<TabId, ValidationError[]>>(
      (acc, error) => {
        acc[error.tab].push(error);
        return acc;
      },
      {
        basic: [],
        trigger: [],
        actions: [],
        review: []
      }
    );
  }, [errors]);

  return (
    <section className="tab-panel">
      <h3>Collected Configuration</h3>
      <pre>{JSON.stringify(values, null, 2)}</pre>
      <h3>Validation Errors Grouped by Tab</h3>
      {tabs.map((tab) => {
        const tabErrors = errorsByTab[tab.id];
        return (
          <div key={tab.id} className="review-error-group">
            <h4>
              {tab.label} ({tabErrors.length})
            </h4>
            {tabErrors.length > 0 ? (
              <>
                <ErrorList errors={tabErrors} />
                <button type="button" onClick={() => formStore.setActiveTab(tab.id)}>
                  Go to {tab.label}
                </button>
              </>
            ) : (
              <p>No errors.</p>
            )}
          </div>
        );
      })}
    </section>
  );
}

function ActiveTabPanel(): JSX.Element {
  const activeTab = useFormSelector((state) => state.activeTab);
  if (activeTab === "basic") {
    return <BasicTab />;
  }
  if (activeTab === "trigger") {
    return <TriggerTab />;
  }
  if (activeTab === "actions") {
    return <ActionsTab />;
  }
  return <ReviewTab />;
}

export default function App(): JSX.Element {
  const submitAttempted = useFormSelector((state) => state.submitAttempted);
  const totalErrors = useFormSelector((state) => state.errors.length);

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const result = formStore.submit();
    if (result.ok) {
      window.alert(`Submitted successfully:\n${JSON.stringify(result.values, null, 2)}`);
      return;
    }

    const firstError = result.errors[0];
    if (firstError) {
      formStore.setActiveTab(firstError.tab);
    }
  };

  return (
    <main className="container">
      <header>
        <h1>Advanced MultiStep Form State Management</h1>
        <p>Single global store + selector subscriptions + deferred validation + cross-tab dependencies.</p>
      </header>
      <nav className="tab-list">
        {tabs.map((tab) => (
          <TabButton key={tab.id} tab={tab} />
        ))}
      </nav>
      <form onSubmit={onSubmit}>
        <ActiveTabPanel />
        <footer className="actions-row">
          <button type="button" onClick={() => formStore.validateCurrentTab()}>
            Validate Current Tab
          </button>
          <button type="button" onClick={() => formStore.validateEntireForm()}>
            Validate Entire Form
          </button>
          <button type="submit">Submit</button>
        </footer>
      </form>
      {submitAttempted && totalErrors > 0 ? <p className="submit-error">Submission blocked. Resolve all errors across tabs.</p> : null}
    </main>
  );
}
