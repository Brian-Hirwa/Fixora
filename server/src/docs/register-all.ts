/**
 * Importing every schema module, so that building the OpenAPI document does
 * not depend on which schemas some route happened to import first.
 *
 * Registration is a side effect of loading a schema module. Without this file,
 * a component would silently disappear from the published document the day the
 * last route referencing it changed - which is exactly the kind of quiet drift
 * the generated approach is meant to rule out.
 */
export * from '../schemas/common.js'
export * from '../schemas/profile.schema.js'
export * from '../schemas/repair.schema.js'
export * from '../schemas/asset.schema.js'
export * from '../schemas/inventory.schema.js'
export * from '../schemas/technician.schema.js'
export * from '../schemas/dashboard.schema.js'
