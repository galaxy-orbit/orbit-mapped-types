# @galaxy-stack/orbit-mapped-types

[![npm version](https://img.shields.io/npm/v/@galaxy-stack/orbit-mapped-types.svg)](https://www.npmjs.com/package/@galaxy-stack/orbit-mapped-types)
[![docs](https://img.shields.io/badge/docs-galaxy--orbit--framework.vercel.app-blue)](https://galaxy-orbit-framework.vercel.app)

Part of the [Orbit framework](https://github.com/galaxy-orbit/packages) — a NestJS-style backend framework for [Bun](https://bun.sh).
Type-safe DTO derivation helpers for Orbit, modelled on `@nestjs/mapped-types`.
Create `PartialType`, `PickType`, `OmitType` and `IntersectionType` DTOs while
preserving Orbit metadata (`@ApiProperty()` from `@galaxy-stack/orbit-swagger`,
transform decorators from `@galaxy-stack/orbit-common`, `design:type`) and
property initializers.

## Installation

```bash
bun add @galaxy-stack/orbit-mapped-types
```

Requires `reflect-metadata` to be loaded once at application start.

## Usage

```typescript
import { PartialType, PickType, OmitType, IntersectionType } from '@galaxy-stack/orbit-mapped-types';
import { ApiProperty } from '@galaxy-stack/orbit-swagger';
import { ToInt } from '@galaxy-stack/orbit-common';

export class CreateUserDto {
  @ApiProperty({ example: 'john@example.com' })
  email: string;

  @ApiProperty({ minLength: 8 })
  password: string;

  @ApiProperty()
  @ToInt()
  age: number;
}

// All properties become optional: PartialCreateUserDto
export class UpdateUserDto extends PartialType(CreateUserDto) {}

// Only email + password: PickCreateUserDto
export class LoginDto extends PickType(CreateUserDto, ['email', 'password'] as const) {}

// Everything except password: OmitCreateUserDto
export class PublicUserDto extends OmitType(CreateUserDto, ['password'] as const) {}

// Merge two DTOs into one: IntersectionUserWithRoleDto
// NestJS 11-style variadic form (recommended):
export class UserWithRoleDto extends IntersectionType(CreateUserDto, RoleDto) {}

// The legacy array form keeps working too:
export class LegacyUserWithRoleDto extends IntersectionType([CreateUserDto, RoleDto]) {}
```

Each helper returns a real class (`Type`) that can be used with `@Body()`,
`ValidationPipe`, `ZodValidationPipe`, Swagger schema generation and
`class-transformer`-style transforms.

### Options

All helpers accept an options object:

| Option | Type | Default | Description |
|---|---|---|---|
| `decorator` | `PropertyDecorator` | – | Applied to every selected property on the mapped class (e.g. `ApiProperty({ required: false })`). |
| `inheritInitializers` | `boolean` | `true` | Copy default field values from the source class onto new instances (arrays/objects are cloned). |

`PartialType` also accepts `skipNullProperties` for NestJS compatibility; Orbit
has no `class-validator`, so it has no runtime effect.

### Metadata inheritance

By default the helpers copy:

- `@ApiProperty()` metadata (`'swagger:property'` map from orbit-swagger)
- Orbit transform metadata (`TRANSFORM_METADATA` from `@galaxy-stack/orbit-common`: `@Transform`, `@ToInt`, `@Trim`, `@ToBoolean`, …)
- `design:type` for every selected property
- property-scoped metadata (`Reflect.defineMetadata(key, value, proto, prop)`)
- property initializers

Metadata maps are cloned, so mutating the source class metadata never affects the
mapped class (and vice versa).

## API

```typescript
PartialType<T>(classRef: Type<T>, options?: PartialTypeOptions): MappedType<Partial<T>>
PickType<T, K extends keyof T>(classRef: Type<T>, keys: readonly K[], options?: PickTypeOptions): MappedType<Pick<T, K>>
OmitType<T, K extends keyof T>(classRef: Type<T>, keys: readonly K[], options?: OmitTypeOptions): MappedType<Omit<T, K>>
IntersectionType<T extends readonly Type[]>(classRefs: T, options?: IntersectionTypeOptions): MappedType<IntersectClasses<T>>
IntersectionType<T extends Type[]>(...classRefs: [...T, IntersectionTypeOptions?]): MappedType<IntersectClasses<T>>
```

`IntersectionType` accepts **both** the NestJS 11 variadic form (`IntersectionType(A, B)`, `IntersectionType(A, B, C)`) and the legacy array form (`IntersectionType([A, B])`). A trailing plain options object is detected automatically in either form, so `IntersectionType(A, B, { inheritInitializers: false })` and `IntersectionType([A, B], { decorator: ApiProperty })` both work. Passing no classes or a non-class argument throws a `TypeError`.

Helpers:

- `getPropertyKeys(classRef)` — property names declared via prototype or initializer
- `getMetadataPropertyKeys(classRef, metadataKeys?)` — property names recorded in metadata maps
- `inheritPropertyInitializers(targetInstance, sourceClass, isPropertyInherited?)`
- `inheritPropertyMetadata(sourceClass, targetClass, isPropertyInherited?, metadataKeys?)`
- `inheritTransformationMetadata` — alias of `inheritPropertyMetadata`
- `applyDecoratorToClass(targetClass, decorator)`
- `SWAGGER_PROPERTY_METADATA`, `DEFAULT_INHERITED_METADATA_KEYS`

## NestJS migration

Replace `@nestjs/mapped-types` with `@galaxy-stack/orbit-mapped-types`.
There is no `class-validator` integration: validation is done with Zod via
`orbit-validation` / `orbit-common`, so the default decorator copies Orbit
metadata instead of validation decorators. Pass `decorator` to apply your own
property decorator.

## License

MIT
