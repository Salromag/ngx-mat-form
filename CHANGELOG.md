# Changelog

All notable changes to this project are documented in this file.
The project follows [Semantic Versioning](https://semver.org/).

## [6.2.0] - 2026-12-22

This minor release adds dependent (conditional) fields. It is backwards compatible: fields without `dependsOn` are always visible and existing schemas keep working unchanged.

### Added

- `NgxMatField.dependsOn`, a condition (or AND-combined array of conditions) that shows a field only while another field of the schema has a concrete value. Each `NgxMatFieldDependency` is `{ field: string, value: any }`, where `field` is the `name` of the controlling field.
- `NgxMatFieldDependency` interface exported from the public API.
- `NgxMatFormComponent.isFieldVisible(field)` to query whether a field is currently visible.
- Dependency matching for primitives, dates, plain objects (for example autocomplete options) and arrays: a multi-select value matches when it equals the expected array or contains the expected value.
- Regression tests covering hidden-field validation and values, event payloads, reset/restore, date ranges, chained dependencies and schema mutations.

### Changed

- Fields whose dependencies are not met are no longer rendered. Their controls are disabled and cleared, so they do not affect validation or appear in `form.value`, emitted values or persisted form values.
- A field that becomes visible again starts with an empty value. A field that depends on a field missing from the schema stays hidden.
- Visibility is recalculated synchronously on value changes and during change detection, including schema mutations and values set with `emitEvent: false`.

### Upgrade notes

- No migration is required. If a dependency controls a field that holds data you need to keep while it is hidden, copy that value before the controlling field changes: hidden values are cleared by design.
- `dependsOn` is a visibility condition, not an Angular validator. It does not change the validity of the controlling field.

## [6.1.0] - 2026-12-21

This minor release focuses on robustness. The schema format, component selectors and event payloads are unchanged.

### Added

- Standalone components: `NgxMatFormComponent` and `NgxMatFieldComponent` can be imported directly.
- `provideNgxMatForm(config)` for standalone applications, including `debug`, `locale`, `provideHttpClient` and `provideNativeDateAdapter` options.
- Validation messages for every field type: checkbox, radio, date, date range, time and autocomplete now display them as well.
- Regression tests for invalid submission, clearing persisted values, restoring `Date` instances, SSR-safe storage and missing `HttpClient`.

### Changed

- `submit()` marks all controls as touched and does not emit or persist an invalid form.
- `clear()` removes the values stored in session storage.
- `min`/`max` messages now use `>=`/`<=` wording.
- `NgxMatFormModule.forRoot()` and `provideNgxMatForm()` register `provideHttpClient()` and `provideNativeDateAdapter()` by default. Both can be disabled in `NgxMatFormConfig` when the application configures them itself.
- Session storage access is SSR-safe, and storage exceptions are handled.
- Restored values for `date`, `time` and `daterange` fields are converted back to `Date` instances.

### Fixed

- Importing `NgxMatFormModule` without `forRoot()` no longer fails with a missing `CONFIG` provider.
- `NgxMatFormService` no longer requires `HttpClient` unless remote options are retrieved. Without it, `retrieveData()` returns a descriptive error.
- `HttpClient` and the native date adapter are no longer registered by the base `NgxMatFormModule`; existing `forRoot()` behavior is preserved through its config.

### Upgrade notes

- If you import `NgxMatFormModule` directly (without `forRoot()`), add `provideHttpClient()` when using remote autocomplete and `provideNativeDateAdapter()` when using date or time fields.
- If you configure `HttpClient` or the date adapter yourself, use:

```typescript
NgxMatFormModule.forRoot({
  provideHttpClient: false,
  provideNativeDateAdapter: false
})
```

and register your own providers.
