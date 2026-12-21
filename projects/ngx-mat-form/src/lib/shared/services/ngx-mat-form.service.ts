import {Inject, Injectable, Optional} from '@angular/core';
import {ValidatorFn, Validators} from "@angular/forms";
import {NgxMatField} from "../models/ngx-mat-field.model";
import {NgxMatFormSchema} from "../models/ngx-mat-form-schema.model";
import {NgxFieldTypes} from "../enums/ngx-mat-field-types.enum";
import {Observable, throwError} from "rxjs";
import {HttpClient, HttpParams} from "@angular/common/http";
import {CONFIG} from "../injection-token/config-token";
import {NgxMatFormConfig} from "../models/ngx-mat-form-config.model";

@Injectable({
  providedIn: 'root'
})
export class NgxMatFormService {
  private config: NgxMatFormConfig;

  constructor(
    @Optional() private http: HttpClient | null,
    @Optional() @Inject(CONFIG) config: NgxMatFormConfig | null,
  ) {
    this.config = config ?? new NgxMatFormConfig();
  }

  /**
   * Add validators for fields
   * @returns ValidatorFn[]
   */
  addFieldValidators(field: NgxMatField): ValidatorFn[] {
    const validators: ValidatorFn[] = [];
    field.validators?.forEach(config => {
      if (config.validator && config.value !== undefined && config.value !== null && config.value !== false) {
        const validatorFunc = config.validator === 'required' && field.type === NgxFieldTypes.Checkbox
          ? Validators.requiredTrue
          : this.getValidator(config.validator, config.value);
        if (validatorFunc) {
          validators.push(validatorFunc);
        }
      }
    });
    return validators;
  }

  /**
   * Set a value to a form property
   * @param property
   * @param value
   * @param schema
   * @return true if value has been set successfully
   */
  setFormProperty<T extends keyof NgxMatFormSchema>(
    property: T,
    value: NgxMatFormSchema[T],
    schema: NgxMatFormSchema
  ): boolean {
    return property in schema
      ? (schema[property] = value, true)
      : (console.warn(`Property "${property}" does not exist in schema.`), false);
  }

  /**
   * Fill available values for select
   * @param fieldName Name of the field to override v
   * @param availableValues Array of availableValues
   * @param schema the NgxMatForm
   */
  setAvailableValues(fieldName: string, availableValues: any, schema: NgxMatFormSchema): void {
    schema.fields.forEach(field => {
      if (field.type === NgxFieldTypes.Select && field.name === fieldName) {
        field.availableValues = availableValues;
      }
    });
  }

  /**
   * Set a property dynamically on a field
   * @param fieldName - The field to be modified
   * @param property - The property name to set
   * @param value - The value to assign to the property
   * @param schema - The schema object to modify
   * @returns The updated field object
   */
  setProperty<T extends keyof NgxMatField>(fieldName: string, property: T, value: NgxMatField[T], schema: NgxMatFormSchema): void {
    schema.fields.forEach(field => {
      if (field.name === fieldName) {
        if (this.config.debug) {
          console.warn(`[${schema.name}]: Setting '${value}' value to ${field.name}.${field[property]} property`);
        }
        field[property] = value;
      }
    })
  }

  /**
   * Handle validators
   * @param validator
   * @param value
   * @return ValidatorFn
   */
  getValidator(validator: string, value: any): ValidatorFn | null {
    switch (validator) {
      case 'max':
        return Validators.max(value);
      case 'min':
        return Validators.min(value);
      case 'required':
        return Validators.required;
      case 'requiredTrue':
        return Validators.requiredTrue;
      case 'pattern':
        return Validators.pattern(value);
      case 'minLength':
        return Validators.minLength(value);
      case 'maxLength':
        return Validators.maxLength(value);
      default:
        return null;
    }
  }

  store(ngxMatForm: NgxMatFormSchema, formValues: any): void {
    if (this.config.debug) {
      console.warn(`[${ngxMatForm.name}]: Storing '${JSON.stringify(formValues)}' in the session storage`);
    }
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.setItem(ngxMatForm.storeKey || ngxMatForm.id, JSON.stringify(formValues));
    } catch (error) {
      if (this.config.debug) {
        console.warn(`[${ngxMatForm.name}]: Could not store the form values.`, error);
      }
    }
  }

  restore(ngxMatForm: NgxMatFormSchema): any | null {
    const storageKey = ngxMatForm.storeKey || ngxMatForm.id;
    const storage = this.getStorage();
    if (!storage) return null;
    try {
      const storedValue: string | null = storage.getItem(storageKey);
      if (this.config.debug) {
        console.warn(`[${ngxMatForm.name}]: Restore '${storageKey}' values from the session storage`);
      }
      return storedValue ? this.reviveDates(ngxMatForm, JSON.parse(storedValue)) : null;
    } catch (error) {
      return null;
    }
  }

  clearStorageValues(ngxMatForm: NgxMatFormSchema): void {
    try {
      this.getStorage()?.removeItem(ngxMatForm.storeKey || ngxMatForm.id);
    } catch (error) {
      if (this.config.debug) {
        console.warn(`[${ngxMatForm.name}]: Could not clear the stored form values.`, error);
      }
    }
  }

  retrieveData(url: string, values?: Record<string, any>): Observable<any> {
    if (!this.http) {
      return throwError(() => new Error(
        'NgxMatForm: HttpClient is required to retrieve remote options. ' +
        'Add provideHttpClient() to your application providers.'
      ));
    }
    const params = values
      ? Object.entries(values).reduce((httpParams, [key, value]) =>
        httpParams.append(key, String(value ?? '')), new HttpParams())
      : new HttpParams();
    if (this.config.debug) {
      console.warn(`Retrieving data from: ${url}`);
      console.warn(`Params:`, params.toString());
    }
    return this.http.get<any>(url, {params});
  }

  private getStorage(): Storage | null {
    try {
      return typeof sessionStorage === 'undefined' ? null : sessionStorage;
    } catch (error) {
      return null;
    }
  }

  /**
   * JSON serializes dates as ISO strings. Rebuild them for date fields so the
   * restored form keeps the same value types that it emits before a reload.
   */
  private reviveDates(ngxMatForm: NgxMatFormSchema, values: any): any {
    if (!values || typeof values !== 'object' || Array.isArray(values)) return values;

    const restoredValues = {...values};
    (ngxMatForm.fields ?? []).forEach(field => {
      if (field.type === NgxFieldTypes.Date || field.type === NgxFieldTypes.Time) {
        restoredValues[field.name] = this.reviveDate(restoredValues[field.name]);
      } else if (field.type === NgxFieldTypes.DateRange) {
        [field.name + '-start', field.name + '-end'].forEach(key => {
          if (key in restoredValues) {
            restoredValues[key] = this.reviveDate(restoredValues[key]);
          }
        });
      }
    });
    return restoredValues;
  }

  private reviveDate(value: any): any {
    if (typeof value !== 'string') return value;
    const date = new Date(value);
    return isNaN(date.getTime()) ? value : date;
  }
}
