export class NgxMatFormConfig {
  public debug: boolean = false;
  public locale: string = 'en-US';
  /**
   * When enabled, forRoot() and provideNgxMatForm() register provideHttpClient().
   * Disable it if your application configures HttpClient itself (for example, with interceptors).
   */
  public provideHttpClient?: boolean = true;
  /**
   * When enabled, forRoot() and provideNgxMatForm() register provideNativeDateAdapter().
   * Disable it if your application uses a custom date adapter.
   */
  public provideNativeDateAdapter?: boolean = true;

  constructor(debug: boolean = false, locale: string = 'en-US') {
    this.debug = debug;
    this.locale = locale;
  }
}
