import type { Type } from '@galaxy-stack/orbit-common';

/** A class produced by one of the mapped-type helpers. */
export interface MappedType<T> extends Type<T> {
  new (...args: any[]): T;
}

/**
 * Options shared by every mapped-type helper.
 */
export interface MappedTypeOptions {
  /**
   * A property decorator applied to every selected property on the new class,
   * e.g. `ApiProperty({ required: false })`.
   */
  decorator?: PropertyDecorator;
  /**
   * When true, copies property initializers (default values) from the source
   * classes onto the new class so `new Dto()` starts with the same defaults.
   * Defaults to `true`.
   */
  inheritInitializers?: boolean;
}

export interface PartialTypeOptions extends MappedTypeOptions {
  /**
   * Kept for NestJS compatibility. Orbit has no class-validator so this flag
   * only affects the emitted TypeScript type (`Partial<T>`); it is accepted
   * and ignored at runtime.
   */
  skipNullProperties?: boolean;
}

export type PickTypeOptions = MappedTypeOptions;
export type OmitTypeOptions = MappedTypeOptions;
export type IntersectionTypeOptions = MappedTypeOptions;
