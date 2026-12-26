import { charmUses } from './charm-plan.ts'
import { fableUses } from './fable-plan.ts'

export const keepsakeUse = (id: string) => charmUses[id] ?? fableUses[id] ?? ''
