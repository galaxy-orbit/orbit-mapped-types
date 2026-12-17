import type { Type } from '@galaxy-stack/orbit-common';
import { createMappedClass, type MappedType, type OmitTypeOptions } from './index-internal';

/**
 * Constructs a type with all properties of `classRef` except the selected ones.
 *
 * @example
 * ```ts
 * class UserResponseDto extends OmitType(UserDto, ['password'] as const) {}
 * ```
 */
export function OmitType<T, K extends keyof T>(
  classRef: Type<T>,
  keys: readonly K[],
  options: OmitTypeOptions = {}
): MappedType<Omit<T, (typeof keys)[number]>> {
  const excluded = new Set(keys.map((key) => String(key)));
  const MappedClass = createMappedClass({
    name: `Omit${classRef.name}`,
    sourceClasses: [classRef],
    predicate: (key) => !excluded.has(key),
    options,
  });
  return MappedClass as unknown as MappedType<Omit<T, (typeof keys)[number]>>;
}
