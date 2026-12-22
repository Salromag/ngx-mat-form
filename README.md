# NgxMatForm

**NgxMatForm** is an Angular library that allows you to dynamically create forms based on a schema.  
It leverages Angular Reactive Forms and Angular Material components to generate forms with configurable fields, appearance, and validation.  
You can render forms dynamically by passing a schema that defines the fields, their types, validation rules, and appearance.

---

## Changes in 6.2.0

This minor release adds dependent (conditional) fields. Fields without `dependsOn` are always visible, so existing schemas keep working unchanged.

- A field can declare `dependsOn: { field: 'accountType', value: 'business' }` to be shown only while the field named `accountType` has the value `'business'`.
- While the condition is not met, the field is not rendered, its control(s) are disabled and cleared, and it does not affect validation or appear in `form.value`, emitted values or persisted values.
- `dependsOn` also accepts an array of conditions; all of them must match (AND).
- Use `component.isFieldVisible(field)` to query the current visibility. See [Dependent fields](#dependent-fields) for the comparison rules and a full example.

See the [CHANGELOG](https://github.com/Salromag/ngx-mat-dynamic-form/blob/main/CHANGELOG.md) for the full list.

## Changes in 6.1.0

This minor release focuses on robustness. The schema format, component selectors and event payloads are unchanged.

- `NgxMatFormModule` can now be imported without `forRoot()`: `NgxMatFormService` falls back to the default config and no longer requires `HttpClient` unless remote options are used.
- The components are standalone. Use the new `provideNgxMatForm(config)` helper (or `NgxMatFormModule.forRoot(config)`) to configure the library. Both helpers register `provideHttpClient()` and `provideNativeDateAdapter()` by default; set `provideHttpClient: false` and/or `provideNativeDateAdapter: false` to use your application's own setup.
- `submit()` now marks all controls as touched and does not emit or persist invalid forms.
- `clear()` also removes the values stored in session storage.
- Validation messages are shown for every field type (checkbox, radio, date, date range, time and autocomplete included). The `min`/`max` messages now use `>=`/`<=` wording.
- Session storage access is SSR-safe and storage failures are handled. Dates restored for `date`, `time` and `daterange` fields are converted back to `Date` instances.
- If you import `NgxMatFormModule` directly, provide `provideHttpClient()` (remote autocomplete) and `provideNativeDateAdapter()` (date/time fields) yourself.

See the [CHANGELOG](https://github.com/Salromag/ngx-mat-dynamic-form/blob/main/CHANGELOG.md) for the full list.

## Changes in 6.0.0 and migration

The schema format, component selectors, event names, and runtime event payloads are preserved.
This major release corrects public event types and required-checkbox behavior:

- `onSubmit`, `onFormChanges`, and `onReset` emit `NgxMatFormValue` (`Record<string, any>`), matching the plain values they already emitted. Change handlers typed as `FormGroup` to `NgxMatFormValue`. Handlers that ignore reset events need no changes. To access the actual `FormGroup`, use the component's `form` property.
- A checkbox with `{ validator: 'required', value: true }` must now be checked. Remove that rule for optional checkboxes. Explicit `requiredTrue` rules are also supported.
- Validators with a value of `0` now run. `required: false` continues to disable the rule.
- Required date ranges can become valid and now respect `minDate` and `maxDate`. Existing payload keys (`name`, `name-start`, `name-end`) are retained; the legacy `name` control has no schema validators.
- Adding/removing fields or changing their validators updates the existing form during Angular change detection, preserving values for retained controls. Both replacing the schema and mutations through `NgxMatFormService` are supported. Removed fields are removed from the emitted values.
- Autocomplete handles HTTP errors and missing response arrays, clears stale options and cancels requests when the query becomes too short, and uses `label` by default. Updates to option sources are detected during change detection; subscriptions stop when the component is destroyed.
- `retrieveOptions.characters` accepts any number, rather than only the literal `3`.

```typescript
import { NgxMatFormValue } from 'ngx-mat-form';

handleSubmit(values: NgxMatFormValue): void {
  console.log(values['name']);
}
```

Run `npm run test:regression` from the repository root to build the library and run its regression tests without a browser.

## 🚀 Key Features

- **Dynamic Form Generation**: Automatically generate forms based on a schema, avoiding manual field definitions.
- **Field Types**: Supports multiple input types (text, email, number, date, autocomplete, etc.).
- **Validation**: Includes Angular Validators (`required`, `minLength`, `maxLength`, `pattern`, etc.) with customizable rules per field.
- **Appearance Customization**: Easily customize form field appearance using Angular Material styles (`Outline`, `Filled`, etc.).
- **Responsive Layout**: Flexible grid-based layout system for responsiveness across devices.
- **Customizable Labels and Buttons**: Configure button and field labels directly from the schema.

---

## 🧩 Compatibility Table

| NgxMatForm Version | Angular Version | Angular Material Version | Node Version |
|--------------------|-----------------|--------------------------|--------------|
| `6.2.0`            | `22.x`          | `22.x`                   | `^22.22.3`, `^24.15.0` or `>=26.0.0` |
| `6.1.0`            | `22.x`          | `22.x`                   | `^22.22.3`, `^24.15.0` or `>=26.0.0` |
| `6.0.0`            | `22.x`          | `22.x`                   | `^22.22.3`, `^24.15.0` or `>=26.0.0` |
| `5.0.0`            | `22.x`          | `22.x`                   | `^22.22.3`, `^24.15.0` or `>=26.0.0` |
| `4.1.0`            | `21.x`          | `20.x`                   | `22.x`       |
| `3.1.0`            | `20.x`          | `20.x`                   | `22.x`       |
| `3.0.0`            | `20.x`          | `20.x`                   | `22.x`       | 
| `2.0.0`            | `20.x`          | `19.x`                   | `22.x`       | 
| `1.7.0` → `1.0.0`  | `19.x`          | `19.x`                   | `20.x`       | 

---

## 📦 Installation

Install the library from npm:

```bash
npm install ngx-mat-form
```

### Standalone (recommended)

Register the library in your application config:

```typescript
import { bootstrapApplication } from '@angular/platform-browser';
import { provideNgxMatForm } from 'ngx-mat-form';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, {
  providers: [
    provideNgxMatForm({ debug: true, locale: 'en-GB' })
  ]
});
```

Import `NgxMatFormComponent` where you use it:

```typescript
import { Component } from '@angular/core';
import { NgxMatFormComponent, NgxMatFormSchema } from 'ngx-mat-form';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [NgxMatFormComponent],
  template: `
    <ngx-mat-form
      [ngxMatFormSchema]="schema"
      (onSubmit)="handleSubmit($event)">
    </ngx-mat-form>
  `
})
export class AppComponent {
  schema: NgxMatFormSchema = mySchema;

  handleSubmit(values: Record<string, any>): void {
    console.log(values);
  }
}
```

### With NgModule

In your `app.module.ts`:

```typescript
import { NgxMatFormModule } from 'ngx-mat-form';

@NgModule({
  declarations: [AppComponent],
  imports: [
    NgxMatFormModule.forRoot({
      debug: true,
      locale: 'en-GB'
    })
  ],
  providers: [],
  bootstrap: [AppComponent]
})
export class AppModule {}
```

## 🧱 `NgxMatForm` Component

### Inputs

- **`ngxMatFormSchema`** (`NgxMatFormSchema`): Schema that defines the form structure.

### Outputs

- **`onFormChanges`** (`NgxMatFormValue`): Emits when the form value changes.
- **`onSubmit`** (`NgxMatFormValue`): Emits when the form is submitted.
- **`onReset`** (`NgxMatFormValue`): Emits when the form is reset.

Example usage:

```html
<ngx-mat-form
  [ngxMatFormSchema]="ngxMatFormSchema"
  (onFormChanges)="handleFormChanges($event)"
  (onSubmit)="handleSubmit($event)"
  (onReset)="handleReset($event)">
</ngx-mat-form>
```

---

## ⚙️ Module Configuration

The module accepts configuration options for debugging and locale settings.

| Property | Type | Description | Example |
|-----------|------|-------------|----------|
| `debug` | `boolean` | Enables internal logging | `true` |
| `locale` | `string` | Sets locale for dates and numbers | `'en-GB'` |
| `provideHttpClient` | `boolean` | Registers `provideHttpClient()` from `forRoot()`/`provideNgxMatForm()` (default `true`). Disable it to keep your app's own `HttpClient` setup. | `false` |
| `provideNativeDateAdapter` | `boolean` | Registers `provideNativeDateAdapter()` from `forRoot()`/`provideNgxMatForm()` (default `true`). Disable it to use a custom date adapter. | `false` |

---

## 📘 `NgxMatForm` Schema Properties

Defines the configuration for dynamic forms.

| Property | Type | Description | Example |
|-----------|------|-------------|----------|
| `id` | `string` | Unique form identifier | `'DynamicFormSchemaId'` |
| `name` | `string` | Name of the form | `'DynamicFormSchemaName'` |
| `restoreForm` | `boolean` | Restores form state on initialization | `true` |
| `storeKey` | `string` | Key used for session storage | `'ngx.mat.form.schema.myfeature'` |
| `labelButtons` | `object` | Labels for action buttons | `{ submit: 'Submit', clear: 'Clear' }` |
| `columns` | `number` | Grid column count | `4` |
| `fields` | `NgxMatField[]` | Array of field configurations | — |

---

## 🧩 `NgxMatField` Properties

| Property | Type | Description | Example |
|-----------|------|-------------|----------|
| `id` | `string` | Field identifier | `'name-field'` |
| `name` | `string` | Control name | `'name'` |
| `label` | `string` | Field label | `'Name'` |
| `appearance` | `NgxMatFieldAppearance` | Material appearance | `NgxMatFieldAppearance.Outline` |
| `type` | `NgxFieldTypes` | Input type | `NgxFieldTypes.Text` |
| `placeholder` | `string` | Input placeholder | `'Enter your name'` |
| `availableValues` | `any[]` | Values for select/radio fields | `[{id: 1, label: 'Example'}]` |
| `isSelectMultiple` | `boolean` | Allows multiple selections | `true` |
| `displayProperty` | `string` | Property name to display | `'label'` |
| `valueProperty` | `string` | Property name for value | `'id'` |
| `minDate` / `maxDate` | `Date` | Min/max date for pickers | `new Date(2000,0,1)` |
| `retrieveOptionsUrl` | `string` | API URL for autocomplete | `'https://api.example.com'` |
| `retrieveOptions` | `object` | Async autocomplete configuration | See below |
| `validators` | `Array<object>` | Validation rules | See below |
| `dependsOn` | `NgxMatFieldDependency \| NgxMatFieldDependency[]` | Shows the field only while the referenced field matches the value. See [Dependent fields](#dependent-fields). | `{ field: 'accountType', value: 'business' }` |

Example `retrieveOptions`:
```typescript
retrieveOptions: {
  parameter: 'name',
  async: true,
  characters: 3,
  responseProperty: 'results'
}
```

Example `validators`:
```typescript
validators: [
  { validator: 'required', value: true },
  { validator: 'minLength', value: 2 }
]
```

### Dependent fields

Set `dependsOn` on a field to show it only while another field of the schema has a concrete value.
`field` is the `name` of the controlling field. Pass an array to require every condition (AND).

```typescript
{
  id: 'company-field',
  name: 'company',
  label: 'Company',
  type: NgxFieldTypes.Text,
  appearance: NgxMatFieldAppearance.Outline,
  dependsOn: [
    { field: 'accountType', value: 'business' },
    { field: 'country', value: 'ES' }
  ],
  validators: [{ validator: 'required', value: true }]
}
```

How the controlling value is compared with `value`:

| Controlling value | Condition matches when |
|-------------------|------------------------|
| Primitive | `Object.is(actual, expected)` is true; types must match (`1` does not match `'1'`). |
| `Date` | Both values are dates with the same timestamp. |
| Object (for example an autocomplete option) | Both are plain objects with the same keys and recursively equal values. |
| Array (`isSelectMultiple`) | The array equals `value` when `value` is an array; otherwise the array contains `value`. |

Visibility rules:

- An unmet condition means the field is not rendered. Its control or controls are disabled and cleared; a date range clears `name`, `name-start` and `name-end`.
- Hidden fields do not take part in validation and are absent from `form.value`, the values emitted by `onSubmit`, `onFormChanges` and `onReset`, and the values saved in session storage.
- Visibility is recalculated immediately when a controlling value changes, and during change detection for schema mutations or values set with `emitEvent: false`.
- A field that is shown again starts with an empty value. Dependencies on a field that is not in the schema never match.
- A field without `dependsOn` is always visible. `dependsOn` is a visibility condition, not an Angular validator: it does not change the validity of the controlling field.

## 🧰 `NgxMatFormService`

Utility service to interact with or modify a form schema.

### Methods

- **`setFormProperty(property, value, schema)`**
  ```typescript
  this.ngxMatFormService.setFormProperty('id', 'ngx-new-id', this.schema);
  ```

- **`setAvailableValues(field, values, schema)`**
  ```typescript
  this.ngxMatFormService.setAvailableValues('gender', this.exampleOptions, this.schema);
  ```

- **`setProperty(field, property, value, schema)`**
  ```typescript
  this.ngxMatFormService.setProperty('gender', 'valueProperty', 'versionId', this.schema);
  this.ngxMatFormService.setProperty('gender', 'displayProperty', 'code', this.schema);
  ```

- **`clearStorageValues(schema)`**
  ```typescript
  this.ngxMatFormService.clearStorageValues(this.schema);
  ```

---

## 🧩 Example Schema

```typescript
export const DynamicFormSchema: NgxMatFormSchema = {
  id: 'DynamicFormSchemaId',
  name: 'DynamicFormSchemaName',
  restoreForm: true,
  storeKey: 'ngx.mat.form.schema.myfeature',
  labelButtons: {
    submit: 'Submit',
    clear: 'Clear',
    buttonPosition: NgxMatFormButtonPositions.Left
  },
  columns: 4,
  fields: [
    {
      id: 'name-field',
      name: 'name',
      label: 'Name',
      appearance: NgxMatFieldAppearance.Outline,
      type: NgxFieldTypes.Text,
      placeholder: 'Enter your name',
      validators: [{ validator: 'required', value: true }]
    },
    {
      id: 'gender-field',
      name: 'gender',
      label: 'Gender',
      type: NgxFieldTypes.Select,
      appearance: NgxMatFieldAppearance.Outline,
      placeholder: 'Select gender',
      displayProperty: 'label',
      valueProperty: 'id',
      isSelectMultiple: true,
      availableValues: [
        { id: 1, label: 'Male' },
        { id: 2, label: 'Female' },
        { id: 3, label: 'Other' }
      ]
    },
    {
      id: 'birthday-field',
      name: 'birthday',
      label: 'Birthday',
      type: NgxFieldTypes.Date,
      appearance: NgxMatFieldAppearance.Outline,
      placeholder: 'User birthday',
      hint: { left: 'Add the user birthday' },
      minDate: new Date(2000, 0, 1),
      maxDate: new Date(2030, 11, 31)
    },
    {
      id: 'friends-field',
      name: 'friends',
      label: 'Friends',
      type: NgxFieldTypes.Autocomplete,
      appearance: NgxMatFieldAppearance.Fill,
      placeholder: 'User friends',
      hint: { left: 'Add the user friends' },
      displayProperty: 'name',
      valueProperty: 'id',
      retrieveOptionsUrl: 'https://rickandmortyapi.com/api/character',
      retrieveOptions: {
        parameter: 'name',
        async: true,
        characters: 3,
        responseProperty: 'results'
      }
    }
  ]
};
```

---

## 🌟 Benefits

- **Dynamic and Configurable**: Add or remove fields, adjust types, or modify validation rules via schema.
- **Reusable**: Reuse the same schema across multiple components.
- **Consistent Design**: Built with Angular Material, ensuring a cohesive UI.
- **Flexible Layout**: Responsive and grid-based for adaptive layouts.
- **Simple to Use**: Define forms with minimal configuration.
- **Reactive Forms Integration**: Full compatibility with Angular Reactive Forms for validation.
---

🛠 Maintained by **NgxMatForm Team**
