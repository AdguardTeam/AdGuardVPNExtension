import { describe, it, expect } from 'vitest';

import { applyGeoOffset, createGeoOffset } from '../../../src/background/geoSpoofing/geoOffset';

const SAMPLES_COUNT = 10_000;

describe('createGeoOffset', () => {
    it('keeps dLat within ±0.09 at any latitude', () => {
        [0, 60, 89].forEach((latitude) => {
            for (let i = 0; i < SAMPLES_COUNT; i += 1) {
                const { dLat } = createGeoOffset(latitude);
                expect(Math.abs(dLat)).toBeLessThanOrEqual(0.09);
            }
        });
    });

    it('scales dLon by 1/cos(lat) and clamps near the poles', () => {
        [0, 60, 89].forEach((latitude) => {
            const maxLon = (0.09 / Math.cos((latitude * Math.PI) / 180)) + Number.EPSILON;
            for (let i = 0; i < SAMPLES_COUNT; i += 1) {
                const { dLon } = createGeoOffset(latitude);
                expect(Math.abs(dLon)).toBeLessThanOrEqual(maxLon + 0.000001);
            }
        });
    });

    it('keeps accuracy between 20 and 100 meters', () => {
        for (let i = 0; i < SAMPLES_COUNT; i += 1) {
            const { accuracyM } = createGeoOffset(0);
            expect(accuracyM).toBeGreaterThanOrEqual(20);
            expect(accuracyM).toBeLessThanOrEqual(100);
        }
    });

    it('is deterministic with an injected random source', () => {
        const values = [0, 0.25, 0.5, 0.75, 1];
        const makeRandom = (): (() => number) => {
            let index = 0;
            return (): number => {
                const value = values[index % values.length];
                index += 1;
                return value;
            };
        };

        expect(createGeoOffset(52.5, makeRandom())).toEqual(createGeoOffset(52.5, makeRandom()));
    });
});

describe('applyGeoOffset', () => {
    it('applies the offset to [longitude, latitude] coordinates', () => {
        const offset = { dLat: 0.05, dLon: -0.02, accuracyM: 50 };
        const result = applyGeoOffset([13.4, 52.5], offset);

        expect(result.latitude).toBeCloseTo(52.55);
        expect(result.longitude).toBeCloseTo(13.38);
    });

    it('clamps latitude to [-90, 90]', () => {
        const result = applyGeoOffset([0, 89.99], { dLat: 0.09, dLon: 0, accuracyM: 50 });
        expect(result.latitude).toBe(90);
    });

    it('wraps longitude across the antimeridian', () => {
        const result = applyGeoOffset([179.99, 0], { dLat: 0, dLon: 0.05, accuracyM: 50 });
        expect(result.longitude).toBeCloseTo(-179.96);
    });
});
