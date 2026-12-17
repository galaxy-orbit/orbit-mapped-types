import 'reflect-metadata';
import { TRANSFORM_METADATA } from '@galaxy-stack/orbit-common';
import type { Type } from '@galaxy-stack/orbit-common';
import type { MappedTypeOptions } from './types';

/** Swagger property metadata written by `@ApiProperty()` in orbit-swagger. */
export const SWAGGER_PROPERTY_METADATA = 'swagger:property';

/** Metadata keys copied from source classes by default. */
export const DEFAULT_INHERITED_METADATA_KEYS: ReadonlyArray<string | symbol> = [
  SWAGGER_PROPERTY_METADATA,
  TRANSFORM_METADATA,
];

/** @internal */
export function isPlainObject(value: unknown): value is Record<string, any> {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function cloneMetadataValue(value: unknown): unknown {
  if (value instanceof Map) return new Map(value);
  if (Array.isArray(value)) return value.slice();
  if (isPlainObject(value)) return { ...value };
  return value;
}

/**
 * Collect the property keys of a class (including inherited ones), excluding
 * `constructor`. Walks the prototype chain up to (but not including)
 * `Object.prototype`.
 */
export function getPropertyKeys(classRef: Type): string[] {
  const keys = new Set<string>();
  let proto = classRef.prototype;
  while (proto && proto !== Object.prototype) {
    for (const name of Object.getOwnPropertyNames(proto)) {
      if (name !== 'constructor') keys.add(name);
    }
    proto = Object.getPrototypeOf(proto);
  }
  // Class fields live on instances (not the prototype), so inspect a sample
  // instance when the class can be constructed without arguments.
  try {
    const sample = new classRef();
    for (const key of Object.keys(sample as object)) keys.add(key);
  } catch {
    // Constructor requires arguments; fall back to prototype members.
  }
  return [...keys];
}

/**
 * Property names recorded inside metadata maps on the class (for example
 * `@ApiProperty()` entries or transform metadata). Useful for properties
 * declared without a runtime initializer.
 */
export function getMetadataPropertyKeys(
  classRef: Type,
  metadataKeys: ReadonlyArray<string | symbol> = DEFAULT_INHERITED_METADATA_KEYS
): string[] {
  const keys = new Set<string>();
  let current: any = classRef;
  while (current && current !== Function.prototype) {
    for (const metaKey of metadataKeys) {
      const value = Reflect.getOwnMetadata(metaKey, current);
      if (value instanceof Map) {
        for (const prop of value.keys()) keys.add(String(prop));
      } else if (isPlainObject(value)) {
        for (const prop of Object.keys(value)) keys.add(prop);
      }
    }
    current = Object.getPrototypeOf(current);
  }
  return [...keys];
}

/**
 * Copy property initializers (own fields) from the source class onto the
 * target instance. Mirrors NestJS's `inheritPropertyInitializers`.
 */
export function inheritPropertyInitializers(
  targetInstance: object,
  sourceClass: Type,
  isPropertyInherited: (key: string) => boolean = () => true
): void {
  const sourceInstance = new sourceClass();
  const target = targetInstance as Record<string, any>;
  for (const key of Object.keys(sourceInstance as object)) {
    if (!isPropertyInherited(key)) continue;
    const descriptor = Object.getOwnPropertyDescriptor(sourceInstance, key);
    if (!descriptor) continue;
    // Clone mutable defaults so mapped instances never share arrays/objects.
    const value = (sourceInstance as Record<string, any>)[key];
    const cloned =
      typeof value === 'function' || value === null || typeof value !== 'object'
        ? value
        : cloneMetadataValue(value);
    Object.defineProperty(target, key, { ...descriptor, value: cloned });
  }
}

function copySingleConstructorMetadata(
  sourceClass: Type,
  targetClass: Type,
  key: string | symbol,
  isPropertyInherited?: (key: string) => boolean
): void {
    const source = Reflect.getOwnMetadata(key, sourceClass);
    if (source === undefined) return;

    if (source instanceof Map) {
      const targetMap = new Map();
      for (const [prop, value] of source.entries()) {
        if (isPropertyInherited && !isPropertyInherited(String(prop))) continue;
        targetMap.set(prop, cloneMetadataValue(value));
      }
      if (targetMap.size > 0) {
        const existing = Reflect.getOwnMetadata(key, targetClass);
        if (existing instanceof Map) {
          for (const [prop, value] of targetMap.entries()) existing.set(prop, value);
          Reflect.defineMetadata(key, existing, targetClass);
        } else {
          Reflect.defineMetadata(key, targetMap, targetClass);
        }
      }
      return;
    }

    if (isPlainObject(source)) {
      const targetObj: Record<string, any> = { ...source };
      if (isPropertyInherited) {
        for (const prop of Object.keys(targetObj)) {
          if (!isPropertyInherited(prop)) delete targetObj[prop];
        }
      }
      if (Object.keys(targetObj).length > 0) {
        const existing = Reflect.getOwnMetadata(key, targetClass);
        if (isPlainObject(existing)) {
          Reflect.defineMetadata(key, { ...existing, ...targetObj }, targetClass);
        } else {
          Reflect.defineMetadata(key, targetObj, targetClass);
        }
      }
      return;
    }

    Reflect.defineMetadata(key, cloneMetadataValue(source), targetClass);
}

function copyConstructorMetadata(
  sourceClass: Type,
  targetClass: Type,
  keys: ReadonlyArray<string | symbol>,
  isPropertyInherited?: (key: string) => boolean
): void {
  // Walk the class inheritance chain, base class first so subclass metadata wins.
  const chain: Type[] = [];
  let current: any = sourceClass;
  while (current && current !== Function.prototype) {
    chain.unshift(current);
    current = Object.getPrototypeOf(current);
  }
  for (const cls of chain) {
    for (const key of keys) {
      copySingleConstructorMetadata(cls, targetClass, key, isPropertyInherited);
    }
  }
}

/**
 * Copy Orbit metadata (`design:type`, `@ApiProperty` options and transform
 * metadata by default) from a source class to the mapped target class.
 * Only metadata for properties accepted by `isPropertyInherited` is copied.
 */
export function inheritPropertyMetadata(
  sourceClass: Type,
  targetClass: Type,
  isPropertyInherited?: (key: string) => boolean,
  metadataKeys: ReadonlyArray<string | symbol> = DEFAULT_INHERITED_METADATA_KEYS
): void {
  copyConstructorMetadata(sourceClass, targetClass, metadataKeys, isPropertyInherited);

  const sourceProto = sourceClass.prototype;
  if (!sourceProto) return;

  const props = Array.from(new Set([
    ...getPropertyKeys(sourceClass),
    ...getMetadataPropertyKeys(sourceClass, metadataKeys),
  ]));

  // Copy per-property metadata (Reflect.defineMetadata(key, value, proto, prop)),
  // e.g. design:type or decorators that attach metadata directly to a property.
  // Reflect.getMetadataKeys(proto) does not list property-scoped keys, so the
  // known metadata keys are probed for each selected property.
  const knownKeys = new Set<string | symbol>(['design:type', ...metadataKeys]);
  const targetKeys = new Set<string | symbol>();
  for (const key of Reflect.getMetadataKeys(targetClass.prototype)) targetKeys.add(key);
  for (const prop of props) {
    for (const key of Reflect.getMetadataKeys(sourceProto, prop)) knownKeys.add(key);
  }
  for (const key of knownKeys) {
    for (const prop of props) {
      if (isPropertyInherited && !isPropertyInherited(prop)) continue;
      const value = Reflect.getOwnMetadata(key, sourceProto, prop);
      if (value !== undefined) {
        Reflect.defineMetadata(key, cloneMetadataValue(value), targetClass.prototype, prop);
      }
    }
  }
}

/** Alias kept for NestJS familiarity. */
export const inheritTransformationMetadata = inheritPropertyMetadata;

/** Apply a class decorator to a dynamically created class. */
export function applyDecoratorToClass(
  targetClass: Type,
  decorator: ClassDecorator | undefined
): void {
  if (typeof decorator === 'function') {
    decorator(targetClass);
  }
}

function applyPropertyDecorator(
  targetClass: Type,
  propertyKey: string,
  decorator: PropertyDecorator | undefined
): void {
  if (typeof decorator === 'function') {
    decorator(targetClass.prototype, propertyKey);
  }
}

/** @internal */
export interface MappedClassSpec {
  name: string;
  sourceClasses: Type[];
  predicate?: (key: string) => boolean;
  options: MappedTypeOptions;
}

/** @internal Build the mapped class with metadata and initializers. */
export function createMappedClass(spec: MappedClassSpec): Type {
  const { name, sourceClasses, predicate, options } = spec;
  const selectedKeys = new Set<string>();
  for (const source of sourceClasses) {
    const keys = new Set<string>([
      ...getPropertyKeys(source),
      ...getMetadataPropertyKeys(source),
    ]);
    for (const key of keys) {
      if (!predicate || predicate(key)) selectedKeys.add(key);
    }
  }

  const MappedClass = class {
    constructor() {
      if (options.inheritInitializers === false) return;
      for (const source of sourceClasses) {
        inheritPropertyInitializers(this, source, (key) => selectedKeys.has(key));
      }
    }
  };

  Object.defineProperty(MappedClass, 'name', { value: name, configurable: true });

  for (const source of sourceClasses) {
    inheritPropertyMetadata(source, MappedClass, (key) => selectedKeys.has(key));
  }

  for (const key of selectedKeys) {
    applyPropertyDecorator(MappedClass, key, options.decorator);
  }

  return MappedClass as unknown as Type;
}
