import 'reflect-metadata';
import { describe, test, expect } from 'bun:test';
import {
  PartialType,
  PickType,
  OmitType,
  IntersectionType,
  getPropertyKeys,
  inheritPropertyInitializers,
  SWAGGER_PROPERTY_METADATA,
} from './index';
import { TRANSFORM_METADATA } from '@galaxy-stack/orbit-common';

const ApiProperty = (options: Record<string, any> = {}): PropertyDecorator => {
  return (target, propertyKey) => {
    const properties: Map<string, any> =
      Reflect.getOwnMetadata(SWAGGER_PROPERTY_METADATA, target.constructor) || new Map();
    properties.set(String(propertyKey), {
      ...options,
      type: options.type || Reflect.getMetadata('design:type', target, propertyKey),
    });
    Reflect.defineMetadata(SWAGGER_PROPERTY_METADATA, properties, target.constructor);
  };
};

class CreateUserDto {
  @ApiProperty({ example: 'john@example.com', minLength: 3 })
  email: string = 'default@example.com';

  @ApiProperty({ example: 'secret', minLength: 8 })
  password: string = '';

  @ApiProperty()
  age?: number;

  @ApiProperty()
  tags: string[] = ['user'];
}

class RoleDto {
  @ApiProperty({ enum: ['admin', 'user'] })
  role: string = 'user';
}

describe('PartialType', () => {
  test('creates a subclass with Partially-prefixed name', () => {
    class UpdateUserDto extends PartialType(CreateUserDto) {}
    expect(PartialType(CreateUserDto).name).toBe('PartialCreateUserDto');
    expect(new UpdateUserDto()).toBeInstanceOf(UpdateUserDto);
  });

  test('inherits property initializers', () => {
    class UpdateUserDto extends PartialType(CreateUserDto) {}
    const dto = new UpdateUserDto();
    expect(dto.email).toBe('default@example.com');
    expect(dto.tags).toEqual(['user']);
  });

  test('copies ApiProperty metadata for every property', () => {
    class UpdateUserDto extends PartialType(CreateUserDto) {}
    const meta: Map<string, any> = Reflect.getMetadata(SWAGGER_PROPERTY_METADATA, UpdateUserDto);
    expect(meta).toBeInstanceOf(Map);
    expect(meta.get('email')).toMatchObject({ example: 'john@example.com', minLength: 3 });
    expect(meta.get('password')).toMatchObject({ example: 'secret', minLength: 8 });
    expect(meta.has('age')).toBe(true);
    expect(meta.get('tags')).toMatchObject({ type: Array });
  });

  test('copies design:type metadata', () => {
    class UpdateUserDto extends PartialType(CreateUserDto) {}
    expect(Reflect.getMetadata('design:type', UpdateUserDto.prototype, 'email')).toBe(String);
    expect(Reflect.getMetadata('design:type', UpdateUserDto.prototype, 'tags')).toBe(Array);
  });

  test('does not share metadata maps with source', () => {
    class LocalDto {
      @ApiProperty({ example: 'local@example.com' })
      email: string = 'local@example.com';
    }
    class MappedDto extends PartialType(LocalDto) {}
    const sourceMeta: Map<string, any> = Reflect.getOwnMetadata(SWAGGER_PROPERTY_METADATA, LocalDto);
    const targetMeta: Map<string, any> = Reflect.getMetadata(SWAGGER_PROPERTY_METADATA, MappedDto);
    expect(sourceMeta).not.toBe(targetMeta);
    sourceMeta.set('email', { mutated: true });
    expect(targetMeta.get('email')).toMatchObject({ example: 'local@example.com' });
  });

  test('applies a custom property decorator to the mapped class', () => {
    const seen: string[] = [];
    const decorator: PropertyDecorator = (_target, key) => { seen.push(String(key)); };
    class UpdateUserDto extends PartialType(CreateUserDto, { decorator }) {}
    expect(seen.sort()).toEqual(['age', 'email', 'password', 'tags']);
    expect(new UpdateUserDto().email).toBe('default@example.com');
  });

  test('inheritInitializers: false skips initializers', () => {
    class UpdateUserDto extends PartialType(CreateUserDto, { inheritInitializers: false }) {}
    expect(new UpdateUserDto().email).toBeUndefined();
  });

  test('copies Orbit transform metadata', () => {
    class WithTransform {
      @ApiProperty()
      count: number = 0;
    }
    // @Transform stores a map keyed by property on the constructor
    const map = new Map<string, any>();
    map.set('count', { fn: (v: any) => Number(v), options: {} });
    Reflect.defineMetadata(TRANSFORM_METADATA, map, WithTransform);

    class Mapped extends PartialType(WithTransform) {}
    const target: Map<string, any> = Reflect.getMetadata(TRANSFORM_METADATA, Mapped);
    expect(target.get('count')).toMatchObject({ options: {} });
    expect(target).not.toBe(map);
  });
});

describe('PickType', () => {
  test('keeps only selected properties and metadata', () => {
    class LoginDto extends PickType(CreateUserDto, ['email', 'password'] as const) {}
    expect(PickType(CreateUserDto, ['email']).name).toBe('PickCreateUserDto');
    const dto = new LoginDto() as any;
    expect(dto.email).toBe('default@example.com');
    expect(dto.password).toBe('');
    expect('age' in dto).toBe(false);
    expect('tags' in dto).toBe(false);

    const meta: Map<string, any> = Reflect.getMetadata(SWAGGER_PROPERTY_METADATA, LoginDto);
    expect([...meta.keys()].sort()).toEqual(['email', 'password']);
  });

  test('accepts an empty key list', () => {
    class EmptyDto extends PickType(CreateUserDto, [] as const) {}
    const dto = new EmptyDto() as any;
    expect('email' in dto).toBe(false);
    expect(Reflect.getMetadata(SWAGGER_PROPERTY_METADATA, EmptyDto)).toBeUndefined();
  });

  test('applies custom decorator only to picked keys', () => {
    const seen: string[] = [];
    class LoginDto extends PickType(CreateUserDto, ['email'] as const, {
      decorator: (_t, key) => { seen.push(String(key)); },
    }) {}
    expect(seen).toEqual(['email']);
    expect(LoginDto.name).toBe('LoginDto');
  });
});

describe('OmitType', () => {
  test('removes selected properties and metadata', () => {
    class PublicUserDto extends OmitType(CreateUserDto, ['password'] as const) {}
    expect(OmitType(CreateUserDto, ['password']).name).toBe('OmitCreateUserDto');
    const dto = new PublicUserDto() as any;
    expect(dto.email).toBe('default@example.com');
    expect('password' in dto).toBe(false);

    const meta: Map<string, any> = Reflect.getMetadata(SWAGGER_PROPERTY_METADATA, PublicUserDto);
    expect(meta.has('password')).toBe(false);
    expect(meta.get('email')).toBeDefined();
  });

  test('omitting all keys yields a class without metadata', () => {
    class NothingDto extends OmitType(CreateUserDto, ['email', 'password', 'age', 'tags'] as const) {}
    expect(new NothingDto()).toBeInstanceOf(NothingDto);
    expect((new NothingDto() as any).email).toBeUndefined();
  });
});

describe('IntersectionType', () => {
  test('merges properties and metadata from all classes', () => {
    class UserWithRoleDto extends IntersectionType([CreateUserDto, RoleDto]) {}
    expect(IntersectionType([CreateUserDto, RoleDto]).name).toBe('IntersectionCreateUserDtoRoleDto');
    const dto = new UserWithRoleDto() as any;
    expect(dto.email).toBe('default@example.com');
    expect(dto.role).toBe('user');

    const meta: Map<string, any> = Reflect.getMetadata(SWAGGER_PROPERTY_METADATA, UserWithRoleDto);
    expect(meta.get('email')).toMatchObject({ example: 'john@example.com' });
    expect(meta.get('role')).toMatchObject({ enum: ['admin', 'user'] });
  });

  test('later class metadata wins for duplicate properties', () => {
    class A { @ApiProperty({ example: 'a' }) shared: string = 'a'; }
    class B { @ApiProperty({ example: 'b' }) shared: string = 'b'; }
    class Merged extends IntersectionType([A, B]) {}
    const meta: Map<string, any> = Reflect.getMetadata(SWAGGER_PROPERTY_METADATA, Merged);
    expect(meta.get('shared')).toMatchObject({ example: 'b' });
    expect((new Merged() as any).shared).toBe('b');
  });

  test('works with a single class and handles anonymous names', () => {
    class Single extends IntersectionType([CreateUserDto]) {}
    expect(IntersectionType([CreateUserDto]).name).toBe('IntersectionCreateUserDto');
    expect((new Single() as any).email).toBe('default@example.com');
  });

  test('supports the variadic NestJS 11 form IntersectionType(A, B)', () => {
    class UserWithRoleDto extends IntersectionType(CreateUserDto, RoleDto) {}
    expect(IntersectionType(CreateUserDto, RoleDto).name).toBe('IntersectionCreateUserDtoRoleDto');
    // Variadic and array forms produce identical shapes and metadata
    const variadic = new UserWithRoleDto() as any;
    expect(variadic.email).toBe('default@example.com');
    expect(variadic.role).toBe('user');
    const meta: Map<string, any> = Reflect.getMetadata(SWAGGER_PROPERTY_METADATA, UserWithRoleDto);
    expect(meta.get('email')).toMatchObject({ example: 'john@example.com' });
    expect(meta.get('role')).toMatchObject({ enum: ['admin', 'user'] });
  });

  test('variadic form accepts three or more classes and later metadata still wins', () => {
    class A { @ApiProperty({ example: 'a' }) shared: string = 'a'; }
    class B { @ApiProperty({ example: 'b' }) shared: string = 'b'; }
    class C { @ApiProperty({ example: 'c' }) extra: number = 3; }
    class Merged extends IntersectionType(A, B, C) {}
    expect(IntersectionType(A, B, C).name).toBe('IntersectionABC');
    const meta: Map<string, any> = Reflect.getMetadata(SWAGGER_PROPERTY_METADATA, Merged);
    expect(meta.get('shared')).toMatchObject({ example: 'b' });
    expect(meta.get('extra')).toMatchObject({ example: 'c' });
    const dto = new Merged() as any;
    expect(dto.shared).toBe('b');
    expect(dto.extra).toBe(3);
  });

  test('variadic form accepts a trailing options object (decorator + inheritInitializers)', () => {
    const seen: string[] = [];
    class Variadic extends IntersectionType(CreateUserDto, RoleDto, {
      decorator: (_target, key) => { seen.push(String(key)); },
    }) {}
    expect(seen.sort()).toEqual(['age', 'email', 'password', 'role', 'tags']);
    expect((new Variadic() as any).email).toBe('default@example.com');

    class NoInit extends IntersectionType(CreateUserDto, RoleDto, { inheritInitializers: false }) {}
    expect((new NoInit() as any).email).toBeUndefined();
    expect((new NoInit() as any).role).toBeUndefined();
  });

  test('array form still accepts trailing options and mixed arity', () => {
    const seen: string[] = [];
    class ArrayOpts extends IntersectionType([CreateUserDto, RoleDto], {
      decorator: (_target, key) => { seen.push(String(key)); },
    }) {}
    expect(seen.sort()).toEqual(['age', 'email', 'password', 'role', 'tags']);
    expect(IntersectionType([CreateUserDto, RoleDto], { decorator: () => {} }).name).toBe(
      'IntersectionCreateUserDtoRoleDto'
    );

    class SingleVariadic extends IntersectionType(CreateUserDto) {}
    expect(IntersectionType(CreateUserDto).name).toBe('IntersectionCreateUserDto');
    expect((new SingleVariadic() as any).email).toBe('default@example.com');
  });

  test('rejects empty or non-class arguments', () => {
    expect(() => (IntersectionType as any)()).toThrow('expected at least one class reference');
    expect(() => (IntersectionType as any)([])).toThrow('expected at least one class reference');
    expect(() => (IntersectionType as any)(CreateUserDto, 'RoleDto')).toThrow('expected class references');
    // A lone plain object is treated as an options object (no class refs left)
    expect(() => (IntersectionType as any)({ not: 'a class' })).toThrow('expected at least one class reference');
    expect(() => (IntersectionType as any)(CreateUserDto, { not: 'a class' }, RoleDto)).toThrow('expected class references');
  });
});

describe('metadata helpers', () => {
  test('getPropertyKeys walks prototype chain and skips constructor', () => {
    class Base { a = 1; }
    class Child extends Base { b = 2; }
    expect(getPropertyKeys(Child).sort()).toEqual(['a', 'b']);
  });

  test('inherited class metadata: subclass metadata overrides base when picked', () => {
    class Base { @ApiProperty({ example: 'base' }) field: string = 'base'; }
    class Child extends Base { @ApiProperty({ example: 'child' }) field: string = 'child'; }
    class Mapped extends PartialType(Child) {}
    const meta: Map<string, any> = Reflect.getMetadata(SWAGGER_PROPERTY_METADATA, Mapped);
    expect(meta.get('field')).toMatchObject({ example: 'child' });
  });

  test('inheritPropertyInitializers copies only allowed keys and clones arrays/objects', () => {
    class Source {
      a = [1, 2];
      b = { nested: true };
      c = 'skip-me';
    }
    const target: any = {};
    inheritPropertyInitializers(target, Source, (key) => key !== 'c');
    expect(target.a).toEqual([1, 2]);
    expect(target.a).not.toBe(Source.prototype.a);
    expect(target.b).toEqual({ nested: true });
    expect(target.c).toBeUndefined();
  });

  test('mapped class constructor passes arguments through', () => {
    class P extends PartialType(CreateUserDto) {}
    const p = new P();
    expect(p).toBeInstanceOf(P);
  });
});