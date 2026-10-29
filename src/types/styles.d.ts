import 'csstype';

declare module 'csstype' {
  interface Properties {
    [variable: `--${string}`]: string | number | undefined;
  }
}
