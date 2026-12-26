import { festival } from './presentation/festival.ts'
import { lampWalkway } from './festive.ts'
import { paradeStands } from './parade.ts'
import type { Timeline } from './core/timeline.ts'
import { fair } from './fair-models.ts'
import * as T from 'three'
import { Build } from './blocks.ts'
import { fitFaces } from './fit-faces.ts'
import { garden } from './garden.ts'
import { cottage } from './cottage.ts'
import { garret } from './garret.ts'
import { pines } from './pines.ts'
import { Motion, routes } from './district.ts'
import { town } from './town.ts'
import { ridge } from './ridge.ts'
import { dream } from './dream.ts'
import { tide } from './tide.ts'
import { keepsakes } from './keepsakes.ts'
import { skyHarbour } from './sky-harbour.ts'
import { courage } from './courage.ts'
import { gorge } from './gorge.ts'
import { paths } from './terrain.ts'
import { collectible } from './bell.ts'
import { hill } from './hill.ts'
import { meadowKit, CAMP } from './wild.ts'
import { camp } from './camp.ts'
import { globalPoint, origins, type Zone } from './rules.ts'
import { registerResidents } from './actors.ts'
import type { Screen } from './cinema.ts'

export function construct(zone: Zone, skipGeometry = false, timeline?: Timeline) {
  const scene = new T.Scene(),
    build = new Build(),
    motion = new Motion(build, scene, timeline)
  build.skipGeometry = skipGeometry
  const screens: (Screen | null)[] = []
  if (zone === 'garden') {
    screens.push(garden(scene, build), cottage(scene, build))
    garret(motion)
    pines(motion)
    registerResidents(build)
  } else if (zone === 'town') town(motion)
  else if (zone === 'courage') {
    courage(motion)
    gorge(motion)
  } else if (zone === 'hill') hill(motion)
  else if (zone === 'ridge') ridge(motion)
  else if (zone === 'dream') dream(motion)
  else if (zone === 'tide') {
    tide(motion)
    skyHarbour(motion)
  } else {
    meadowKit(build.root)
    camp(motion, build.root.at(CAMP * 8, 0, 0))
  }
  fair(motion, zone)
  festival(motion, zone)
  if (zone !== 'meadow') paradeStands(build.root, zone)
  routes(motion, zone)
  collectible(motion, zone)
  if (zone !== 'meadow') keepsakes(motion, zone)
  if (zone === 'garden') {
    paths(motion)
    lampWalkway(build.root.at(-11.5, 0, 5), true)
    lampWalkway(build.root.at(22.5, 0, -8.4))
  } else if (zone === 'hill') lampWalkway(build.root.at(3.45, 0, 5), true)
  else if (zone === 'courage') {
    lampWalkway(build.root.at(-9, 0, -8.4))
    lampWalkway(build.root.at(10.5, 0, 1), true)
  }
  // The site and app pack these positions at build time. A downloaded
  // district already has resolved faces and skips this work entirely.
  if (!skipGeometry) fitFaces(build.bricks)
  return { scene, build, motion, screens }
}

export function connect(world: Build, zone: Zone, build: Build) {
  const o = origins[zone]
  for (const a of build.actions) {
    world.actions.push({ ...a, ...globalPoint(zone, a.x, a.z), angle: a.angle + (o.d === -1 ? Math.PI : 0) })
  }
  for (const b of build.blocks) {
    world.blocks.push({ ...b, ...globalPoint(zone, b.x, b.z), c: b.c * o.d, s: b.s * o.d })
  }
}

// Drop handlers bound to a lost WebGL context. Keep the scene graph, meshes,
// canvas images and voxel data so Three can re-upload them on restoration.
export function releaseGraphics(scene: T.Scene) {
  const resources = new Set<T.Material | T.Texture | T.BufferGeometry>()
  scene.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.LineSegments || o instanceof T.Points) {
      if (o instanceof T.InstancedMesh) o.dispose()
      resources.add(o.geometry)
      for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
        if (resources.has(mat)) continue
        resources.add(mat)
        if (mat.map) resources.add(mat.map)
        if (mat instanceof T.ShaderMaterial) {
          for (const uniform of Object.values(mat.uniforms)) {
            if (uniform.value instanceof T.Texture) resources.add(uniform.value)
          }
        }
      }
    }
  })
  for (const r of resources) r.dispose()
}
