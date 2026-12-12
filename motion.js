// Distances are in screen pixels; velocity is pixels per millisecond.
export function rubberBand(distance,extent) {
  const magnitude = Math.abs(distance);
  return Math.sign(distance) * (magnitude * .45 * extent) / (extent + magnitude * .45);
}
export function shouldAdvance(distance,velocity,width,threshold=.24) {
  return Math.abs(distance) > width * threshold || (Math.abs(distance) > 12 && Math.abs(velocity) > .45 && Math.sign(distance) === Math.sign(velocity));
}
export function coast(velocity,elapsed) { return velocity * Math.exp(-elapsed / 260); }
