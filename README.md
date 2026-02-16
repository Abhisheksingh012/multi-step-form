# Advanced MultiStep / Tabbed Form State Management

This project demonstrates a custom, framework-agnostic form state management system with a React UI layer.

## Run

```bash
npm install
npm run dev
```

## Architecture

- Single global store in `src/form/store.ts`
- Immutable nested updates using `setIn()` in `src/form/utils.ts`
- Selector-based subscriptions for field/group/tab slices
- Business rules + derived values applied centrally in one update pipeline
- Deferred validation (tab or submit time) in `src/form/validation.ts`
- React binding layer in `src/form/react.ts` using a selector subscription hook

## State Shape

```ts
interface FormState {
  values: FormValues;
  initialValues: FormValues;
  activeTab: TabId;
  errors: ValidationError[];
  submitAttempted: boolean;
}
```

The `values` object includes:

- `basicInfo`: `workflowName`, `workflowType`, `priority`
- `triggerConfig`: `schedule` or `event` (mutually exclusive by workflow type)
- `actions`: `retryPolicy`, `timeoutSeconds`, `estimatedExecutionTime` (derived)

## Subscription Mechanism

The store supports:

- Subscribe to a single field (`state.values.basicInfo.workflowName`)
- Subscribe to grouped fields (`state.values.triggerConfig.schedule`)
- Subscribe to tab-level metadata (`isTabDirty`, `isTabValid`, `tabErrors`)

Each subscription stores its own previous selected slice and equality function:

- On any state update, only subscribers whose selected slice changed are notified.
- React UI uses `useFormSelector()` (`useState` + `useEffect` + store subscription) so only affected components re-render.

## Cross-Tab Dependency Handling

Centralized in `applyCrossTabRules()`:

- Switching `workflowType` safely resets incompatible trigger fields.
- Changing `priority` updates action defaults (timeout) when user has not overridden the previous priority default.
- If `retryPolicy.enabled === false`, `maxRetries` is reset to `null`.
- `estimatedExecutionTime` is recomputed from:
  - `timeoutSeconds`
  - `retryPolicy.maxRetries`
  - `basicInfo.priority`

Because this is one centralized pass in the store update pipeline, circular update chains are avoided.

## Validation Flow

Validation is deferred:

- No validation on every keystroke
- Optional explicit actions:
  - `validateCurrentTab()`
  - `validateEntireForm()`
- Mandatory submit validation:
  - `submit()` validates whole form
  - aggregates errors across all tabs
  - blocks submission when any blocking error exists

Validation includes:

- Field-level rules (required, length, numeric bounds, format)
- Cross-field rules (`maxRetries` required when retry enabled)
- Cross-tab rules (mutually exclusive schedule/event config)
- Derived constraints (`estimatedExecutionTime` limit for high priority)

## Error Surfacing for Non-Active Tabs

- Errors are stored globally (`state.errors`), not per-component.
- Tab headers show error counts (and dirty/valid status).
- Review tab groups errors by tab and offers jump navigation to the failing tab.
- On failed submit, app auto-navigates to the first tab with an error.

## Performance Notes

- Selector-based subscriptions keep re-renders localized.
- Derived values recompute only in the centralized state update path.
- Deferred validation avoids repeated expensive checks while typing.
- Dirty/valid flags are derived from state and selectors rather than separate mutable flags.
