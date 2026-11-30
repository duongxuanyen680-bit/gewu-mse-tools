import { expect, test } from 'vitest';
import { cubeSection, convexSection } from './geom.js';

test('cube faces and the centered (111) cut', () => {
  expect(cubeSection(1, 0, 0, 1)).toHaveLength(4);
  expect(cubeSection(1, 1, 1, 1)).toHaveLength(3);
  expect(cubeSection(1, 1, 0, 1)).toHaveLength(4);
  expect(cubeSection(1, 1, 1, 1.5)).toHaveLength(6);
});

test('a prism cut below its floor is empty', () => {
  const pts = [
    [0, 0, 0.4], [1, 0, 0.4], [0.5, 0.8, 0.4],
    [0, 0, 1], [1, 0, 1], [0.5, 0.8, 1],
  ];
  expect(convexSection(pts, [0, 0, 0.2], [0, 0, 1])).toBeNull();
  expect(convexSection(pts, [0, 0, 0.7], [0, 0, 1])?.length).toBeGreaterThanOrEqual(3);
});
