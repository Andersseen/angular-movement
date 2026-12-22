/**
 * Internal: elements whose position `MoveAnimator` set in absolute terms since `moveDrag` last
 * looked, so the drag reads it as its own displacement instead of as a new origin.
 */
export const externallyPositioned = new WeakSet<Element>();
