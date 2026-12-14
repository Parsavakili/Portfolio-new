import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_ORBIT_CONFIG,
  BLOG_ORBIT_CONFIG,
  SECTOR_WAYPOINTS,
  STORE_ORBIT_CONFIG,
  SYSTEM_ORBIT_RINGS,
  getAiOrbitAngle,
  getBlogOrbitAngle,
  getSectorWaypointAtTime,
  getStoreOrbitAngle,
} from './flightPath';

test('each orbiting planet, store station, AI observatory, and blog observatory has a strictly unique orbital radius and speed', () => {
  const orbitingBodies = [
    ...SECTOR_WAYPOINTS.filter((wp) => wp.id !== 0).map((wp) => ({
      id: wp.code,
      radius: wp.orbitRadius,
      speed: wp.orbitSpeed,
    })),
    {
      id: STORE_ORBIT_CONFIG.id,
      radius: STORE_ORBIT_CONFIG.radius,
      speed: STORE_ORBIT_CONFIG.speed,
    },
    {
      id: AI_ORBIT_CONFIG.id,
      radius: AI_ORBIT_CONFIG.radius,
      speed: AI_ORBIT_CONFIG.speed,
    },
    {
      id: BLOG_ORBIT_CONFIG.id,
      radius: BLOG_ORBIT_CONFIG.radius,
      speed: BLOG_ORBIT_CONFIG.speed,
    },
  ];

  const uniqueRadii = new Set(orbitingBodies.map((b) => b.radius));
  const uniqueSpeeds = new Set(orbitingBodies.map((b) => b.speed));

  assert.equal(uniqueRadii.size, orbitingBodies.length);
  assert.equal(uniqueSpeeds.size, orbitingBodies.length);

  for (const body of orbitingBodies) {
    assert.ok(body.radius > 15, `${body.id} clears the central core radius`);
    assert.ok(body.speed > 0, `${body.id} has non-zero orbital velocity`);
  }

  // Sorted by ascending orbital radius, both angular & tangential speed strictly decrease outward (Keplerian physics)
  const sorted = [...orbitingBodies].sort((a, b) => a.radius - b.radius);
  for (let i = 1; i < sorted.length; i++) {
    assert.ok(
      sorted[i].radius - sorted[i - 1].radius >= 8.5,
      `${sorted[i].id} and ${sorted[i - 1].id} have clean radial clearance`
    );
    assert.ok(
      sorted[i - 1].speed / sorted[i].speed >= 1.45,
      `inner orbit ${sorted[i - 1].id} moves distinctly faster (>=1.45x) than outer orbit ${sorted[i].id}`
    );
    assert.ok(
      sorted[i].radius * sorted[i].speed < sorted[i - 1].radius * sorted[i - 1].speed,
      `tangential orbital velocity decreases outward from ${sorted[i - 1].id} to ${sorted[i].id}`
    );
  }
  assert.ok(
    sorted[sorted.length - 1].speed >= 0.035,
    'outermost planet still revolves at a visibly noticeable speed'
  );

  assert.equal(SYSTEM_ORBIT_RINGS.length, orbitingBodies.length);
});

test('getSectorWaypointAtTime keeps Core centered and revolves outer planets on exact radii', () => {
  const coreT0 = getSectorWaypointAtTime(0, 0);
  const coreT50 = getSectorWaypointAtTime(0, 50);
  assert.deepEqual(coreT0.anchorPos, [0, 0, 0]);
  assert.deepEqual(coreT50.anchorPos, [0, 0, 0]);

  for (const id of [1, 2, 3, 4, 5] as const) {
    const wp0 = getSectorWaypointAtTime(id, 0);
    const wpLater = getSectorWaypointAtTime(id, 12.5);

    const r0 = Math.hypot(wp0.anchorPos[0], wp0.anchorPos[2]);
    const rLater = Math.hypot(wpLater.anchorPos[0], wpLater.anchorPos[2]);

    assert.ok(Math.abs(r0 - wp0.orbitRadius) < 0.01);
    assert.ok(Math.abs(rLater - wp0.orbitRadius) < 0.01);
    assert.ok(
      Math.hypot(
        wpLater.anchorPos[0] - wp0.anchorPos[0],
        wpLater.anchorPos[2] - wp0.anchorPos[2]
      ) > 0.1,
      `Sector ${id} advances along its orbit over time`
    );
    assert.ok(
      Math.abs(wpLater.facingYaw - wp0.facingYaw - wp0.orbitSpeed * 12.5) < 1e-6
    );
  }

  const a0 = getStoreOrbitAngle(0);
  const a10 = getStoreOrbitAngle(10);
  assert.ok(Math.abs(a10 - a0 - STORE_ORBIT_CONFIG.speed * 10) < 1e-6);

  const ai0 = getAiOrbitAngle(0);
  const ai10 = getAiOrbitAngle(10);
  assert.ok(Math.abs(ai10 - ai0 - AI_ORBIT_CONFIG.speed * 10) < 1e-6);

  const b0 = getBlogOrbitAngle(0);
  const b10 = getBlogOrbitAngle(10);
  assert.ok(Math.abs(b10 - b0 - BLOG_ORBIT_CONFIG.speed * 10) < 1e-6);
});
