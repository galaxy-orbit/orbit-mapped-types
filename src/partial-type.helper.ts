import type { Type } from '@galaxy-stack/orbit-common';
import { createMappedClass, type MappedType, type PartialTypeOptions } from './index-internal';

/**
 * Constructs a type with all properties of `classRef` set to optional.
 * Copies `@ApiProperty` and transform metadata and property initializers.
 *
 * @example
 * ```ts
 * class UpdateUserDto extends PartialType(CreateUserDto) {}
 * ```
 */
export function PartialType<T>(
  classRef: Type<T>,
  options: PartialTypeOptions = {}
): MappedType<Partial<T>> {
  const MappedClass = createMappedClass({
    name: `Partial${classRef.name}`,
    sourceClasses: [classRef],
    options,
  });
  return MappedClass as unknown as MappedType<Partial<T>>;
}
