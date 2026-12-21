# Changelog

All notable changes to this project are documented in this file.
The project follows [Semantic Versioning](https://semver.org/).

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
