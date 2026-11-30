/**
 * Whether a milestone row offers "Cambiar".
 *
 * Every reward and every perk can be changed (a perk becomes a reward holding the choice); a tier
 * step never can. Offered whenever the screen can swap at all: double points and a free text need
 * nothing from the catalogue, so there is always something to change it to.
 *
 * On a programme the tier algorithm built (`locked`) a perk and a tier step are the algorithm's and
 * stay as they are: only a reward, or a step with no gift yet (`pending`), can be changed.
 */
export const offersSwap = ({
  hasReward,
  hasPerk = false,
  canSwap,
  locked = false,
  pending = false,
}: {
  hasReward: boolean;
  hasPerk?: boolean;
  canSwap: boolean;
  locked?: boolean;
  pending?: boolean;
}): boolean => canSwap && (locked ? hasReward || pending : hasReward || hasPerk);
