import '@angular/compiler';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {setTimeout as wait} from 'node:timers/promises';
import {FormBuilder, FormControl, FormGroup, Validators} from '@angular/forms';
import {firstValueFrom, of, Subject, throwError} from 'rxjs';
import {
  NgxMatFormComponent, NgxMatFieldComponent, NgxMatFormService
} from '../dist/ngx-mat-form/fesm2022/ngx-mat-form.mjs';

const service = new NgxMatFormService({}, {debug: false});
const required = [{validator: 'required', value: true}];
const rule = (validator, value) => [{validator, value}];
const values = component => firstValueFrom(component.field.filteredOptions);

function form(fields) {
  const component = new NgxMatFormComponent(new FormBuilder(), service);
  component.ngxMatFormSchema = {fields};
  component.ngOnInit();
  return component;
}

function autocomplete(field = {}, remoteService = service) {
  const component = new NgxMatFieldComponent(remoteService);
  component.field = {name: 'friend', type: 'autocomplete', ...field};
  component.formGroup = new FormGroup({friend: new FormControl(null)});
  component.ngOnInit();
  return component;
}

function mockSessionStorage() {
  const values = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const storage = {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: storage, configurable: true, writable: true
  });
  return {
    values,
    restore: () => previous
      ? Object.defineProperty(globalThis, 'sessionStorage', previous)
      : delete globalThis.sessionStorage
  };
}

const remoteConfig = {
  retrieveOptionsUrl: '/api/friends',
  retrieveOptions: {async: true, parameter: 'q', characters: 3, responseProperty: 'results'}
};

test('zero-valued numeric and length limits are applied', () => {
  for (const [validator, value] of [['min', -1], ['max', 1], ['maxLength', 'a']]) {
    const control = new FormControl(value, service.addFieldValidators({validators: rule(validator, 0)}));
    assert.equal(control.invalid, true, validator);
  }
  assert.deepEqual(service.addFieldValidators({validators: rule('required', false)}), []);
});

test('required checkboxes must be checked; ordinary required fields accept false', () => {
  const checkbox = new FormControl(false, service.addFieldValidators({type: 'checkbox', validators: required}));
  assert.equal(checkbox.invalid, true);
  checkbox.setValue(true);
  assert.equal(checkbox.valid, true);
  assert.equal(new FormControl(false, service.addFieldValidators({type: 'text', validators: required})).valid, true);
  assert.equal(new FormControl(false, service.addFieldValidators({validators: rule('requiredTrue', true)})).invalid, true);
});

test('required date ranges become valid and preserve the legacy payload keys', () => {
  const component = form([{name: 'period', type: 'daterange', validators: required}]);
  assert.equal(component.form.invalid, true);
  component.form.patchValue({'period-start': new Date(2026, 0, 1)});
  assert.equal(component.form.invalid, true);
  component.form.patchValue({'period-end': new Date(2026, 0, 2)});
  assert.equal(component.form.valid, true);
  assert.equal(component.form.value.period, null);
  assert.deepEqual(Object.keys(component.form.value), ['period', 'period-start', 'period-end']);
  component.ngOnDestroy();
});

test('schema mutations preserve values, remove obsolete fields, and update validation', () => {
  const component = form([{name: 'age', type: 'number', validators: rule('min', 0)}, {name: 'old', type: 'text'}]);
  const age = component.form.get('age');
  age.setValue(2);
  // A directive/consumer validator must survive schema updates.
  const externalValidator = Validators.max(10);
  age.addValidators(externalValidator);
  service.setProperty('age', 'validators', rule('min', 3), component.ngxMatFormSchema);
  component.ngxMatFormSchema.fields.splice(1, 1, {name: 'new', type: 'text', validators: required});
  component.ngDoCheck();
  assert.equal(component.form.get('age'), age);
  assert.equal(age.value, 2);
  assert.equal(age.hasError('min'), true);
  assert.equal(age.hasValidator(externalValidator), true);
  assert.equal(component.form.get('old'), null);
  assert.equal(component.form.get('new').hasError('required'), true);
  component.ngxMatFormSchema = {fields: [{name: 'age', type: 'number'}]};
  component.ngDoCheck();
  assert.equal(age.hasError('min'), false);
  assert.equal(component.form.get('new'), null);
  component.ngOnDestroy();
});

test('changing a range to a normal field removes its endpoints', () => {
  const component = form([{name: 'period', type: 'daterange', validators: required}]);
  component.ngxMatFormSchema.fields[0].type = 'text';
  component.ngDoCheck();
  assert.deepEqual(Object.keys(component.form.controls), ['period']);
  assert.equal(component.form.get('period').hasError('required'), true);
  component.ngOnDestroy();
});

test('events emit plain values and subscriptions stop on destruction', () => {
  const component = form([{name: 'name', type: 'text'}]);
  const changes = [];
  component.onFormChanges.subscribe(value => changes.push(value));
  component.onFormChange(); // Calling this again must not duplicate notifications.
  component.form.patchValue({name: 'Alice'});
  assert.deepEqual(changes, [{name: 'Alice'}]);
  let submitted;
  let reset;
  component.onSubmit.subscribe(value => submitted = value);
  component.onReset.subscribe(value => reset = value);
  component.submit();
  component.clear();
  assert.deepEqual(submitted, {name: 'Alice'});
  assert.deepEqual(reset, {name: null});
  component.ngOnDestroy();
  const count = changes.length;
  component.form.patchValue({name: 'Bob'});
  assert.equal(changes.length, count);
});

test('autocomplete uses default labels and filters local options', async () => {
  const alice = {id: 1, label: 'Alice'};
  const component = autocomplete({availableValues: [alice, {id: 2, label: 'Bob'}]});
  component.formGroup.get('friend').setValue('ali');
  assert.deepEqual(await values(component), [alice]);
  assert.equal(component.displayFn(alice), 'Alice');
  component.field.displayProperty = 'name';
  component.field.availableValues = [{id: 3, name: 'Alison'}];
  component.ngDoCheck();
  assert.deepEqual(await values(component), [{id: 3, name: 'Alison'}]);
  assert.equal(component.displayFn({name: 'Alison'}), 'Alison');
  component.ngOnDestroy();
});

test('remote autocomplete recovers after HTTP errors and malformed responses', async () => {
  let calls = 0;
  const component = autocomplete(remoteConfig, {retrieveData: () => {
    calls++;
    return calls === 1 ? throwError(() => new Error('HTTP 404'))
      : of(calls === 2 ? {} : {results: [{id: 1, label: 'Alice'}]});
  }});
  try {
    for (const [query, expected] of [['absent', []], ['malformed', []], ['alice', [{id: 1, label: 'Alice'}]]]) {
      component.formGroup.get('friend').setValue(query);
      await wait(350);
      assert.deepEqual(await values(component), expected);
    }
    assert.equal(calls, 3);
  } finally {
    component.ngOnDestroy();
  }
});

test('replacing a field with the same options reconnects its filtered options', async () => {
  const availableValues = [{id: 1, label: 'Alice'}];
  const component = autocomplete({availableValues});
  component.field = {name: 'friend', type: 'autocomplete', availableValues};
  component.ngDoCheck();
  assert.deepEqual(await values(component), availableValues);
  component.ngOnDestroy();
});

test('clearing autocomplete cancels requests and removes stale results immediately', async () => {
  const response = new Subject();
  const component = autocomplete(remoteConfig, {retrieveData: () => response});
  try {
    const control = component.formGroup.get('friend');
    control.setValue('alice');
    await wait(350);
    response.next({results: [{id: 1, label: 'Alice'}]});
    assert.equal((await values(component)).length, 1);
    control.setValue('a');
    assert.equal(response.observed, false);
    assert.deepEqual(await values(component), []);
    response.next({results: [{id: 2, label: 'Late response'}]});
    assert.deepEqual(await values(component), []);
  } finally {
    component.ngOnDestroy();
  }
});

test('destroying autocomplete cancels an active request', async () => {
  const response = new Subject();
  const component = autocomplete(remoteConfig, {retrieveData: () => response});
  component.formGroup.get('friend').setValue('alice');
  await wait(350);
  assert.equal(response.observed, true);
  component.ngOnDestroy();
  assert.equal(response.observed, false);
});

test('synchronous retrieval respects the initial value and tolerates HTTP errors', async () => {
  const component = autocomplete({...remoteConfig, retrieveOptions: {responseProperty: 'results'}}, {
    retrieveData: () => of({results: [{id: 1, label: 'Alice'}, {id: 2, label: 'Bob'}]})
  });
  component.formGroup.get('friend').setValue('bob');
  assert.deepEqual(await values(component), [{id: 2, label: 'Bob'}]);
  component.ngOnDestroy();
  const failed = autocomplete({...remoteConfig, retrieveOptions: {responseProperty: 'results'}}, {
    retrieveData: () => throwError(() => new Error('HTTP 500'))
  });
  assert.deepEqual(await values(failed), []);
  failed.ngOnDestroy();
});

test('invalid forms are not submitted and submit marks their controls as touched', () => {
  const storage = mockSessionStorage();
  try {
    const component = form([{name: 'email', type: 'text', validators: required}]);
    component.ngxMatFormSchema.restoreForm = true;
    component.ngxMatFormSchema.storeKey = 'invalid-submit';
    let submissions = 0;
    component.onSubmit.subscribe(() => submissions++);
    component.form.get('email').setValue('alice@example.com');
    component.form.get('email').setValue(null);
    component.submit();
    assert.equal(submissions, 0);
    assert.equal(component.form.get('email').touched, true);
    assert.equal(component.form.valid, false);
    assert.equal(storage.values.has('invalid-submit'), false);
    component.ngOnDestroy();
  } finally {
    storage.restore();
  }
});

test('submit stores valid values and clear removes persisted values', () => {
  const storage = mockSessionStorage();
  try {
    const component = form([{name: 'name', type: 'text'}]);
    component.ngxMatFormSchema.restoreForm = true;
    component.ngxMatFormSchema.storeKey = 'ngx-mat-form-test';
    let submissions = 0;
    component.onSubmit.subscribe(() => submissions++);
    component.submit();
    assert.equal(submissions, 1);
    assert.deepEqual(JSON.parse(storage.values.get('ngx-mat-form-test')), {name: null});
    component.form.get('name').setValue('Alice');
    component.form.get('name').setValue(null);
    component.clear();
    assert.equal(storage.values.has('ngx-mat-form-test'), false);
    assert.deepEqual(component.form.value, {name: null});
    component.ngOnDestroy();
  } finally {
    storage.restore();
  }
});

test('restoring form values rebuilds Date instances for date, time and date ranges', () => {
  const storage = mockSessionStorage();
  try {
    storage.values.set('dates', JSON.stringify({
      day: '2026-01-02T00:00:00.000Z',
      alarm: '2026-01-02T09:30:00.000Z',
      period: null,
      'period-start': '2026-01-01T00:00:00.000Z',
      'period-end': '2026-01-31T00:00:00.000Z'
    }));
    const restored = service.restore({
      id: 'dates-form', storeKey: 'dates',
      fields: [{name: 'day', type: 'date'}, {name: 'alarm', type: 'time'}, {name: 'period', type: 'daterange'}]
    });
    assert.ok(restored.day instanceof Date);
    assert.ok(restored.alarm instanceof Date);
    assert.ok(restored['period-start'] instanceof Date);
    assert.ok(restored['period-end'] instanceof Date);
    assert.equal(restored.period, null);
    assert.equal(restored.day.toISOString(), '2026-01-02T00:00:00.000Z');
  } finally {
    storage.restore();
  }
});

test('storage helpers do not fail when sessionStorage is unavailable', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', {value: undefined, configurable: true, writable: true});
  try {
    const schema = {id: 'no-storage', storeKey: 'no-storage', fields: []};
    assert.doesNotThrow(() => service.store(schema, {name: 'Alice'}));
    assert.equal(service.restore(schema), null);
    assert.doesNotThrow(() => service.clearStorageValues(schema));
  } finally {
    previous
      ? Object.defineProperty(globalThis, 'sessionStorage', previous)
      : delete globalThis.sessionStorage;
  }
});

test('remote retrieval without HttpClient returns a descriptive error', async () => {
  const withoutHttp = new NgxMatFormService(null, null);
  await assert.rejects(firstValueFrom(withoutHttp.retrieveData('/api/friends')), /HttpClient.*provideHttpClient/);
});

test('validation messages cover required checkboxes and date ranges', () => {
  const checkbox = new NgxMatFieldComponent(service);
  checkbox.field = {name: 'terms', type: 'checkbox', label: 'Terms', validators: required};
  checkbox.formGroup = new FormGroup({
    terms: new FormControl(false, service.addFieldValidators(checkbox.field))
  });
  checkbox.ngOnInit();
  assert.deepEqual(checkbox.getErrorMessages(checkbox.field), ['Terms is required.']);
  checkbox.ngOnDestroy();

  const period = new NgxMatFieldComponent(service);
  period.field = {name: 'period', type: 'daterange', label: 'Period', validators: required};
  period.formGroup = new FormGroup({
    period: new FormControl(null),
    'period-start': new FormControl(null, Validators.required),
    'period-end': new FormControl(null, Validators.required)
  });
  period.ngOnInit();
  assert.deepEqual(period.getErrorMessages(period.field), ['Period is required.']);
  period.formGroup.get('period-start').setValue(new Date(2026, 0, 1));
  assert.deepEqual(period.getErrorMessages(period.field), ['Period is required.']);
  period.formGroup.get('period-end').setValue(new Date(2026, 0, 2));
  assert.deepEqual(period.getErrorMessages(period.field), []);
  period.ngOnDestroy();
});

test('dependent fields stay hidden, disabled and excluded until their condition matches', () => {
  const component = form([
    {name: 'accountType', type: 'select'},
    {
      name: 'companyName', type: 'text', validators: required,
      dependsOn: {field: 'accountType', value: 'business'}
    }
  ]);
  const [typeField, companyField] = component.ngxMatFormSchema.fields;
  const company = component.form.get('companyName');
  assert.equal(component.isFieldVisible(typeField), true);
  assert.equal(component.isFieldVisible(companyField), false);
  assert.equal(company.disabled, true);
  assert.equal(component.form.valid, true);
  assert.deepEqual(component.form.value, {accountType: null});

  component.form.get('accountType').setValue('business');
  assert.equal(component.isFieldVisible(companyField), true);
  assert.equal(company.enabled, true);
  assert.equal(component.form.invalid, true);
  assert.equal(company.hasError('required'), true);
  assert.deepEqual(component.form.value, {accountType: 'business', companyName: null});

  let submitted;
  component.onSubmit.subscribe(value => submitted = value);
  component.form.get('companyName').setValue('ACME');
  assert.equal(component.form.valid, true);
  component.submit();
  assert.deepEqual(submitted, {accountType: 'business', companyName: 'ACME'});
  component.ngOnDestroy();
});

test('hiding a dependent field clears its value and updates validation and emitted values immediately', () => {
  const component = form([
    {name: 'accountType', type: 'select'},
    {
      name: 'companyName', type: 'text', validators: required,
      dependsOn: {field: 'accountType', value: 'business'}
    }
  ]);
  const company = component.form.get('companyName');
  const changes = [];
  component.onFormChanges.subscribe(value => changes.push(value));

  component.form.patchValue({accountType: 'business', companyName: 'ACME'});
  assert.deepEqual(changes.at(-1), {accountType: 'business', companyName: 'ACME'});
  assert.equal(component.form.valid, true);

  component.form.get('accountType').setValue('personal');
  assert.equal(component.isFieldVisible(component.ngxMatFormSchema.fields[1]), false);
  assert.equal(company.disabled, true);
  assert.equal(company.value, null);
  assert.equal(component.form.valid, true);
  assert.deepEqual(changes.at(-1), {accountType: 'personal'});
  assert.deepEqual(component.form.value, {accountType: 'personal'});

  // Showing the field again starts from a clean value.
  component.form.get('accountType').setValue('business');
  assert.equal(company.enabled, true);
  assert.equal(company.value, null);
  assert.equal(component.form.invalid, true);
  assert.deepEqual(changes.at(-1), {accountType: 'business', companyName: null});
  component.ngOnDestroy();
});

test('every dependency must match and arrays match by containing or equalling the expected value', () => {
  const component = form([
    {name: 'kind', type: 'select'},
    {name: 'tags', type: 'select', isSelectMultiple: true},
    {
      name: 'extra', type: 'text',
      dependsOn: [{field: 'kind', value: 'a'}, {field: 'tags', value: 'x'}]
    },
    {
      name: 'tagPair', type: 'text',
      dependsOn: {field: 'tags', value: ['x', 'y']}
    },
    {name: 'ghost', type: 'text', dependsOn: {field: 'missing', value: null}}
  ]);
  const [, , extraField, tagPairField, ghostField] = component.ngxMatFormSchema.fields;
  assert.equal(component.isFieldVisible(extraField), false);
  assert.equal(component.isFieldVisible(tagPairField), false);
  assert.equal(component.isFieldVisible(ghostField), false);
  assert.equal(component.form.get('ghost').disabled, true);

  component.form.patchValue({kind: 'a'});
  assert.equal(component.isFieldVisible(extraField), false);
  component.form.patchValue({tags: ['x', 'y']});
  assert.equal(component.isFieldVisible(extraField), true);
  assert.equal(component.isFieldVisible(tagPairField), true);
  assert.equal(component.form.get('extra').enabled, true);
  assert.equal(component.form.get('tagPair').enabled, true);

  component.form.patchValue({tags: ['y', 'x']});
  assert.equal(component.isFieldVisible(tagPairField), false);
  assert.equal(component.isFieldVisible(extraField), true);
  component.form.patchValue({kind: 'b'});
  assert.equal(component.isFieldVisible(extraField), false);
  component.ngOnDestroy();
});

test('dependent conditions compare dates and object options by value', () => {
  const component = form([
    {name: 'plan', type: 'autocomplete'},
    {name: 'day', type: 'date'},
    {
      name: 'details', type: 'text',
      dependsOn: [
        {field: 'plan', value: {id: 1, label: 'Business'}},
        {field: 'day', value: new Date(2026, 0, 1)}
      ]
    }
  ]);
  const detailsField = component.ngxMatFormSchema.fields[2];
  component.form.get('plan').setValue({label: 'Business', id: 1});
  assert.equal(component.isFieldVisible(detailsField), false);
  component.form.get('plan').setValue({id: 1, label: 'Personal'});
  assert.equal(component.isFieldVisible(detailsField), false);

  component.form.get('plan').setValue({label: 'Business', id: 1});
  component.form.get('day').setValue(new Date(2026, 0, 1));
  assert.equal(component.isFieldVisible(detailsField), true);
  assert.equal(component.form.get('details').enabled, true);
  component.form.get('day').setValue(new Date(2026, 0, 2));
  assert.equal(component.isFieldVisible(detailsField), false);
  component.ngOnDestroy();
});

test('hiding a controlling field cascades through its dependents', () => {
  const component = form([
    {name: 'kind', type: 'select'},
    {name: 'reference', type: 'text', dependsOn: {field: 'kind', value: 'range'}},
    {name: 'reason', type: 'text', validators: required, dependsOn: {field: 'reference', value: 'R1'}}
  ]);
  const reference = component.form.get('reference');
  const reason = component.form.get('reason');
  assert.equal(component.form.valid, true);
  assert.deepEqual(Object.keys(component.form.value), ['kind']);

  component.form.get('kind').setValue('range');
  assert.equal(reference.enabled, true);
  assert.equal(reason.disabled, true);
  assert.equal(component.form.valid, true);

  component.form.patchValue({reference: 'R1', reason: 'because'});
  assert.equal(reason.enabled, true);
  assert.equal(component.form.valid, true);
  assert.deepEqual(component.form.value, {kind: 'range', reference: 'R1', reason: 'because'});

  component.form.get('kind').setValue('none');
  assert.equal(reference.disabled, true);
  assert.equal(reference.value, null);
  assert.equal(reason.disabled, true);
  assert.equal(reason.value, null);
  assert.equal(component.form.valid, true);
  assert.deepEqual(Object.keys(component.form.value), ['kind']);
  component.ngOnDestroy();
});

test('dependent date ranges release every control when hidden', () => {
  const component = form([
    {name: 'kind', type: 'select'},
    {
      name: 'period', type: 'daterange', validators: required,
      dependsOn: {field: 'kind', value: 'range'}
    }
  ]);
  const start = component.form.get('period-start');
  const end = component.form.get('period-end');
  assert.equal(start.disabled, true);
  assert.equal(end.disabled, true);
  assert.deepEqual(Object.keys(component.form.value), ['kind']);
  assert.equal(component.form.valid, true);

  component.form.get('kind').setValue('range');
  assert.equal(start.enabled, true);
  assert.equal(end.enabled, true);
  assert.equal(component.form.invalid, true);
  component.form.patchValue({'period-start': new Date(2026, 0, 1), 'period-end': new Date(2026, 0, 2)});
  assert.equal(component.form.valid, true);
  assert.deepEqual(Object.keys(component.form.value),
    ['kind', 'period', 'period-start', 'period-end']);

  component.form.get('kind').setValue('none');
  assert.equal(start.disabled, true);
  assert.equal(end.disabled, true);
  assert.equal(start.value, null);
  assert.equal(end.value, null);
  assert.deepEqual(Object.keys(component.form.value), ['kind']);
  assert.equal(component.form.valid, true);
  component.ngOnDestroy();
});

test('schema changes to a dependency update visibility without recreating retained controls', () => {
  const kind = {name: 'kind', type: 'select'};
  const detail = {name: 'detail', type: 'text', validators: required};
  const component = form([kind, detail]);
  const detailControl = component.form.get('detail');
  assert.equal(detailControl.enabled, true);

  service.setProperty('detail', 'dependsOn', {field: 'kind', value: 'x'}, component.ngxMatFormSchema);
  component.ngDoCheck();
  assert.equal(component.form.get('detail'), detailControl);
  assert.equal(detailControl.disabled, true);
  assert.equal(component.form.valid, true);

  // Mutating the condition in place is picked up by change detection.
  detail.dependsOn.value = 'y';
  component.ngDoCheck();
  assert.equal(detailControl.disabled, true);
  component.form.get('kind').setValue('y');
  assert.equal(detailControl.enabled, true);
  assert.equal(detailControl.hasError('required'), true);

  detail.dependsOn = [{field: 'kind', value: 'y'}, {field: 'kind', value: 'z'}];
  component.ngDoCheck();
  assert.equal(component.form.get('detail'), detailControl);
  assert.equal(detailControl.disabled, true);

  delete detail.dependsOn;
  component.ngDoCheck();
  assert.equal(component.form.get('detail'), detailControl);
  assert.equal(detailControl.enabled, true);
  component.ngOnDestroy();
});

test('dependent fields reset properly and clear hides them again', () => {
  const component = form([
    {name: 'accountType', type: 'select'},
    {
      name: 'companyName', type: 'text', validators: required,
      dependsOn: {field: 'accountType', value: 'business'}
    }
  ]);
  component.form.patchValue({accountType: 'business', companyName: 'ACME'});
  let reset;
  component.onReset.subscribe(value => reset = value);
  component.clear();
  assert.equal(component.form.get('companyName').disabled, true);
  assert.equal(component.form.get('companyName').value, null);
  assert.deepEqual(reset, {accountType: null});
  assert.deepEqual(component.form.value, {accountType: null});
  assert.equal(component.form.valid, true);
  component.ngOnDestroy();
});

test('restoring a form enables dependent fields whose condition matches and drops hidden values', () => {
  const storage = mockSessionStorage();
  const fields = [
    {name: 'accountType', type: 'select'},
    {
      name: 'companyName', type: 'text', validators: required,
      dependsOn: {field: 'accountType', value: 'business'}
    }
  ];
  try {
    storage.values.set('dependent-match', JSON.stringify({accountType: 'business', companyName: 'ACME'}));
    const matching = form(fields);
    matching.ngxMatFormSchema.restoreForm = true;
    matching.ngxMatFormSchema.storeKey = 'dependent-match';
    matching.restoreFormValues();
    assert.equal(matching.form.get('companyName').enabled, true);
    assert.equal(matching.form.get('companyName').value, 'ACME');
    assert.equal(matching.form.valid, true);
    matching.ngOnDestroy();

    storage.values.set('dependent-mismatch', JSON.stringify({accountType: 'personal', companyName: 'ACME'}));
    const mismatching = form(fields);
    mismatching.ngxMatFormSchema.restoreForm = true;
    mismatching.ngxMatFormSchema.storeKey = 'dependent-mismatch';
    mismatching.restoreFormValues();
    assert.equal(mismatching.form.get('companyName').disabled, true);
    assert.equal(mismatching.form.get('companyName').value, null);
    assert.deepEqual(mismatching.form.value, {accountType: 'personal'});
    assert.equal(mismatching.form.valid, true);
    mismatching.ngOnDestroy();
  } finally {
    storage.restore();
  }
});
