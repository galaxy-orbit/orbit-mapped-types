import type { Type } from '@galaxy-stack/orbit-common';
import { createMappedClass, type MappedType, type IntersectionTypeOptions } from './index-internal';

type UnionToIntersection<U> = (U extends any ? (arg: U) => void : never) extends (
  arg: infer I
) => void
  ? I
  : never;

type IntersectClasses<T extends readonly Type[]> = UnionToIntersection<
  T[number] extends Type<infer R> ? R : never
>;

/**
 * Combines multiple classes into a single class containing all properties.
 * When two classes declare the same property, the metadata of the later class
 * wins.
 *
 * @example
 * ```ts
 * class UserWithRoleDto extends IntersectionType(UserDto, RoleDto) {}
 * ```
 */
export function IntersectionType<T extends readonly Type[]>(
  classRefs: T,
  options: IntersectionTypeOptions = {}
): MappedType<IntersectClasses<T>> {
  const classes = [...classRefs];
  const name = `Intersection${classes.map((c) => c.name || 'Class').join('') || 'Type'}`;
  const MappedClass = createMappedClass({
    name,
    sourceClasses: classes,
    options,
  });
  return MappedClass as unknown as MappedType<IntersectClasses<T>>;
}
