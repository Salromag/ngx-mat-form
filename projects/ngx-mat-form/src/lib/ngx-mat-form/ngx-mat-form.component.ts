import {Component, EventEmitter, Input, DoCheck, OnDestroy, OnInit, Output} from '@angular/core';
import {CommonModule} from '@angular/common';
import {
  NgxFieldTypes, NgxMatField, NgxMatFieldDependency, NgxMatFormSchema, NgxMatFormService
} from "../shared";
import {FormBuilder, FormGroup, ReactiveFormsModule, ValidatorFn} from "@angular/forms";
import {Subscription} from "rxjs";
import {NgxMatFieldComponent} from "./ngx-mat-field/ngx-mat-field.component";

export type NgxMatFormValue = Record<string, any>;

function isPlainObject(value: any): boolean {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Compares a field value with the value configured in a dependency. Arrays match
 * either the whole array or any of their items (useful for multi-select fields).
 * Dates and plain objects (for example autocomplete options) are compared by value.
 */
function dependencyValueMatches(actual: any, expected: any): boolean {
  if (Object.is(actual, expected)) return true;
  if (actual instanceof Date && expected instanceof Date) {
    return actual.getTime() === expected.getTime();
  }
  if (Array.isArray(actual)) {
    return Array.isArray(expected)
      ? actual.length === expected.length &&
        expected.every((item, index) => dependencyValueMatches(actual[index], item))
      : actual.some(item => dependencyValueMatches(item, expected));
  }
  if (isPlainObject(actual) && isPlainObject(expected)) {
    const actualKeys = Object.keys(actual);
    const expectedKeys = Object.keys(expected);
    return actualKeys.length === expectedKeys.length &&
      expectedKeys.every(key => Object.prototype.hasOwnProperty.call(actual, key) &&
        dependencyValueMatches(actual[key], expected[key]));
  }
  return false;
}

@Component({
  selector: 'ngx-mat-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, NgxMatFieldComponent],
  templateUrl: './ngx-mat-form.component.html',
  styleUrls: ['./ngx-mat-form.component.scss']
})
export class NgxMatFormComponent implements OnInit, DoCheck, OnDestroy {
  @Input() ngxMatFormSchema: NgxMatFormSchema;
  @Output() onSubmit: EventEmitter<NgxMatFormValue> = new EventEmitter();
  @Output() onReset: EventEmitter<NgxMatFormValue> = new EventEmitter();
  @Output() onFormChanges: EventEmitter<NgxMatFormValue> = new EventEmitter();

  form: FormGroup;
  private formChangesSubscription?: Subscription;
  private fieldSnapshot: unknown[] = [];
  private schemaValidators = new Map<string, ValidatorFn[]>();

  constructor(
    private formBuilder: FormBuilder,
    private ngxMatFormService: NgxMatFormService) {
  }

  ngOnInit() {
    this.createForm();
    this.onFormChange();
    if (this.ngxMatFormSchema.restoreForm) {
      this.restoreFormValues();
    }
  }

  /**
   * Create the dynamic form controls
   */
  createForm(): void {
    this.form = this.formBuilder.group({});
    this.schemaValidators.clear();
    this.syncFields();
  }

  ngDoCheck(): void {
    if (!this.form) return;
    const snapshot = this.getFieldSnapshot();
    if (snapshot.length !== this.fieldSnapshot.length ||
      snapshot.some((value, index) => !Object.is(value, this.fieldSnapshot[index]))) {
      this.syncFields();
    } else {
      // Also covers value changes made with emitEvent: false, which are not
      // reported by form.valueChanges.
      this.updateDependentFields();
    }
  }

  ngOnDestroy(): void {
    this.formChangesSubscription?.unsubscribe();
  }

  private syncFields(): void {
    const controls = new Map<string, ValidatorFn[]>();
    this.ngxMatFormSchema.fields.forEach((field: NgxMatField) => {
      const validators = this.ngxMatFormService.addFieldValidators(field);
      // Keep the legacy range key, without an invisible required control.
      if (field.type === NgxFieldTypes.DateRange) {
        controls.set(field.name, []);
        controls.set(field.name + '-start', validators);
        controls.set(field.name + '-end', validators);
      } else {
        controls.set(field.name, validators);
      }
    });
    Object.keys(this.form.controls).forEach(name => {
      if (!controls.has(name)) {
        this.form.removeControl(name, {emitEvent: false});
        this.schemaValidators.delete(name);
      }
    });
    controls.forEach((validators, name) => {
      let control = this.form.controls[name];
      if (!control) {
        control = this.formBuilder.control(null);
        this.form.addControl(name, control, {emitEvent: false});
      }
      // Preserve validators installed by Material directives or the consumer.
      control.removeValidators(this.schemaValidators.get(name) ?? []);
      control.addValidators(validators);
      control.updateValueAndValidity({onlySelf: true, emitEvent: false});
      this.schemaValidators.set(name, validators);
    });
    this.fieldSnapshot = this.getFieldSnapshot();
    this.updateDependentFields();
    this.form.updateValueAndValidity();
  }

  private getFieldSnapshot(): unknown[] {
    return this.ngxMatFormSchema.fields.flatMap(field => [
      field.name, field.type, field.validators?.length,
      ...(field.validators ?? []).flatMap(rule => [rule.validator, rule.value]),
      ...this.getFieldDependencies(field).flatMap(dependency => [dependency.field, dependency.value])
    ]);
  }

  private getFieldDependencies(field: NgxMatField): NgxMatFieldDependency[] {
    if (!field.dependsOn) return [];
    return Array.isArray(field.dependsOn) ? field.dependsOn : [field.dependsOn];
  }

  private getFieldControlNames(field: NgxMatField): string[] {
    return field.type === NgxFieldTypes.DateRange
      ? [field.name, field.name + '-start', field.name + '-end']
      : [field.name];
  }

  /**
   * Whether a field's dependencies are currently met. Fields without dependencies
   * are always visible, while a dependency on a missing field never matches.
   */
  isFieldVisible(field: NgxMatField): boolean {
    return this.getFieldDependencies(field)
      .every(dependency => this.dependencyMatches(dependency));
  }

  private dependencyMatches(dependency: NgxMatFieldDependency): boolean {
    if (!dependency || typeof dependency.field !== 'string') return false;
    const control = this.form?.get(dependency.field);
    if (!control) return false;
    return dependencyValueMatches(control.value, dependency.value);
  }

  /**
   * Disables and clears hidden fields so they neither invalidate the form nor
   * appear in its value. Clearing a hidden field can affect other dependencies,
   * so the pass is repeated until no value changes.
   */
  private updateDependentFields(): void {
    if (!this.form || !this.ngxMatFormSchema?.fields) return;
    const maxPasses = Object.keys(this.form.controls).length + 1;
    for (let pass = 0; pass < maxPasses; pass++) {
      let clearedValue = false;
      this.ngxMatFormSchema.fields.forEach(field => {
        const visible = this.isFieldVisible(field);
        this.getFieldControlNames(field).forEach(name => {
          const control = this.form.get(name);
          if (!control) return;
          if (!visible) {
            if (control.enabled) {
              control.disable({emitEvent: false});
            }
            if (control.value !== null) {
              control.setValue(null, {emitEvent: false});
              clearedValue = true;
            }
          } else if (control.disabled) {
            control.enable({emitEvent: false});
          }
        });
      });
      if (!clearedValue) break;
    }
  }

  submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.ngxMatFormSchema.restoreForm) {
      this.store();
    }
    this.onSubmit.emit(this.form.value);
  }

  clear(): void {
    this.form.reset();
    this.ngxMatFormService.clearStorageValues(this.ngxMatFormSchema);
    this.onReset.emit(this.form.value);
  }

  onFormChange(): void {
    this.formChangesSubscription?.unsubscribe();
    this.formChangesSubscription = this.form.valueChanges.subscribe(() => {
      // Resolve visibility before notifying, so listeners receive the value that
      // the form actually exposes (without hidden fields).
      this.updateDependentFields();
      this.onFormChanges.emit(this.form.value);
    })
  }

  store(): void {
    this.ngxMatFormService.store(this.ngxMatFormSchema, this.form.value);
  }

  restoreFormValues(): void {
    this.form.patchValue(this.ngxMatFormService.restore(this.ngxMatFormSchema));
  }

  getGridTemplate(): string {
    return `repeat(${this.ngxMatFormSchema.columns}, minmax(200px, 1fr))`;
  }
}
