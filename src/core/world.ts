/**
 * A World is one era instance of the scene: its own root group, its own shader-uniform block
 * (so split-screen compare can light two eras independently) and its own material set.
 * Later steps attach era parts (residence, wings, site, landmarks, ...) here.
 */
import { Group, Mesh } from 'three';
import { buildResidence, type Residence } from '../architecture/residence';
import { buildEastWing, buildWestWing } from '../architecture/wings';
import { makeMaterials, type MaterialSet } from '../architecture/materials';
import { createEnvUniforms, applyEnvFrame, type EnvFrame, type EnvUniforms } from '../scene/envUniforms';
import type { ShadowSystem } from '../scene/lights';
import { buildTerrainGeometry } from '../site/terrain';

export class World {
  readonly root = new Group();
  readonly env: EnvUniforms = createEnvUniforms();
  readonly mats: MaterialSet;
  private readonly terrain: Mesh;
  readonly residence: Residence;

  constructor(shadows: ShadowSystem) {
    this.root.name = 'World';
    this.mats = makeMaterials(this.env, shadows);
    this.terrain = new Mesh(buildTerrainGeometry(), this.mats.terrain);
    this.terrain.receiveShadow = true;
    this.terrain.name = 'Terrain';
    this.root.add(this.terrain);
    this.residence = buildResidence(this.mats);
    this.root.add(this.residence.group);
    this.root.add(buildWestWing(this.mats), buildEastWing(this.mats));
  }

  update(frame: EnvFrame, dt = 0.016, wind = 2, windDir = 0.3): void {
    applyEnvFrame(this.env, frame);
    this.residence.flag.update(dt, wind, windDir);
  }

  dispose(): void {
    this.terrain.geometry.dispose();
    this.root.traverse((o) => {
      if (o instanceof Mesh && o !== this.terrain) o.geometry.dispose();
    });
    this.mats.dispose();
  }
}
