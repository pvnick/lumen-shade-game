// Visual-only lift for the low drifting sky clouds near the Temple of Light's line of sight (portrait screens only).
// The temple sits painted into the backdrop above the gate; on a portrait phone the HUD stacks above it and the temple
// has to sit right under it, where the gameplay drift clouds (7-9 deg up, 150-235 m out) would otherwise cross its dome.
// Instead of moving the temple down, those clouds are drawn a few degrees higher while it is in portrait: only the thin-instance
// matrix of the cloud MESH moves (the mover pose, its collider, its ground-shadow disc and every gameplay read are untouched).
export const skyCloudLift = {
  /** 0 = off (phone landscape: untouched). Positive = lift (portrait); a small negative value sinks the band a hair (desktop, see temple-horizon.ts). Metres of lift per metre of distance ahead of the camera (about tan of the extra elevation). */
  k: 0,
  /** Camera x / z in the same (world-group local) frame as the cloud instances; the temple stands straight ahead of camera x. */
  camX: 0,
  camZ: 0,
};

/** Extra visual height (m) for a cloud instance at group-local (x, z): full strength near the temple's azimuth, fading out to the sides. */
export function skyCloudLiftAt(x: number, z: number): number {
  const k = skyCloudLift.k;
  if (Math.abs(k) <= 0.0005) return 0;
  const dz = z - skyCloudLift.camZ;
  if (dz < 20) return 0;
  const t = Math.abs(x - skyCloudLift.camX) / dz; // tan of the azimuth off the temple
  const u = Math.min(1, Math.max(0, (t - 0.14) / (0.42 - 0.14)));
  const w = 1 - u * u * (3 - 2 * u);
  return k * Math.min(dz, 400) * w;
}
