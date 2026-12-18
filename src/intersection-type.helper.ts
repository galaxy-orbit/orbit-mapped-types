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

function isOptionsObject(value: unknown): value is IntersectionTypeOptions {
  if (!value || typeof value !== 'object' || Array.isArray(value) || typeof value === 'function') {
    return false;
  }
  // Options are a plain object. A class reference is already excluded by
  // `typeof value === 'function'`; array form is excluded above.
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Combines multiple classes into a single class containing all properties.
 * When two classes declare the same property, the metadata of the later class
 * wins.
 *
 * Both NestJS 11's variadic form and Orbit's legacy array form are supported:
 *
 * @example
 * ```ts
 * // Variadic form (NestJS 11+)
 * class UserWithRoleDto extends IntersectionType(UserDto, RoleDto) {}
 * class UserWithRoleAndAuditDto extends IntersectionType(UserDto, RoleDto, AuditDto, options) {}
 *
 * // Legacy array form (still supported)
 * class LegacyDto extends IntersectionType([UserDto, RoleDto], options) {}
 * ```
 */
// Legacy array form: IntersectionType([A, B], options?)
export function IntersectionType<T extends readonly Type[]>(
  classRefs: T,
  options?: IntersectionTypeOptions
): MappedType<IntersectClasses<T>>;
// Variadic form with trailing options: IntersectionType(A, B, options)
export function IntersectionType<T extends Type[]>(
  ...args: [...classRefs: T, options: IntersectionTypeOptions]
): MappedType<IntersectClasses<T>>;
// Variadic form: IntersectionType(A, B, ...)
export function IntersectionType<T extends Type[]>(
  ...classRefs: T
): MappedType<IntersectClasses<T>>;
export function IntersectionType(...args: any[]): any {
  let classRefs: Type[] = [];
  let options: IntersectionTypeOptions = {};

  if (args.length === 0) {
    throw new TypeError('IntersectionType: expected at least one class reference');
  }

  const maybeOptions = args[args.length - 1];
  if (isOptionsObject(maybeOptions)) {
    options = maybeOptions;
    args = args.slice(0, -1);
  }

  if (args.length === 1 && Array.isArray(args[0])) {
    classRefs = [...(args[0] as readonly Type[])];
  } else {
    classRefs = args as Type[];
  }

  if (classRefs.length === 0) {
    throw new TypeError('IntersectionType: expected at least one class reference');
  }
  for (const classRef of classRefs) {
    if (typeof classRef !== 'function') {
      throw new TypeError(
        `IntersectionType: expected class references, received ${typeof classRef}`
      );
    }
  }

  const name = `Intersection${classRefs.map((c) => c.name || 'Class').join('') || 'Type'}`;
  const MappedClass = createMappedClass({
    name,
    sourceClasses: classRefs,
    options,
  });
  return MappedClass as unknown as MappedType<any>;
}
