// @vitest-environment jsdom
/**
 * Hardware catalog smoke test.
 *
 * Checks that every component in `public/components-metadata.json` maps to a
 * registered web component and actually exposes pins, and that every board
 * kind has the metadata the editor needs (label + FQBN entry). This is the
 * "all parts, all boards" gate: adding a metadata entry or a BoardKind
 * without wiring the runtime side makes this fail.
 */
import { beforeAll, describe, it, expect } from 'vitest';
import metadataJson from '../../public/components-metadata.json' with { type: 'json' };
import '../elements-register';

beforeAll(() => {
  // jsdom has no ImageData / 2D canvas. The OLED elements allocate one in
  // their constructor, so provide the minimum they touch.
  if (typeof globalThis.ImageData === 'undefined') {
    class FakeImageData {
      data: Uint8ClampedArray;
      width: number;
      height: number;
      constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
        this.data = new Uint8ClampedArray(width * height * 4);
      }
    }
    (globalThis as unknown as { ImageData: typeof FakeImageData }).ImageData = FakeImageData;
  }
  if (typeof HTMLCanvasElement !== 'undefined') {
    HTMLCanvasElement.prototype.getContext = function () {
      return {
        putImageData() {},
        clearRect() {},
        drawImage() {},
        fillRect() {},
        createImageData: (w: number, h: number) => ({
          width: w,
          height: h,
          data: new Uint8ClampedArray(w * h * 4),
        }),
        getImageData: (_x: number, _y: number, w: number, h: number) => ({
          width: w,
          height: h,
          data: new Uint8ClampedArray(w * h * 4),
        }),
      };
    } as unknown as typeof HTMLCanvasElement.prototype.getContext;
  }
});
import { BOARD_KIND_LABELS, BOARD_KIND_FQBN, type BoardKind } from '../types/board';

interface MetadataEntry {
  id: string;
  tagName: string;
  name: string;
  pinCount: number;
}

const entries = (metadataJson as unknown as { components: MetadataEntry[] }).components;

describe('hardware catalog — components', () => {
  it('every metadata tagName is a registered custom element', () => {
    const missing = entries
      .filter((entry) => !customElements.get(entry.tagName))
      .map((entry) => `${entry.id} (${entry.tagName})`);
    expect(missing).toEqual([]);
  });

  it('every component instantiates and exposes at least one pin', () => {
    const failures: Array<{ id: string; tagName: string; reason: string }> = [];

    for (const entry of entries) {
      // A custom chip starts with no pins until its chip.json is supplied;
      // DynamicComponent sets that property from metadata defaults.
      const el = document.createElement(entry.tagName) as HTMLElement & {
        pinInfo?: unknown;
        chipJson?: string;
      };
      if (entry.id === 'custom-chip') {
        el.chipJson = '{"name":"Probe","pins":["IN","OUT","GND","VCC"]}';
      }
      document.body.appendChild(el);

      try {
        const pins = el.pinInfo;
        if (!Array.isArray(pins) || pins.length === 0) {
          // pinCount 0 marks parts that are not electrically wired (e.g. the
          // IR remote) and custom chips before they get their pin list.
          if (entry.pinCount > 0) {
            failures.push({
              id: entry.id,
              tagName: entry.tagName,
              reason: !Array.isArray(pins) ? 'pinInfo is not an array' : 'pinInfo is empty',
            });
          }
        } else {
          const invalid = pins.filter(
            (pin) =>
              !pin ||
              typeof pin.name !== 'string' ||
              typeof pin.x !== 'number' ||
              typeof pin.y !== 'number',
          );
          if (invalid.length > 0) {
            failures.push({
              id: entry.id,
              tagName: entry.tagName,
              reason: `${invalid.length} pin(s) missing name/x/y`,
            });
          }
        }
      } catch (error) {
        failures.push({
          id: entry.id,
          tagName: entry.tagName,
          reason: `threw while reading pinInfo: ${(error as Error).message}`,
        });
      } finally {
        el.remove();
      }
    }

    expect(failures).toEqual([]);
  });
});

describe('hardware catalog — boards', () => {
  const kinds = Object.keys(BOARD_KIND_LABELS) as BoardKind[];

  it('every BoardKind has a human-readable label', () => {
    const missing = kinds.filter((kind) => !BOARD_KIND_LABELS[kind]);
    expect(missing).toEqual([]);
  });

  it('every BoardKind has an FQBN entry (null is allowed for QEMU-only boards)', () => {
    const missing = kinds.filter(
      (kind) => !Object.prototype.hasOwnProperty.call(BOARD_KIND_FQBN, kind),
    );
    expect(missing).toEqual([]);
  });

  it('board label and FQBN maps cover exactly the same kinds', () => {
    expect(Object.keys(BOARD_KIND_FQBN).sort()).toEqual([...kinds].sort());
  });
});
