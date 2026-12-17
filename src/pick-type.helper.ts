import type { Type } from '@galaxy-stack/orbit-common';
import { createMappedClass, type MappedType, type PickTypeOptions } from './index-internal';

function normalizeKeys(keys: readonly (string | number | symbol)[]): Set<string> {
  return new Set(keys.map((key) => String(key)));
}

/**
 * Constructs a type with only the selected set of properties from `classRef`.
 *
 * @example
 * ```ts
 * class LoginDto extends PickType(CreateUserDto, ['email', 'password'] as const) {}
 * ```
 */
export function PickType<T, K extends keyof T>(
  classRef: Type<T>,
  keys: readonly K[],
  options: PickTypeOptions = {}
): MappedType<Pick<T, (typeof keys)[number]>> {
  const wanted = normalizeKeys(keys);
  const MappedClass = createMappedClass({
    name: `Pick${classRef.name}`,
    sourceClasses: [classRef],
    predicate: (key) => wanted.has(key),
    options,
  });
  return MappedClass as unknown as MappedType<Pick<T, (typeof keys)[number]>>;
}
