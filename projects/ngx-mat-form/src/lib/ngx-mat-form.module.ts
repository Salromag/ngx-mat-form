import {
  EnvironmentProviders,
  LOCALE_ID,
  makeEnvironmentProviders,
  ModuleWithProviders,
  NgModule,
  Provider
} from "@angular/core";
import { NgxMatFormComponent } from "./ngx-mat-form/ngx-mat-form.component";
import { NgxMatFormService } from "./shared/services/ngx-mat-form.service";
import { NgxMatFieldComponent } from "./ngx-mat-form/ngx-mat-field/ngx-mat-field.component";
import { NgxMatFormConfig } from "./shared/models/ngx-mat-form-config.model";
import { CONFIG } from './shared/injection-token/config-token';
import { MAT_DATE_LOCALE, provideNativeDateAdapter } from "@angular/material/core";
import { provideHttpClient } from "@angular/common/http";

@NgModule({
  imports: [
    NgxMatFormComponent,
    NgxMatFieldComponent
  ],
  providers: [
    NgxMatFormService
  ],
  exports: [NgxMatFormComponent, NgxMatFieldComponent]
})
export class NgxMatFormModule {
  static forRoot(config = new NgxMatFormConfig()): ModuleWithProviders<NgxMatFormModule> {
    const resolvedConfig = Object.assign(new NgxMatFormConfig(), config);
    return {
      ngModule: NgxMatFormModule,
      providers: [
        NgxMatFormService,
        ...configProviders(resolvedConfig)
      ]
    };
  }
}

/**
 * Registers the library configuration for standalone applications.
 * By default it also registers provideHttpClient() and provideNativeDateAdapter();
 * both can be disabled in the config to use the application's own setup.
 */
export function provideNgxMatForm(config: Partial<NgxMatFormConfig> = {}): EnvironmentProviders {
  const resolvedConfig = Object.assign(new NgxMatFormConfig(), config);
  return makeEnvironmentProviders(configProviders(resolvedConfig));
}

function configProviders(config: NgxMatFormConfig): Array<Provider | EnvironmentProviders> {
  return [
    { provide: CONFIG, useValue: config },
    { provide: MAT_DATE_LOCALE, useValue: config.locale },
    { provide: LOCALE_ID, useValue: config.locale },
    ...(config.provideHttpClient !== false ? [provideHttpClient()] : []),
    ...(config.provideNativeDateAdapter !== false ? [provideNativeDateAdapter()] : [])
  ];
}
