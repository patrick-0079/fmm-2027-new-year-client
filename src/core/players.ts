import { emptyCarry, validTime, type Player, type Pose } from './events.ts'
import { readPlayer } from './session.ts'

// The caller supplies identity separately. Patches cannot change the local ID,
// claim ownership or add data fields to a publicly shared appearance.
export type ActorUpdate = Partial<
  Pick<Player, 'hand' | 'dress' | 'carry' | 'seat' | 'visible' | 'tripod'>
> & {
  pose?: Pose
}
export function updatePlayer(actor: number, previous: Player | undefined, patch: ActorUpdate, at: number) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch) || !validTime(at)) return
  const base = previous ?? { actor, visible: true, seat: null, carry: emptyCarry(), hand: null }
  const visible = patch.visible === undefined ? base.visible : patch.visible
  if (
    (!visible && (patch.pose || patch.seat || patch.tripod)) ||
    (patch.pose !== undefined && (!patch.pose || typeof patch.pose !== 'object')) ||
    (patch.dress !== undefined && (!patch.dress || typeof patch.dress !== 'object'))
  )
    return
  return readPlayer({
    actor,
    visible,
    hand: patch.hand === undefined ? base.hand : patch.hand,
    seat: !visible ? null : patch.seat === undefined ? base.seat : patch.seat,
    tripod: !visible ? undefined : patch.tripod === undefined ? base.tripod : patch.tripod,
    carry: patch.carry === undefined ? base.carry : patch.carry,
    dress: patch.dress === undefined ? base.dress : patch.dress,
    pose: !visible ? undefined : patch.pose === undefined ? base.pose : { actor, pose: patch.pose, at },
  })
}
export function publicActor(player: Player) {
  const { actor, pose, ...data } = readPlayer(player)!
  return { ...data, ...(pose ? { pose: pose.pose, at: pose.at } : {}) }
}
